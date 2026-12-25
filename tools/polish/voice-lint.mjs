#!/usr/bin/env node
// Voice lint: fails when words people read (app strings, the site, the README, the user guide)
// use the phrases docs/VOICE_AND_STYLE.md bans. It is a tripwire for the worst generic-AI and
// marketing copy, not a full review: the lens-voice agent (.claude/agents/lens-voice.md) does that.
//
//   node tools/polish/voice-lint.mjs          scan everything
//   node tools/polish/voice-lint.mjs a.tsx    scan only these files
//
// To add a phrase, add it to BANNED with the reason, and to the table in VOICE_AND_STYLE.md §4.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

/** [pattern, why, better] */
export const BANNED = [
  [/\b(beside|next to) (the|every|your) page\b/i, "the generic 'AI beside the page' frame", "say what Lens does on the page"],
  [/\basks? before it (acts|does)\b/i, "safety as a slogan", "state the one thing that waits for the person, where it happens"],
  [/\bstops? for your ok\b/i, "safety as a slogan", "'waits for you' on the step that decides it"],
  [/\b(an?|your) (ai )?assistant you can trust\b/i, "generic AI promise", "name what Lens does"],
  [/\b(your|an?) ai (assistant|helper|buddy|companion)\b/i, "Lens is called Lens, not 'an AI helper'", "'Lens' or 'Lens Magic'"],
  [/\bai[- ]powered\b|\bpowered by ai\b/i, "marketing filler", "say what it does"],
  [/\bco-pilot\b|\bai copilot\b/i, "borrowed product language", "'Lens Magic' or 'Lens'"],
  [/\bseamless(ly)?\b(?! (loop|tile|repeat))/i, "marketing filler", "say what joins up"],
  [/\beffortless(ly)?\b/i, "marketing filler", "show the one step it takes"],
  [/\bsupercharge/i, "marketing filler", "say what gets faster"],
  [/\bunlock (your|new|the power)\b/i, "marketing filler", "say what you can now do"],
  [/\b(leverage|empower|elevate your|harness the)\b/i, "marketing filler", "plain verb"],
  [/\b(next-level|game-?chang\w*|revolutionary)\b/i, "hype", "say what changed"],
  [/\bOops\b/, "cute error voice", "say what happened and what to do"],
  [/\bworks? as one\b|\bwoven (through|into)\b/i, "vague: names no part and no result", "name the parts and what they do"],
  [/\bwherever you are\b|\ball in one place\b/i, "vague", "say which places"],
  [/\bto the next level\b|\blike never before\b|\breimagin\w*|\bthe way it should be\b|\bbeautifully simple\b/i, "hype that fits any product", "say what changed"],
  [/\byour (digital life|computing experience)\b/i, "vague", "'your PC', 'your desktop'"],
  [/\bcalm, themeable desktop\b/i, "the old tagline", "'the everything open-source desktop' (VOICE_AND_STYLE.md §1)"],
];

const SCAN = [
  ["src", /\.(tsx?|mjs)$/],
  ["tools/site/content", /\.mjs$/],
  ["tools/site/pages.mjs", null],
  ["README.md", null],
  ["docs/guide-for-users", /\.md$/],
];
const SKIP = [
  /\.test\.tsx?$/,
  /src[\\/]types[\\/]generated\.ts$/,
  /src[\\/]guide[\\/]indexData\.ts$/, // generated from the docs
  /src[\\/]search[\\/]lensPlacesData\.ts$/, // the same words again
  /src[\\/]browser[\\/]guard\.ts$/, // detects prompt injection aimed at "AI assistants"
  /src[\\/]missioncontrol[\\/]mock\.ts$/,
];

function walk(p, ext, out) {
  const s = statSync(p, { throwIfNoEntry: false });
  if (!s) return;
  if (s.isDirectory()) {
    for (const e of readdirSync(p)) if (e !== "node_modules" && !e.startsWith(".")) walk(join(p, e), ext, out);
  } else if (!ext || ext.test(p)) out.push(p);
}

const args = process.argv.slice(2);
const files = [];
if (args.length) files.push(...args.map((a) => join(process.cwd(), a)));
else for (const [p, ext] of SCAN) walk(join(ROOT, p), ext, files);

// In code, only the words a person reads count: JSX text and string literals, not comments or names.
const WORDS = />([^<>{}]+)<|"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
function readable(line, isCode) {
  if (!isCode) return line;
  const code = line.replace(/^\s*(\/\/|\*|\/\*).*$/, "").replace(/\s\/\/\s.*$/, "");
  return [...code.matchAll(WORDS)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").join(" | ");
}

let hits = 0;
for (const f of files) {
  if (SKIP.some((r) => r.test(f))) continue;
  const isCode = /\.(tsx?|mjs)$/.test(f);
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (/voice-lint: ok/.test(line)) return;
    const text = readable(line, isCode);
    for (const [re, why, better] of BANNED) {
      const m = text.match(re);
      if (!m) continue;
      hits++;
      console.log(`${relative(ROOT, f).split(sep).join("/")}:${i + 1}  "${m[0]}"  ${why}; try: ${better}`);
    }
  });
}
if (hits) {
  console.log(`\nvoice-lint: ${hits} phrase(s) to rewrite. See docs/VOICE_AND_STYLE.md §4.`);
  process.exit(1);
}
console.log(`voice-lint: ${files.length} files, clean.`);
