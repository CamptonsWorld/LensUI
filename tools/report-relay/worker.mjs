// Lens report relay (docs/REPORTING.md, docs/plans/no-login-reports.md). A Cloudflare Worker that
// takes the report a person sends from Lens › Help & Feedback and files it as an issue in a PRIVATE
// repository (INBOX_REPO) that only Campton can read. The person needs no account. The relay keeps
// no copy and logs no report text: it checks the shape and size, then hands it to GitHub.
//
// Secrets and settings (wrangler.toml / `wrangler secret put`):
//   GITHUB_TOKEN  fine-grained token, access to INBOX_REPO only, Issues: read and write
//   INBOX_REPO    "CamptonsWorld/LensUI-reports"
//   LIMIT         optional rate-limit binding (5 reports a minute from one address)

export const MAX_BODY = 64 * 1024;
export const LABELS = new Set(["bug", "enhancement", "feedback"]);

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Pure: checks what Lens sent. Returns the cleaned report or an error for the person. */
export function check(input) {
  if (!input || typeof input !== "object") return { error: "That didn't look like a report." };
  const { label, title, text, contact = "", version = "" } = input;
  if (!LABELS.has(label)) return { error: "That didn't look like a report." };
  if (typeof title !== "string" || typeof text !== "string" || typeof contact !== "string" || typeof version !== "string") return { error: "That didn't look like a report." };
  if (text.trim().length < 4 || title.trim().length === 0) return { error: "Write a few words about what happened first." };
  const c = contact.trim();
  if (c && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return { error: "That reply address doesn't look right." };
  return { label, title: title.trim().slice(0, 120), text, contact: c.slice(0, 254), version: version.slice(0, 40) };
}

/** Pure: the issue the inbox gets. @-mentions are broken up so a report can't ping anyone. */
export function issue(r) {
  const quiet = (s) => s.replace(/@(?=[A-Za-z0-9-])/g, "@​");
  const head = [
    r.contact ? `**Reply to:** ${r.contact}` : "**Reply to:** _no address left_",
    r.version ? `**Lens:** ${r.version}` : null,
    "**Sent from:** Lens › Help & Feedback (no sign-in)",
  ].filter(Boolean);
  return { title: quiet(r.title), body: `${head.join("  \n")}\n\n---\n\n${quiet(r.text)}`, labels: [r.label, "from-lens", "needs-triage"] };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/report") return json(404, { error: "Not found." });
    if (request.method !== "POST") return json(405, { error: "Use POST." });
    if (env.LIMIT) {
      const { success } = await env.LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "?" });
      if (!success) return json(429, { error: "That's a lot of reports in a row. Try again in a minute." });
    }
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json(413, { error: "The report is too long to send." });
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return json(400, { error: "That didn't look like a report." });
    }
    const r = check(input);
    if (r.error) return json(400, { error: r.error });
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
    if (!gh.ok) return json(502, { error: "The report service couldn't file it just now." });
    const made = await gh.json();
    return json(201, { id: `LR-${made.number}` });
  },
};
