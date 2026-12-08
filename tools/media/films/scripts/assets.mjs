// Copies the real Lens recordings and stills this film uses from docs/media into public/media
// (git-ignored), so the film always shows what the README and site show today.
// Re-run after tools/media/record.mjs or tools/media/showcase.mjs redraws them.
import { cpSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const media = join(here, "../../../../docs/media");
const out = join(here, "../public/media");

export const FILES = [
  "dock-tour.mp4",
  "dock-styles.mp4",
  "dock-magnify.mp4",
  "ai-dock.mp4",
  "browser-tour.mp4",
  "showcase/desk-default.webp",
  "showcase/settings-dock.webp",
  "showcase/settings-appearance.webp",
  "showcase/browser-newtab-glow.webp",
  "showcase/browser-layout-sidebar.webp",
  "showcase/browser-split.webp",
  "showcase/browser-palette.webp",
  "showcase/browser-customise.webp",
  "shot-backdrop-lab.webp",
  "apps/artcraft.webp",
  "apps/wordcraft.webp",
  "apps/deckcraft.webp",
  "apps/gridcraft.webp",
  "apps/concat.webp",
  "apps/affine.webp",
  "apps/ollama.webp",
  "looks/look-dune-dusk.webp",
];

let missing = 0;
for (const f of FILES) {
  const src = join(media, f);
  if (!existsSync(src)) {
    console.warn(`missing: docs/media/${f}`);
    missing++;
    continue;
  }
  mkdirSync(dirname(join(out, f)), { recursive: true });
  cpSync(src, join(out, f));
}
console.log(`assets: ${FILES.length - missing} copied to public/media${missing ? `, ${missing} missing` : ""}`);

// The site's hero logo, built the same way tools/site/lib/logo.mjs builds it: the still parts
// (bezel, glare, vignette, stars) as an overlay, and the nebula texture the WebGL layer moves.
const brand = join(here, "../../../../docs/brand");
const master = readFileSync(join(brand, "lens-logo.svg"), "utf8");
const overlay = master
  .replace(/<rect width="512" height="512" fill="#050507"\/>/, "")
  .replace(/<g filter="url\(#f\)">[\s\S]*?<\/g>/, "")
  .replace(/<filter id="f"[\s\S]*?<\/filter>/, "");
mkdirSync(join(out, "brand"), { recursive: true });
writeFileSync(join(out, "brand/lens-logo-overlay.svg"), overlay);
cpSync(join(brand, "nebula.webp"), join(out, "brand/nebula.webp"));
cpSync(join(brand, "lens-logo.svg"), join(out, "brand/lens-logo.svg"));
