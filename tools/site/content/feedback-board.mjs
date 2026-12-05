// The feedback page's board columns. Standalone (no imports) because the site build copies this file
// to live/feedback-board.js, where js/feedback.js re-draws the board from live GitHub data.
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const item = (i) => `<li><a href="${esc(i.url)}"><span class="fb-num">#${i.number}</span>${esc(i.title)}</a>${i.area || i.votes ? `<span class="fb-meta">${i.area ? esc(i.area) : ""}${i.area && i.votes ? " · " : ""}${i.votes ? `${i.votes} 👍` : ""}</span>` : ""}</li>`;
const col = (id, title, items, empty) => `<div class="fb-col" data-col="${id}"><h3>${title}</h3><ul>${items?.length ? items.map(item).join("") : `<li class="fb-empty">${empty}</li>`}</ul></div>`;

/** The board's columns, also re-drawn in the browser by js/feedback.js (same markup). */
export function boardHtml(b) {
  return `${col("fixing", "Being fixed", b?.fixing, "Nothing in the works right now.")}
${col("nextRound", "Next fix round", b?.nextRound, "No open bugs.")}
${col("fixedWeek", "Fixed this week", b?.fixedWeek, "Nothing closed this week yet.")}
${col("topIdeas", "Most-wanted ideas", b?.topIdeas, "No open ideas yet.")}`;
}

