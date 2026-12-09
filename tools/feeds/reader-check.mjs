// Runs the tab reader (src-tauri/src/browser/feed_reader.js) in a real page engine against one
// sample page per site (tools/feeds/fixtures) and checks what it reads, and that reading left the
// page exactly as it was. The samples follow each site's layout as last seen; they are not the
// sites. Run: node tools/feeds/reader-check.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const js = readFileSync(join(here, "..", "..", "src-tauri", "src", "browser", "feed_reader.js"), "utf8");
const { chromium } = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");

const EXPECT = {
  x: { origin: "https://x.com/home", ids: ["1800000000000000001", "1800000000000000002"], first: { url: "https://x.com/quietfern/status/1800000000000000001", handle: "@quietfern", author: "Quiet Fern", text: "Sample: a calmer desktop in five small steps.", ts: Date.parse("2026-12-08T18:00:00Z"), image: "https://pbs.twimg.com/media/sample.jpg", repostedBy: "Mossy Plank" } },
  reddit: { origin: "https://www.reddit.com/", ids: ["t3_sample1", "t3_sample2"], first: { url: "https://www.reddit.com/r/woodworking/comments/sample1/first_dovetail/", author: "r/woodworking", handle: "u/mossy_plank", title: "Sample: first dovetail that closed", text: "Sample: took 14 tries.", image: "https://preview.redd.it/sample.jpg" } },
  threads: { origin: "https://www.threads.com/", ids: ["SAMPLEaaa111", "SAMPLEbbb222"], first: { url: "https://www.threads.com/@quietfern/post/SAMPLEaaa111", handle: "@quietfern", text: "Sample: one calm column for everything.", ts: Date.parse("2026-12-08T14:00:00Z") } },
  instagram: { origin: "https://www.instagram.com/", ids: ["SAMPLEpost1"], first: { url: "https://www.instagram.com/p/SAMPLEpost1/", handle: "@quietfern", text: "Sample: finished the walnut desk organiser this weekend.", image: "https://scontent.cdninstagram.com/desk.jpg" } },
  facebook: { origin: "https://www.facebook.com/", count: 2, first: { url: "https://www.facebook.com/quiet.fern/posts/pfbidSample1", author: "Quiet Fern", text: "Sample: garden is finally done." } },
};

const browser = await chromium.launch();
let failed = false;
for (const [site, want] of Object.entries(EXPECT)) {
  const errors = [];
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  // The sample is served as the site's own address, and nothing else is allowed out: a reader
  // that asked for anything would show up here.
  const asked = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url === want.origin) return route.fulfill({ contentType: "text/html", body: readFileSync(join(here, "fixtures", `${site}.html`), "utf8").replace(/<img /g, "<img loading=\"lazy\" width=\"0\" height=\"0\" ") });
    asked.push(url);
    return route.abort();
  });
  await page.goto(want.origin);
  const before = await page.evaluate(() => document.documentElement.outerHTML);
  const askedBefore = asked.length;
  const out = JSON.parse(await page.evaluate(`(${js})(${JSON.stringify(site)}, 40)`));
  const after = await page.evaluate(() => document.documentElement.outerHTML);
  if (before !== after) errors.push("reading changed the page");
  if (asked.length !== askedBefore) errors.push(`reading asked for ${asked.slice(askedBefore).join(", ")}`);
  if (out.v !== 1 || out.site !== site) errors.push("wrong envelope");
  if (want.ids && JSON.stringify(out.posts.map((p) => p.id)) !== JSON.stringify(want.ids)) errors.push(`ids ${out.posts.map((p) => p.id)} != ${want.ids}`);
  if (want.count && out.posts.length !== want.count) errors.push(`${out.posts.length} posts != ${want.count}`);
  for (const [k, v] of Object.entries(want.first)) if (out.posts[0]?.[k] !== v) errors.push(`first.${k}: ${JSON.stringify(out.posts[0]?.[k])} != ${JSON.stringify(v)}`);
  // Another site's reader finds nothing here, and an unknown site is an empty list, not an error.
  const other = JSON.parse(await page.evaluate(`(${js})("nope", 40)`));
  if (other.posts.length !== 0) errors.push("an unknown site read something");
  const capped = JSON.parse(await page.evaluate(`(${js})(${JSON.stringify(site)}, 1)`));
  if (capped.posts.length > 1) errors.push("the cap was ignored");
  console.log(`${site}: ${errors.length ? errors.join(" | ") : `ok (${out.posts.length} posts)`}`);
  if (errors.length) failed = true;
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
