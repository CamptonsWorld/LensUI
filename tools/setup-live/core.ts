// Setup's backend for the real Lens windows it shows (docs/plans/startup-lab.md › Real demos): the
// website's mocks chained into one (tools/site/live/app-core.ts), so nothing on the PC is read or
// changed. What a demo would change for real goes up to the setup page as {lens:"act"}, and setup
// writes it only when the person presses Finish (the Backdrop Lab's wallpaper, for one).
import { invoke as chainInvoke } from "../parity/cleaner/mockCore";
export { convertFileSrc, isTauri } from "../parity/mock/core";

const W = globalThis as any;
/** Icons the setup page sends for the person's own pinned apps (path, lower case → data URL). */
export const ICONS: Record<string, string> = (W.__setupIcons ??= {});
const up = (m: unknown) => {
  try {
    window.parent?.postMessage(m, location.origin);
  } catch {
    /* no host */
  }
};
const TO_SETUP = new Set(["set_wallpaper_settings_cmd", "open_surface", "toggle_surface", "hide_surface", "close_surface", "launch_app_cmd"]);
/** `?quiet=1`: a fresh desktop, with no open windows and nothing playing (the desktop preview). */
const QUIET = typeof location !== "undefined" && new URLSearchParams(location.search).has("quiet");
const QUIET_ANSWERS: Record<string, unknown> = {
  get_running_windows: [],
  get_window_list_cmd: [],
  music_now: null,
  get_notification_center_cmd: null,
  get_media_now_playing_cmd: { hasSession: false, isPlaying: false, title: "", artist: "", album: "", sourceApp: "", thumbnailDataUrl: null, positionMs: 0, durationMs: 0, updatedMs: 0, canSeek: false },
};
export const calls: string[] = [];
export async function invoke<T = any>(cmd: string, args?: any): Promise<T> {
  calls.push(cmd);
  if (cmd === "get_icon_for_path") {
    const hit = ICONS[String(args?.path ?? "").toLowerCase()];
    if (hit) return hit as T;
  }
  if (QUIET && cmd in QUIET_ANSWERS) return QUIET_ANSWERS[cmd] as T;
  if (TO_SETUP.has(cmd)) up({ lens: "act", cmd, args: args ?? {} });
  if (cmd === "set_wallpaper_settings_cmd") {
    W.__setupWallpaper = args?.settings;
    return null as T;
  }
  if (cmd === "get_wallpaper_state_cmd" && W.__setupWallpaper) {
    const st: any = await (chainInvoke as any)(cmd, args);
    return { ...(st ?? {}), settings: W.__setupWallpaper } as T;
  }
  return (await (chainInvoke as any)(cmd, args)) as T;
}
export const transformCallback = () => 0;
export class Channel<T = unknown> {
  onmessage: (m: T) => void = () => {};
}
