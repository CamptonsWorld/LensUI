// B-18 "Failures on things you asked for say so", checked across the windows people press most:
// every call to Lens that stands alone as a statement (a press handler's `invoke(...)`) has a
// `.catch(...)`, so a failed launch or open shows "Couldn't …" instead of nothing (and isn't an
// unhandled rejection). Found by the Dec 2026 audit: Search, the palette, the Top Bar and Quick
// Settings dropped launch and open failures silently.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const src = join(import.meta.dir, "..");
const DIRS = ["surfaces", "search", "dock", "topbar", "quicksettings", "command"];

function files(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(join(src, dir), { withFileTypes: true })) {
    const rel = join(dir, e.name);
    if (e.isDirectory()) out.push(...files(rel));
    else if (/\.tsx?$/.test(e.name)) out.push(rel);
  }
  return out;
}

/** `invoke(…)` statements not followed by `.catch` / `.then` (awaited or returned calls are fine). */
export function floatingInvokes(text: string): number[] {
  const bad: number[] = [];
  const re = /^[ \t]*(?:void\s+)?invoke(?:<[^>]*>)?\(/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    // Walk to the call's closing parenthesis (strings and template literals hold no parens we count).
    let depth = 1;
    let i = m.index + m[0].length;
    let quote = "";
    for (; i < text.length && depth > 0; i++) {
      const c = text[i];
      if (quote) {
        if (c === "\\") i++;
        else if (c === quote) quote = "";
      } else if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
    }
    if (!/^\s*\.(catch|then)\(/.test(text.slice(i, i + 200))) bad.push(text.slice(0, m.index).split("\n").length);
  }
  return bad;
}

describe("press failures show (B-18)", () => {
  test("the scanner catches a bare invoke and allows a caught one", () => {
    expect(floatingInvokes(`  onClick={() => {\n    invoke("launch_app_cmd", { path });\n  }}`)).toEqual([2]);
    expect(floatingInvokes(`    invoke("launch_app_cmd", { path }).catch(oops("open it"));`)).toEqual([]);
    expect(floatingInvokes(`    invoke("x", {\n      a: 1,\n    })\n      .catch(quiet);`)).toEqual([]);
  });
  test("no window drops a failed call on the floor", () => {
    const found: string[] = [];
    for (const d of DIRS) for (const f of files(d)) for (const n of floatingInvokes(readFileSync(join(src, f), "utf8"))) found.push(`${f}:${n}`);
    expect(found).toEqual([]);
  });
});
