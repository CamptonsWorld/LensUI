// Read from my own tabs (docs/plans/social-feed-inbox.md, rung 4). The promise ORION chose is
// narrow: read what a tab already shows, and nothing else. These tests hold the reader's own
// text to that promise, and keep the three lists of sites (page script, Rust, Settings) the same.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHANNELS, readerChannels } from "../feeds/channels";

const root = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const script = read("src-tauri/src/browser/feed_reader.js");
// Rules are checked on the code, not on the comments that state them.
const code = script
  .split("\n")
  .filter((l) => !l.trim().startsWith("//"))
  .join("\n");
const rust = read("src-tauri/src/feeds/reader.rs");

describe("the tab reader only reads", () => {
  const banned: [string, RegExp][] = [
    ["asks the site for something", /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bimport\s*\(|new\s+Image\b/],
    ["acts on the page", /\.click\s*\(|\.focus\s*\(|\.blur\s*\(|\.submit\s*\(|dispatchEvent|scroll|\.select\s*\(|execCommand/],
    ["changes the page", /setAttribute|removeAttribute|innerHTML|outerHTML|insertAdjacent|appendChild|insertBefore|replaceChild|\.remove\s*\(|createElement|classList|\.style\b|document\.write/],
    ["touches what the site stored", /localStorage|sessionStorage|indexedDB|\bcookie\b|caches\b/],
    ["moves the tab", /location\s*\.\s*(assign|replace|reload)|location\s*(\.href)?\s*=[^=]|window\.open|history\./],
    ["stays behind in the page", /addEventListener|MutationObserver|IntersectionObserver|setTimeout|setInterval|requestAnimationFrame|window\.\w+\s*=[^=]|globalThis/],
    ["runs text as code", /\beval\s*\(|new\s+Function\b/],
  ];
  for (const [what, re] of banned) {
    test(`never ${what}`, () => {
      expect(code.match(re)?.[0] ?? null).toBeNull();
    });
  }

  test("is one expression that hands back text", () => {
    expect(code.trim().startsWith("(function (site, max) {")).toBe(true);
    expect(code.trim().endsWith("})")).toBe(true);
    expect(code).toContain("JSON.stringify");
  });
});

describe("one list of sites", () => {
  const ids = readerChannels().map((c) => c.id).sort();

  test("Settings, the Rust list and the page script name the same sites", () => {
    const rustIds = [...rust.matchAll(/Site \{ id: "([a-z]+)"/g)].map((m) => m[1]).sort();
    expect(rustIds).toEqual(ids);
    for (const id of ids) expect(code).toContain(`${id}: function ()`);
  });

  test("every reader site opens on a host the Rust side will accept", () => {
    for (const c of readerChannels()) {
      const host = new URL(c.url!).host;
      expect(rust).toContain(`"${host}"`);
    }
  });

  test("LinkedIn and TikTok have no reader", () => {
    for (const id of ["linkedin", "tiktok"]) expect(CHANNELS.find((c) => c.id === id)?.reader).toBeFalsy();
    expect(code).not.toContain("linkedin");
    expect(code).not.toContain("tiktok");
  });

  test("no messenger has a reader: private messages are never read from a page", () => {
    expect(readerChannels().every((c) => c.group === "feed")).toBe(true);
  });
});

describe("how it is switched on", () => {
  const card = read("src/components/FeedsCard.tsx");
  const commands = read("src-tauri/src/commands/feeds.rs");

  test("only Settings can switch a reader on, and it says Experimental and names the risk", () => {
    expect(card).toContain("readerSet(");
    expect(card).toContain("Experimental");
    expect(card).toMatch(/could limit or close an account/);
    // No setup page offers it (docs/SETUP_PATTERN.md: setups only hold what is safe to tick).
    for (const f of ["src/setup/feature/SocialFlow.tsx", "src/setup/feature/socialSetup.ts", "src/setup/catalogue.ts"]) {
      expect(read(f)).not.toMatch(/readerSet|feeds_reader_set|readers:/);
    }
  });

  test("a settings save cannot switch one on", () => {
    expect(commands).toContain("s.readers = lock()?.settings.readers.clone();");
  });

  test("off is the default", () => {
    expect(read("src-tauri/src/feeds/mod.rs")).toMatch(/readers: (Vec::new\(\)|vec!\[\])/);
  });
});
