// Writes docs/site/js/cloudfeel.js, the website's copy of src/presence/cloudFeel.ts (types
// stripped), so the site orb and the app orbs move the same way. Run: bun tools/site/cloudfeel.ts
// src/__tests__/lens-cloud.test.ts fails when the copy is stale.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const HEAD = "// GENERATED from src/presence/cloudFeel.ts by tools/site/cloudfeel.ts. Edit the .ts, then rerun it.\n";

export function siteCloudFeel(): string {
  const ts = readFileSync(join(root, "src/presence/cloudFeel.ts"), "utf8");
  return HEAD + new Bun.Transpiler({ loader: "ts", target: "browser" }).transformSync(ts);
}

if (import.meta.main) writeFileSync(join(root, "docs/site/js/cloudfeel.js"), siteCloudFeel());
