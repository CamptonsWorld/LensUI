// Parity mock for Lens Browser: base harness mock plus browser and AI commands.
import { invoke as baseInvoke } from "../mock/core";
// The Lens Store opens inside the browser: its commands answer with the apps harness's sample data.
import { invoke as appsInvoke } from "../apps/mockCore";
import { emitLocal } from "../mock/event";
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
  // Split view like the core (model.rs): "with" pairs two tabs, "add" puts another in a split
  // (up to four), "leave" takes one out and "close" ends a split, so drops in the left pane show
  // their rows (docs/plans/tab-pairs.md).
  browser_split: (a) => {
    const g = globalThis as any;
    const v = g.__lensBrowserView;
    if (!v) return v;
    const all = (x: any) => [x.left, x.right, ...(x.more ?? [])];
    let splits: any[] = (v.state.splits ?? []).map((x: any) => ({ ...x, more: [...(x.more ?? [])] }));
    const leave = (id: string) => {
      splits = splits.flatMap((x) => {
        if (!all(x).includes(id)) return [x];
        const rest = all(x).filter((m) => m !== id);
        return rest.length < 2 ? [] : [{ ...x, left: rest[0], right: rest[1], more: rest.slice(2) }];
      });
    };
    if (a.action === "with" && a.tab && a.other) { leave(a.tab); leave(a.other); splits.push({ left: a.tab, right: a.other, ratio: 0.5, more: [] }); }
    else if (a.action === "add" && a.tab && a.other) {
      const sp = splits.find((x) => all(x).includes(a.tab));
      if (!sp) splits.push({ left: a.tab, right: a.other, ratio: 0.5, more: [] });
      else if (!all(sp).includes(a.other) && all(sp).length < 4) { leave(a.other); splits.find((x) => all(x).includes(a.tab)).more.push(a.other); }
    }
    else if (a.action === "leave" && a.tab) leave(a.tab);
    else if (a.action === "close" && a.tab) splits = splits.filter((x) => !all(x).includes(a.tab));
    else return v;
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

// ?ask=1: Lens chat answers (docs/plans/dia-parity.md screenshots): a folder plan for /organise,
// a short comparison for anything else.
if (new URLSearchParams(globalThis.location?.search ?? "").get("ask") === "1") {
  let n = 0;
  extra.ai_ask = (a) => {
    const id = `ask-${++n}`;
    const organise = String(a?.req?.prompt ?? "").includes('{"folders"');
    const text = organise
      ? JSON.stringify({ folders: [{ name: "Errands", tabs: [2, 3, 4] }, { name: "Work", tabs: [1, 5, 6] }] })
      : "**Harbor & Vine** is the better pick for Friday: tables at 8:00 and a set menu at $48.\n\n| | Harbor & Vine | Pull requests |\n|---|---|---|\n| What it is | Restaurant booking | Code review |\n| Needs you | Pick a time | 2 reviews |";
    setTimeout(() => {
      emitLocal("lens://ai/delta", { id, text });
      emitLocal("lens://ai/done", { id, provider: "local", model: "llama3.2:3b" });
    }, 300);
    return id;
  };
}

export async function invoke<T = any>(cmd: string, args?: any): Promise<T> {
  // A scene can stand in for the core on some commands (the website's click-around browser, entry.tsx).
  const scene = (globalThis as any).__lensMock?.[cmd];
  if (scene) return (await scene(args ?? {})) as T;
  if (extra[cmd]) return (await extra[cmd](args ?? {})) as T;
  return (await appsInvoke(cmd, args)) as T;
}
