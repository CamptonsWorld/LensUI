// The website's own upkeep rules (docs/site/js, tools/site): no JS that nothing calls, busy
// animated blocks stand still off screen, and saved preferences from an older site can't stop
// the page's script.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const JS = join(ROOT, "docs/site/js");
const files = readdirSync(JS).filter((f) => f.endsWith(".js"));
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const uses = (text: string, name: string) => text.match(new RegExp(`(?<![\\w$])${name.replace(/\$/g, "\\$")}(?![\\w$])`, "g"))?.length ?? 0;

describe("the site has no dead JS", () => {
  const all = Object.fromEntries(files.map((f) => [f, read(`docs/site/js/${f}`)]));
  const builders = ["tools/site/pages.mjs", "tools/site/build.mjs", "tools/site/check.mjs", ...readdirSync(join(ROOT, "tools/site/lib")).map((f) => `tools/site/lib/${f}`)].map(read).join("\n");

  test("every export is used somewhere: in its own file, another page script or the site builder", () => {
    const dead: string[] = [];
    for (const [f, text] of Object.entries(all)) {
      if (/^\/\/ GENERATED/.test(text)) continue; // a copy of app code (js/cloudfeel.js); its source decides
      for (const m of text.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)) {
        const name = m[1];
        const elsewhere = Object.entries(all).some(([g, t]) => g !== f && uses(t, name) > 0) || uses(builders, name) > 0;
        if (uses(text, name) <= 1 && !elsewhere) dead.push(`${f}: ${name}`);
      }
    }
    expect(dead).toEqual([]);
  });

  test("every page script is loaded by a page or another script", () => {
    const orphans = files.filter((f) => !builders.includes(f) && !Object.entries(all).some(([g, t]) => g !== f && t.includes(f)));
    expect(orphans).toEqual([]);
  });
});

describe("the site stands still off screen", () => {
  const pages = read("tools/site/pages.mjs");
  const css = read("docs/site/css/site.css");
  const site = read("docs/site/js/site.js");

  test("the rule exists: blocks marked data-offscreen-still drop their animations off screen", () => {
    expect(site).toContain('classList.toggle("is-offscreen", !e.isIntersecting)');
    expect(css).toMatch(/\[data-offscreen-still\]\.is-offscreen \*[^{]*\{ animation: none !important; \}/);
  });

  test("every exhibit that carries a Lens cloud (seven blurred, endless animations) is marked", () => {
    // An exhibit's opening tag, then everything up to the next exhibit or section.
    const exhibits = [...pages.matchAll(/<div class="[^"]*"(?: id="[^"]*")? data-exhibit="(\w+)"([^>]*)>([\s\S]*?)(?=<div class="[^"]*"(?: id="[^"]*")? data-exhibit=|<\/section>)/g)];
    expect(exhibits.length).toBeGreaterThanOrEqual(3);
    const unmarked = exhibits.filter(([, , attrs, body]) => body.includes('class="lens-cloud"') && !attrs.includes("data-offscreen-still")).map(([, name]) => name);
    expect(unmarked).toEqual([]);
  });
});

describe("saved site preferences can't break the page", () => {
  const site = read("docs/site/js/site.js");
  const apply = site.slice(site.indexOf("function apply()"), site.indexOf("function set(patch)"));

  test("a saved pack with no colours, or with keys the page doesn't know, is read safely", () => {
    // Object.entries(undefined) threw here and took the whole header script with it.
    expect(apply).not.toMatch(/Object\.entries\(prefs\.pack\.vars\)/);
    expect(apply).toContain("for (const k of PACK_KEYS) if (typeof vars[k] === \"string\")");
    expect(apply).toMatch(/prefs\.pack\.scheme === "light" \|\| prefs\.pack\.scheme === "dark"/);
  });
});
