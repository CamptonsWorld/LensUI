import { describe, expect, test } from "bun:test";
// @ts-expect-error plain .mjs tool without types
import { evaluate, parseCommits, parseNumstat, summary } from "../../tools/contrib/check.mjs";

const signed = (sha: string, extra = "") => ({ sha, author: "Ada", body: `Add a thing\n\n${extra}Signed-off-by: Ada <ada@example.com>\n` });

describe("contribution check", () => {
  test("parses numstat and commits", () => {
    expect(parseNumstat("3\t1\tsrc/a.ts\n-\t-\tlogo.png\n")).toEqual([
      { path: "src/a.ts", added: 3, deleted: 1, binary: false },
      { path: "logo.png", added: 0, deleted: 0, binary: true },
    ]);
    const c = parseCommits("abc\x00Ada\x00Fix\n\nSigned-off-by: Ada <a@b.c>\n\x1e\ndef\x00Bo\x00Two\x1e");
    expect(c.map((x: { sha: string }) => x.sha)).toEqual(["abc", "def"]);
  });

  test("a small signed change passes", () => {
    const r = evaluate({ files: parseNumstat("10\t2\tsrc/dock/a.ts\n"), commits: [signed("a1")], prBody: "AI: Claude Code", maintainer: false });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(summary(r)).toContain("Nothing to fix.");
  });

  test("unsigned commits fail, except for maintainers and merges", () => {
    const commits = [{ sha: "bad0000", author: "Bo", body: "Fix\n" }, { sha: "m", author: "Bo", body: "Merge branch 'main' into x\n" }];
    const files = parseNumstat("1\t0\tREADME.md\n");
    expect(evaluate({ files, commits }).errors).toHaveLength(1);
    expect(evaluate({ files, commits, maintainer: true }).errors).toHaveLength(0);
  });

  test("binaries and secrets fail", () => {
    const r = evaluate({
      files: parseNumstat("-\t-\ttools/x/helper.exe\n1\t0\tsrc/k.ts\n"),
      commits: [signed("a")],
      addedLines: [
        { path: "src/k.ts", text: `const k = "${["sk", "ant", "api03"].join("-")}-abcdefghijklmnopqrstuvwxyz";` },
        { path: "docs/x.md", text: ["C:", "Users", "ada", "Desktop"].join("\\") },
        { path: "docs/y.md", text: "%APPDATA% is C:\\Users\\<you>\\AppData" },
      ],
    });
    expect(r.errors).toHaveLength(3);
  });

  test("large changes, dependencies and features without a plan are flagged", () => {
    const r = evaluate({ files: parseNumstat("1600\t0\tsrc/x/a.ts\n2\t1\tpackage.json\n"), commits: [signed("a")] });
    expect(r.warnings.join(" ")).toContain("changed lines");
    expect(r.warnings.join(" ")).toContain("Dependencies changed");
    const script = evaluate({ files: parseNumstat("1\t0\tpackage.json\n"), commits: [signed("a")], addedLines: [{ path: "package.json", text: '    "x": "node tools/x.mjs"' }] });
    expect(script.warnings).toEqual([]);
    const dep = evaluate({ files: parseNumstat("1\t0\tpackage.json\n"), commits: [signed("a")], addedLines: [{ path: "package.json", text: '    "left-pad": "^1.3.0",' }] });
    expect(dep.warnings.join(" ")).toContain("Dependencies changed");
    expect(r.warnings.join(" ")).toContain("study plan");
    const planned = evaluate({ files: parseNumstat("400\t0\tsrc/x/a.ts\n80\t0\tdocs/plans/x.md\n"), commits: [signed("a")] });
    expect(planned.warnings).toEqual([]);
  });

  test("generated files don't count toward size", () => {
    const r = evaluate({ files: parseNumstat("5000\t4000\tsrc/types/generated.ts\n"), commits: [signed("a")] });
    expect(r.lines).toBe(0);
  });

  test("CI needs the AI line in the PR body", () => {
    const files = parseNumstat("1\t0\tREADME.md\n");
    expect(evaluate({ files, commits: [signed("a")], prBody: "AI:\n\nName: Ada" }).errors).toHaveLength(1);
    expect(evaluate({ files, commits: [signed("a")], prBody: "AI: none" }).errors).toHaveLength(0);
  });

  test("sensitive paths and named AI tools go to the reviewer", () => {
    const r = evaluate({ files: parseNumstat("1\t0\tsrc-tauri/src/lib.rs\n"), commits: [signed("a", "Assisted-by: Claude Code\n")] });
    expect(r.notes.join(" ")).toContain("src-tauri/src/lib.rs");
    expect(r.notes.join(" ")).toContain("Claude Code");
  });
});

describe("Build page", () => {
  test("the site's starter prompt is the guide's, word for word", async () => {
    // @ts-expect-error plain .mjs tool without types
    const { STARTER_PROMPT } = await import("../../tools/site/content/build.mjs");
    const guide = await Bun.file(new URL("../../docs/BUILD_WITH_AI.md", import.meta.url)).text();
    const block = guide.match(/```text\n([\s\S]*?)\n```/)?.[1];
    expect(block).toBe(STARTER_PROMPT);
  });

  test("lists contributors, or says no one yet", async () => {
    // @ts-expect-error plain .mjs tool without types
    const { buildPage } = await import("../../tools/site/content/build.mjs");
    expect(buildPage({ contributors: [] })).toContain("No one outside the core team yet");
    expect(buildPage({ contributors: [{ name: "Ada <b>", changes: 2, first: "2027-01-02" }] })).toContain("Ada &lt;b&gt;");
  });
});
