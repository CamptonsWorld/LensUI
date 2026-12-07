// The feedback page's "Lately" list. Standalone (no imports) because the site build copies this file
// to live/feedback-board.js, where js/feedback.js re-draws it from live GitHub data.
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const row = (i, tag, tone) => `<li><span class="fb-tag fb-tag-${tone}">${tag}</span><a href="${esc(i.url)}">${esc(i.title)}</a></li>`;

/** Being fixed first, then fixed this week; six at most. */
export function boardHtml(b) {
  const rows = [...(b?.fixing ?? []).map((i) => row(i, "Fixing", "on")), ...(b?.fixedWeek ?? []).map((i) => row(i, "Fixed", "ok"))].slice(0, 6);
  return rows.length ? `<ul class="fb-lately">${rows.join("")}</ul>` : `<p class="fb-empty">Nothing in the works this week.</p>`;
}
