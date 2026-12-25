// Lens Buddy on the parity harness: Lens Core, mocked, with three calls answered here. Opening a
// window has no meaning in a browser page, so "open the Lens Buddy studio" asks the page to show its
// studio view instead (tools/parity/buddy/entry.tsx listens). The Claude plan brain's two calls are
// answered from the address, so each step of its setup can be pictured: there is no Claude Code
// behind a mocked Lens. Everything else is the shared mock's.
import { invoke as mocked } from "../mock/core";

export * from "../mock/core";

// The shared mock keeps the window buttons in the order its own suites picture. Lens ships them
// Yellow, Green, Red (src-tauri/src/config.rs), and the Buddy is shown in Lens as it ships.
void mocked("save_config_patch_cmd", { patch: { windowControls: { order: "yellow-green-red" } } });

/** The page-level event that stands in for a window opening. */
export const OPEN_EVENT = "lens-buddy-harness:open";

/**
 * Claude Code as `?plan=` asks for it: get (not on this PC, the default, which is also the truth
 * for a browser page), npm (only an npm copy), signin (there, not signed in), ready (signed in with
 * a Claude plan), other (signed in another way), unknown (Lens couldn't find out).
 */
export function planFrom(asked: string | null): { installed: boolean; npmOnly: boolean; signedIn: boolean; otherSignIn: boolean } | null {
  const none = { installed: false, npmOnly: false, signedIn: false, otherSignIn: false };
  switch (asked) {
    case "npm": return { ...none, npmOnly: true };
    case "signin": return { ...none, installed: true };
    case "ready": return { ...none, installed: true, signedIn: true };
    case "other": return { ...none, installed: true, otherSignIn: true };
    case "unknown": return null;
    default: return none;
  }
}

const bigNow = (): number => Number(new URLSearchParams(location.search).get("big") ?? 1);

export async function invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (cmd === "open_surface" && args?.label === "buddy") {
    window.dispatchEvent(new CustomEvent(OPEN_EVENT));
    return null as T;
  }
  // The switch that puts it on the desktop: there is no desktop here, so only where a picture asks.
  if (cmd === "buddy_desk") {
    const asked = new URLSearchParams(location.search), desk = asked.get("desk");
    return (desk === null ? null : { on: desk === "1", filmed: false, big: bigNow(), follows: asked.has("follows") }) as T;
  }
  // Which edge of the screen it peeks out from and how big it is, where a picture asks. A page that films it says how it is by then, and hears where it can be clicked (__deskHit).
  if (cmd === "buddy_desk_hit") {
    const now = (window as { __deskHit?: (told: unknown) => unknown }).__deskHit?.(args);
    if (now) return now as T;
    const asked = new URLSearchParams(location.search), side = asked.get("side"), under = asked.has("under");
    return (side || under || bigNow() !== 1 ? { shown: true, away: false, quiet: false, side, big: bigNow(), under } : null) as T;
  }
  // Sent somewhere it says that it is on its way, or what a picture asks for. A page that films it takes it there (__deskGo).
  if (cmd === "buddy_desk_go") return ((window as { __deskGo?: (to: unknown) => string }).__deskGo?.(args) ?? new URLSearchParams(location.search).get("went") ?? "goes") as T;
  // Asked about something in an app, with entry.tsx's `shows`: what that says Lens has found there.
  if (cmd === "pc_show") {
    const news = new URLSearchParams(location.search).get("shows");
    return (news ? { loose: false, news: JSON.parse(news) } : null) as T;
  }
  if (cmd === "pc_show_say") return true as T;
  // The same with what they showed Lens how to do (`watches`): what comes of whatever they say about it.
  if (cmd === "pc_watch") return JSON.parse(new URLSearchParams(location.search).get("watches") || "null") as T;
  if (cmd === "pc_watch_now") return null as T;
  if (cmd === "claude_plan_status") return planFrom(new URLSearchParams(location.search).get("plan")) as T;
  // Claude Code's sign-in is a window of its own on a PC. Here there is nothing to open.
  if (cmd === "claude_plan_sign_in") return null as T;
  return mocked<T>(cmd, args);
}
