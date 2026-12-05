// Pure store logic for plugins: status, the pill, search, the Library and the words that describe
// what a plugin can reach. No React, no Tauri: everything here is unit-tested (store.test.ts).
import { PERMISSION_INFO, SLOT_LABELS, type PluginInfo, type PluginManifest, type PluginPermission } from "../plugins/types";
import type { PluginCatalog, PluginCatalogEntry, PluginPill, PluginStatus, StorePlugin } from "./types";

export interface BundledPlugin {
  id: string;
  manifest: PluginManifest;
  html: string;
}

/** Catalogue rows joined with their bundled files, in catalogue order. A row with no bundle is
 *  dropped (the generator test fails first, so this only guards a hand-edited build). */
export function storePlugins(catalog: PluginCatalog, bundled: readonly BundledPlugin[]): StorePlugin[] {
  const byId = new Map(bundled.map((b) => [b.id, b]));
  const out: StorePlugin[] = [];
  for (const row of catalog.plugins) {
    const b = byId.get(row.id);
    if (b) out.push({ ...row, manifest: b.manifest, html: b.html });
  }
  return out;
}

function brokenManifest(id: string): PluginManifest {
  return { id, name: id, version: "", author: "", description: "Lens can't read this plugin. You can remove it.", slot: "widgets", entry: "", permissions: [], refreshIntervalMs: 0 };
}

/** Plugins on this PC that the catalogue doesn't know: added from a folder or a .zip. */
export function sideloaded(installed: readonly PluginInfo[], catalog: PluginCatalog): StorePlugin[] {
  const known = new Set(catalog.plugins.map((p) => p.id));
  const out: StorePlugin[] = [];
  for (const p of installed) {
    if (known.has(p.id)) continue;
    // A broken one (no readable manifest) still shows, so it can be fixed or removed.
    const manifest = p.manifest ?? brokenManifest(p.id);
    out.push({
      id: p.id,
      dir: p.path,
      category: "yours",
      tagline: manifest.description,
      icon: "plugin",
      trust: "file",
      maker: manifest.author || "Unknown",
      size: manifest.slot === "widgets" ? "wide" : "small",
      manifest,
    });
  }
  return out;
}

export function pluginStatus(id: string, installed: readonly PluginInfo[]): PluginStatus {
  const p = installed.find((x) => x.id === id);
  if (!p) return "available";
  if (p.error || !p.manifest) return "broken";
  return p.enabled ? "on" : "off";
}

export function pluginPill(status: PluginStatus): PluginPill {
  switch (status) {
    case "available":
      return "add";
    case "off":
      return "turnOn";
    case "on":
      return "on";
    case "broken":
      return "fix";
  }
}

export const PILL_LABEL: Record<PluginPill, string> = { add: "Add", turnOn: "Turn on", on: "On", fix: "Fix" };

/** Where the plugin shows up, in the words people use. */
export function slotLabel(manifest: PluginManifest): string {
  return SLOT_LABELS[manifest.slot];
}

export interface AccessLine {
  permission: PluginPermission;
  label: string;
  detail: string;
  /** Needs a second yes later, per app or per site. */
  sensitive: boolean;
}

/** Every permission the plugin lists, in manifest order, in plain words. */
export function accessLines(manifest: PluginManifest): AccessLine[] {
  return manifest.permissions.map((permission) => ({ permission, ...PERMISSION_INFO[permission] }));
}

/** One short line for a row: "No access needed", "System stats", "Now playing and 1 more". */
export function accessSummary(manifest: PluginManifest): string {
  const lines = accessLines(manifest);
  if (lines.length === 0) return "No access needed";
  if (lines.length === 1) return lines[0].label;
  if (lines.length === 2) return `${lines[0].label} and ${lines[1].label.toLowerCase()}`;
  return `${lines[0].label} and ${lines.length - 1} more`;
}

/** Add asks first only when there is something to agree to. */
export function needsConfirm(manifest: PluginManifest): boolean {
  return manifest.permissions.length > 0;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    // Drop the accents NFKD splits off, so "São" reads as "sao", not "sa o".
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** 0 = no match. Name beats tagline beats keywords, slot and category. Every word must match. */
export function scorePlugin(p: StorePlugin, query: string, categoryTitle = ""): number {
  const words = norm(query).split(" ").filter(Boolean);
  if (!words.length) return 1;
  const name = norm(p.manifest.name);
  const tagline = norm(`${p.tagline} ${p.manifest.description}`);
  const rest = norm(`${(p.keywords ?? []).join(" ")} ${slotLabel(p.manifest)} ${categoryTitle} ${p.maker}`);
  let total = 0;
  for (const w of words) {
    if (name === w) total += 12;
    else if (name.startsWith(w)) total += 9;
    else if (name.includes(w)) total += 6;
    else if (tagline.includes(w)) total += 3;
    else if (rest.includes(w)) total += 2;
    else return 0;
  }
  return total;
}

export interface PluginFilters {
  query: string;
  category: string | null;
}

export function filterPlugins(plugins: readonly StorePlugin[], catalog: PluginCatalog, f: PluginFilters): StorePlugin[] {
  const titles = new Map(catalog.categories.map((c) => [c.id, c.title]));
  return plugins
    .filter((p) => !f.category || p.category === f.category)
    .map((p, i) => ({ p, i, s: scorePlugin(p, f.query, titles.get(p.category) ?? "") }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}

/** The shelf at the top of the store, in `featured` order. */
export function featuredPlugins(plugins: readonly StorePlugin[]): StorePlugin[] {
  return plugins.filter((p) => p.featured != null).sort((a, b) => (a.featured ?? 0) - (b.featured ?? 0));
}

export interface PluginLibrary {
  on: StorePlugin[];
  off: StorePlugin[];
  broken: StorePlugin[];
  count: number;
}

/** What's on this PC, split the way the Library shows it. Catalogue plugins first, then yours. */
export function pluginLibrary(plugins: readonly StorePlugin[], installed: readonly PluginInfo[]): PluginLibrary {
  const lib: PluginLibrary = { on: [], off: [], broken: [], count: 0 };
  for (const p of plugins) {
    const s = pluginStatus(p.id, installed);
    if (s === "available") continue;
    lib[s].push(p);
    lib.count++;
  }
  return lib;
}

/** "3 on · 2 off", for the Library header. */
export function librarySummary(lib: PluginLibrary): string {
  const parts: string[] = [];
  if (lib.on.length) parts.push(`${lib.on.length} on`);
  if (lib.off.length) parts.push(`${lib.off.length} off`);
  if (lib.broken.length) parts.push(`${lib.broken.length} to fix`);
  return parts.join(" · ");
}

/** The two files Add hands to `install_plugin_files_cmd`, under the plugin's own folder name. */
export function installFiles(p: StorePlugin): { path: string; text: string }[] {
  if (!p.html) return [];
  return [
    { path: `${p.id}/lensplugin.json`, text: JSON.stringify(p.manifest, null, 2) },
    { path: `${p.id}/${p.manifest.entry}`, text: p.html },
  ];
}

/** Problems in a catalogue, for the tests and the generator: [] means it is sound. */
export function catalogProblems(catalog: PluginCatalog, bundled: readonly BundledPlugin[]): string[] {
  const out: string[] = [];
  const cats = new Set(catalog.categories.map((c) => c.id));
  const seen = new Set<string>();
  const byId = new Map(bundled.map((b) => [b.id, b]));
  for (const row of catalog.plugins as PluginCatalogEntry[]) {
    if (seen.has(row.id)) out.push(`${row.id}: listed twice`);
    seen.add(row.id);
    if (!cats.has(row.category)) out.push(`${row.id}: unknown category '${row.category}'`);
    if (!row.tagline.trim() || row.tagline.length > 60) out.push(`${row.id}: tagline must be 1 to 60 characters`);
    if (/[.!]$/.test(row.tagline.trim())) out.push(`${row.id}: tagline is a label, no full stop`);
    const b = byId.get(row.id);
    if (!b) {
      out.push(`${row.id}: no bundled files`);
      continue;
    }
    if (b.manifest.id !== row.id) out.push(`${row.id}: manifest id is '${b.manifest.id}'`);
    if (row.trust === "campton" && row.maker !== "Campton") out.push(`${row.id}: first-party plugins are made by Campton`);
  }
  return out;
}
