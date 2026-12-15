// The feature manifest (guide/features.json): one list of everything Lens does, kept honest by
// the code around it.
//
//   node tools/guide/features.mjs            rebuild src-tauri/src/ai/feature_map.md
//   node tools/guide/features.mjs --check    fail when something isn't claimed, or the map is stale
//   node tools/guide/features.mjs --audit    print what's claimed but thin (no anchor, no lesson)
//
// The check fails when a surface (src/main.tsx), a Settings page, a Guide anchor (data-guide-id), a
// core app or a lens_* tool isn't claimed by a feature, when a feature's doc is missing or isn't in
// LENS_FOR_AGENTS.md, and when a lesson points at a Settings page or anchor that no longer exists.
// A Settings page that is built but hidden behind a build flag goes in `internal.tabs` with its
// reason instead: it then stays out of the Guide and the feature map until it ships.
// The bun test (src/__tests__/features.test.ts) runs the same check on every PR push.
// Plan: docs/plans/guide-and-tutorial.md.
import { readFileSync, readdirSync, existsSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { extractTabs, extractLessons, internalTabs, pageIds } from "./extract.mjs";

const read = (root, rel) => readFileSync(join(root, rel), "utf8");
export const MAP_PATH = "src-tauri/src/ai/feature_map.md";

export function loadFeatures(root) {
  return JSON.parse(read(root, "guide/features.json"));
}

/** Surface names the app can render (keys of the `surfaces` map in src/main.tsx). */
export function surfaceNames(root) {
  const src = read(root, "src/main.tsx");
  const start = src.indexOf("const surfaces");
  const end = src.indexOf("\n};", start);
  const body = src.slice(start, end);
  const names = new Set();
  for (const m of body.matchAll(/^\s{2}"?([a-z][a-z0-9-]*)"?:\s/gm)) names.add(m[1]);
  return [...names].sort();
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (f === "__tests__" || f === "node_modules") continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(f)) out.push(p);
  }
  return out;
}

/** Static `data-guide-id="…"` anchors in the app (template ones like settings.nav.<page> are derived). */
export function anchorIds(root) {
  const ids = new Set();
  for (const f of walk(join(root, "src"))) {
    for (const m of readFileSync(f, "utf8").matchAll(/data-guide-id="([a-z0-9][A-Za-z0-9.-]*)"/g)) ids.add(m[1]);
  }
  return [...ids].sort();
}

export function toolNames(root) {
  const src = read(root, "src-tauri/src/control/tools.rs");
  return [...new Set([...src.matchAll(/name:\s*"(lens_[a-z_]+)"/g)].map((m) => m[1]))].sort();
}

export function coreAppIds(root) {
  const src = read(root, "src-tauri/src/coreapps/mod.rs");
  return [...new Set([...src.matchAll(/^\s+id:\s*"([a-z]+)",/gm)].map((m) => m[1]))].sort();
}

/** Every problem, as a sentence that says what to do. Empty means the manifest is complete. */
export function checkFeatures(root) {
  const { features, internal = {} } = loadFeatures(root);
  const problems = [];
  const ids = new Set();
  const claimed = { surfaces: new Set(), tabs: new Set(), anchors: new Set(), tools: new Set(), coreApps: new Set() };
  const agents = read(root, "LENS_FOR_AGENTS.md").toLowerCase();
  const lessons = extractLessons(root);
  const lessonIds = new Set(lessons.map((l) => l.id));

  for (const f of features) {
    if (!f.id || ids.has(f.id)) problems.push(`Feature id "${f.id}" is missing or used twice.`);
    ids.add(f.id);
    for (const k of ["name", "what", "open", "doc"]) if (!f[k]) problems.push(`Feature "${f.id}" needs "${k}".`);
    if (f.what && f.what.length > 160) problems.push(`Feature "${f.id}": keep "what" under 160 characters (Magic reads every one).`);
    if (f.doc && !existsSync(join(root, f.doc))) problems.push(`Feature "${f.id}": doc ${f.doc} doesn't exist.`);
    if (f.name && !agents.includes(f.name.toLowerCase())) problems.push(`Feature "${f.name}" isn't in LENS_FOR_AGENTS.md. Add it to §3.`);
    if (f.lesson && !lessonIds.has(f.lesson)) problems.push(`Feature "${f.id}": lesson "${f.lesson}" isn't in guide/.`);
    for (const k of Object.keys(claimed)) for (const v of f[k] ?? []) claimed[k].add(v);
  }

  const internalSurfaces = internal.surfaces ?? {};
  for (const s of surfaceNames(root)) {
    if (!claimed.surfaces.has(s) && !internalSurfaces[s]) problems.push(`Surface "${s}" (src/main.tsx) isn't in guide/features.json. Add it to a feature, or to internal.surfaces with a reason.`);
  }
  for (const s of claimed.surfaces) if (!surfaceNames(root).includes(s)) problems.push(`guide/features.json claims surface "${s}", which src/main.tsx doesn't have.`);

  const tabs = extractTabs(root).map((t) => t.id);
  for (const t of tabs) if (!claimed.tabs.has(t)) problems.push(`Settings page "${t}" isn't in guide/features.json. Add it to a feature, or to internal.tabs with a reason while it is hidden.`);
  // A hidden page (internal.tabs) must be a real page with a reason, and no feature may send people to it.
  const allPages = pageIds(root);
  for (const [t, why] of Object.entries(internalTabs(root))) {
    if (!allPages.includes(t)) problems.push(`guide/features.json lists the hidden Settings page "${t}", which src/settings/registry.ts doesn't have.`);
    if (!why) problems.push(`guide/features.json: the hidden Settings page "${t}" needs a reason.`);
    if (claimed.tabs.has(t)) problems.push(`Settings page "${t}" is both hidden (internal.tabs) and claimed by a feature in guide/features.json. Pick one.`);
  }

  const anchors = anchorIds(root);
  for (const a of anchors) if (!claimed.anchors.has(a)) problems.push(`Guide anchor "${a}" isn't in guide/features.json.`);
  for (const a of claimed.anchors) if (!anchors.includes(a)) problems.push(`guide/features.json claims anchor "${a}", but no component has data-guide-id="${a}".`);

  for (const t of toolNames(root)) if (!claimed.tools.has(t)) problems.push(`Tool "${t}" (src-tauri/src/control/tools.rs) isn't in guide/features.json.`);
  for (const c of coreAppIds(root)) if (!claimed.coreApps.has(c)) problems.push(`Core app "${c}" isn't in guide/features.json.`);

  // Lessons must point at things that exist.
  const tabSet = new Set(tabs);
  const anchorSet = new Set(anchors);
  const pages = new Set(pageIds(root));
  for (const l of lessons) {
    for (const s of l.steps) {
      const t = s.target;
      if (t?.surface === "settings" && t.tab && !tabSet.has(t.tab)) problems.push(`${l.source} step ${s.n}: Settings page "${t.tab}" doesn't exist.`);
      for (const a of [s.anchor, t?.anchor]) if (a && !anchorSet.has(a) && !a.startsWith("settings.nav.")) problems.push(`${l.source} step ${s.n}: anchor "${a}" isn't on any component.`);
      for (const a of [s.anchor, t?.anchor]) if (a?.startsWith("settings.nav.") && !pages.has(a.slice(13))) problems.push(`${l.source} step ${s.n}: there's no Settings page "${a.slice(13)}" (page ids: ${[...pages].join(", ")}).`);
    }
  }
  return problems;
}

/** The feature map Lens Magic reads (appended to its system prompt). Short on purpose. */
export function featureMap(root) {
  const { features } = loadFeatures(root);
  const lines = [
    "<!-- GENERATED by tools/guide/features.mjs from guide/features.json. Do not edit. -->",
    "What Lens can do, and where people find it. Use these names exactly. Send people to the place with \"Settings › Page\" breadcrumbs, or change it for them with the Lens tools when they ask.",
    "",
  ];
  for (const f of features) lines.push(`- ${f.name}: ${f.what} Open: ${f.open}`);
  return lines.join("\n") + "\n";
}

/** Guide index entries, one per feature, so "what is the Dashboard?" finds it with Show me. */
export function featureEntries(root) {
  const { features } = loadFeatures(root);
  return features.map((f) => {
    const anchor = f.anchors?.[0];
    const tab = f.tabs?.[0];
    const target = tab ? { surface: "settings", tab } : anchor ? { surface: anchorSurface(anchor), anchor } : { surface: "doc", doc: f.doc };
    return {
      id: `feature.${f.id}`,
      kind: "feature",
      title: f.name,
      text: `${f.what} ${f.open}`,
      path: ["Lens", f.name],
      target,
      source: "guide/features.json",
    };
  });
}

/** Which window an anchor lives in, by its prefix (topbar.orb → topbar). */
export function anchorSurface(anchor) {
  const head = anchor.split(/[.-]/)[0];
  const known = ["dock", "topbar", "palette", "command", "mini", "browser", "guide", "wallpaper", "dashboard"];
  return known.includes(head) ? head : "settings";
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  const map = featureMap(root);
  if (process.argv.includes("--audit")) {
    const { features } = loadFeatures(root);
    for (const f of features) {
      const gaps = [!f.anchors?.length && "no anchor", !f.lesson && "no lesson or tour", f.doc?.startsWith("docs/plans/") && "doc is a plan"].filter(Boolean);
      if (gaps.length) console.log(`${f.name}: ${gaps.join(", ")}`);
    }
  } else if (process.argv.includes("--check")) {
    const problems = checkFeatures(root);
    const current = existsSync(join(root, MAP_PATH)) ? read(root, MAP_PATH) : "";
    if (current !== map) problems.push(`${MAP_PATH} is out of date. Run: node tools/guide/features.mjs`);
    if (problems.length) {
      console.error(`[features] ${problems.length} to fix:\n  ${problems.join("\n  ")}`);
      process.exit(1);
    }
    console.log(`[features] ${loadFeatures(root).features.length} features, everything claimed`);
  } else {
    writeFileSync(join(root, MAP_PATH), map);
    const problems = checkFeatures(root);
    console.log(`[features] wrote ${MAP_PATH}${problems.length ? `; ${problems.length} to fix:\n  ${problems.join("\n  ")}` : ""}`);
  }
}
