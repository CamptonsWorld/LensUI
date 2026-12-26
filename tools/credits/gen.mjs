// Writes Lens's open source credits from the real build: every Rust crate in the Windows build
// (cargo metadata, normal and build dependencies only), every npm package that ships in the app,
// the build tools named in package.json, and the hand-picked list in tools/credits/featured.mjs.
//
//   node tools/credits/gen.mjs            write src/credits/credits.json + public/credits/THIRD_PARTY_LICENSES.txt
//   node tools/credits/gen.mjs --check    fail if either is out of date with Cargo.lock / bun.lock
//   node tools/credits/gen.mjs --if-stale write only when the lock files changed (prebuild; never fails the build)
//
// Needs `cargo` (and its registry cache: it runs `cargo metadata --locked`) and `bun install`.
// Output is deterministic (sorted, no dates), so a diff shows exactly which credit changed.
// Plan and rules: docs/plans/credits.md.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { FEATURED, TIERS } from "./featured.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const OUT_JSON = join(root, "src/credits/credits.json");
const OUT_TXT = join(root, "public/credits/THIRD_PARTY_LICENSES.txt");
const args = new Set(process.argv.slice(2));
const sha = (s) => createHash("sha256").update(s).digest("hex");

// What the credits depend on: the two lock files, package.json's dependency lists (not its
// scripts) and the hand-picked list. src/__tests__/credits.test.ts computes the same hash.
const pkgDeps = (() => { const p = JSON.parse(readFileSync(join(root, "package.json"), "utf8")); return JSON.stringify([p.dependencies ?? {}, p.devDependencies ?? {}]); })();
const lockHash = sha([readFileSync(join(root, "src-tauri/Cargo.lock"), "utf8"), readFileSync(join(root, "bun.lock"), "utf8"), pkgDeps, readFileSync(join(root, "tools/credits/featured.mjs"), "utf8")].join("\0").replace(/\r\n/g, "\n")).slice(0, 16);

if (args.has("--if-stale") && existsSync(OUT_JSON)) {
  try { if (JSON.parse(readFileSync(OUT_JSON, "utf8")).lockHash === lockHash) process.exit(0); } catch { /* rewrite */ }
}

/** "git+https://github.com/a/b.git" → { url: "https://github.com/a/b", gh: "a/b" } */
export function normRepo(raw) {
  if (!raw) return null;
  let u = String(typeof raw === "object" ? raw.url : raw).trim().replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "").replace(/\/+$/, "");
  if (/^github:/.test(u)) u = `https://github.com/${u.slice(7)}`;
  if (/^[\w.-]+\/[\w.-]+$/.test(u)) u = `https://github.com/${u}`;
  const m = u.match(/^https?:\/\/(?:www\.)?github\.com\/([^/#?]+)\/([^/#?]+)/i);
  // A monorepo path (…/tree/main/crates/x) credits the repository, not the folder.
  if (m) return { url: `https://github.com/${m[1]}/${m[2]}`, gh: `${m[1]}/${m[2]}` };
  return { url: u, gh: null };
}

/** Names out of "Name <mail>" / { name } author fields, mail addresses dropped. */
const people = (list) => [...new Set((list ?? []).map((a) => (typeof a === "object" ? a.name ?? "" : String(a)).replace(/<[^>]*>/g, "").replace(/\([^)]*\)/g, "").replace(/\S+@\S+\.\S+/g, "").replace(/\s+/g, " ").trim()).filter((a) => a && !/^\S+@\S+$/.test(a)))];

// A package whose own metadata has no repository takes the one featured.mjs names for it.
const FEATURED_REPO = new Map(FEATURED.flatMap((f) => (f.repo ? [...(f.crates ?? []), ...(f.npm ?? [])].map((n) => [n, f.repo]) : [])));

const LICENCE_FILE = /^(licen[cs]e|copying|notice|unlicense)([-._].*)?$/i;
const readLicences = (dir) => {
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => LICENCE_FILE.test(f)).sort().map((f) => {
    try { return { file: f, text: readFileSync(join(dir, f), "utf8").replace(/\r\n/g, "\n").trim() }; } catch { return null; }
  }).filter(Boolean);
};

// ---- Rust: the crates in the Windows build --------------------------------------------------
function crates() {
  const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", "x86_64-pc-windows-msvc"], { cwd: join(root, "src-tauri"), encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] }));
  const byId = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const seen = new Set();
  const stack = [meta.resolve.root];
  while (stack.length) {
    for (const d of nodes.get(stack.pop()).deps) {
      if (!d.dep_kinds.some((k) => k.kind !== "dev")) continue; // test-only crates never ship
      if (!seen.has(d.pkg)) { seen.add(d.pkg); stack.push(d.pkg); }
    }
  }
  return [...seen].map((id) => byId.get(id)).filter((p) => p.source).map((p) => ({
    eco: "crate", name: p.name, version: p.version, licence: (p.license ?? "").replace(/\//g, " OR ") || "See repository",
    repo: normRepo(p.repository ?? FEATURED_REPO.get(p.name)) ?? { url: `https://crates.io/crates/${p.name}`, gh: null },
    authors: people(p.authors), desc: (p.description ?? "").replace(/\s+/g, " ").trim(),
    texts: readLicences(dirname(p.manifest_path)),
  }));
}

// ---- npm: what ships (dependencies, with their own dependencies) and the build tools ----------
function npm() {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const read = (name) => { const f = join(root, "node_modules", name, "package.json"); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
  const out = new Map();
  const walk = (name, ships) => {
    if (out.has(name)) return;
    const p = read(name);
    if (!p) throw new Error(`node_modules/${name} is missing: run bun install first`);
    out.set(name, {
      eco: "npm", name, version: p.version, licence: typeof p.license === "object" ? p.license.type : p.license ?? "See repository",
      repo: normRepo(p.repository ?? FEATURED_REPO.get(name)) ?? { url: `https://www.npmjs.com/package/${name}`, gh: null },
      authors: people([p.author, ...(p.contributors ?? [])].filter(Boolean)).slice(0, 3), desc: (p.description ?? "").trim(),
      funding: [p.funding].flat().filter(Boolean).map((f) => (typeof f === "object" ? f.url : f))[0] ?? null,
      ships, texts: readLicences(join(root, "node_modules", name)),
    });
    if (ships) for (const d of Object.keys(p.dependencies ?? {})) walk(d, true);
  };
  for (const d of Object.keys(pkg.dependencies ?? {}).sort()) walk(d, true);
  // Build tools are credited by name only: their own dependency trees never reach the app.
  for (const d of Object.keys(pkg.devDependencies ?? {}).sort()) if (!d.startsWith("@types/")) walk(d, false);
  return [...out.values()];
}

// ---- join ------------------------------------------------------------------------------------
let all;
try {
  all = [...crates(), ...npm()];
} catch (e) {
  // The prebuild step never stops a build: it keeps the committed credits and says why.
  if (args.has("--if-stale")) { console.warn(`[credits] kept the committed credits (${e.message.split("\n")[0]})`); process.exit(0); }
  throw e;
}

// One entry per project (repository): tauri, tauri-runtime, tauri-utils… are one Tauri.
const projects = new Map();
for (const p of all) {
  const key = p.repo.gh ? `gh:${p.repo.gh.toLowerCase()}` : `${p.eco}:${p.name}`;
  const cur = projects.get(key) ?? { key, name: p.name, repo: p.repo.url, gh: p.repo.gh, licences: new Set(), authors: new Set(), desc: p.desc, funding: null, kinds: new Set(), packages: [] };
  cur.packages.push({ n: p.name, v: p.version, e: p.eco, tool: !(p.eco === "crate" || p.ships) });
  cur.licences.add(p.licence);
  p.authors.forEach((a) => cur.authors.add(a));
  if (p.funding && !cur.funding) cur.funding = p.funding;
  cur.kinds.add(p.eco === "crate" || p.ships ? "ships" : "tool");
  // The project's name is its shortest package name (tauri over tauri-runtime-wry).
  if (p.name.length < cur.name.length) { cur.name = p.name; if (p.desc) cur.desc = p.desc; }
  projects.set(key, cur);
}

const featuredOut = [];
for (const f of FEATURED) {
  if (f.present && !existsSync(join(root, f.present))) continue;
  const pk = [...(f.crates ?? []).map((n) => all.find((p) => p.eco === "crate" && p.name === n)), ...(f.npm ?? []).map((n) => all.find((p) => p.eco === "npm" && p.name === n))].filter(Boolean);
  if ((f.crates || f.npm) && !pk.length) throw new Error(`featured "${f.id}" names packages that aren't in the build: ${[...(f.crates ?? []), ...(f.npm ?? [])].join(", ")}`);
  featuredOut.push({
    id: f.id, name: f.name, by: f.by, url: f.url, repo: f.repo ?? null, tier: f.tier, line: f.line,
    licence: f.licence ?? pk[0]?.licence ?? "",
    version: pk[0]?.version ?? null,
    ...(f.buddy ? { buddy: true } : {}),
  });
}

const list = [...projects.values()].map((p) => ({
  name: p.name, repo: p.repo, gh: p.gh, licence: [...p.licences].sort().join(" · "),
  by: [...p.authors].slice(0, 3).join(", ") || (p.gh ? p.gh.split("/")[0] : ""),
  desc: p.desc.length > 140 ? `${p.desc.slice(0, 137).replace(/\s+\S*$/, "")}…` : p.desc,
  tool: !p.kinds.has("ships"), funding: p.funding,
  packages: p.packages.sort((a, b) => a.n.localeCompare(b.n)).map((x) => `${x.n}@${x.v}${x.tool && p.kinds.has("ships") ? " (build tool)" : ""}`),
})).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

// Licence families for the summary bar: "MIT OR Apache-2.0" counts under the first one named.
const family = (l) => { const m = l.match(/MIT|Apache-2\.0|BSD|ISC|MPL|Unicode|Zlib|Unlicense|CC0|0BSD|BSL|CDLA/); return m ? m[0].replace("BSL", "Boost").replace("CDLA", "CDLA") : "Other"; };
const fam = {};
for (const p of all.filter((p) => p.eco === "crate" || p.ships)) fam[family(p.licence)] = (fam[family(p.licence)] ?? 0) + 1;


const shipped = all.filter((p) => p.eco === "crate" || p.ships);
const json = {
  "//": "Generated by node tools/credits/gen.mjs from Cargo.lock, bun.lock and tools/credits/featured.mjs. Don't edit by hand.",
  lockHash,
  counts: { projects: list.filter((p) => !p.tool).length, packages: shipped.length, crates: shipped.filter((p) => p.eco === "crate").length, npm: shipped.filter((p) => p.eco === "npm").length, tools: list.filter((p) => p.tool).length, people: new Set(shipped.flatMap((p) => p.authors).filter((a) => !/\b(contributors|developers|authors|team|project|programme|program|maintainers|foundation|inc|corp|llc|ltd|gmbh|ag)\b\.?/i.test(a))).size },
  licences: Object.entries(fam).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
  tiers: TIERS.map(([id, title, line]) => ({ id, title, line })),
  featured: featuredOut,
  projects: list,
  // Everyone named as an author in a shipped package, for the credits reel.
  people: [...new Set(shipped.flatMap((p) => p.authors))].filter((a) => !/\b(contributors|developers|authors|team|project|programme|program|maintainers|foundation|inc|corp|llc|ltd|gmbh|ag)\b\.?/i.test(a)).sort((a, b) => a.localeCompare(b)),
};

// ---- the licence texts, each distinct text once with every package that uses it -------------
const byText = new Map();
const missing = [];
for (const p of [...all].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))) {
  if (!p.texts.length) { missing.push(p); continue; }
  for (const t of p.texts) {
    const k = sha(t.text.replace(/\s+/g, " "));
    const cur = byText.get(k) ?? { text: t.text, users: [] };
    cur.users.push(`${p.name} ${p.version}`);
    byText.set(k, cur);
  }
}
const rule = "=".repeat(78);
const txt = [
  "Lens: third-party licences",
  "",
  "Lens is MIT-licensed (LICENSE). It includes the open source packages below. Each licence text",
  "appears once, followed by every package it covers. People and projects: Settings › About ›",
  "Open source, or lensdesktop.com/credits.html. Generated by tools/credits/gen.mjs.",
  "",
  ...[...byText.values()].sort((a, b) => a.users[0].localeCompare(b.users[0])).flatMap((g) => [rule, `Used by: ${g.users.join(", ")}`, rule, "", g.text, ""]),
  ...(missing.length ? [rule, "These packages name their licence but don't include its text; the text is in each repository:", rule, "", ...missing.map((p) => `${p.name} ${p.version}: ${p.licence} (${p.repo.url})`), ""] : []),
].join("\n");

const jsonText = `${JSON.stringify(json, null, 1)}\n`;
if (args.has("--check")) {
  const stale = [[OUT_JSON, jsonText], [OUT_TXT, txt]].filter(([f, s]) => !existsSync(f) || readFileSync(f, "utf8") !== s).map(([f]) => f.slice(root.length + 1));
  if (stale.length) { console.error(`[credits] out of date: ${stale.join(", ")}. Run node tools/credits/gen.mjs`); process.exit(1); }
  console.log("[credits] up to date");
} else {
  mkdirSync(dirname(OUT_JSON), { recursive: true }); mkdirSync(dirname(OUT_TXT), { recursive: true });
  writeFileSync(OUT_JSON, jsonText); writeFileSync(OUT_TXT, txt);
  console.log(`[credits] ${json.counts.projects} projects · ${json.counts.packages} packages · ${json.counts.tools} build tools · ${featuredOut.length} featured · ${byText.size} licence texts (${missing.length} packages without one) · ${(jsonText.length / 1024).toFixed(0)} KB json, ${(txt.length / 1024).toFixed(0)} KB txt`);
}
