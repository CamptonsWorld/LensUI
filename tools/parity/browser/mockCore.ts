// Parity mock for Lens Browser: base harness mock plus browser and AI commands.
import { invoke as baseInvoke } from "../mock/core";
// The Lens Store opens inside the browser: its commands answer with the apps harness's sample data.
import { invoke as appsInvoke } from "../apps/mockCore";
export { convertFileSrc, isTauri } from "../mock/core";

const extra: Record<string, (a: any) => any> = {
  browser_state: () => (globalThis as any).__lensBrowserView,
  browser_history_search: () => (globalThis as any).__lensSuggest ?? [],
  browser_set_viewport: () => null,
  browser_set_overlay: () => null,
  browser_events: () => [],
  // AAA pass: toolbar state, downloads, per-item import, receipts.
  browser_page: () => (globalThis as any).__lensPageStatus ?? { canBack: true, canForward: false, ready: "complete", error: "", hasVideo: false },
  browser_history_nav: () => null,
  browser_history_remove: () => null,
  browser_history_clear: () => null,
  browser_downloads_clear: (a) => ((globalThis as any).__lensBrowserView?.downloads ?? []).filter((d: any) => d.state === "downloading" || (a.id != null && d.id !== a.id)),
  browser_download_reveal: () => null,
  browser_tab_duplicate: () => (globalThis as any).__lensBrowserView,
  browser_zoom: (a) => a.zoom,
  browser_archived: () => [],
  browser_import_items: () => (globalThis as any).__lensImportItems ?? { bookmarks: [], tabs: [], truncated: false, defaults: {} },
  browser_import_receipts: () => (globalThis as any).__lensImportReceipts ?? [],
  browser_import_undo: () => (globalThis as any).__lensBrowserView,
  shelf_add: () => "s9",
  // Split view: "with" pairs two tabs and "close" separates them, so dropping a tab on a tab in
  // the left pane shows the pair row (docs/plans/tab-pairs.md).
  browser_split: (a) => {
    const g = globalThis as any;
    const v = g.__lensBrowserView;
    if (!v || (a.action !== "with" && a.action !== "close")) return v;
    const ids = [a.tab, a.other].filter(Boolean);
    const splits = (v.state.splits ?? []).filter((x: any) => !ids.includes(x.left) && !ids.includes(x.right));
    if (a.action === "with" && a.tab && a.other) splits.push({ left: a.tab, right: a.other, ratio: 0.5 });
    g.__lensBrowserView = { ...v, state: { ...v.state, splits } };
    return g.__lensBrowserView;
  },
  // Find and share: an address on the clipboard, so the address bar offers Paste and go.
  menu_clipboard_text: () => "tables.example/harbor-and-vine",
  browser_shield: () => ({ on: true, site: "", allowed: false, blocked: 0 }),
  browser_shield_allow: (a) => ({ on: true, site: a.site, allowed: a.allow, blocked: 0 }),
  browser_favicons: () => (globalThis as any).__lensIcons ?? {},
  browser_favicons_fetch: () => undefined,
  browser_blocking_status: () => ({ on: true, rules: 61_204, skipped: 9_870, updating: false, lists: [] }),
  browser_sent: () => [],
  // The new-tab page shows the Dashboard's widgets (local ones: no fetches in the harness).
  widgets_state: () => ({ fetchOff: false, widgets: [
    { id: "w1", galleryId: "clocks", title: "World clocks", params: { zones: "Europe/London,America/New_York,Asia/Tokyo" }, hosts: [], addedMs: 0 },
    { id: "w2", galleryId: "system", title: "This PC", params: {}, hosts: [], addedMs: 0 },
  ] }),
  get_telemetry_cmd: () => ({ cpuUsage: 14, memPercent: 46, memUsedGb: 14.7, memTotalGb: 32, uptimeMinutes: 312 }),
  // Lens Browser › AI (AiHookups.tsx): Claude Desktop is on this PC, not connected yet; a
  // Gemini key is saved. ?hook=preview opens the "what Lens adds" step.
  claude_connect_status: () => ({ serverOn: false, state: { desktopInstalled: true, desktopConnected: false, desktopCurrent: false, codeInstalled: false, codePath: null }, seen: [], presetDesktop: null, presetCode: null }),
  mcp_install_claude_desktop: (a) => ({
    path: "C:\\Users\\sen\\AppData\\Roaming\\Claude\\claude_desktop_config.json",
    exists: true, changed: !a.confirmHash, applied: !!a.confirmHash, backupPath: null, claudeCodeCommand: "", message: "", hash: "h1",
    diff: '+    "lens-ui": {\n+      "command": "C:\\\\Program Files\\\\Lens UI\\\\lens-ui.exe",\n+      "args": ["--mcp-stdio"]\n+    }',
  }),
  ai_cloud_presets: () => [
    { id: "openai", label: "OpenAI", default_model: "gpt-4o-mini", key_url: "https://platform.openai.com/api-keys", has_key: false },
    { id: "gemini", label: "Google Gemini", default_model: "gemini-flash-latest", key_url: "https://aistudio.google.com/apikey", has_key: true },
  ],
  save_config_patch_cmd: () => ({}),
};

export async function invoke<T = any>(cmd: string, args?: any): Promise<T> {
  // A scene can stand in for the core on some commands (the website's click-around browser, entry.tsx).
  const scene = (globalThis as any).__lensMock?.[cmd];
  if (scene) return (await scene(args ?? {})) as T;
  if (extra[cmd]) return (await extra[cmd](args ?? {})) as T;
  return (await appsInvoke(cmd, args)) as T;
}
