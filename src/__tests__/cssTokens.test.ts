// Colours must use Lens's own tokens (--lens-fg, --lens-fg-secondary, --lens-fg-muted, --lens-danger…).
// A made-up name like --lens-text-primary is never defined, so its dark-theme fallback (#fafafa)
// was used in every theme: white text on light surfaces (the shield count in Lens Browser,
// split-view labels, the Lens Mobile page).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = join(import.meta.dir, "..");
const PHANTOM = /var\(--lens-(text-primary|text-secondary|text-\d|negative|accent-fg|bg)[,)]/g;

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "__tests__" && name !== "node_modules") yield* files(p);
    } else if (/\.(css|tsx?)$/.test(name)) yield p;
  }
}

describe("colour tokens", () => {
  test("no colour uses a --lens-* name Lens never defines", () => {
    const bad: string[] = [];
    for (const f of files(SRC)) {
      for (const m of readFileSync(f, "utf8").matchAll(PHANTOM)) bad.push(`${f.slice(SRC.length + 1).split("\\").join("/")}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
