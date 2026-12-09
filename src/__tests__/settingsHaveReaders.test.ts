// Button truth for settings: every field in Lens's config (src-tauri/src/config.rs) is read by
// something other than the Settings pages that write it. A switch nothing reads looks like it
// works and changes nothing. Found by the Dec 2026 audit: Settings › Gaming › "Pause overlays in
// full-screen games and video" (func.gamingPause) was such a switch.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");

function walk(dir: string, ext: RegExp, skip: RegExp): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (skip.test(p)) continue;
    if (e.isDirectory()) out.push(...walk(p, ext, skip));
    else if (ext.test(e.name)) out.push(p);
  }
  return out;
}

/** Fields kept on purpose with no reader, and why. */
const NO_READER_OK: Record<string, string> = {
  "PinnedFolder.view_mode": "kept so older configs round-trip; no view picker yet",
  "LensConfig.config_version": "read by serde migrations, not by field access",
  "LensConfig.active_session_id": "shown in Settings › Sessions as the active session",
  "TopBarConfig.orb_opens_home": "retired; the catalogue says it is ignored",
  "FuncConfig.gaming_pause": "retired Dec 2026: Lens always steps aside in full screen; Settings › Gaming says so instead of a switch",
};

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

describe("every setting has a reader", () => {
  test("no config field is only ever written", () => {
    const cfg = readFileSync(join(root, "src-tauri/src/config.rs"), "utf8");
    const fields: [string, string][] = [];
    for (const m of cfg.matchAll(/pub struct (\w+) \{([\s\S]*?)\n\}/g)) for (const f of m[2].matchAll(/^\s+pub (\w+):/gm)) fields.push([m[1], f[1]]);
    expect(fields.length).toBeGreaterThan(150);
    const rs = walk(join(root, "src-tauri/src"), /\.rs$/, /[\\/]tests[\\/]|config\.rs$/).map((f) => readFileSync(f, "utf8")).join("\n");
    // The Settings pages write fields; a page that only shows its own switch is not a reader.
    const ts = walk(join(root, "src"), /\.tsx?$/, /__tests__|generated\.ts$|[\\/](settings|components|themeux)[\\/]/).map((f) => readFileSync(f, "utf8")).join("\n");
    const unread = fields
      .filter(([st, f]) => !NO_READER_OK[`${st}.${f}`])
      .filter(([, f]) => !new RegExp(`\\.${f}\\b`).test(rs) && !new RegExp(`\\.${camel(f)}\\b`).test(ts))
      .map(([st, f]) => `${st}.${f}`);
    expect(unread).toEqual([]);
  });
});
