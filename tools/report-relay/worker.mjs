// Lens report relay (docs/REPORTING.md, docs/plans/no-login-reports.md). A Cloudflare Worker that
// takes the report a person sends from Lens › Help & Feedback and files it as an issue in a PRIVATE
// repository (INBOX_REPO) that only Campton can read. The person needs no account. The relay keeps
// no copy and logs no report text: it checks the shape and size, then hands it to GitHub.
//
// Secrets and settings (wrangler.toml / `wrangler secret put`):
//   GITHUB_TOKEN  fine-grained token, access to INBOX_REPO only, Issues: read and write
//   INBOX_REPO    "CamptonsWorld/LensUI-reports"
//   LIMIT         optional rate-limit binding (5 reports a minute from one address)
//   SITE_ORIGINS  comma-separated web pages allowed to send (the website's Feedback page)
//   FORUM_KEY     secret the Lens server sends (x-relay-key) to copy a forum topic marked "This is a bug"
//
// Two senders: Lens itself (no Origin header) and the website's Feedback page (an Origin listed in
// SITE_ORIGINS, answered with CORS). A page anywhere else is refused, and a filled-in spam trap
// (`website`, a field people never see) gets a polite answer and is never filed.

export const MAX_BODY = 64 * 1024;
export const LABELS = new Set(["bug", "enhancement", "feedback"]);

export const SOURCES = new Set(["lens", "site", "forum"]);

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });

/** Pure: CORS headers for an allowed website, `null` for a page that may not send, `{}` for Lens. */
export function cors(origin, allowed = "") {
  if (!origin) return {};
  const list = allowed.split(",").map((o) => o.trim()).filter(Boolean);
  if (!list.includes(origin)) return null;
  return { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400", vary: "origin" };
}

/** Pure: checks what Lens sent. Returns the cleaned report or an error for the person. */
export function check(input) {
  if (!input || typeof input !== "object") return { error: "That didn't look like a report." };
  const { label, title, text, contact = "", version = "", source = "lens", topic = "", member = "" } = input;
  if (!LABELS.has(label) || !SOURCES.has(source)) return { error: "That didn't look like a report." };
  if (typeof title !== "string" || typeof text !== "string" || typeof contact !== "string" || typeof version !== "string") return { error: "That didn't look like a report." };
  if (typeof topic !== "string" || typeof member !== "string") return { error: "That didn't look like a report." };
  if (source === "forum" && (!/^https:\/\/[^\s]+$/.test(topic) || !/^[A-Za-z0-9-]{1,40}$/.test(member))) return { error: "That didn't look like a report." };
  if (text.trim().length < 4 || title.trim().length === 0) return { error: "Write a few words about what happened first." };
  const c = contact.trim();
  if (c && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return { error: "That reply address doesn't look right." };
  return { label, title: title.trim().slice(0, 120), text, contact: c.slice(0, 254), version: version.slice(0, 40), source, ...(source === "forum" ? { topic: topic.slice(0, 300), member } : {}) };
}

/** Pure: the issue the inbox gets. @-mentions are broken up so a report can't ping anyone. */
export function issue(r) {
  const quiet = (s) => s.replace(/@(?=[A-Za-z0-9-])/g, "@​");
  const head = [
    r.contact ? `**Reply to:** ${r.contact}` : "**Reply to:** _no address left_",
    r.version ? `**Lens:** ${r.version}` : null,
    r.source === "forum" ? `**Sent from:** Lens Forum › This is a bug, [the topic](${r.topic}) by Lens ID ${r.member}` : r.source === "site" ? "**Sent from:** lensdesktop.com › Feedback (no sign-in)" : "**Sent from:** Lens › Help & Feedback (no sign-in)",
  ].filter(Boolean);
  return { title: quiet(r.title), body: `${head.join("  \n")}\n\n---\n\n${quiet(r.text)}`, labels: [r.label, `from-${r.source}`, "needs-triage"] };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/report") return json(404, { error: "Not found." });
    const allow = cors(request.headers.get("origin"), env.SITE_ORIGINS);
    if (!allow) return json(403, { error: "Reports come from Lens or lensdesktop.com." });
    const reply = (status, body) => json(status, body, allow);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: allow });
    if (request.method !== "POST") return reply(405, { error: "Use POST." });
    if (env.LIMIT) {
      const { success } = await env.LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "?" });
      if (!success) return reply(429, { error: "That's a lot of reports in a row. Try again in a minute." });
    }
    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(413, { error: "The report is too long to send." });
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return reply(400, { error: "That didn't look like a report." });
    }
    // The spam trap: people never see this field, form-filling bots do. Answer as if it went.
    if (input && typeof input === "object" && typeof input.website === "string" && input.website.trim()) return reply(201, { id: "LR-0" });
    const r = check(input);
    if (r.error) return reply(400, { error: r.error });
    // Only the Lens server, holding FORUM_KEY, may copy forum topics in.
    if (r.source === "forum" && !(env.FORUM_KEY && request.headers.get("x-relay-key") === env.FORUM_KEY)) return reply(403, { error: "Forum copies come from the Lens server." });
    // The website may only send what its form sends.
    if (allow["access-control-allow-origin"] && r.source !== "site") return reply(400, { error: "That didn't look like a report." });
    const gh = await fetch(`https://api.github.com/repos/${env.INBOX_REPO}/issues`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        accept: "application/vnd.github+json",
        "content-type": "application/json",
        "user-agent": "lens-report-relay",
      },
      body: JSON.stringify(issue(r)),
    });
    if (!gh.ok) return reply(502, { error: "The report service couldn't file it just now." });
    const made = await gh.json();
    return reply(201, { id: `LR-${made.number}` });
  },
};
