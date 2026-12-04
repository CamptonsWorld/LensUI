// No Lens window saves its whole copy of the settings.
//
// Every window keeps its own copy. A whole-copy save (`save_config_cmd`) from a window with an
// older copy quietly puts back what another window just changed. Windows send patches
// (`save_config_patch_cmd`); the backend merges them into the current settings. The whole-copy
// command stays for the control layer and the real-app tests only.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "__tests__" && name !== "node_modules") sources(path, out);
    } else if (/\.(ts|tsx)$/.test(name) && !path.endsWith(join("types", "generated.ts"))) {
      out.push(path);
    }
  }
  return out;
}

describe("settings saves", () => {
  test("no window invokes the whole-copy save", () => {
    const root = join(import.meta.dir, "..");
    const offenders = sources(root).filter((f) => /["'`]save_config_cmd["'`]/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual([]);
  });
});
