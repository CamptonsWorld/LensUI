// Lens Music's appearance (Settings › Music › Appearance, 2026-12-09): each choice is a data
// attribute on the window's root that src/music/looks.css reads. Unknown values fall back to the
// default look, which is the window as it was before these settings. Tested in musicLooks.test.ts.
import type { MusicConfig } from "./api";

export const LOOK_CHOICES = {
  lookBackground: [["art", "The cover"], ["theme", "Your theme"], ["plain", "Plain"]],
  lookSize: [["small", "Small"], ["normal", "Normal"], ["large", "Large"]],
  lookFont: [["lens", "Lens"], ["system", "Windows"], ["rounded", "Rounded"]],
  lookCover: [["rounded", "Rounded"], ["square", "Square"], ["round", "Round"]],
  lookRows: [["comfortable", "Comfortable"], ["compact", "Compact"]],
} as const;
export type LookKey = keyof typeof LOOK_CHOICES;
/** The window as it looked before these settings. */
export const LOOK_DEFAULT: Record<LookKey, string> = { lookBackground: "art", lookSize: "normal", lookFont: "lens", lookCover: "rounded", lookRows: "comfortable" };

/** The saved value if it's one of the choices, else the default look's. */
export function lookValue(cfg: Partial<MusicConfig> | null | undefined, key: LookKey): string {
  const v = cfg?.[key];
  const list = LOOK_CHOICES[key] as readonly (readonly [string, string])[];
  return list.some(([id]) => id === v) ? (v as string) : LOOK_DEFAULT[key];
}

/** The window root's attributes; the default look sets none, so nothing changes for it. */
export function lookAttrs(cfg: Partial<MusicConfig> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const set = (attr: string, key: LookKey) => {
    const v = lookValue(cfg, key);
    if (v !== LOOK_DEFAULT[key]) out[attr] = v;
  };
  set("data-bg", "lookBackground");
  set("data-size", "lookSize");
  set("data-font", "lookFont");
  set("data-cover", "lookCover");
  set("data-rows", "lookRows");
  return out;
}
