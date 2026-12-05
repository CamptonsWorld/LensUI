// The website's feedback page (feedback.html): write a report, check for a match, open it on GitHub, and
// watch what's being fixed. The composer is wired by docs/site/js/feedback.js; the board is drawn here
// from a build-time snapshot and refreshed live from GitHub by the same script.
// Plan: docs/plans/feedback-hub.md. Areas: .github/feedback/areas.json. Logic: tools/feedback/lib.cjs.
import { esc } from "../lib/markdown.mjs";
import { REPO } from "../lib/layout.mjs";
import { boardHtml } from "./feedback-board.mjs";

/** The three kinds, matching the app's report sheet (src/report/model.ts) and the issue forms. */
export const FEEDBACK_KINDS = [
  { id: "bug", label: "Something's wrong", question: "What happened?", hint: "What you did, what you expected, and what Lens did instead.", form: "bug_report.yml" },
  { id: "enhancement", label: "An idea", question: "What would make Lens better for you?", hint: "What you'd like and what it would help you do. A sentence is plenty.", form: "idea.yml" },
  { id: "feedback", label: "Feedback", question: "Your feedback", hint: "What you love, what you miss, or what made you stop and think.", form: "feedback.yml" },
];

export function feedbackPage({ board, areas }) {
  const kinds = FEEDBACK_KINDS;
  const k0 = kinds[0];
  return `<section class="hero fb-hero"><div class="inner"><p class="eyebrow">Help &amp; feedback</p><h1>Tell us what you found.</h1>
<p class="lede">Bugs, ideas and feedback land in one place, and you can watch them get fixed.</p>
<div class="actions"><a class="btn primary" href="#write">Write a report</a><a class="btn ghost" href="#board">What's being fixed</a></div></div></section>

<section id="write" class="fb-section"><div class="inner fb-grid">
<form class="fb-form" id="fb-form" data-repo="${esc(REPO)}" data-kinds="${esc(JSON.stringify(kinds))}" novalidate>
  <div class="seg fb-kinds" role="group" aria-label="What kind of report">${kinds.map((k, i) => `<button type="button" data-kind="${k.id}" aria-pressed="${i === 0}">${esc(k.label)}</button>`).join("")}</div>
  <label class="fb-field"><span>Title</span><input type="text" id="fb-title" maxlength="120" placeholder="Dock hides behind full-screen games" autocomplete="off" required></label>
  <label class="fb-field"><span>Area</span><select id="fb-area">${areas.map((a) => `<option value="${esc(a.label)}">${esc(a.label)}</option>`).join("")}</select></label>
  <label class="fb-field"><span id="fb-q">${esc(k0.question)}</span><textarea id="fb-what" rows="5" aria-describedby="fb-hint" required></textarea><small id="fb-hint">${esc(k0.hint)}</small></label>
  <label class="fb-field" id="fb-steps-row"><span>Steps to make it happen again <em>(optional)</em></span><textarea id="fb-steps" rows="3" placeholder="1. Open Settings&#10;2. Drag it to the left"></textarea></label>
  <label class="fb-field"><span>Lens and Windows versions <em>(optional)</em></span><input type="text" id="fb-version" placeholder="Lens 0.6.0, Windows 11 26100" autocomplete="off"><small>Settings › Help &amp; Feedback in Lens shows both.</small></label>
  <div class="fb-match" id="fb-match" aria-live="polite" hidden></div>
  <div class="fb-actions">
    <button class="btn primary" type="submit" id="fb-open">Open on GitHub</button>
    <button class="btn ghost" type="button" id="fb-check">Find a match</button>
    <button class="btn ghost" type="button" id="fb-copy">Copy</button>
  </div>
  <p class="fb-status meta" id="fb-status" role="status"></p>
</form>
<aside class="fb-side">
  <h2>What gets sent</h2>
  <p>Exactly this text, and only when you press Open on GitHub. It opens a new issue for you to check and post, with a free GitHub account.</p>
  <pre class="fb-preview" id="fb-preview" tabindex="0" aria-label="Report preview"></pre>
  <p class="note">Reporting from Lens is quicker: <strong>Settings › Help &amp; Feedback</strong> adds your versions and a recent log, removes your name, e-mail addresses and keys, and shows you every word first.</p>
  <p class="meta">Found a security problem? Please follow <a href="${REPO}/blob/main/SECURITY.md">SECURITY.md</a> instead of opening an issue.</p>
</aside>
</div></section>

<section id="board" class="fb-section"><div class="inner">
<div class="fb-board-head"><div><h2>What's being fixed.</h2>
<p class="meta" id="fb-board-meta">${board ? `${board.open.bug} open ${board.open.bug === 1 ? "bug" : "bugs"} · ${board.open.enhancement} ${board.open.enhancement === 1 ? "idea" : "ideas"} · ${board.waiting} waiting for a first look · updated ${esc(board.date)}` : "The board fills in from GitHub when this page loads."}</p></div>
<a class="btn small ghost" href="${REPO}/issues?q=is%3Aissue+is%3Aopen+label%3Adashboard">Daily dashboard</a></div>
<div class="fb-board" id="fb-board">${boardHtml(board)}</div>
<p class="meta fb-how">Every report is sorted by area as it lands. Each morning the open bugs are ranked by 👍, comments and how long they've waited, and the top few become the next fix round. Add a 👍 to any issue to move it up.</p>
</div></section>`;
}
