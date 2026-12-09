// Immersive's looks (docs/plans/lens-music.md §Immersive looks). The choice is kept on this PC.

export type ImmersiveLook = "split" | "picture" | "lyrics" | "cover";

/** In the order the switcher shows them, with the words it says. */
export const LOOKS: { id: ImmersiveLook; label: string }[] = [
  { id: "split", label: "Cover and lyrics" },
  { id: "picture", label: "Full picture" },
  { id: "lyrics", label: "Lyrics only" },
  { id: "cover", label: "Cover only" },
];

const KEY = "lens.music.immersiveLook.v1";

export function isLook(v: unknown): v is ImmersiveLook {
  return LOOKS.some((l) => l.id === v);
}

export function loadLook(): ImmersiveLook {
  try {
    const v = localStorage.getItem(KEY);
    return isLook(v) ? v : "split";
  } catch {
    return "split"; // storage blocked: the first look
  }
}

export function saveLook(v: ImmersiveLook): void {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // storage blocked: the look still changes for this visit
  }
}

/** The next look (the M key). */
export function nextLook(v: ImmersiveLook): ImmersiveLook {
  const i = LOOKS.findIndex((l) => l.id === v);
  return LOOKS[(i + 1) % LOOKS.length].id;
}

/** Whether a look shows lyrics at all (Cover only never does). */
export function lookShowsLyrics(v: ImmersiveLook): boolean {
  return v !== "cover";
}
