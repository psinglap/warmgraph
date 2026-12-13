// Warmgraph browser worker. Every 15 minutes: heartbeat, then lease search tasks and run them in a
// background tab using the user's own X / LinkedIn session. Read-only: only reads search result pages.

const TICK_MIN = 15;
const MAX_TASKS_PER_TICK = 6;

chrome.runtime.onInstalled.addListener(() => chrome.alarms.create("tick", { periodInMinutes: TICK_MIN }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create("tick", { periodInMinutes: TICK_MIN }));
chrome.alarms.onAlarm.addListener((a) => a.name === "tick" && tick());
chrome.runtime.onMessage.addListener((m) => { if (m.type === "tick") tick(); });

async function call(path, body) {
  const { token, api } = await chrome.storage.local.get(["token", "api"]);
  if (!token) return null;
  const r = await fetch(`${api}/v1${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body || {}),
  });
  if (r.status === 401) { await chrome.storage.local.remove("token"); return null; }
  return r.ok ? r.json() : null;
}

async function signedIn(url, cookieHint) {
  try {
    const r = await fetch(url, { credentials: "include", redirect: "manual" });
    return r.type !== "opaqueredirect" && r.status === 200 && (!cookieHint || true);
  } catch { return false; }
}

let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const x_ok = await signedIn("https://x.com/home");
    const linkedin_ok = await signedIn("https://www.linkedin.com/feed/");
    const luma_ok = await lumaSignedIn();
    const hb = await call("/extension/heartbeat", { x_ok, linkedin_ok, luma_ok, version: chrome.runtime.getManifest().version });
    await chrome.storage.local.set({ status: { x_ok, linkedin_ok, luma_ok, pending: hb?.pending ?? 0, at: Date.now() } });
    for (let i = 0; i < MAX_TASKS_PER_TICK; i++) {
      const task = await call("/extension/lease");
      if (!task || !task.id) break;
      let items = [], raw = [], error = null;
      try {
        if (task.kind === "luma_sync" && luma_ok) raw = [...await lumaFeed("future"), ...await lumaFeed("past")];
        else if (task.kind === "luma_guests" && luma_ok) raw = await lumaGuests(task.payload);
        else if (task.kind === "x_search" && x_ok) items = await searchX(task.payload);
        else if (task.kind === "linkedin_search" && linkedin_ok) items = await searchLinkedIn(task.payload);
        else error = `Not signed in to ${task.kind.startsWith("luma") ? "Luma" : task.kind.startsWith("x") ? "X" : "LinkedIn"} in this browser`;
      } catch (e) { error = String(e).slice(0, 300); }
      await call("/extension/results", { task_id: task.id, items, raw, error });
      await sleep(4000 + Math.random() * 4000);           // be gentle with the sites
    }
  } finally { running = false; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (phrases) => phrases.map((p) => (p.includes(" ") ? `"${p}"` : p)).join(" OR ");

async function inTab(url, fn, args) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await new Promise((res) => {
      const done = (id, info) => { if (id === tab.id && info.status === "complete") { chrome.tabs.onUpdated.removeListener(done); res(); } };
      chrome.tabs.onUpdated.addListener(done);
    });
    await sleep(5000);                                      // results render client-side
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: fn, args });
    return result || [];
  } finally { chrome.tabs.remove(tab.id); }
}

function searchX({ phrases, since_hours }) {
  const since = new Date(Date.now() - (since_hours || 24) * 3600e3).toISOString().slice(0, 10);
  return inTab(`https://x.com/search?q=${encodeURIComponent(q(phrases) + " since:" + since)}&f=live`, scrapeX, []);
}

function searchLinkedIn({ phrases }) {
  return inTab(`https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(q(phrases))}&sortBy=%22date_posted%22`,
    scrapeLinkedIn, []);
}

// Runs inside the X search page.
function scrapeX() {
  const num = (s) => { const m = (s || "").match(/([\d.,]+)\s*([KM]?)/i); if (!m) return null;
    const n = parseFloat(m[1].replace(/,/g, "")); return Math.round(n * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1)); };
  return [...document.querySelectorAll('article[data-testid="tweet"]')].slice(0, 25).map((a) => {
    const link = [...a.querySelectorAll('a[href*="/status/"]')].map((x) => x.href).find((h) => /\/status\/\d+$/.test(h));
    const text = a.querySelector('[data-testid="tweetText"]')?.innerText || "";
    const author = a.querySelector('[data-testid="User-Name"] a')?.getAttribute("href")?.replace("/", "@") || null;
    const label = (id) => a.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label");
    return { link, title: text.split("\n")[0].slice(0, 140) || "Post on X", text, author,
      replies: num(label("reply")), likes: num(label("like")),
      posted_at: a.querySelector("time")?.getAttribute("datetime") || null };
  }).filter((x) => x.link);
}

// Runs inside the LinkedIn content search page.
function scrapeLinkedIn() {
  const cards = [...document.querySelectorAll("[data-urn^='urn:li:activity'], div.feed-shared-update-v2")].slice(0, 20);
  return cards.map((c) => {
    const urn = c.getAttribute("data-urn") || c.closest("[data-urn]")?.getAttribute("data-urn");
    const text = c.querySelector(".update-components-text, .feed-shared-text")?.innerText || "";
    const author = c.querySelector(".update-components-actor__title span[aria-hidden='true'], .update-components-actor__name")?.innerText?.trim() || null;
    const counts = c.querySelector(".social-details-social-counts")?.innerText || "";
    const likes = parseInt((counts.match(/([\d,]+)/) || [])[1]?.replace(/,/g, "") || "", 10);
    const replies = parseInt((counts.match(/([\d,]+)\s+comment/i) || [])[1]?.replace(/,/g, "") || "", 10);
    return { link: urn ? `https://www.linkedin.com/feed/update/${urn}/` : null, title: text.split("\n")[0].slice(0, 140) || "Post on LinkedIn",
      text, author, likes: isNaN(likes) ? null : likes, replies: isNaN(replies) ? null : replies };
  }).filter((x) => x.link);
}

// Luma: the user's own feeds and guest lists, read with their session (same calls as the v0 Luma scout).
async function lumaSignedIn() {
  try { return (await fetch("https://api.luma.com/home/get-events?period=future&pagination_limit=1", { credentials: "include" })).ok; }
  catch { return false; }
}

async function lumaPages(url, maxPages = 10) {
  const out = [];
  let cursor = "", pages = 0;
  do {
    const r = await fetch(url + (cursor ? `&pagination_cursor=${encodeURIComponent(cursor)}` : ""), { credentials: "include" });
    if (!r.ok) throw new Error(`Luma ${r.status}`);
    const j = await r.json();
    out.push(...(j.entries || []));
    cursor = j.has_more ? j.next_cursor : "";
    pages++;
    await sleep(800);
  } while (cursor && pages < maxPages);
  return out;
}

const lumaFeed = (period) => lumaPages(`https://api.luma.com/home/get-events?period=${period}&pagination_limit=50`, 6);

function lumaGuests({ event_api_id, ticket_key }) {
  // Luma only answers for attendees of events whose host shows the guest list.
  return lumaPages(`https://api.luma.com/event/get-guest-list?event_api_id=${event_api_id}&pagination_limit=100`
    + (ticket_key ? `&ticket_key=${encodeURIComponent(ticket_key)}` : ""), 20)
    .then((entries) => entries.map((e) => ({ user: e.user || {} })));
}
