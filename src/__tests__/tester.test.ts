import { describe, expect, test } from "bun:test";
import {
  areaOf,
  groupCommits,
  issueBody,
  issueTitle,
  parseLatest,
  parseResults,
  plainTitle,
  progressOf,
  reportMarkdown,
  setStep,
  visibleSteps,
  type BuildInfo,
  type LatestStep,
} from "../tester/model";
import { version } from "../../package.json";
import list from "../../docs/tester/LATEST.json";
import issues from "../../docs/tester/known-issues.json";
import { before, knownIssues, testerNotes } from "../../tools/changelog/notes.mjs";
import { BUILD_INFO } from "../tester/buildInfo";

const steps: LatestStep[] = [
  { id: "a", area: "Dock", steps: "do a", expected: "ok", risk: "low" },
  { id: "b", area: "Themes", steps: "do b", expected: "ok", risk: "high" },
  { id: "c", area: "Windows", steps: "do c", expected: "ok", risk: "med" },
  { id: "d", area: "Dock", steps: "do d", expected: "ok", risk: "high" },
];

describe("changelog grouping", () => {
  test("infers areas from paths before words", () => {
    expect(areaOf({ subject: "tweak", files: ["src/surfaces/DockSurface.tsx", "src/dock/styles.ts"] })).toBe("Dock");
    expect(areaOf({ subject: "fix theme", files: ["src-tauri/src/win_dwm_engine.rs"] })).toBe("Windows");
    expect(areaOf({ subject: "Add Ollama detection", files: [] })).toBe("Lens Magic");
    expect(areaOf({ subject: "bump deps", files: ["Cargo.lock"] })).toBe("Under the hood");
    expect(areaOf({ subject: "x", files: ["src/playground/sand.ts"] })).toBe("Desktop");
  });

  test("plain titles drop prefixes and PR refs", () => {
    expect(plainTitle("feat(dock): add jelly launch animation (#8)")).toBe("Add jelly launch animation");
    expect(plainTitle("fix: stray clock")).toBe("Stray clock");
  });

  test("groups in fixed order, skips merges and duplicates", () => {
    const g = groupCommits([
      { sha: "1111111aaa", subject: "Merge branch 'main' into x", files: ["src/dock/a.ts"] },
      { sha: "2222222bbb", subject: "feat: slim dock (#8)", files: ["src/dock/styles.ts"] },
      { sha: "3333333ccc", subject: "Slim dock", files: ["src/dock/styles.ts"] },
      { sha: "4444444ddd", subject: "Tidy theme tab", files: ["src/themeux/ThemeTab.tsx"] },
      { sha: "5555555eee", subject: "CI cache", files: [".github/workflows/build.yml"] },
    ]);
    expect(g.map((x) => x.area)).toEqual(["Dock", "Themes", "Under the hood"]);
    expect(g[0].items).toEqual([{ title: "Slim dock", pr: 8, sha: "2222222" }]);
  });
});

describe("LATEST.json validation", () => {
  // Up to 0.7.6 every release carried an example from November, because nobody had written the list.
  test("the list is this version's, and so is the copy in Lens", () => {
    const { notes, problems } = parseLatest(testerNotes(version));
    expect(problems).toEqual([]);
    expect(notes!.build_ref).toBe(version);
    expect(notes!.changes.length).toBeGreaterThan(4);
    expect(notes!.test_steps.length).toBeGreaterThan(9);
    expect(notes!.test_steps.every((s) => s.expected)).toBe(true);
    // `node tools/changelog/gen.mjs --placeholder` writes it.
    expect((BUILD_INFO as BuildInfo).latest).toEqual(testerNotes(version));
  });

  test("nothing in it names what is hidden", () => {
    expect(JSON.stringify([list, issues])).not.toMatch(/buddy|\bpets?\b|arcade|forum|worlds|shell mode|watch me/i);
  });

  test("a known issue leaves with the version that fixes it", () => {
    expect(issues.every((k) => k.title && k.detail && k.detail.length < 260)).toBe(true);
    expect(before("0.7.6", "0.7.7")).toBe(true);
    expect(before("0.7.7", "0.7.7")).toBe(false);
    expect(before("0.7.10", "0.7.9")).toBe(false);
    expect(before("v0.8", "0.8.1")).toBe(true);
    expect(knownIssues(version).length).toBeGreaterThan(6);
  });

  test("drops bad entries individually and defaults risk", () => {
    const { notes, problems } = parseLatest({
      date: "2026-11-23",
      changes: [{ area: "Dock", title: "ok", detail: "d", pr: 3 }, { area: "Dock" }, { title: "neg pr", pr: -1 }],
      test_steps: [{ id: "x", steps: "go", risk: "extreme" }, { id: "x", steps: "dup" }, { id: "y" }],
      known_issues: ["one", 5, ""],
    });
    expect(notes!.changes.length).toBe(2);
    expect(notes!.changes[1].pr).toBeUndefined();
    expect(notes!.test_steps).toEqual([{ id: "x", area: "General", steps: "go", expected: "", risk: "med" }]);
    expect(notes!.known_issues).toEqual(["one"]);
    expect(problems.length).toBe(3);
  });

  test("garbage falls back to null instead of throwing", () => {
    for (const bad of [null, 42, "text", [], {}, { changes: "no" }]) {
      expect(parseLatest(bad).notes).toBeNull();
    }
  });
});

describe("checklist", () => {
  test("progress counts statuses and open high-risk steps", () => {
    let r = parseResults(null, "b1");
    r = setStep(r, "a", { status: "pass" });
    r = setStep(r, "b", { status: "fail", notes: "broke" });
    const p = progressOf(steps, r);
    expect(p).toMatchObject({ total: 4, done: 2, pass: 1, fail: 1, skip: 0, todo: 2, pct: 50, highRiskOpen: 1 });
  });

  test("visible steps sort by risk and filter", () => {
    let r = parseResults(null, "b1");
    r = setStep(r, "d", { status: "fail" });
    expect(visibleSteps(steps, r, "all").map((s) => s.id)).toEqual(["b", "d", "c", "a"]);
    expect(visibleSteps(steps, r, "open").map((s) => s.id)).toEqual(["b", "c", "a"]);
    expect(visibleSteps(steps, r, "failed").map((s) => s.id)).toEqual(["d"]);
    expect(visibleSteps(steps, r, "low").map((s) => s.id)).toEqual(["a"]);
  });

  test("results parsing is defensive", () => {
    const r = parseResults(JSON.stringify({ steps: { a: { status: "weird", notes: 5, screenshots: ["x.png", 3] } } }), "b");
    expect(r.steps.a).toEqual({ status: "todo", notes: "", screenshots: ["x.png"], updatedAt: undefined });
    expect(parseResults("{oops", "b").steps).toEqual({});
  });
});

describe("report text", () => {
  test("markdown includes results, notes and environment", () => {
    let r = parseResults(null, "b1");
    r = setStep(r, "b", { status: "fail", notes: "colours wrong" });
    const md = reportMarkdown(
      { version: "0.2.0", sha: "abcdef123456", builtAt: "2026-11-23" },
      parseLatest({ test_steps: steps, known_issues: ["k"] }).notes,
      r,
      { windows: "Windows 11 (build 26100.1)", cpu: "CPU", gpus: ["GPU"], ramGb: 16, displays: [{ width: 2560, height: 1440, scale: 1.25, primary: true }], lensVersion: "0.2.0" },
      "now"
    );
    expect(md).toContain("0 passed, 1 failed, 0 skipped, 3 not tested (25% done)");
    expect(md).toContain("2560×1440 @ 125% (primary)");
    expect(md).toContain("**Tester notes:** colours wrong");
    expect(md).toContain("## Known issues at build time");
  });

  test("issue title and body summarise failures", () => {
    const failed = [{ step: steps[1], result: { status: "fail" as const, notes: "n", screenshots: [] } }];
    expect(issueTitle(failed)).toBe("Tester report: Themes — b failed");
    expect(issueTitle([])).toBe("Tester report");
    expect(issueBody({ version: "1", sha: "abc" }, null, failed)).toContain("**b** (Themes)");
  });
});

describe("Cleaner scan time in the Tester Hub", () => {
  test("says the measured time against the 10 s target, or that it isn't measured", async () => {
    const { cleanerScanLabel, envLines } = await import("../tester/model");
    expect(cleanerScanLabel(null)).toContain("not measured yet");
    expect(cleanerScanLabel({ elapsedMs: 3_412, atMs: 1 })).toBe("3.4 s (target: under 10 s)");
    expect(cleanerScanLabel({ elapsedMs: 14_000, atMs: 1 })).toBe("14.0 s (target: under 10 s, missed)");
    const lines = envLines({ windows: "Windows 11", cpu: "x", gpus: [], ramGb: 16, displays: [], lensVersion: "0.3.0", cleanerScan: { elapsedMs: 3_412, atMs: 1 } });
    expect(lines.some((l) => l === "Cleaner scan: 3.4 s (target: under 10 s)")).toBe(true);
    expect(lines.some((l) => l.startsWith("Wake-ups"))).toBe(false);
  });

  test("the report lists background wake-ups when Lens gives them", async () => {
    const { envLines } = await import("../tester/model");
    const lines = envLines({
      windows: "Windows 11", cpu: "x", gpus: [], ramGb: 16, displays: [], lensVersion: "0.5.1",
      wakeUps: [{ thread: "watcher", count: 1200 }, { thread: "window-store", count: 340 }],
    });
    expect(lines).toContain("Wake-ups since Lens started: watcher 1200, window-store 340");
  });
});
