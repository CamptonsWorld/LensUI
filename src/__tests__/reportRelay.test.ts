import { describe, expect, test } from "bun:test";
// @ts-expect-error plain JS module
import relay, { check, cors, issue, MAX_BODY } from "../../tools/report-relay/worker.mjs";

const good = { label: "bug", title: "Dock froze", text: "### What happened\n\nDock froze @CamptonsWorld", contact: " sam@example.com ", version: "0.7.0" };
const post = (body: string) => new Request("https://report.lensdesktop.com/v1/report", { method: "POST", body });

describe("report relay", () => {
  test("accepts a report and refuses anything else", () => {
    expect(check(good)).toMatchObject({ label: "bug", contact: "sam@example.com" });
    expect(check({ ...good, label: "spam" }).error).toBeTruthy();
    expect(check({ ...good, text: "  " }).error).toBeTruthy();
    expect(check({ ...good, contact: "nope" }).error).toBeTruthy();
    expect(check({ ...good, contact: undefined }).contact).toBe("");
    expect(check(null).error).toBeTruthy();
  });

  test("the issue has the reply address on top, labels, and can't ping anyone", () => {
    const i = issue(check(good));
    expect(i.body.startsWith("**Reply to:** sam@example.com")).toBe(true);
    expect(i.body).not.toContain("@CamptonsWorld");
    expect(i.labels).toEqual(["bug", "from-lens", "needs-triage"]);
  });

  test("files it in the inbox repo and answers with a reference", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ number: 7 }), { status: 201 });
    }) as typeof fetch;
    try {
      const env = { INBOX_REPO: "CamptonsWorld/LensUI-reports", GITHUB_TOKEN: "t" };
      const res = await relay.fetch(post(JSON.stringify(good)), env);
      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({ id: "LR-7" });
      expect(calls[0].url).toBe("https://api.github.com/repos/CamptonsWorld/LensUI-reports/issues");
      expect((await relay.fetch(post("x".repeat(MAX_BODY + 1)), env)).status).toBe(413);
      expect((await relay.fetch(post("{"), env)).status).toBe(400);
      const limited = await relay.fetch(post(JSON.stringify(good)), { ...env, LIMIT: { limit: async () => ({ success: false }) } });
      expect(limited.status).toBe(429);
      expect(calls.length).toBe(1);
    } finally {
      globalThis.fetch = real;
    }
  });

  test("the website may send, other pages may not, and the spam trap files nothing", async () => {
    const SITE = "https://lensdesktop.com";
    expect(cors(null, SITE)).toEqual({});
    expect(cors(SITE, `${SITE},https://www.lensdesktop.com`)?.["access-control-allow-origin"]).toBe(SITE);
    expect(cors("https://evil.example", SITE)).toBeNull();
    expect(issue(check({ ...good, source: "site" })).labels).toEqual(["bug", "from-site", "needs-triage"]);
    expect(issue(check({ ...good, source: "site" })).body).toContain("lensdesktop.com › Feedback");
    expect(check({ ...good, source: "mail" }).error).toBeTruthy();

    const calls: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ number: 9 }), { status: 201 });
    }) as typeof fetch;
    const from = (origin: string, body: unknown, method = "POST") =>
      new Request("https://relay.example/v1/report", { method, headers: { origin }, body: method === "POST" ? JSON.stringify(body) : undefined });
    try {
      const env = { INBOX_REPO: "o/r", GITHUB_TOKEN: "t", SITE_ORIGINS: SITE };
      const pre = await relay.fetch(from(SITE, null, "OPTIONS"), env);
      expect(pre.status).toBe(204);
      expect(pre.headers.get("access-control-allow-origin")).toBe(SITE);
      expect((await relay.fetch(from("https://evil.example", { ...good, source: "site" }), env)).status).toBe(403);
      expect((await relay.fetch(from(SITE, { ...good, source: "lens" }), env)).status).toBe(400);
      const trap = await relay.fetch(from(SITE, { ...good, source: "site", website: "http://spam" }), env);
      expect(trap.status).toBe(201);
      expect(calls.length).toBe(0);
      const ok = await relay.fetch(from(SITE, { ...good, source: "site", website: "" }), env);
      expect(ok.status).toBe(201);
      expect(ok.headers.get("access-control-allow-origin")).toBe(SITE);
      expect(await ok.json()).toEqual({ id: "LR-9" });
      expect(calls.length).toBe(1);
    } finally {
      globalThis.fetch = real;
    }
  });

  test("forum copies need the Lens server's key and carry the topic link", async () => {
    const f = { ...good, contact: "", source: "forum", topic: "https://community.lensdesktop.com/t/42", member: "LX-7Q2K" };
    const i = issue(check(f));
    expect(i.labels).toEqual(["bug", "from-forum", "needs-triage"]);
    expect(i.body).toContain("[the topic](https://community.lensdesktop.com/t/42) by Lens ID LX-7Q2K");
    expect(check({ ...f, topic: "javascript:alert(1)" }).error).toBeTruthy();
    expect(check({ ...f, member: "a b" }).error).toBeTruthy();
    const real = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ number: 3 }), { status: 201 })) as typeof fetch;
    const req = (key?: string) => new Request("https://relay.example/v1/report", { method: "POST", headers: key ? { "x-relay-key": key } : {}, body: JSON.stringify(f) });
    try {
      const env = { INBOX_REPO: "o/r", GITHUB_TOKEN: "t", FORUM_KEY: "k" };
      expect((await relay.fetch(req(), env)).status).toBe(403);
      expect((await relay.fetch(req("nope"), env)).status).toBe(403);
      expect((await relay.fetch(req("k"), env)).status).toBe(201);
      expect((await relay.fetch(req("k"), { INBOX_REPO: "o/r", GITHUB_TOKEN: "t" })).status).toBe(403);
    } finally {
      globalThis.fetch = real;
    }
  });
});
