import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";

// The built app loads the Music window's own sheets before the shared music.css and ui.css
// (Vite puts shared chunks last). A rule here that only wins by coming later loses in the real
// window, which is how the player bar got squashed on ORION's PC while the rig looked right.
// Every rule therefore starts with :root and wins on weight, not on order.
const SHEETS = ["musicAlign.css", "playlists.css", "looks.css"];

describe("Lens Music sheets win on weight, not load order", () => {
  for (const name of SHEETS) {
    test(name, () => {
      const root = postcss.parse(readFileSync(join(import.meta.dir, "../music", name), "utf8"));
      const loose: string[] = [];
      root.walkRules((r) => {
        if (r.parent?.type === "atrule" && /keyframes$/i.test((r.parent as postcss.AtRule).name)) return;
        for (const s of r.selectors) if (!s.startsWith(":root")) loose.push(s);
      });
      expect(loose).toEqual([]);
    });
  }
});
