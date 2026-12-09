// The store's sections: one list that both the Lens Apps window (its left rail, StoreNav) and
// Lens Browser's left pane draw from, so the two can never disagree on names, order or icons.
// docs/plans/plugins.md §5.4 and §5.5.
import { Compass, Gamepad2, Image, LayoutGrid, Library, Palette, Puzzle, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { ARCADE_ON } from "../features";

export type StoreSectionId = "overview" | "apps" | "plugins" | "games" | "wallpapers" | "themes" | "library";

export interface StoreSection {
  id: StoreSectionId;
  label: string;
  /** The Lucide icon's name, for a host that draws its own icons. */
  icon: string;
  Icon: LucideIcon;
}

const ALL_SECTIONS: StoreSection[] = [
  { id: "overview", label: "Overview", icon: "compass", Icon: Compass },
  { id: "apps", label: "Apps", icon: "layout-grid", Icon: LayoutGrid },
  { id: "plugins", label: "Plugins", icon: "puzzle", Icon: Puzzle },
  { id: "games", label: "Games", icon: "gamepad-2", Icon: Gamepad2 },
  { id: "wallpapers", label: "Wallpapers", icon: "image", Icon: Image },
  { id: "themes", label: "Themes", icon: "palette", Icon: Palette },
  { id: "library", label: "Library", icon: "library", Icon: Library },
];

/** The sections this build shows. Games lists only the Lens Arcade's games, so it goes while the
 *  Arcade is hidden (src/features.ts, ARCADE_ON). */
export const STORE_SECTIONS: StoreSection[] = ALL_SECTIONS.filter((s) => s.id !== "games" || ARCADE_ON);

const IDS = new Set<string>(STORE_SECTIONS.map((s) => s.id));

export const isStoreSection = (v: unknown): v is StoreSectionId => typeof v === "string" && IDS.has(v);

export const sectionLabel = (id: StoreSectionId): string => STORE_SECTIONS.find((s) => s.id === id)?.label ?? "Lens Apps";

/**
 * A view id from before the sections, or a URL `view=` value, as a section. Old names keep
 * working: "discover" was the Apps tab, "updates" opens the Library. Anything unknown is undefined
 * so the caller picks its own default.
 */
export function sectionFromView(v: string | null | undefined): StoreSectionId | undefined {
  if (!v) return undefined;
  const s = v.trim().toLowerCase();
  if (s === "discover" || s === "home") return "apps";
  if (s === "updates") return "library";
  if (s === "looks") return "themes";
  if (s === "arcade") return ARCADE_ON ? "games" : undefined;
  return isStoreSection(s) ? s : undefined;
}

/** Where a store opens when nothing names a section: a plugin link opens Plugins, an app link
 *  opens behind Apps, and otherwise the Overview. */
export function startSection(opts: { view?: string | null; app?: string | null; plugin?: string | null }): StoreSectionId {
  return sectionFromView(opts.view) ?? (opts.plugin ? "plugins" : opts.app ? "apps" : "overview");
}

/** The section `delta` rows away, wrapping at both ends (the arrow keys on the rail). */
export function stepSection(from: StoreSectionId, delta: number): StoreSectionId {
  const i = STORE_SECTIONS.findIndex((s) => s.id === from);
  const n = STORE_SECTIONS.length;
  return STORE_SECTIONS[(((i < 0 ? 0 : i) + delta) % n + n) % n].id;
}

/** Which way content moves when the section changes: down the list comes from the right. */
export function sectionDirection(from: StoreSectionId, to: StoreSectionId): "fwd" | "back" {
  const at = (id: StoreSectionId) => STORE_SECTIONS.findIndex((s) => s.id === id);
  return at(to) >= at(from) ? "fwd" : "back";
}

// ---------------------------------------------------------------------------------------------
// Badges: the Library's update count, published by the mounted <LensApps> (which owns the apps
// controller) so a host that draws its own nav shows the same number without a second controller.
// ---------------------------------------------------------------------------------------------

export interface StoreBadges {
  /** Apps on this PC with an update waiting. */
  library: number;
}

const NO_BADGES: StoreBadges = { library: 0 };
let badges: StoreBadges = NO_BADGES;
const listeners = new Set<() => void>();

/** Called by LensApps when its count changes. A value equal to the current one is ignored. */
export function publishStoreBadges(next: StoreBadges): void {
  if (next.library === badges.library) return;
  badges = { library: next.library };
  for (const l of listeners) l();
}

/** The current badges (tests, and a host outside React). */
export const storeBadges = (): StoreBadges => badges;

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** `{ library }`: the update count of the Lens Apps mounted in this window (0 before it loads). */
export function useStoreBadges(): StoreBadges {
  return useSyncExternalStore(subscribe, storeBadges, () => NO_BADGES);
}
