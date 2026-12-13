import type { Metadata } from "next";
import { CONTACT } from "@/lib/contact";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="meta">Last updated 12 November 2026</p>
      <p>Warmgraph helps companies find public conversations about problems they solve, reply well, publish content and keep track of the accounts they talk to. This page explains what we store and why.</p>
      <h2>What we store</h2>
      <ul>
        <li><b>Your account:</b> name, email and profile picture from Google sign-in.</li>
        <li><b>Your workspace:</b> your company profile, market map, signal tags, posts, accounts, people and notes you add or import.</li>
        <li><b>Public posts we find:</b> title, excerpt, link, author handle and engagement counts of public posts on sites such as Hacker News, Reddit, Stack Overflow, GitHub, dev.to and YouTube that match your keywords.</li>
        <li><b>Connected services:</b> when you connect Gmail, we read message headers and snippets only for threads with accounts in your workspace, and send emails only when you click Send. Keys and tokens you add are encrypted at rest.</li>
        <li><b>Browser extension:</b> if you pair it, it reads search results and event guest lists in your own logged-in browser and sends them to your workspace. It never posts, likes or messages anyone.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to run the product for your workspace: finding signals, drafting replies and posts, publishing what you approve, and sending your Slack digests. Each workspace's data is isolated from every other workspace at the database level. We don't sell data, and we don't use your data to train models.</p>
      <h2>AI providers</h2>
      <p>Drafts are written by the model you choose: open-source models through providers such as Groq or Cerebras, or Claude through Anthropic. Only the text needed for a task is sent, and these providers don't train on API traffic.</p>
      <h2>Google user data</h2>
      <p>Warmgraph's use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements. Gmail data is used only to show your conversations with accounts and to send emails you approve; it is never used for advertising or shared with third parties except as needed to provide the feature.</p>
      <h2>Retention and deletion</h2>
      <p>Rejected candidates are kept for 30 days for auditing. Everything else stays until you delete it. Deleting a workspace removes all of its data. Disconnecting Gmail or another service deletes the stored token.</p>
      <h2>Contact</h2>
      <p>Questions or deletion requests: {CONTACT}.</p>
    </>
  );
}
