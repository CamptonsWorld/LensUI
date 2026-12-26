// "Settings › Appearance › Wallpaper": every direction a person can read, in Lens itself, in its Help
// and in the lessons, starts at a page Settings really has. Pages get renamed, and the words that
// send people to them used to stay behind.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PANES } from "../browser/settings/panes";
import indexJson from "../guide/index.json";
import type { GuideIndex } from "../guide/types";
import { ALL_PAGES } from "../settings/registry";

const root = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const walk = (dir: string, ext: RegExp): string[] =>
  readdirSync(join(root, dir)).flatMap((f) => {
    const p = `${dir}/${f}`;
    return statSync(join(root, p)).isDirectory() ? (f === "__tests__" || f === "types" ? [] : walk(p, ext)) : ext.test(f) ? [p] : [];
  });

const pages = ALL_PAGES.map((p) => p.label);
/** Lens Browser has Settings of its own. Its words and its docs mean either. */
const panes = PANES.map((p) => p.label);
/** Somebody else's Settings: Windows', another app's. */
const THEIRS = /(?:Windows|Server|Desktop ›|GitHub:|Bluesky \()\s?$/;
/** What pages used to be called. */
const OLD = /Theme & Look|Windows & Quick|AI & Command|About & Testing|Stats & Tasks/g;

/** The directions in a text that start at no page there is, and the old names in it. */
function lost(text: string, where: string): string[] {
  const out = [...text.matchAll(OLD)].map((m) => `${where}: ${m[0]}`);
  for (const m of text.matchAll(/Settings › ([A-Z][^›\n]*)/g)) {
    const before = text.slice(Math.max(0, m.index - 24), m.index);
    const said = m[1].replace(/\*/g, "");
    const known = /browser/i.test(where) || /Browser(?:'s)?(?: own)?(?: ›)? $/.test(before) ? [...pages, ...panes] : pages;
    if (!THEIRS.test(before) && !known.some((k) => said.startsWith(k) && !/^\w/.test(said.slice(k.length)))) out.push(`${where}: Settings › ${said.slice(0, 48)}`);
  }
  return out;
}

/** What is written in a source file for people: its words in quotes and between tags, never its comments. */
function words(p: string): string {
  let text = read(p).replace(/^\s*(\/\/|\*|\/\*).*$/gm, "").replace(/\{?\/\*[\s\S]*?\*\/\}?/g, "").replace(/\s\/\/ .*$/gm, "");
  if (p.endsWith(".rs")) text = text.split("#[cfg(test)]\nmod ")[0];
  // Where other browsers keep passwords (browser/setupFlow.ts): in their own Settings.
  return text.replace(/\{ app: "[^}]*\}/g, "");
}

describe("a direction names a page that is there", () => {
  test("what Lens says", () => {
    const files = [...walk("src", /\.tsx?$/), ...walk("src-tauri/src", /\.rs$/)].filter((p) => !/guide\/indexData|lensPlacesData|tester\/buildInfo|missioncontrol|whatsNew/.test(p));
    expect(files.length).toBeGreaterThan(500);
    expect(files.flatMap((p) => lost(words(p), p))).toEqual([]);
  });

  test("the lessons and the Help inside Lens", () => {
    const index = indexJson as unknown as GuideIndex;
    const told = [
      ...index.entries.map((e) => [`${e.source ?? e.id} (${e.title})`, `${e.title}\n${e.text}`]),
      ...index.lessons.flatMap((l) => l.steps.map((s) => [`lesson ${l.id} (${s.title})`, `${s.text}\n${s.success ?? ""}`])),
    ];
    expect(told.flatMap(([where, text]) => lost(text, where))).toEqual([]);
  });

  test("the front pages", () => {
    const docs = ["README.md", "SECURITY.md", "PRIVACY.md", "LENS_FOR_AGENTS.md", "AGENTS.md", "docs/brain/IDENTITY.md"];
    expect(docs.flatMap((p) => lost(read(p), p))).toEqual([]);
  });

  test("a page that isn't there is found", () => {
    expect(lost("It's in Settings › Theme & Look › Wallpaper.", "a page")).toEqual(["a page: Theme & Look", "a page: Settings › Theme & Look "]);
    expect(lost("Turn it on in Settings › Feeds.", "a page")).toEqual(["a page: Settings › Feeds."]);
    expect(lost("Settings › **Desktop** › Folder themes. Windows Settings › Apps. Lens Browser › Settings › Downloads.", "a page")).toEqual([]);
    expect(lost("Lens Settings › Lens Magic › Transcription", "src/browser/x.ts")).toEqual([]);
  });
});
