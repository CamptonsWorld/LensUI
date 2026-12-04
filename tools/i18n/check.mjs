// Checks the language files against src/i18n/strings.json (docs/plans/qa-languages-autocorrect.md §2):
//   - every file parses, and every {placeholder} in a key appears in its translation
//   - no key a language has that English doesn't (a stale or mistyped key)
//   - coverage per language (reported; --min <pct> fails below it)
//   node tools/i18n/check.mjs [--min 95]
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "src/i18n/locales");
const { strings, slugs } = JSON.parse(readFileSync(join(root, "src/i18n/strings.json"), "utf8"));
const en = JSON.parse(readFileSync(join(dir, "en.json"), "utf8"));
const index = readFileSync(join(root, "src/i18n/index.ts"), "utf8");
const codes = [...index.matchAll(/\{ code: "([^"]+)"/g)].map((m) => m[1]).filter((c) => c !== "en");
const keys = [...Object.keys(strings), ...slugs];
const englishOf = (k) => (k in en ? en[k] : k);
const holders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const min = Number(process.argv[process.argv.indexOf("--min") + 1]) || 0;
const problems = [];
for (const code of codes) {
  let dict;
  try {
    dict = JSON.parse(readFileSync(join(dir, `${code}.json`), "utf8"));
  } catch (e) {
    problems.push(`${code}: does not parse (${e.message})`);
    continue;
  }
  const have = keys.filter((k) => typeof dict[k] === "string" && dict[k].trim());
  for (const k of have) if (holders(englishOf(k)) !== holders(dict[k])) problems.push(`${code}: placeholders differ in "${k.slice(0, 50)}"`);
  const extra = Object.keys(dict).filter((k) => !keys.includes(k));
  if (extra.length) problems.push(`${code}: ${extra.length} key(s) English doesn't have, e.g. "${extra[0].slice(0, 60)}"`);
  const pct = Math.round((have.length / keys.length) * 100);
  console.log(`[i18n] ${code.padEnd(6)} ${String(pct).padStart(3)} % (${have.length}/${keys.length})`);
  if (pct < min) problems.push(`${code}: ${pct} % is under ${min} %`);
}
if (problems.length) {
  console.log(problems.map((p) => `  - ${p}`).join("\n"));
  process.exitCode = 1;
} else console.log("[i18n] language files fine");
