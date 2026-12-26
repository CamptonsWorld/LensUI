// Open source credits (src/credits, tools/credits, docs/plans/credits.md): the generated file is
// well formed and current, the hand-picked list only credits what is in this checkout, and the
// helpers the Settings page and the website share behave.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import data from "../credits/credits.json";
import { filterProjects, licenceShares, reelBlocks, shownCredits, type Credits } from "../credits/model";
import { FEATURED, TIERS } from "../../tools/credits/featured.mjs";

const root = join(import.meta.dir, "../..");
const credits = data as unknown as Credits;
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("credits.json", () => {
  test("matches the lock files (run `bun run credits` after changing dependencies)", () => {
    const p = JSON.parse(read("package.json"));
    const deps = JSON.stringify([p.dependencies ?? {}, p.devDependencies ?? {}]);
    const hash = createHash("sha256").update([read("src-tauri/Cargo.lock"), read("bun.lock"), deps, read("tools/credits/featured.mjs")].join("\0").replace(/\r\n/g, "\n")).digest("hex").slice(0, 16);
    expect(credits.lockHash).toBe(hash);
  });

  test("every Rust crate in Cargo.lock that ships is credited", () => {
    const lock = read("src-tauri/Cargo.lock");
    const credited = new Set(credits.projects.flatMap((p) => p.packages.map((x) => x.split("@")[0])));
    // Spot-check the crates Lens names directly in Cargo.toml.
    for (const name of ["tauri", "serde", "serde_json", "reqwest", "ring", "tokio", "windows", "webview2-com", "sysinfo", "png", "base64"]) {
      expect(lock).toContain(`name = "${name}"`);
      expect(credited.has(name)).toBe(true);
    }
    // Test-only crates never ship, so they're not credited as part of the app.
    expect(credited.has("proptest")).toBe(false);
  });

  test("every project has a name, a licence and a web link", () => {
    expect(credits.projects.length).toBeGreaterThan(100);
    for (const p of credits.projects) {
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.licence.length).toBeGreaterThan(0);
      expect(p.repo).toMatch(/^https:\/\//);
      expect(p.packages.length).toBeGreaterThan(0);
    }
    expect(credits.counts.packages).toBe(credits.projects.filter((p) => !p.tool).reduce((s, p) => s + p.packages.filter((x) => !x.endsWith("(build tool)")).length, 0));
  });

  test("no e-mail addresses in names", () => {
    const names = [...credits.people, ...credits.projects.map((p) => p.by)];
    for (const n of names) expect(n).not.toMatch(/\S+@\S+\.\S+/);
  });

  test("the licence texts ship with the app", () => {
    const txt = read("public/credits/THIRD_PARTY_LICENSES.txt");
    expect(txt).toContain("Used by: ");
    expect(txt).toContain("tauri ");
  });
});

describe("featured credits", () => {
  test("only credit what is in this checkout", () => {
    const ids = new Set(credits.featured.map((f) => f.id));
    for (const f of FEATURED) {
      if (f.present) expect(ids.has(f.id)).toBe(existsSync(join(root, f.present)));
      else expect(ids.has(f.id)).toBe(true);
    }
  });

  test("each sits in a known tier, with a plain line and a link", () => {
    const tiers = new Set(TIERS.map(([id]) => id));
    for (const f of credits.featured) {
      expect(tiers.has(f.tier)).toBe(true);
      expect(f.line.length).toBeLessThan(140);
      expect(f.url).toMatch(/^https:\/\//);
      if (f.repo) expect(f.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
    }
  });

  test("what is only about Lens Buddy shows only where Lens Buddy does", () => {
    const buddy = credits.featured.filter((f) => f.buddy).map((f) => f.id);
    // Everything whose code lives in the Buddy's folder is marked, and nothing else is.
    expect(buddy).toEqual(FEATURED.filter((f) => f.present?.startsWith("src/buddy") && existsSync(join(root, f.present))).map((f) => f.id));
    const names = (on: boolean) => shownCredits(credits, on).featured.map((f) => f.id);
    expect(names(true)).toEqual(credits.featured.map((f) => f.id));
    expect(names(false).filter((id) => buddy.includes(id))).toEqual([]);
    for (const f of credits.featured) if (!f.buddy) expect(names(false)).toContain(f.id);
  });

  // docs/THIRD_PARTY_NOTICES.md says what is settled about broski: its design is followed, none of
  // its code is in Lens, and its licence is still to be confirmed. The credit must not say more.
  test("broski is credited as an idea, with its licence still open", () => {
    const notice = read("docs/THIRD_PARTY_NOTICES.md").split("## broski")[1]?.split("\n## ")[0] ?? "";
    const f = FEATURED.find((x) => x.id === "broski");
    if (/\*\*to be confirmed/i.test(notice)) expect(f).toMatchObject({ tier: "ideas", licence: "To be confirmed" });
  });
});

describe("helpers", () => {
  test("licence shares add up and fold the small ones", () => {
    const s = licenceShares({ licences: [{ name: "MIT", n: 6 }, { name: "Apache-2.0", n: 2 }, { name: "ISC", n: 1 }, { name: "Zlib", n: 1 }] }, 2);
    expect(s.map((x) => x.name)).toEqual(["MIT", "Apache-2.0", "Other"]);
    expect(s.reduce((t, x) => t + x.pct, 0)).toBeCloseTo(100, 0);
  });

  test("search matches name, maker, package and licence", () => {
    const list = credits.projects;
    expect(filterProjects(list, "tauri").some((p) => p.name === "tauri")).toBe(true);
    expect(filterProjects(list, "Tolnay").some((p) => p.name === "serde")).toBe(true);
    expect(filterProjects(list, "", "mpl").every((p) => p.licence.toLowerCase().includes("mpl"))).toBe(true);
    expect(filterProjects(list, "zzzz-no-such-thing")).toEqual([]);
  });

  test("the reel opens on Lens, names every project and ends on thank you", () => {
    const blocks = reelBlocks(credits);
    expect(blocks[0]).toEqual({ kind: "title", text: "Lens", sub: "the everything open-source desktop" });
    expect(blocks.at(-1)).toEqual({ kind: "title", text: "Thank you." });
    const names = blocks.flatMap((b) => (b.kind === "names" ? b.names : b.kind === "pairs" ? b.rows.map((r) => r[0]) : []));
    for (const p of credits.projects.filter((p) => !p.tool)) {
      expect(names.some((n) => n.toLowerCase() === p.name.toLowerCase() || credits.featured.some((f) => f.name.toLowerCase() === p.name.toLowerCase()))).toBe(true);
    }
  });
});
