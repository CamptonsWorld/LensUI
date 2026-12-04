// What the store's Games, Themes and Wallpapers sections list, built from what Lens really ships:
// the Lens Arcade games (src/arcade/games.ts), the featured looks (src/themes/featured.ts), the
// living wallpapers (src/playground/living/themes.ts) and the Backdrop Lab presets
// (src/studio/backdrop/engine/presets.ts). No React, no Tauri: store.test.ts checks every list.
//
// None of these is installed from the store. Each section opens the one place Lens already uses
// them, so there is never a second way to apply a theme or a wallpaper.
import { ARCADE_GAMES, type GameId } from "../arcade/games";
import { FEATURED_LOOKS, lookPack } from "../themes/featured";
import type { ThemePack } from "../themes/packs";
import { LIVING_PAINTERS } from "../playground/living/themes";
import { PRESETS, type PresetGroup } from "../studio/backdrop/engine/presets";

export interface StoreGame {
  id: GameId;
  name: string;
  line: string;
  /** How you play it, in plain words. */
  how: string;
}

/** Lens Arcade's games, in the Arcade's own order and words. */
export function storeGames(): StoreGame[] {
  return ARCADE_GAMES.map((g) => ({ ...g }));
}

export interface StoreLook {
  id: string;
  name: string;
  /** The look's one-line character, as the theme gallery shows it. */
  line: string;
  pack: ThemePack;
}

/** The twelve featured looks, in the gallery's order. */
export function storeLooks(): StoreLook[] {
  return FEATURED_LOOKS.map((look) => {
    const pack = lookPack(look);
    return { id: look.id, name: pack.label, line: look.character, pack };
  });
}

export interface StoreLiving {
  id: string;
  name: string;
  line: string;
}

/** The living wallpapers the Wallpaper picker lists (the real sky, Sun and Moon). */
export function storeLivingWallpapers(): StoreLiving[] {
  return LIVING_PAINTERS.map((p) => ({ id: p.id, name: p.name, line: p.blurb }));
}

export interface StoreBackdrop {
  id: string;
  name: string;
  group: PresetGroup;
  /** The preset's own colour stops, darkest first as the preset lists them. */
  colours: string[];
}

/** Groups shown in the store: Lens's own, then the soft, nature and glass sets. Looks and Packs
 *  are drawn from themes and live with the themes. */
const BACKDROP_GROUPS: PresetGroup[] = ["Lens", "Soft", "Nature", "Glass"];

/** Backdrop Lab's built-in presets, up to `perGroup` from each group, in the Lab's own order. */
export function storeBackdrops(groups: PresetGroup[] = BACKDROP_GROUPS, perGroup = 4, limit = 12): StoreBackdrop[] {
  const out: StoreBackdrop[] = [];
  for (const g of groups) {
    for (const p of PRESETS.filter((x) => x.group === g).slice(0, perGroup)) {
      out.push({ id: p.id, name: p.name, group: p.group, colours: p.state.stops.map((s) => s.color) });
    }
  }
  return out.slice(0, limit);
}

/** Counts for the Overview's Browse tiles. */
export function extrasCounts(): { games: number; themes: number; wallpapers: number } {
  return { games: ARCADE_GAMES.length, themes: FEATURED_LOOKS.length, wallpapers: LIVING_PAINTERS.length + storeBackdrops().length };
}
