// Lens Live runs a program GitHub built (docs/plans/lens-live.md §4). These keep its three parts in step:
// what names a program, what makes GitHub build one, and what the PC accepts.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { INPUTS } from "../../tools/live/live-key.mjs";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const workflow = read(".github/workflows/live-build.yml");

function rustFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? rustFiles(p) : e.name.endsWith(".rs") ? [p] : [];
  });
}

describe("Lens Live", () => {
  test("GitHub builds a program for exactly the files that name one", () => {
    const paths = [...workflow.split("paths:")[1].split("permissions:")[0].matchAll(/- "([^"]+)"/g)].map((m) => m[1].replace("/**", ""));
    expect(paths.sort()).toEqual([...INPUTS].sort());
  });

  test("every file compiled into Lens names its program", () => {
    const missing: string[] = [];
    for (const file of rustFiles("src-tauri/src")) {
      // Files only the Rust tests read aren't in the program.
      if (/tests?\.rs$|[\\/]tests[\\/]/.test(file)) continue;
      const code = read(file).split(/\n#\[cfg\((?:all\()?test/)[0];
      for (const [, rel] of code.matchAll(/include_(?:str|bytes)!\("([^"]+)"\)/g)) {
        const target = normalize(join(file, "..", rel)).replace(/\\/g, "/");
        if (!INPUTS.some((i) => target === i || target.startsWith(`${i}/`))) missing.push(`${file}: ${target}`);
      }
    }
    expect(missing).toEqual([]);
  });

  test("the program and the interface have the same hidden features on", () => {
    const bat = read("tools/live/Lens-Live.bat");
    for (const flag of ["LENS_BUDDY", "LENS_PC_CONTROL"]) {
      expect(bat).toContain(`set "${flag}=1"`);
      expect(workflow).toContain(`${flag}: "1"`);
    }
  });

  test("a restart into a new program only ends the Lens that was running before it", () => {
    // On 23 December 2026 the follower ended the new Lens five seconds after it started, and Lens Live
    // went back to the old program.
    const pull = read("tools/live/live-pull.ps1");
    expect(pull.indexOf("$oldLens = @(")).toBeLessThan(pull.indexOf("'live-swap'"));
    expect(pull).toContain("$still.CreationDate -eq $p.CreationDate");
  });

  test("the PC only takes a program built from a push to this repository", () => {
    const get = read("tools/live/live-exe.ps1");
    expect(get).toContain("$r.event -eq 'push'");
    expect(get).toContain("head_repository_id -ne $a.workflow_run.repository_id");
    expect(workflow).not.toContain("pull_request:");
  });
});
