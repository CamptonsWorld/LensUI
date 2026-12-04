// The store's view of a plugin: the catalogue row (catalog/plugins/catalog.json) joined with the
// plugin's own manifest and file. Apps keep their own types in src/apps/types.ts; the store shows
// both, and docs/plans/plugins.md says why they stay two things.
import type { PluginManifest } from "../plugins/types";

/** Who stands behind a plugin. Only "campton" and "file" exist until the checked registry lands. */
export type PluginTrust =
  /** Made by Campton and shipped inside Lens: the same release, the same signature. */
  | "campton"
  /** Someone else's, read and pinned by Lens before it was listed. (Wave 3.) */
  | "checked"
  /** Added from a folder or a .zip on this PC. Lens has not read it. */
  | "file";

/** How much room a widget wants on a dashboard grid (the Widget Drawer and Lens Browser's dashboard). */
export type PluginSize = "small" | "wide";

export interface PluginCategory {
  id: string;
  title: string;
}

/** One row of catalog/plugins/catalog.json. */
export interface PluginCatalogEntry {
  id: string;
  /** Folder with lensplugin.json and index.html, relative to the repo root. */
  dir: string;
  category: string;
  /** What you get, in one short line. Shown on the row instead of the manifest's description. */
  tagline: string;
  /** A glyph id from src/store/glyphs.ts, drawn on the Lens app tile (DESIGN.md §3.7). */
  icon: string;
  trust: PluginTrust;
  maker: string;
  size: PluginSize;
  /** Shown on the "Made by Campton" shelf, in this order. */
  featured?: number;
  /** Extra words search should match ("stopwatch", "ram"). */
  keywords?: string[];
}

export interface PluginCatalog {
  version: number;
  updated: string;
  categories: PluginCategory[];
  plugins: PluginCatalogEntry[];
}

/** A plugin as the store shows it. */
export interface StorePlugin extends PluginCatalogEntry {
  manifest: PluginManifest;
  /** The plugin's single file, bundled so Add works offline. Absent for plugins added from a file. */
  html?: string;
}

/**
 * Where a plugin stands on this PC.
 *  - available: in the store, not on this PC
 *  - off:       on this PC, switched off
 *  - on:        running in its slot
 *  - broken:    on this PC, but its files no longer pass the checks
 */
export type PluginStatus = "available" | "off" | "on" | "broken";

/** What the action pill on a plugin row does next. */
export type PluginPill = "add" | "turnOn" | "on" | "fix";
