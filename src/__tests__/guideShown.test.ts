// The website and the user docs are made from the Guide's index by scripts (tools/site). What the
// app's Guide leaves out because it isn't ready, they leave out too (tools/guide/hidden.mjs).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withoutHidden } from "../guide/hidden";
import type { GuideIndex } from "../guide/types";
import { LENS_PLACES } from "../search/lensPlacesData";
import { buildIndex } from "../settings/search";
import { shownOnly } from "../../tools/guide/hidden.mjs";

const ROOT = join(import.meta.dir, "../..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const raw = JSON.parse(read("src/guide/index.json")) as GuideIndex;
const ids = (i: GuideIndex) => i.entries.map((e) => e.id);
const flags = ["LENS_PETS", "LENS_ARCADE", "LENS_BUDDY", "LENS_PC_CONTROL", "LENS_COMMUNITY"];

describe("what isn't ready stays off the website", () => {
  test("the scripts and the app leave out the same entries and pages, whatever is switched on", () => {
    for (let n = 0; n < 2 ** flags.length; n++) {
      const on = flags.map((_, i) => !!(n & (1 << i)));
      const env = Object.fromEntries(flags.map((f, i) => [f, on[i] ? "1" : ""]));
      const app = withoutHidden(raw, ...(on as [boolean, boolean, boolean, boolean, boolean]));
      const site = shownOnly(raw, env);
      expect(ids(site), JSON.stringify(env)).toEqual(ids(app));
      expect(site.tabs).toEqual(app.tabs);
    }
    expect(ids(shownOnly(raw, {})).length).toBeLessThan(raw.entries.length - 60);
  });

  // Lens Forum and what waits for the same server (LENS_COMMUNITY=1), Shell mode's card, which only
  // Tester mode draws, and its doc: nobody can open them, so nothing sends anybody there.
  test("Help and search never lead to a place that isn't there", () => {
    const seen = withoutHidden(raw).entries;
    expect(raw.entries.some((e) => e.id === "feature.forum")).toBe(true);
    expect(seen.filter((e) => /\blens (forum|server|id)\b|chat with people|shell mode/i.test(e.title)).map((e) => e.title)).toEqual([]);
    expect(LENS_PLACES.filter((p) => /shell mode|forum/i.test(p.title)).map((p) => p.title)).toEqual([]);
    // Settings' own search reads the list of pages and sections, not the Guide.
    expect(buildIndex().filter((e) => /shell mode|forum/i.test([e.label, ...e.keywords].join(" "))).map((e) => e.breadcrumb)).toEqual([]);
  });

  test("both scripts read the index through it", () => {
    for (const file of ["tools/site/gen-user-docs.mjs", "tools/site/build.mjs"]) expect(read(file), file).toContain("shownOnly(JSON.parse(");
    const reference = read("docs/guide-for-users/settings-reference.md");
    expect(reference).toContain("## Display");
    expect(reference).not.toMatch(/^## Pets$/m);
    expect(reference).not.toMatch(/\bpets?\b/i);
  });
});
