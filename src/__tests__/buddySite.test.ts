// The website's Lens Buddy page runs the Lens Buddy studio itself: the same component the Lens Buddy
// app (and Lens) show, with the website's talk. Nothing on the page is a look-alike written by hand.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SITE_BRAIN_LINE, siteTalkPorts } from "../../tools/buddy/site/ports";
// @ts-expect-error: a plain .mjs module with no types
import { scopeCss } from "../../tools/buddy/site/scope.mjs";

const root = join(import.meta.dir, "..", "..");
const file = (rel: string) => readFileSync(join(root, rel), "utf8");
const STUDIO_IMPORT = /import \{ BuddyStudio \} from "(?:\.\.\/)+src\/buddy\/studio\/BuddyStudio";/;

describe("the site's Buddy page is the app's studio", () => {
  test("the site and the Lens Buddy app mount the same studio component", () => {
    const site = file("tools/buddy/site/studio.tsx");
    const app = file("tools/parity/buddy/entry.tsx");
    expect(site).toMatch(STUDIO_IMPORT);
    expect(app).toMatch(STUDIO_IMPORT);
    expect(site).toContain("<BuddyStudio ports={ports}");
    expect(app).toContain("<BuddyStudio ports={ports}");
  });

  test("the page loads that studio, built from those sources, after the first figure", () => {
    const page = file("tools/site/content/buddy.mjs");
    expect(page).toContain('id="buddy-studio"');
    expect(page).toContain('data-studio="js/buddystudio.js"');
    expect(page).toContain('data-studio-css="css/buddystudio.css"');
    const script = file("docs/site/js/buddy.js");
    expect(script).toContain("lens-buddy:first-figure");
    expect(script).toContain("LensBuddyStudio.mount(host)");
    const built = file("docs/site/js/buddystudio.js");
    // The studio's own words are in what the site serves: the steps, the strip and the keys.
    for (const words of ["Surprise me", "Start over", "Just the Buddy", "Play the reel", "Match my Lens colours", "Fold the panel away"]) expect(built).toContain(words);
  });

  test("the site's built studio is what today's sources give, and the site build makes it", () => {
    const run = spawnSync("node", [join(root, "tools/buddy/site/build.mjs"), "--check"], { encoding: "utf8" });
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(file("tools/site/build.mjs")).toContain('"tools/buddy/site/build.mjs"');
  }, 60_000);

  test("the talk on the site is sample lines, says so, and sends nothing anywhere", () => {
    const ports = siteTalkPorts();
    expect(ports.brains).toEqual(["lens"]);
    expect(ports.brainLine?.("lens")).toBe(SITE_BRAIN_LINE);
    expect(SITE_BRAIN_LINE).toContain("Sample answers");
    expect(ports.listen).toBeNull();
    expect(ports.plan).toBeNull();
    // The one address it may reach is Voicebox on the visitor's own computer.
    expect(file("tools/buddy/site/ports.ts")).not.toContain("https://");
    expect(file("tools/buddy/site/tauri.ts")).toContain("Lens isn't running here.");
  });

  test("the studio's styles stay in the studio's box, and the site's stay out", () => {
    const css = scopeCss(":root{--a:1}:root[data-scheme=light]{--a:2}html,body{margin:0}.bst h2,button{color:red}@media (max-width:900px){.bst{display:block}}@keyframes k{from{opacity:0}to{opacity:1}}");
    expect(css).toContain(".bd-app{--a:1}");
    expect(css).toContain(":root[data-scheme=light] .bd-app{--a:2}");
    expect(css).toContain(".bd-app,.bd-app{margin:0}");
    expect(css).toContain(".bd-app .bst h2,.bd-app button{color:red}");
    expect(css).toContain(".bd-app .bst{display:block}");
    expect(css).toContain("from{opacity:0}");
    const built = file("docs/site/css/buddystudio.css");
    expect(built.startsWith(".bd-app{")).toBe(true);
  });
});
