
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath as __f } from "node:url";
const __K = __f(new URL("../", import.meta.url));
const __REPO = __f(new URL("../../", import.meta.url));
const pw = (await import(process.env.PLAYWRIGHT || "playwright")).default;
const K = __K + "icons/";
const b = await pw.chromium.launch(); const p = await b.newPage();
for (const f of readdirSync(K + "svg")) for (const s of [64, 256]) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block" width="${s}" height="${s}" src="data:image/svg+xml,${encodeURIComponent(readFileSync(K + "svg/" + f, "utf8"))}"></body></html>`);
  await p.screenshot({ path: `${K}png/${f.replace(".svg", "")}-${s}.png`, omitBackground: true });
}
await b.close();
