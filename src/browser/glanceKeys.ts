// Keys while a link preview (Glance) covers the page. The page under it is out of sight, so nothing
// may reach it: Ctrl+W used to close that hidden tab.

/** What Lens does with a shortcut while a preview is open. */
export type GlanceKey =
  /** Close the preview, and that's all. */
  | "close"
  /** Open the page in the preview as a tab. */
  | "open"
  /** The 5-second summary. */
  | "summary"
  /** Close the preview, then do what the key does (another tab, the address bar, a list). */
  | "leave"
  /** It would act on the hidden page: do nothing. */
  | "ignore";

const HIDDEN_PAGE = new Set([
  "f5", "ctrl+r", "ctrl+f5", "ctrl+shift+r", "ctrl+f", "f3", "shift+f3", "ctrl+g", "ctrl+shift+g",
  "ctrl+=", "ctrl++", "ctrl+shift++", "ctrl+shift+=", "ctrl+-", "ctrl+shift+_", "ctrl+0",
  "ctrl+p", "ctrl+d", "ctrl+shift+s", "ctrl+shift+x", "ctrl+shift+u", "ctrl+shift+c", "ctrl+shift+i", "ctrl+shift+j", "f12",
  "alt+left", "alt+right",
]);

export function glanceKey(key: string): GlanceKey | null {
  if (key === "esc" || key === "ctrl+w") return "close";
  if (key === "enter") return "open";
  if (key === "s") return "summary";
  if (key === "ctrl-up" || key === "f11" || key === "ctrl+shift+w") return null; // the window's own
  return HIDDEN_PAGE.has(key) ? "ignore" : "leave";
}
