import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { actionFor, buttonText, queue, reasonFrom } from "../missioncontrol/model/verdict";

// The feedback hub (docs/plans/feedback-hub.md): areas, triage labels and the daily digest.
const lib = createRequire(import.meta.url)("../../tools/feedback/lib.cjs");
const { areas } = JSON.parse(readFileSync(new URL("../../.github/feedback/areas.json", import.meta.url), "utf8"));
const form = (f: string) => readFileSync(new URL(`../../.github/ISSUE_TEMPLATE/${f}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-05T13:00:00Z");
const iso = (hoursAgo: number) => new Date(NOW - hoursAgo * 3600e3).toISOString();
const issue = (o: Record<string, unknown>) => ({ number: 1, title: "t", body: "", state: "open", labels: [], comments: 0, reactions: { "+1": 0 }, created_at: iso(2), html_url: "https://github.com/CamptonsWorld/LensUI/issues/1", ...o });

describe("feedback hub", () => {
  test("every issue form offers exactly the areas in areas.json", () => {
    const labels = areas.map((a: { label: string }) => a.label);
    for (const f of ["bug_report.yml", "idea.yml", "feedback.yml"]) {
      const block = form(f).split("id: area")[1].split("  - type:")[0];
      const opts = [...block.matchAll(/^\s+- (.+)$/gm)].map((m) => m[1].trim());
      expect(opts).toEqual(labels);
    }
    expect(new Set(areas.map((a: { id: string }) => a.id)).size).toBe(areas.length);
  });

  test("the form's Area answer wins over the words", () => {
    const body = "### Area\n\nLens Browser\n\n### What happened?\n\nThe dock covers the dock";
    expect(lib.areaFromForm(body, areas)).toBe("browser");
    expect(lib.triageLabels(issue({ body, labels: [{ name: "bug" }] }), areas)).toEqual(["area:browser", "needs-triage"]);
  });

  test("without a form answer the area comes from whole words", () => {
    expect(lib.areaFromText("Lens Browser tabs freeze", areas)).toBe("browser");
    expect(lib.areaFromText("the docker thing", areas)).toBeNull();
    expect(lib.areaFromForm("### Area\n\n_No response_", areas)).toBeNull();
  });

  test("triage never re-adds needs-triage after an edit, and skips pull requests and labelled issues", () => {
    const looked = issue({ title: "Dock jumps", labels: [{ name: "bug" }] });
    expect(lib.triageLabels(looked, areas, { fresh: false })).toEqual(["area:dock"]);
    expect(lib.triageLabels(issue({ pull_request: {}, labels: [{ name: "bug" }] }), areas)).toEqual([]);
    expect(lib.triageLabels(issue({ title: "Dock", labels: [{ name: "bug" }, { name: "area:snip" }, { name: "fixing" }] }), areas)).toEqual([]);
    expect(lib.triageLabels(issue({ title: "Dock" }), areas)).toEqual(["area:dock"]); // not a report: no needs-triage
  });

  test("the digest counts, ranks a fix round and keeps the board public-only", () => {
    const issues = [
      issue({ number: 1, labels: [{ name: "bug" }, { name: "area:dock" }], reactions: { "+1": 5 }, created_at: iso(200) }),
      issue({ number: 2, labels: [{ name: "bug" }, { name: "needs-triage" }], created_at: iso(3) }),
      issue({ number: 3, labels: [{ name: "bug" }, { name: "needs-info" }], reactions: { "+1": 50 } }),
      issue({ number: 4, labels: [{ name: "enhancement" }], reactions: { "+1": 2 } }),
      issue({ number: 5, labels: [{ name: "bug" }], state: "closed", state_reason: "completed", closed_at: iso(5) }),
      issue({ number: 6, labels: [{ name: "bug" }], state: "closed", state_reason: "not_planned", closed_at: iso(5) }),
      issue({ number: 7, labels: [{ name: "dashboard" }, { name: "bug" }] }),
      issue({ number: 8, pull_request: {}, labels: [{ name: "bug" }] }),
    ];
    const d = lib.digest(issues, NOW, areas);
    expect(d.open).toEqual({ total: 4, bug: 3, enhancement: 1, feedback: 0 });
    expect(d.nextRound.map((i: { number: number }) => i.number)).toEqual([1, 2]); // needs-info waits
    expect(d.fixedToday.map((i: { number: number }) => i.number)).toEqual([5]);
    expect(d.waiting.length).toBe(1);
    expect(d.nextRound[0].area).toBe("Dock");
    const md = lib.renderDigest(d);
    expect(md).toContain("# Feedback dashboard · 2026-12-05");
    expect(md).toContain("- #1 t (Dock) · 5 👍");
    expect(Object.keys(lib.board(d)).sort()).toEqual(["date", "fixedWeek", "fixing", "nextRound", "open", "topIdeas", "topRequests", "waiting"]);
  });

  test("severity moves a bug up the fix round", () => {
    const base = { labels: [{ name: "bug" }], created_at: iso(5) };
    expect(lib.fixScore(issue({ ...base, labels: [{ name: "bug" }, { name: "sev:high" }] }), NOW)).toBeGreaterThan(lib.fixScore(issue({ ...base, reactions: { "+1": 2 } }), NOW));
  });

  test("Claude sorting never puts the report's own words in its prompt and can only add hub labels", () => {
    const wf = readFileSync(new URL("../../.github/workflows/feedback-claude.yml", import.meta.url), "utf8");
    expect(wf).not.toMatch(/github\.event\.issue\.(title|body)/);
    expect(wf).toContain('--allowedTools "Bash(./scripts/feedback/gh.sh:*),Bash(./scripts/feedback/triage.sh:*)');
    const sh = readFileSync(new URL("../../scripts/feedback/triage.sh", import.meta.url), "utf8");
    for (const l of ["sev:(high|medium|low)", "possible-duplicate", "area:"]) expect(sh).toContain(l);
    expect(sh).not.toMatch(/issue (close|delete|lock|transfer)/);
    const names = lib.allLabels(areas).map((l: { name: string }) => l.name);
    for (const l of ["sev:high", "sev:medium", "sev:low", "possible-duplicate", "needs-info", "approved", "declined", "planned"]) expect(names).toContain(l);
    // The verdict: a label plus a hidden reason line that Mission Control reads.
    expect(sh).toMatch(/approved \|\| "\$v" == declined/);
    expect(sh).toContain("lens-verdict: %s: %s");
    expect(wf).toContain("triage.sh comment <approved|declined>");
  });

  test("Mission Control's Feedback queue puts Claude's no first and buttons do what they say", () => {
    const iss = (number: number, labels: string[], state = "open") => ({ number, title: `#${number}`, state, labels: labels.map((name) => ({ name })), body: "### What happened?\n\nIt broke.\n\n<sub>Sent from the Lens website.</sub>" });
    const q = queue([iss(1, ["bug", "approved", "sev:high"]), iss(2, ["enhancement", "declined"]), iss(3, ["bug"]), iss(4, ["bug", "approved", "fix-round"]), iss(5, ["dashboard", "bug"]), iss(6, ["bug", "declined"], "closed")]);
    expect(q.needsYou.map((x) => x.number)).toEqual([2, 1]);
    expect(q.waiting.map((x) => x.number)).toEqual([3]);
    expect(q.done.map((x) => x.number)).toEqual([6, 4]);
    expect(q.needsYou[1].body).toBe("It broke.");

    const bug = q.needsYou[1], idea = q.needsYou[0];
    expect(actionFor(bug, "agree")).toEqual({ kind: "label", issue: 1, labels: ["fix-round"] });
    expect(actionFor(idea, "overrule")).toEqual({ kind: "label", issue: 2, labels: ["planned"] });
    const no = actionFor(idea, "agree");
    expect(no).toMatchObject({ kind: "close", issue: 2, notPlanned: true });
    expect((no as { note: string }).note).toBe("Thanks for sending this. It doesn't fit Lens right now, but it's read and kept.");
    expect(buttonText(bug)).toEqual({ agree: "Fix it", overrule: "Decline" });
    expect(buttonText(idea)).toEqual({ agree: "Decline", overrule: "Add to plan" });

    const r = reasonFrom([{ body: "hi" }, { body: "Thanks for this. Sorted as Dock bug.\n\n<!-- lens-triage-note -->\n<!-- lens-verdict: declined: same as #198 -->\n" }]);
    expect(r).toEqual({ verdict: "declined", reason: "same as #198", note: "Thanks for this. Sorted as Dock bug." });
    expect(reasonFrom([{ body: "a person's comment" }])).toBeNull();
  });

  test("every hub label has a colour and plain words", () => {
    for (const l of lib.allLabels(areas)) {
      expect(l.color).toMatch(/^[0-9a-f]{6}$/);
      expect(l.description.length).toBeGreaterThan(5);
      expect(l.description.length).toBeLessThanOrEqual(100);
    }
  });
});
