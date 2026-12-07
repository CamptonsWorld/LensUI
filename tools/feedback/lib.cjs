// The feedback hub's shared logic: which part of Lens a report is about, which labels the triage
// workflow adds, and the daily digest (the dashboard issue and the website's "What's being fixed" board).
//
// Pure functions only, so the same code runs in GitHub Actions (actions/github-script `require`), in the
// site build (tools/site/build.mjs) and in the tests (src/__tests__/feedbackHub.test.ts).
// Plan: docs/plans/feedback-hub.md. Areas: .github/feedback/areas.json.
"use strict";

/** Labels the hub uses, with colours and the words GitHub shows under them. */
const LABELS = {
  bug: { color: "d73a4a", description: "Something in Lens didn't work" },
  enhancement: { color: "a2eeef", description: "An idea that would make Lens better" },
  feedback: { color: "c5def5", description: "What someone loves, misses or found confusing" },
  "needs-triage": { color: "fbca04", description: "New: waiting for a first look" },
  "needs-info": { color: "f9d0c4", description: "Waiting on the person who reported it" },
  fixing: { color: "0e8a16", description: "A fix is being made" },
  "fix-round": { color: "5319e7", description: "Picked for the next bug-fix round" },
  dashboard: { color: "ededed", description: "The daily feedback dashboard" },
  "sev:high": { color: "b60205", description: "Crash, data loss, or the desktop can't be used" },
  "sev:medium": { color: "d93f0b", description: "A feature is broken" },
  "sev:low": { color: "fef2c0", description: "Cosmetic, or has an easy workaround" },
  "possible-duplicate": { color: "cfd3d7", description: "Looks like an existing report" },
  approved: { color: "2da44e", description: "Claude says yes: worth fixing or building" },
  declined: { color: "8c959f", description: "Claude says no, with its reason in the note" },
  planned: { color: "1d76db", description: "An idea Campton put on the plan" },
  submission: { color: "0ea5e9", description: "Something someone made, sent in for Lens Apps" },
  request: { color: "f59e0b", description: "Something someone wants in Lens Apps" },
  listed: { color: "22c55e", description: "A submission that's now in Lens Apps" },
};
/** What a store submission or request is (the forms' Kind dropdown), as `store:<id>` labels. */
const STORE_KINDS = ["app", "plugin", "theme", "wallpaper", "game"];
const STORE_COLOR = "d4c5f9";
const AREA_COLOR = "bfd4f2";
const KINDS = ["bug", "enhancement", "feedback"];
const DAY = 24 * 60 * 60 * 1000;

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const labelNames = (issue) => (issue.labels || []).map((l) => (typeof l === "string" ? l : l.name)).filter(Boolean);

/** The area an issue form answered ("### Area" then the choice), or null. */
function areaFromForm(body, areas) {
  const m = /^###\s+Area\s*\n+([^\n]+)/im.exec(body || "");
  if (!m) return null;
  const pick = m[1].trim().toLowerCase();
  if (pick === "_no response_") return null;
  const hit = areas.find((a) => a.label.toLowerCase() === pick || a.id === pick);
  return hit ? hit.id : null;
}

/** The area whose keywords appear most in the text (whole words), or null when none do. */
function areaFromText(text, areas) {
  const t = ` ${String(text || "").toLowerCase()} `;
  let best = null, bestScore = 0;
  for (const a of areas) {
    let score = 0;
    for (const k of a.keywords || []) {
      const n = (t.match(new RegExp(`(^|[^a-z0-9])${esc(k)}(?=[^a-z0-9]|$)`, "g")) || []).length;
      score += n * (k.includes(" ") ? 2 : 1); // "lens browser" says more than "tab"
    }
    if (score > bestScore) { best = a.id; bestScore = score; }
  }
  return best;
}

/** "submission" or "request" for a Lens Apps form issue, else null. Separate from kindOf, so the
 *  bug and idea counts stay what they were. */
function storeOf(issue) {
  const names = labelNames(issue);
  if (names.includes("submission")) return "submission";
  if (names.includes("request")) return "request";
  return null;
}

/** The Kind a store form answered ("### Kind" then App, Plugin...), as an id, or null. */
function storeKindFromForm(body) {
  const m = /^###\s+Kind\s*\n+([^\n]+)/im.exec(body || "");
  if (!m) return null;
  const pick = m[1].trim().toLowerCase();
  return STORE_KINDS.includes(pick) ? pick : null;
}

/** What kind of report an issue is, from its labels or its title prefix; null when it isn't one. */
function kindOf(issue) {
  const names = labelNames(issue);
  for (const k of KINDS) if (names.includes(k)) return k;
  if (names.includes("tester-report")) return "bug";
  return null;
}

/**
 * Labels the triage workflow adds to an issue it has just seen: one area label, and needs-triage while
 * nobody has looked yet. Never removes anything, never touches pull requests.
 * fresh = the issue was just opened, reopened or given its kind. An edit or a backfill only sorts the
 * area, so taking needs-triage off after a look stays off.
 */
function triageLabels(issue, areas, { fresh = true } = {}) {
  if (issue.pull_request) return [];
  const names = labelNames(issue);
  const add = [];
  const store = storeOf(issue);
  if (store) {
    // A store form is about Lens Apps by definition; its Kind becomes a store:<kind> label.
    if (!names.some((n) => n.startsWith("area:"))) add.push("area:apps");
    const sk = storeKindFromForm(issue.body);
    if (sk && !names.some((n) => n.startsWith("store:"))) add.push(`store:${sk}`);
    const seen = names.some((n) => ["needs-triage", "needs-info", "approved", "declined", "listed", "planned"].includes(n));
    if (fresh && !seen && issue.state !== "closed") add.push("needs-triage");
    return add;
  }
  if (!names.some((n) => n.startsWith("area:"))) {
    const area = areaFromForm(issue.body, areas) || areaFromText(`${issue.title}\n${issue.body || ""}`, areas);
    if (area && area !== "other") add.push(`area:${area}`);
  }
  const kind = kindOf(issue);
  const looked = names.some((n) => ["needs-triage", "needs-info", "fixing", "fix-round", "dashboard"].includes(n));
  if (fresh && kind && !looked && issue.state !== "closed") add.push("needs-triage");
  return add;
}

/** Every label the hub needs, ready for the create-label API. */
function allLabels(areas) {
  return [
    ...Object.entries(LABELS).map(([name, v]) => ({ name, ...v })),
    ...areas.filter((a) => a.id !== "other").map((a) => ({ name: `area:${a.id}`, color: AREA_COLOR, description: `About ${a.label}` })),
    ...STORE_KINDS.map((k) => ({ name: `store:${k}`, color: STORE_COLOR, description: `A Lens Apps ${k}` })),
  ];
}

const thumbs = (i) => (i.reactions && (i.reactions["+1"] || 0)) || 0;
const areaOf = (i) => (labelNames(i).find((n) => n.startsWith("area:")) || "").slice(5) || null;
const slim = (i, areas) => {
  const a = areaOf(i);
  const sk = (labelNames(i).find((n) => n.startsWith("store:")) || "").slice(6) || null;
  return { number: i.number, title: i.title, url: i.html_url, area: a ? (areas.find((x) => x.id === a) || {}).label || a : null, votes: thumbs(i), comments: i.comments || 0, ...(sk ? { kind: sk } : {}) };
};

/** How much an open bug wants fixing next: votes, severity (sev:high +8, sev:medium +3) and talk, then age (older waits longer). */
function fixScore(i, now) {
  const ageDays = Math.max(0, (now - Date.parse(i.created_at)) / DAY);
  const names = labelNames(i);
  const sev = names.includes("sev:high") ? 8 : names.includes("sev:medium") ? 3 : 0;
  return thumbs(i) * 3 + sev + Math.min(i.comments || 0, 10) + Math.min(ageDays, 30) / 10 + (names.includes("fix-round") ? 100 : 0);
}

/**
 * The daily digest from the repo's issues (open ones plus those closed lately).
 * @param {object[]} issues  GitHub issue objects (pull requests are skipped)
 * @param {number} now       ms since epoch
 */
function digest(issues, now, areas) {
  const reports = issues.filter((i) => !i.pull_request && kindOf(i) && !labelNames(i).includes("dashboard"));
  const open = reports.filter((i) => i.state === "open");
  const since = (i, field, days) => i[field] && now - Date.parse(i[field]) <= days * DAY;
  const fixed = (days) => reports.filter((i) => i.state === "closed" && i.state_reason !== "not_planned" && since(i, "closed_at", days));
  const newToday = reports.filter((i) => since(i, "created_at", 1));
  const count = (list) => Object.fromEntries(KINDS.map((k) => [k, list.filter((i) => kindOf(i) === k).length]));
  const openBugs = open.filter((i) => kindOf(i) === "bug");
  const byArea = {};
  for (const i of openBugs) { const a = areaOf(i) || "unsorted"; byArea[a] = (byArea[a] || 0) + 1; }
  const round = openBugs.filter((i) => !labelNames(i).includes("needs-info")).sort((a, b) => fixScore(b, now) - fixScore(a, now)).slice(0, 5);
  return {
    date: new Date(now).toISOString().slice(0, 10),
    newToday: { total: newToday.length, ...count(newToday) },
    open: { total: open.length, ...count(open) },
    waiting: open.filter((i) => labelNames(i).includes("needs-triage")).map((i) => slim(i, areas)),
    fixing: open.filter((i) => labelNames(i).includes("fixing")).map((i) => slim(i, areas)),
    fixedToday: fixed(1).map((i) => slim(i, areas)),
    fixedWeek: fixed(7).map((i) => slim(i, areas)),
    nextRound: round.map((i) => slim(i, areas)),
    topIdeas: open.filter((i) => kindOf(i) === "enhancement").sort((a, b) => thumbs(b) - thumbs(a) || (b.comments || 0) - (a.comments || 0)).slice(0, 5).map((i) => slim(i, areas)),
    bugsByArea: Object.entries(byArea).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ area: (areas.find((x) => x.id === id) || {}).label || "Not sorted yet", n })),
    store: storeDigest(issues, now, areas),
  };
}

/**
 * Lens Apps submissions and requests: what came in, what waits for a yes or no, and the most-wanted
 * requests by 👍 then comments. Its own block, so bug and idea numbers don't move.
 */
function storeDigest(issues, now, areas) {
  const all = issues.filter((i) => !i.pull_request && storeOf(i) && !labelNames(i).includes("dashboard"));
  const open = all.filter((i) => i.state === "open");
  const subs = open.filter((i) => storeOf(i) === "submission");
  const reqs = open.filter((i) => storeOf(i) === "request");
  const byVotes = (a, b) => thumbs(b) - thumbs(a) || (b.comments || 0) - (a.comments || 0) || Date.parse(a.created_at) - Date.parse(b.created_at);
  const newest = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at);
  const kinds = {};
  for (const i of reqs) { const k = (labelNames(i).find((n) => n.startsWith("store:")) || "").slice(6) || "unsorted"; kinds[k] = (kinds[k] || 0) + 1; }
  return {
    newToday: all.filter((i) => i.created_at && now - Date.parse(i.created_at) <= DAY).length,
    submissions: subs.sort(newest).map((i) => slim(i, areas)),
    waiting: subs.filter((i) => !labelNames(i).some((n) => ["approved", "declined", "listed"].includes(n))).length,
    listedWeek: all.filter((i) => labelNames(i).includes("listed") && i.closed_at && now - Date.parse(i.closed_at) <= 7 * DAY).map((i) => slim(i, areas)),
    topRequests: reqs.sort(byVotes).slice(0, 8).map((i) => slim(i, areas)),
    openRequests: reqs.length,
    requestsByKind: Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([kind, n]) => ({ kind, n })),
  };
}

const line = (i) => `- #${i.number} ${i.title.replace(/\s+/g, " ").trim()}${i.area ? ` (${i.area})` : ""}${i.votes ? ` · ${i.votes} 👍` : ""}`;
const list = (items, empty) => (items.length ? items.map(line).join("\n") : `_${empty}_`);

/** The dashboard issue's body: what came in, what's being fixed, and the suggested next fix round. */
function renderDigest(d) {
  return `<!-- lens-feedback-dashboard: written by .github/workflows/feedback-digest.yml every morning. Edits are replaced. -->
# Feedback dashboard · ${d.date}

**Came in yesterday:** ${d.newToday.total} (${d.newToday.bug} bugs, ${d.newToday.enhancement} ideas, ${d.newToday.feedback} feedback)
**Open now:** ${d.open.total} (${d.open.bug} bugs, ${d.open.enhancement} ideas, ${d.open.feedback} feedback) · **waiting for a first look:** ${d.waiting.length}
**Fixed:** ${d.fixedToday.length} yesterday, ${d.fixedWeek.length} this week

## Suggested next fix round
Open bugs ranked by 👍, severity, comments and how long they've waited. Add the \`fix-round\` label to lock one in.
${list(d.nextRound, "No open bugs.")}

## Being fixed
${list(d.fixing, "Nothing labelled fixing.")}

## Waiting for a first look
${list(d.waiting.slice(0, 15), "Nothing waiting.")}${d.waiting.length > 15 ? `\n- …and ${d.waiting.length - 15} more` : ""}

## Fixed this week
${list(d.fixedWeek.slice(0, 15), "Nothing closed this week.")}

## Most-wanted ideas
${list(d.topIdeas, "No open ideas yet.")}

## Open bugs by area
${d.bugsByArea.length ? d.bugsByArea.map((a) => `- ${a.area}: ${a.n}`).join("\n") : "_None._"}
${d.store ? renderStore(d.store) : ""}`;
}

const storeLine = (i) => `- #${i.number} ${i.title.replace(/\s+/g, " ").trim()}${i.kind ? ` (${i.kind})` : ""}${i.votes ? ` · ${i.votes} 👍` : ""}`;

/** The dashboard's Lens Apps block. */
function renderStore(s) {
  return `
## Lens Apps: submissions and requests
**Came in yesterday:** ${s.newToday} · **submissions waiting for a yes or no:** ${s.waiting} · **open requests:** ${s.openRequests}

### Submissions
Add \`listed\` and close once it's in the store.
${s.submissions.length ? s.submissions.slice(0, 10).map(storeLine).join("\n") : "_No open submissions._"}

### Most-wanted requests
Ranked by 👍, then comments, then age.
${s.topRequests.length ? s.topRequests.map(storeLine).join("\n") : "_No open requests yet._"}
${s.requestsByKind.length ? `\nRequests by kind: ${s.requestsByKind.map((k) => `${k.kind} ${k.n}`).join(", ")}\n` : ""}`;
}

/** The public board the website shows: titles, numbers and links only (everything here is already public on GitHub). */
function board(d) {
  return { date: d.date, open: d.open, fixing: d.fixing.slice(0, 6), nextRound: d.nextRound, fixedWeek: d.fixedWeek.slice(0, 8), topIdeas: d.topIdeas, waiting: d.waiting.length, topRequests: d.store ? d.store.topRequests.slice(0, 6) : [] };
}

module.exports = { LABELS, KINDS, STORE_KINDS, storeOf, storeKindFromForm, storeDigest, areaFromForm, areaFromText, kindOf, triageLabels, allLabels, fixScore, digest, renderDigest, board };
