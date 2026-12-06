
import { fileURLToPath as __f } from "node:url";
const __K = __f(new URL("../", import.meta.url));
const __REPO = __f(new URL("../../", import.meta.url));
const { LENS_APP_IDS, lensAppIconSvg } = await import(__REPO + "src/icons/lensApps.ts");
import { writeFileSync } from "node:fs";
const K = __K + "icons/svg/";
for (const id of [...LENS_APP_IDS, "browser"]) writeFileSync(K + `lens-${id}.svg`, lensAppIconSvg(id));
writeFileSync(__K + "tools/appids.json", JSON.stringify([...LENS_APP_IDS, "browser"]));
console.log(LENS_APP_IDS.length + 1);
