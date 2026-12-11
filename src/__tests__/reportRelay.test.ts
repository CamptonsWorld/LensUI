import { describe, expect, test } from "bun:test";
// @ts-expect-error plain JS module
import relay, { check, issue, MAX_BODY } from "../../tools/report-relay/worker.mjs";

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
});
