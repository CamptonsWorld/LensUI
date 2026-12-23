import { invoke } from "@tauri-apps/api/core";
import { applyThemePack, packByAlias } from "../themes/packs";
import type { LensConfig } from "../types/lens";

export interface ParsedDesktopAction {
  id: string;
  label: string;
  category: "audio" | "display" | "theme" | "window" | "desktop" | "shell" | "media";
  color: string;
  run: (ctx: {
    config: LensConfig;
    updateConfig: (next: LensConfig) => Promise<void> | void;
  }) => Promise<string>;
}

interface AudioAppSession {
  pid: number;
  name: string;
  volume: number;
  muted: boolean;
}

/** Things that are muted, but aren't an app's name. */
const NOT_APPS = /^(?:(?:this|that|these|those|all|any|every|a|an) .+|sounds?|audio|volume|system|all|master|notifications?|alerts?|mic|microphone|me|myself|it|this|that|everything|tv|tabs?|pc|computer|calls?|windows?)$/;

/** A whole number from `low` to `high`, or null: "140% volume" isn't a level. */
function level(digits: string | undefined, low: number, high: number): number | null {
  const n = Number(digits);
  return digits && Number.isInteger(n) && n <= high ? Math.max(low, n) : null;
}

/**
 * One clause of a command. Every pattern is a whole phrase, so a search that only has a command's
 * words in it ("3 screen setup", "set a hot corner") stays a search.
 */
function parseSingleClause(rawClause: string, idx: number): ParsedDesktopAction | null {
  const p = rawClause.trim().toLowerCase().replace(/[.!?]+$/, "").replace(/^(?:please|(?:can|could) you(?: please)?)\s+/, "").replace(/\s+please$/, "").replace(/\s+/g, " ");
  if (!p) return null;

  // 1. All sound: "mute", "unmute the volume"
  const mute = p.match(/^(mute|unmute)(?: (?:the |my |all )?(?:audio|sounds?|volume|system|master|pc|everything|all))?$/);
  if (mute) {
    const on = mute[1] === "mute";
    return {
      id: `nl-mute-${idx}`,
      label: on ? "Mute Master Volume" : "Unmute Master Volume",
      category: "audio",
      color: "#38BDF8",
      run: async () => {
        await invoke("set_mute_cmd", { muted: on });
        return on ? "Master audio muted" : "Master audio unmuted";
      },
    };
  }

  // 2. One app's sound: "mute chrome", "unmute spotify"
  const appMute = p.match(/^(mute|unmute) (?:the |my )?([a-z0-9._ -]{2,28}?)(?: app)?$/);
  if (appMute && !NOT_APPS.test(appMute[2].trim())) {
    const on = appMute[1] === "mute";
    const targetApp = appMute[2].trim();
    return {
      id: `nl-appmute-${idx}`,
      label: `${on ? "Mute" : "Unmute"} ${targetApp}`,
      category: "audio",
      color: "#38BDF8",
      run: async () => {
        const sessions = await invoke<AudioAppSession[]>("list_audio_sessions_cmd").catch(() => []);
        const matched = sessions.filter((s) => s.name.toLowerCase().includes(targetApp));
        if (matched.length === 0) return `No active audio session for "${targetApp}"`;
        await Promise.all(matched.map((s) => invoke("set_app_mute_cmd", { pid: s.pid, muted: on })));
        return `${on ? "Muted" : "Unmuted"} ${matched[0].name}`;
      },
    };
  }

  // 3. Brightness: "brightness 40", "40% brightness", "screen 40%"
  const bright =
    p.match(/^(?:set )?(?:the |my )?(?:screen )?brightness (?:to |at )?(\d{1,3}) ?(?:%|percent)?$/) ??
    p.match(/^(\d{1,3}) ?(?:%|percent)? (?:screen )?brightness$/) ??
    p.match(/^screen (?:to |at )?(\d{1,3}) ?(?:%|percent)$/);
  if (bright) {
    const pct = level(bright[1], 5, 100);
    if (pct === null) return null;
    return {
      id: `nl-bright-${idx}`,
      label: `Brightness → ${pct}%`,
      category: "display",
      color: "#FBBF24",
      run: async () => {
        await invoke("set_brightness_cmd", { level: pct });
        return `Brightness set to ${pct}%`;
      },
    };
  }

  // 4. Volume: "volume 80", "80% volume", "sound 40%"
  const vol =
    p.match(/^(?:set )?(?:the |my )?(?:volume|vol) (?:to |at )?(\d{1,3}) ?(?:%|percent)?$/) ??
    p.match(/^(\d{1,3}) ?(?:%|percent)? (?:volume|vol)$/) ??
    p.match(/^(?:set )?(?:the |my )?(?:sound|audio) (?:to |at )?(\d{1,3}) ?(?:%|percent)$/);
  if (vol) {
    const pct = level(vol[1], 0, 100);
    if (pct === null) return null;
    return {
      id: `nl-vol-${idx}`,
      label: `Volume → ${pct}%`,
      category: "audio",
      color: "#38BDF8",
      run: async () => {
        await invoke("set_volume_cmd", { level: pct });
        return `Volume set to ${pct}%`;
      },
    };
  }

  // 5. Night light: "night light on", "turn off the night light", "night light 60%"
  const night = p.match(/^(?:turn )?(?:the )?night ?light (on|off)$/) ?? p.match(/^(?:turn |switch )?(on|off|enable|disable) (?:the )?night ?light$/);
  const warmth = p.match(/^(?:set )?(?:the )?(?:night ?light|warmth) (?:to |at )?(\d{1,3}) ?(?:%|percent)$/);
  if (night || warmth) {
    const off = night?.[1] === "off" || night?.[1] === "disable";
    const strength = off ? 0 : warmth ? level(warmth[1], 10, 100) : 55;
    if (strength === null) return null;
    return {
      id: `nl-night-${idx}`,
      label: off ? "Night Light Off" : `Night Light → ${strength}%`,
      category: "display",
      color: "#FB923C",
      run: async () => {
        await invoke("set_night_light_cmd", { enabled: !off, warmth: strength });
        return off ? "Night Light disabled" : `Night Light enabled (${strength}%)`;
      },
    };
  }

  // 6. Windows side by side: "tile windows", "tile grid", "organise my windows", "split windows"
  const layout = layoutOf(p);
  if (layout) {
    const niceLabel = {
      grid: "Tile 2×2 Quad Grid",
      thirds: "Tile 3 Columns",
      split: "Tile 50/50 Split",
      "smart-group": "Smart Organize Windows",
      "focus-stack": "Tile Master-Stack",
    }[layout];
    return {
      id: `nl-tile-${idx}`,
      label: niceLabel,
      category: "window",
      color: "#34D399",
      run: async () => invoke<string>("tile_windows_cmd", { layout }),
    };
  }

  // 7. Window opacity: "80% opacity", "opacity 70", "glass 60%"
  const opacity =
    p.match(/^(?:set )?(?:the )?(?:window |glass )?opacity (?:to |at )?(\d{2,3}) ?(?:%|percent)?$/) ??
    p.match(/^(\d{2,3}) ?(?:%|percent) (?:opacity|glass)$/) ??
    p.match(/^glass (?:to |at )?(\d{2,3}) ?(?:%|percent)$/);
  if (opacity) {
    const pct = level(opacity[1], 40, 100);
    if (pct === null) return null;
    return {
      id: `nl-opacity-${idx}`,
      label: `Window Opacity → ${pct}%`,
      category: "theme",
      color: "#A78BFA",
      run: async ({ config, updateConfig }) => {
        await updateConfig({ ...config, theme: { ...config.theme, glassOpacity: pct / 100 } });
        return `Window opacity set to ${pct}%`;
      },
    };
  }

  // 8. Corners: "sharp corners", "round corners", "12px corners", "corners 12"
  const corner = p.match(/^(sharp|square|round|rounded) corners$/);
  const px = p.match(/^(\d{1,2}) ?px (?:corners|roundness)$/) ?? p.match(/^(?:corners|roundness) (?:to |at )?(\d{1,2}) ?(?:px)?$/);
  if (corner || px) {
    const radius = px ? level(px[1], 0, 20) : /^s/.test(corner?.[1] ?? "") ? 4 : 16;
    if (radius === null) return null;
    return {
      id: `nl-radius-${idx}`,
      label: `Window Roundness → ${radius}px`,
      category: "theme",
      color: "#A78BFA",
      run: async ({ config, updateConfig }) => {
        await updateConfig({ ...config, theme: { ...config.theme, borderRadius: radius } });
        return `Corner roundness set to ${radius}px`;
      },
    };
  }

  // 9. A theme by name, with the word that says it is one: "catppuccin theme", "use the nord colours"
  const themed = p.match(/^(?:(?:use|apply|switch to|change to|set) )?(?:the )?(.+?) (?:theme|theme pack|pack|colours|colors)$/) ?? p.match(/^theme (?:to )?(.+)$/);
  const pack = themed ? packByAlias(themed[1]) : undefined;
  if (pack) {
    return {
      id: `nl-theme-${idx}`,
      label: `${pack.label} Theme`,
      category: "theme",
      color: pack.accent === "#FAFAFA" ? "#A78BFA" : pack.accent,
      run: async ({ config, updateConfig }) => {
        await updateConfig(applyThemePack(config, pack.id));
        return `Applied ${pack.label} Theme`;
      },
    };
  }

  // 10. Windows' own desktops: "next desktop", "desktop left", "new desktop"
  const desk =
    p.match(/^(?:(?:go to|switch to) )?(?:the )?(next|previous|prev|left|right) (?:virtual )?desktop$/) ??
    p.match(/^(?:virtual )?desktop (left|right)$/) ??
    p.match(/^(?:(?:open|add|make|create) )?(?:a )?(new) (?:virtual )?desktop$/);
  if (desk) {
    const direction = desk[1] === "new" ? "new" : /^(?:p|left)/.test(desk[1]) ? "prev" : "next";
    return {
      id: `nl-vdesk-${idx}`,
      label: direction === "new" ? "New Virtual Desktop" : direction === "prev" ? "Previous Desktop" : "Next Desktop",
      category: "desktop",
      color: "#60A5FA",
      run: async () => {
        await invoke("switch_virtual_desktop_cmd", { direction });
        return `Switched virtual desktop (${direction})`;
      },
    };
  }

  // 11. What's playing: "play music", "pause", "next track"
  const skip = p.match(/^(next|skip|previous|prev) (?:the |this )?(?:track|song)$/);
  if (skip || /^(?:pause|(?:play|pause|resume|stop) (?:the )?(?:music|media|song|track))$/.test(p)) {
    const action = !skip ? "play_pause" : skip[1].startsWith("p") ? "prev" : "next";
    return {
      id: `nl-media-${idx}`,
      label: action === "next" ? "Next Track" : action === "prev" ? "Previous Track" : "Play / Pause Media",
      category: "media",
      color: "#1DB954",
      run: async () => {
        await invoke("media_control_cmd", { action });
        return `Media: ${action.replace("_", "/")}`;
      },
    };
  }

  // 12. The Windows taskbar: "hide the taskbar", "show the windows taskbar"
  const bar = p.match(/^(hide|show) (?:the |my )?(?:windows )?taskbar$/);
  if (bar) {
    const hide = bar[1] === "hide";
    return {
      id: `nl-taskbar-${idx}`,
      label: hide ? "Hide Windows Taskbar" : "Show Windows Taskbar",
      category: "shell",
      color: "#94A3B8",
      run: async ({ config, updateConfig }) => {
        await updateConfig({ ...config, func: { ...config.func, hideNativeTaskbar: hide } });
        return hide ? "Windows Taskbar hidden" : "Windows Taskbar restored";
      },
    };
  }

  return null;
}

type Layout = "grid" | "thirds" | "split" | "smart-group" | "focus-stack";

function layoutOf(p: string): Layout | null {
  if (/^(?:tile|arrange|organi[sz]e|tidy(?: up)?) (?:my |the |all )?windows$/.test(p) || /^smart (?:group|organi[sz]e)(?: windows)?$/.test(p)) return "smart-group";
  const m = p.match(/^(?:tile|arrange|split|snap)(?: (?:my |the )?windows?)? ?(?:in |into |to )?(?:an? )?(grid|quads?|2x2|thirds|(?:3 |three )?columns|split|halves|side by side|focus stack)?$/);
  if (!m) return p === "focus stack" ? "focus-stack" : null;
  const how = m[1];
  if (!how) return /^split (?:my |the )?windows?$/.test(p) ? "split" : null;
  if (how === "focus stack") return "focus-stack";
  if (/^(?:grid|quad|2x2)/.test(how)) return "grid";
  return /thirds|columns/.test(how) ? "thirds" : "split";
}

/**
 * A short list of commands read in this window, with no Lens Core: for Lens search where Lens may not
 * act for the person (Settings › Lens Magic), for an AI app's request once the person has approved it,
 * and for the agent chat. Everywhere else Lens Core reads the sentence (src-tauri/src/ai/intent.rs).
 */
export function parseNaturalLanguageActions(query: string): ParsedDesktopAction[] {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];
  const clauses = trimmed
    .split(/\s*(?:,|;|\band\b|\bthen\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const actions = clauses.map(parseSingleClause);
  // Half of what was asked is not what was asked.
  return actions.every((a) => a !== null) ? actions : [];
}

export async function executeNaturalLanguagePlan(
  query: string,
  actions: ParsedDesktopAction[],
  config: LensConfig,
  updateConfig: (next: LensConfig) => Promise<void> | void,
  source = "search-router"
): Promise<string[]> {
  let latestConfig = config;
  const wrappedUpdate = async (next: LensConfig) => {
    latestConfig = next;
    await updateConfig(next);
  };

  const results: string[] = [];
  for (const act of actions) {
    try {
      const msg = await act.run({ config: latestConfig, updateConfig: wrappedUpdate });
      results.push(msg);
    } catch (e) {
      results.push(`${act.label}: ${String(e)}`);
    }
  }

  const summary = results.join(" · ");
  invoke("push_notification_cmd", {
    title: "Lens",
    body: summary,
    appName: "Lens",
    category: "agent",
  }).catch(() => {});

  // Log accepted plan to local DPO dataset (dpo_pairs.jsonl)
  invoke("record_dpo_pair_cmd", {
    prompt: query.trim(),
    chosen: actions.map((a) => a.label).join(" -> "),
    rejected: "no_op",
    source,
  }).catch(() => {});

  return results;
}
