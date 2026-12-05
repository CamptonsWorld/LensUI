// The website's feedback page (feedback.html): one box for a bug or an idea, sent as a GitHub issue,
// where it's sorted within a minute (.github/workflows/feedback-claude.yml). Below it, what's being
// fixed lately. Wired by docs/site/js/feedback.js. Plan: docs/plans/feedback-hub.md.
import { esc } from "../lib/markdown.mjs";
import { REPO } from "../lib/layout.mjs";
import { boardHtml } from "./feedback-board.mjs";

/** Two kinds; Claude's sorting adds the area and how bad it is, so the form asks for nothing else. */
export const FEEDBACK_KINDS = [
  { id: "bug", label: "Bug", question: "What happened?", placeholder: "The Dock disappeared after I closed a full-screen game, and didn't come back." },
  { id: "enhancement", label: "Idea", question: "What would you like?", placeholder: "Let me pin a folder to the Dock and open it like a stack." },
];

export function feedbackPage({ board }) {
  const k0 = FEEDBACK_KINDS[0];
  return `<section class="fb-wrap" id="write"><div class="inner">
<h1 class="fb-h">Bug or idea? Tell us.</h1>
<form class="fb-form" id="fb-form" data-repo="${esc(REPO)}" data-kinds="${esc(JSON.stringify(FEEDBACK_KINDS))}" novalidate>
  <div class="seg fb-kinds" role="group" aria-label="Bug or idea">${FEEDBACK_KINDS.map((k, i) => `<button type="button" data-kind="${k.id}" aria-pressed="${i === 0}">${esc(k.label)}</button>`).join("")}</div>
  <label class="sr" for="fb-what" id="fb-q">${esc(k0.question)}</label>
  <textarea id="fb-what" rows="5" placeholder="${esc(k0.placeholder)}" required></textarea>
  <div class="fb-actions"><button class="btn primary" type="submit">Send on GitHub</button><span class="fb-status meta" id="fb-status" role="status">Sorted within a minute. The reply comes on the issue.</span></div>
  <details class="fb-sent"><summary>What gets sent</summary><pre class="fb-preview" id="fb-preview" tabindex="0" aria-label="Report preview"></pre><p class="meta">Only this, and only when you press Send. Posting needs a free GitHub account. In Lens, <strong>Settings › Help &amp; Feedback</strong> also adds your versions and a recent log, with your name and keys removed.</p></details>
</form>
<div class="fb-board" id="board"><h2 class="fb-h2">Lately</h2><div id="fb-board">${boardHtml(board)}</div><a class="meta" href="${REPO}/issues">All reports</a></div>
</div></section>`;
}
