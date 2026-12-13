const $ = (id) => document.getElementById(id);
async function render() {
  const s = await chrome.storage.local.get(["token", "api", "status"]);
  $("pairing").hidden = !!s.token; $("status").hidden = !s.token;
  if (s.api) $("api").value = s.api;
  const st = s.status || {};
  const mark = (v) => (v === true ? '<span class="ok">signed in</span>' : v === false ? '<span class="bad">sign in to use</span>' : "…");
  $("x").innerHTML = mark(st.x_ok); $("li").innerHTML = mark(st.linkedin_ok); $("luma").innerHTML = mark(st.luma_ok);
  $("last").textContent = st.at ? new Date(st.at).toLocaleTimeString() : "never";
  $("pending").textContent = st.pending ?? "…";
}
$("pair").onclick = async () => {
  $("perr").textContent = "";
  const api = $("api").value.replace(/\/$/, "");
  const r = await fetch(`${api}/v1/extension/pair`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: $("code").value, version: chrome.runtime.getManifest().version }) });
  const d = await r.json();
  if (!r.ok) { $("perr").textContent = d.detail || "Pairing failed"; return; }
  await chrome.storage.local.set({ token: d.device_token, api });
  chrome.runtime.sendMessage({ type: "tick" }); render();
};
$("run").onclick = () => chrome.runtime.sendMessage({ type: "tick" });
chrome.storage.onChanged.addListener(render);
render();
