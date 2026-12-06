// One stylesheet for the test page (tools/parity/build.mjs, tools/robust/build.mjs).
//
// esbuild writes main.css plus one CSS file per lazy surface, and today main.css already holds
// every rule of the other 87 files. The page used to link all 88 (6.9 MB), which cost about
// 480 ms of every surface's first paint (docs/plans/performance.md, wave 3). Linking main.css
// alone changed which rule wins in a few places (the later copies in the surface files decided
// some ties), so this writes the same cascade into one file instead: every top-level block in
// link order (main.css first, then the rest by name), keeping only the LAST copy of a block that
// appears more than once. An earlier identical copy can never win over its later twin, so the
// result paints exactly like linking all the files, at the size of the unique rules.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Splits CSS into top-level blocks (a rule, an at-rule with its body, or a `;` statement). */
export function topLevelBlocks(css) {
  const out = [];
  let depth = 0;
  let start = 0;
  let i = 0;
  let quote = null;
  while (i < css.length) {
    const c = css[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 1;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        out.push(css.slice(start, i + 1).trim());
        start = i + 1;
      }
    } else if (c === ";" && depth === 0) {
      out.push(css.slice(start, i + 1).trim());
      start = i + 1;
    }
    i++;
  }
  const rest = css.slice(start).trim();
  if (rest) out.push(rest);
  // Drop comment-only pieces (the /* file */ banners esbuild writes).
  return out.map((b) => b.replace(/^(\/\*[\s\S]*?\*\/\s*)+/, "").trim()).filter(Boolean);
}

/** The cascade of `files` in order as one list of blocks, each block's last copy only. */
export function mergeLastWins(texts) {
  const all = texts.flatMap(topLevelBlocks);
  // @charset and @import must stay first; keep them in their first place.
  const head = [...new Set(all.filter((b) => /^@(charset|import)\b/i.test(b)))];
  const body = all.filter((b) => !/^@(charset|import)\b/i.test(b));
  const last = new Map();
  body.forEach((b, i) => last.set(b, i));
  return [...head, ...body.filter((b, i) => last.get(b) === i)];
}

/** Writes `harness.css` in `out` and returns its name, for the page's one <link>. */
export function writeHarnessCss(out) {
  const files = readdirSync(out)
    .filter((f) => f.endsWith(".css") && f !== "harness.css")
    .sort((a, b) => (a === "main.css" ? -1 : b === "main.css" ? 1 : a.localeCompare(b)));
  const blocks = mergeLastWins(files.map((f) => readFileSync(join(out, f), "utf8")));
  writeFileSync(join(out, "harness.css"), blocks.join("\n") + "\n");
  return "harness.css";
}
