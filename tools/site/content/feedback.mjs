// The website's feedback page (feedback.html): one box for a bug or an idea. With the report relay's
// address (LENS_REPORT_RELAY at build time) Send needs no account: the report goes privately to
// Campton through tools/report-relay, the same way Lens's own Send does. Without it, Send opens a
// prefilled GitHub issue. Below it, what's being fixed lately. Wired by docs/site/js/feedback.js.
// Plans: docs/plans/feedback-hub.md, docs/plans/feedback-loop.md.
import { esc } from "../lib/markdown.mjs";
import { REPO } from "../lib/layout.mjs";
import { boardHtml } from "./feedback-board.mjs";

/** Two kinds; Claude's sorting adds the area and how bad it is, so the form asks for nothing else. */
export const FEEDBACK_KINDS = [
  { id: "bug", label: "Bug", question: "What happened?", placeholder: "The Dock disappeared after I closed a full-screen game, and didn't come back." },
  { id: "enhancement", label: "Idea", question: "What would you like?", placeholder: "Let me pin a folder to the Dock and open it like a stack." },
];

/** The relay's address, only if it's a plain https address (it goes into the page as-is). */
export const relayUrl = (v = process.env.LENS_REPORT_RELAY ?? "") => (/^https:\/\/[a-z0-9.-]+(\/[a-z0-9/._-]*)?$/i.test(v) ? v : "");

export function feedbackPage({ board, relay = relayUrl() }) {
  const k0 = FEEDBACK_KINDS[0];
  const direct = !!relay;
  return `<section class="fb-wrap" id="write"><div class="inner">
<h1 class="fb-h">Bug or idea? Tell us.</h1>
<form class="fb-form" id="fb-form" data-repo="${esc(REPO)}" data-relay="${esc(relay)}" data-kinds="${esc(JSON.stringify(FEEDBACK_KINDS))}" novalidate>
  <div class="seg fb-kinds" role="group" aria-label="Bug or idea">${FEEDBACK_KINDS.map((k, i) => `<button type="button" data-kind="${k.id}" aria-pressed="${i === 0}">${esc(k.label)}</button>`).join("")}</div>
  <label class="sr" for="fb-what" id="fb-q">${esc(k0.question)}</label>
  <textarea id="fb-what" rows="5" placeholder="${esc(k0.placeholder)}" required></textarea>
${direct ? `  <label class="fb-contact"><span class="meta">Email for a reply (optional)</span><input id="fb-contact" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com"></label>
  <label class="fb-trap" aria-hidden="true">Leave this empty<input id="fb-website" name="website" tabindex="-1" autocomplete="off"></label>
` : ""}  <div class="fb-actions"><button class="btn primary" type="submit" id="fb-send">${direct ? "Send" : "Send on GitHub"}</button><span class="fb-status meta" id="fb-status" role="status">${direct ? "No account needed. It goes privately to the people making Lens." : "Sorted within a minute. The reply comes on the issue."}</span></div>
  <details class="fb-sent"><summary>What gets sent</summary><pre class="fb-preview" id="fb-preview" tabindex="0" aria-label="Report preview"></pre><p class="meta">${direct ? "Only this, and the email if you typed one, only when you press Send. It's filed privately, not posted in public. Rather post it yourself? <a href=\"#\" id=\"fb-github\">Post it on GitHub</a>." : "Only this, and only when you press Send. Posting needs a free GitHub account."} In Lens, <strong>Settings › Help &amp; Feedback</strong> also adds your versions and a recent log, with your name and keys removed.</p></details>
</form>
<div class="fb-board" id="board"><h2 class="fb-h2">Lately</h2><div id="fb-board">${boardHtml(board)}</div><a class="meta" href="${REPO}/issues">All reports</a></div>
</div></section>`;
}
