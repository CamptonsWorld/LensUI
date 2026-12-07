import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { SUBMIT_KINDS, cleanLink, requestReady, requestUrl, submissionReady, submissionUrl } from "../store/submit";

// The store's Submit section and how its submissions and requests reach the Feedback dashboard
// (docs/plans/store-refresh.md §5.3 and §5.4).
const lib = createRequire(import.meta.url)("../../tools/feedback/lib.cjs");
const { areas } = JSON.parse(readFileSync(new URL("../../.github/feedback/areas.json", import.meta.url), "utf8"));
const form = (f: string) => readFileSync(new URL(`../../.github/ISSUE_TEMPLATE/${f}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-07T13:00:00Z");
const iso = (hoursAgo: number) => new Date(NOW - hoursAgo * 3600e3).toISOString();
const issue = (o: Record<string, unknown>) => ({ number: 1, title: "t", body: "", state: "open", labels: [], comments: 0, reactions: { "+1": 0 }, created_at: iso(2), html_url: "https://github.com/CamptonsWorld/LensUI/issues/1", ...o });
const params = (url: string) => new URL(url).searchParams;

describe("submit links", () => {
  test("a submission opens the store form, prefilled, on Lens's own repo", () => {
    const url = submissionUrl({ kind: "plugin", name: "  Desk   Plants ", link: "github.com/you/desk-plants", line: "A plant on the Dock" });
    expect(url.startsWith("https://github.com/CamptonsWorld/LensUI/issues/new?")).toBe(true);
    const q = params(url);
    expect(q.get("template")).toBe("store-submission.yml");
    expect(q.get("title")).toBe("Plugin: Desk Plants");
    expect(q.get("kind")).toBe("Plugin");
    expect(q.get("link")).toBe("https://github.com/you/desk-plants");
    expect(q.get("what")).toBe("A plant on the Dock");
  });

  test("a request opens the request form and leaves out an empty optional field", () => {
    const q = params(requestUrl({ kind: "theme", what: "A Nord look for Lens Browser" }));
    expect(q.get("template")).toBe("store-request.yml");
    expect(q.get("title")).toBe("Wanted (theme): A Nord look for Lens Browser");
    expect(q.get("kind")).toBe("Theme");
    expect(q.has("like")).toBe(false);
  });

  test("only https links with a real host get through", () => {
    expect(cleanLink("http://example.com")).toBe("");
    expect(cleanLink("javascript:alert(1)")).toBe("");
    expect(cleanLink("file:///C:/x")).toBe("");
    expect(cleanLink("localhost")).toBe("");
    expect(cleanLink("example.com/x")).toBe("https://example.com/x");
    expect(submissionReady({ kind: "app", name: "X", link: "http://x.com", line: "y" })).toBe(false);
    expect(submissionReady({ kind: "app", name: "X", link: "x.com", line: "y" })).toBe(true);
    expect(requestReady({ kind: "app", what: "  " })).toBe(false);
  });

  test("the app's kinds are the forms' Kind options, word for word", () => {
    const labels = SUBMIT_KINDS.map((k) => k.label);
    for (const f of ["store-submission.yml", "store-request.yml"]) {
      const block = form(f).split("id: kind")[1].split("  - type:")[0];
      const opts = [...block.matchAll(/^\s+- (.+)$/gm)].map((m) => m[1].trim());
      expect(opts).toEqual(labels);
      // The field ids the app prefills exist on the form.
      for (const id of f === "store-submission.yml" ? ["name", "link", "what"] : ["what", "like"]) expect(form(f)).toContain(`id: ${id}\n`);
    }
    expect(lib.STORE_KINDS).toEqual(SUBMIT_KINDS.map((k) => k.id));
  });
});

describe("submissions and requests on the dashboard", () => {
  const sub = (o: Record<string, unknown>) => issue({ labels: [{ name: "submission" }], body: "### Kind\n\nPlugin\n\n### Name\n\nDesk Plants", ...o });

  test("triage sorts a store form into Lens Apps with its kind, once", () => {
    expect(lib.triageLabels(sub({}), areas)).toEqual(["area:apps", "store:plugin", "needs-triage"]);
    expect(lib.triageLabels(sub({ labels: [{ name: "submission" }, { name: "area:apps" }, { name: "store:plugin" }, { name: "approved" }] }), areas)).toEqual([]);
    expect(lib.triageLabels(sub({}), areas, { fresh: false })).toEqual(["area:apps", "store:plugin"]);
    expect(lib.kindOf(sub({}))).toBeNull(); // bug and idea counts don't change
  });

  test("the digest ranks requests by votes and lists submissions newest first", () => {
    const req = (n: number, votes: number, kind: string) => issue({ number: n, title: `Wanted ${n}`, labels: [{ name: "request" }, { name: `store:${kind}` }], reactions: { "+1": votes } });
    const d = lib.digest(
      [
        req(10, 1, "app"),
        req(11, 5, "theme"),
        req(12, 0, "theme"),
        sub({ number: 20, title: "Plugin: Old", created_at: iso(50) }),
        sub({ number: 21, title: "Plugin: New", created_at: iso(1) }),
        sub({ number: 22, title: "Plugin: Seen", labels: [{ name: "submission" }, { name: "approved" }] }),
        issue({ number: 30, labels: [{ name: "bug" }] }),
      ],
      NOW,
      areas,
    );
    expect(d.store.topRequests.map((i: { number: number }) => i.number)).toEqual([11, 10, 12]);
    expect(d.store.topRequests[0].kind).toBe("theme");
    expect(d.store.submissions[0].number).toBe(21);
    expect(d.store.waiting).toBe(2);
    expect(d.store.requestsByKind).toEqual([{ kind: "theme", n: 2 }, { kind: "app", n: 1 }]);
    expect(d.open.total).toBe(1); // only the bug
    const body = lib.renderDigest(d);
    expect(body).toContain("## Lens Apps: submissions and requests");
    expect(body).toContain("- #11 Wanted 11 (theme) · 5 👍");
    expect(lib.board(d).topRequests.length).toBe(3);
  });

  test("the new labels have colours and plain words", () => {
    const names = lib.allLabels(areas).map((l: { name: string }) => l.name);
    for (const n of ["submission", "request", "listed", "store:app", "store:game"]) expect(names).toContain(n);
  });
});
