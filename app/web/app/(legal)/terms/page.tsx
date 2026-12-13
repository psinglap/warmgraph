import type { Metadata } from "next";
import { CONTACT } from "@/lib/contact";

export const metadata: Metadata = { title: "Terms of service" };

export default function Terms() {
  return (
    <>
      <h1>Terms of service</h1>
      <p className="meta">Last updated 12 November 2026</p>
      <p>By using Warmgraph you agree to these terms on behalf of yourself and your company.</p>
      <h2>Use it to help, not to spam</h2>
      <ul>
        <li>Follow the rules of every platform you post to, including their self-promotion and disclosure rules.</li>
        <li>Don't send bulk unsolicited email, buy lists, or contact people who asked not to be contacted.</li>
        <li>Warmgraph drafts; you decide. Nothing public is posted or sent without your click unless you turn on auto-approve for that action.</li>
      </ul>
      <h2>Your content</h2>
      <p>You own your workspace data and the content you publish. You give us permission to process it only to run the service for you.</p>
      <h2>Plans and billing</h2>
      <p>Managed plans include a monthly platform fee and credits for AI and data work; top-ups are charged as used. The bring-your-own-key edition is a one-time fee, and your model and data providers bill you directly.</p>
      <h2>Availability</h2>
      <p>We work to keep Warmgraph available and your data safe, but the service is provided as is. Third-party sites may change or limit access, which can affect signals or publishing.</p>
      <h2>Ending</h2>
      <p>You can delete your workspace at any time. We may suspend workspaces that break these terms.</p>
      <h2>Contact</h2>
      <p>{CONTACT}</p>
    </>
  );
}
