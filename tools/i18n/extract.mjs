// Collects the English text Lens shows through t()/tx() into src/i18n/strings.json, the list every
// language file translates (docs/plans/qa-languages-autocorrect.md §2).
//
// Sources: the Settings registry (page, group and section names, descriptions), string props on
// the Settings building blocks (label, desc, title, summary on Row, Section, Toggle, Select,
// Segmented, HeroTile, WinLink and option lists), every t("…") call, and the slug keys in en.json.
//
//   node tools/i18n/extract.mjs           write strings.json
//   node tools/i18n/extract.mjs --check   fail if strings.json is out of date
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

// Folders whose building blocks translate their string props.
const PROP_DIRS = ["src/settings"];
const PROP_FILES = ["src/settings/pages/TypingSection.tsx", "src/dock/advanced.ts"];
const strings = new Map();
const add = (s, at) => {
  // Forward slashes on every OS, so a Windows run writes the same file as CI.
  const where = at.split("\\").join("/");
  const text = s.replace(/\\"/g, '"').replace(/\\n/g, "\n");
  // Skip things that are not words: ids, units, single symbols, paths, template pieces.
  if (!/[A-Za-z]{2}/.test(text) || /^[a-z0-9_.:-]+$/.test(text) || /^(ms-settings|https?):/.test(text) || text.includes("${")) return;
  if (!strings.has(text)) strings.set(text, where);
};

// 1. Registry.
const reg = readFileSync(join(root, "src/settings/registry.ts"), "utf8");
for (const m of reg.matchAll(/\b(label|description):\s*"((?:[^"\\]|\\.)*)"/g)) add(m[2], "settings/registry");

// 2. Props on the building blocks, and option lists.
const files = new Set([...PROP_DIRS.flatMap((d) => walk(join(root, d))), ...PROP_FILES.map((f) => join(root, f))]);
for (const file of [...files].filter((f) => f.endsWith(".tsx") || PROP_FILES.some((p) => f === join(root, p)))) {
  const src = readFileSync(file, "utf8");
  const where = relative(root, file);
  for (const m of src.matchAll(/\b(label|desc|title|summary)="((?:[^"\\]|\\.)*)"/g)) add(m[2], where);
  for (const m of src.matchAll(/\b(label|desc|title|summary)=\{"((?:[^"\\]|\\.)*)"\}/g)) add(m[2], where);
  for (const m of src.matchAll(/\{\s*(?:key|id):\s*"[^"]*",\s*label:\s*"((?:[^"\\]|\\.)*)"/g)) add(m[1], where);
  for (const m of src.matchAll(/\bdesc:\s*"((?:[^"\\]|\\.)*)"/g)) add(m[1], where);
}

// 3. Every t("…") / tr("…") call in the app.
for (const file of walk(join(root, "src")).filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"))) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/\b(?:t|tr)\("((?:[^"\\]|\\.)*)"/g)) add(m[1], relative(root, file));
}

// 4. Older slug keys (their English lives in en.json).
const en = JSON.parse(readFileSync(join(root, "src/i18n/locales/en.json"), "utf8"));
for (const k of Object.keys(en)) strings.delete(k);

const out = { _about: "English text Lens shows through t()/tx(). Built by tools/i18n/extract.mjs; translate these keys in locales/<code>.json.", strings: Object.fromEntries([...strings.entries()].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))), slugs: Object.keys(en) };
const target = join(root, "src/i18n/strings.json");
const text = JSON.stringify(out, null, 1) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== text) {
    console.error("[i18n] src/i18n/strings.json is out of date: run node tools/i18n/extract.mjs");
    process.exit(1);
  }
  console.log(`[i18n] strings.json up to date (${strings.size} strings)`);
} else {
  writeFileSync(target, text);
  console.log(`[i18n] ${strings.size} strings (+ ${Object.keys(en).length} slug keys) into src/i18n/strings.json`);
}
