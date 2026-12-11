// Draws the two SmartScreen steps (pages.mjs smartscreenSteps, the same drawing as download.html#install)
// to docs/media/install-smartscreen.png, the picture the GitHub release notes show
// (.github/release-notes-install.md). Run after changing the drawing: node tools/site/install-shot.mjs
// Needs Playwright (same as tools/site/check.mjs).
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { smartscreenSteps } from "./pages.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const css = readFileSync(join(root, "docs/site/css/site.css"), "utf8");
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1040, height: 480 }, deviceScaleFactor: 2 });
await p.setContent(`<!DOCTYPE html><html data-scheme="light"><head><style>${css}</style><style>body{background:#fff;margin:0}#shot{display:inline-block;padding:20px 24px 28px;background:#fff;border-radius:16px}.ss-steps{margin:0;width:952px}</style></head><body><div id="shot">${smartscreenSteps()}</div></body></html>`);
await p.locator("#shot").screenshot({ path: join(root, "docs/media/install-smartscreen.png"), omitBackground: false });
await b.close();
console.log("docs/media/install-smartscreen.png");
