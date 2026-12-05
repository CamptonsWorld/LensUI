#!/usr/bin/env node
// Builds the standalone repos for each part of Lens (standalone/parts.json) out of this repo.
//
// LensUI stays the source of truth. For each part this collects:
//   - the part's own code (its `ts` and `rust` roots),
//   - everything that code imports, followed file by file (TypeScript/CSS/JSON by relative import,
//     Rust by `crate::module`), so the standalone copy never has a dangling import,
//   - the part's two docs from standalone/<part>/: README.md (the top doc: what it is and how to
//     use it) and DOCS.md (the bottom doc: how it works, every file, how it plugs into Lens),
//   - the shared root files (LICENSE, tsconfig, a trimmed package.json) and a notice that the repo
//     is a mirror, with a workflow that points pull requests back to LensUI.
// Files keep their LensUI paths, so imports work unchanged and a diff against LensUI is readable.
//
//   node tools/standalone/split.mjs --check            check every part (CI, fast, writes nothing)
//   node tools/standalone/split.mjs --report           print the size table used in the plan
//   node tools/standalone/split.mjs --part browser     build one part into .standalone/browser
//   node tools/standalone/split.mjs --all --out DIR    build every part into DIR/<part>

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, "standalone/parts.json"), "utf8"));
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);

const exists = (p) => fs.existsSync(path.join(ROOT, p));
const isFile = (p) => exists(p) && fs.statSync(path.join(ROOT, p)).isFile();
const listFiles = (p) => {
  const abs = path.join(ROOT, p);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [p];
  return fs.readdirSync(abs).flatMap((f) => listFiles(path.join(p, f)));
};

// ---- TypeScript / CSS closure --------------------------------------------------------------
const TS_EXT = ["", ".ts", ".tsx", ".js", ".mjs", ".css", ".json", "/index.ts", "/index.tsx", "/index.js"];
const TS_IMPORT =
  /(?:import|export)[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]|@import\s+(?:url\()?['"]([^'"]+)['"]/g;

function tsClosure(roots, skip) {
  const seen = new Set();
  const unresolved = [];
  const queue = roots.flatMap(listFiles);
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.(tsx?|jsx?|mjs|css)$/.test(file)) continue;
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    for (const m of src.matchAll(TS_IMPORT)) {
      const spec = (m[1] || m[2] || m[3] || m[4]).split("?")[0];
      if (!spec.startsWith(".")) continue; // packages come from package.json
      const base = path.normalize(path.join(path.dirname(file), spec));
      const hit = TS_EXT.map((e) => base + e).find(isFile);
      if (!hit) unresolved.push(`${file} -> ${spec}`);
      else if (!seen.has(hit) && !skip.some((s) => hit.startsWith(s))) queue.push(hit);
    }
  }
  return { files: seen, unresolved };
}

// ---- Rust closure (by top-level module) ----------------------------------------------------
const RS = "src-tauri/src";
function rustModuleFiles(mod) {
  if (isFile(`${RS}/${mod}.rs`)) return [`${RS}/${mod}.rs`, ...listFiles(`${RS}/${mod}`)];
  if (exists(`${RS}/${mod}`)) return listFiles(`${RS}/${mod}`);
  return [];
}
function rustClosure(roots, skip) {
  const mods = new Set();
  const queue = [...roots];
  while (queue.length) {
    const mod = queue.pop();
    if (mods.has(mod)) continue;
    mods.add(mod);
    for (const f of rustModuleFiles(mod).filter((f) => f.endsWith(".rs"))) {
      const src = fs.readFileSync(path.join(ROOT, f), "utf8");
      for (const m of src.matchAll(/\bcrate::([a-z_][a-z0-9_]*)/g)) {
        const dep = m[1];
        if (!mods.has(dep) && !skip.includes(dep) && rustModuleFiles(dep).length) queue.push(dep);
      }
    }
  }
  return mods;
}

// ---- One part ------------------------------------------------------------------------------
function collect(id) {
  const part = CONFIG.parts[id];
  const problems = [];
  for (const p of [...(part.ts || []), ...(part.extra || [])]) if (!exists(p)) problems.push(`missing path ${p}`);
  for (const m of part.rust || []) if (!rustModuleFiles(m).length) problems.push(`missing rust module ${m}`);
  // Both docs are required before a part goes live; until then a missing doc is only a note.
  const docProblems = ["README.md", "DOCS.md"].filter((d) => !exists(`standalone/${id}/${d}`)).map((d) => `missing doc standalone/${id}/${d}`);
  const notes = part.live ? [] : docProblems;
  if (part.live) problems.push(...docProblems);
  const ts = tsClosure(part.ts || [], part.stopAt || []);
  const rust = (part.rust || []).length ? rustClosure(part.rust, [...(CONFIG.rustSeams || []), ...(part.rustStopAt || [])]) : new Set();
  const files = new Set([...ts.files]);
  for (const m of rust) rustModuleFiles(m).forEach((f) => files.add(f));
  // Files the Rust pulls in at compile time (include_str!/include_bytes!) come along too.
  for (const f of [...files].filter((f) => f.endsWith(".rs"))) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of src.matchAll(/include_(?:str|bytes)!\(\s*"([^"]+)"\s*\)/g)) {
      const target = path.normalize(path.join(path.dirname(f), m[1]));
      if (isFile(target)) files.add(target);
    }
  }
  for (const e of part.extra || []) listFiles(e).forEach((f) => files.add(f));
  for (const s of CONFIG.shared || []) if (exists(s)) files.add(s);
  const own = [...files].filter((f) => (part.ts || []).concat((part.rust || []).flatMap(rustModuleFiles)).some((o) => f.startsWith(o)));
  return { id, part, files, own, rust, unresolved: ts.unresolved, problems, notes };
}

const sha = () => {
  try { return execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim(); } catch { return "unknown"; }
};

function build(c, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  for (const f of c.files) {
    const dest = path.join(outDir, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), dest);
  }
  // The two docs sit at the repo root of the standalone copy.
  for (const d of ["README.md", "DOCS.md"]) fs.copyFileSync(path.join(ROOT, "standalone", c.id, d), path.join(outDir, d));
  for (const d of fs.readdirSync(path.join(ROOT, "standalone", c.id))) {
    if (!["README.md", "DOCS.md"].includes(d)) fs.cpSync(path.join(ROOT, "standalone", c.id, d), path.join(outDir, d), { recursive: true });
  }
  // A trimmed package.json: same dependency versions as LensUI, no Lens-wide scripts.
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const out = {
    name: c.part.package || `lens-${c.id}`,
    private: true,
    version: pkg.version,
    type: "module",
    description: c.part.tagline,
    license: "MIT",
    repository: `https://github.com/${c.part.repo}`,
    scripts: { typecheck: "tsc --noEmit" },
    dependencies: pkg.dependencies,
    devDependencies: pkg.devDependencies,
  };
  fs.writeFileSync(path.join(outDir, "package.json"), JSON.stringify(out, null, 2) + "\n");
  fs.mkdirSync(path.join(outDir, ".github/workflows"), { recursive: true });
  fs.copyFileSync(path.join(ROOT, "tools/standalone/mirror-prs.yml"), path.join(outDir, ".github/workflows/mirror-prs.yml"));
  const from = sha();
  const manifest = {
    part: c.id,
    name: c.part.name,
    source: `https://github.com/${CONFIG.source}`,
    sourceCommit: from,
    own: c.own.length,
    carried: c.files.size - c.own.length,
    rustModules: [...c.rust].sort(),
    files: [...c.files].sort(),
  };
  fs.writeFileSync(path.join(outDir, "MIRROR.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

// ---- CLI -----------------------------------------------------------------------------------
const ids = flag("--all") || flag("--check") || flag("--report") ? Object.keys(CONFIG.parts) : [opt("--part")].filter(Boolean);
if (!ids.length) {
  console.log("Usage: --check | --report | --part <id> [--out dir] | --all [--out dir]");
  process.exit(2);
}
let failed = false;
const rows = [];
for (const id of ids) {
  if (!CONFIG.parts[id]) { console.error(`No part "${id}" in standalone/parts.json`); process.exit(2); }
  const c = collect(id);
  const byArea = {};
  for (const f of c.files) { const k = f.split("/").slice(0, f.startsWith("src-tauri") ? 3 : 2).join("/"); byArea[k] = (byArea[k] || 0) + 1; }
  rows.push({ id, name: c.part.name, total: c.files.size, own: c.own.length, rust: c.rust.size, areas: Object.keys(byArea).length, unresolved: c.unresolved.length });
  c.notes.forEach((n) => console.log(`  ${id} (not live yet): ${n}`));
  if (c.problems.length) { failed = true; c.problems.forEach((p) => console.error(`  ${id}: ${p}`)); }
  if (c.unresolved.length && flag("--check")) c.unresolved.slice(0, 10).forEach((u) => console.warn(`  ${id}: unresolved import ${u}`));
  if (!flag("--check") && !flag("--report")) {
    if (c.notes.length) { console.error(`${id}: write standalone/${id}/README.md and DOCS.md first`); failed = true; continue; }
    const outDir = path.resolve(opt("--out", path.join(ROOT, ".standalone")), id);
    const m = build(c, outDir);
    console.log(`${c.part.name}: ${m.own} own + ${m.carried} carried files -> ${outDir}`);
  }
}
if (flag("--check") || flag("--report")) {
  console.log("| Part | Files in repo | Its own | Carried from Lens | Rust modules | Unresolved imports |");
  console.log("|---|---:|---:|---:|---:|---:|");
  for (const r of rows) console.log(`| ${r.name} | ${r.total} | ${r.own} | ${r.total - r.own} | ${r.rust} | ${r.unresolved} |`);
}
process.exit(failed ? 1 : 0);
