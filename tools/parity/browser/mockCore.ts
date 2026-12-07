// Parity mock for Lens Browser: base harness mock plus browser and AI commands.
import { invoke as baseInvoke } from "../mock/core";
// The Lens Store opens inside the browser: its commands answer with the apps harness's sample data.
import { invoke as appsInvoke } from "../apps/mockCore";
import { invoke as feedsInvoke } from "../feeds/mockCore";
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
  browser_split: () => (globalThis as any).__lensBrowserView,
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
  // Lens apps open as browser tabs (lens-app-* scenes): Feeds with its sample column, Monitor with a sample.
  if (cmd.startsWith("feeds_")) return (await feedsInvoke(cmd, args)) as T;
  if (cmd === "coreapp_monitor_sample") return MONITOR as T;
  // Lens Notes keeps its notes in a shelf called "Notes".
  if (cmd === "shelves_list") return [{ id: "notes", name: "Notes", created_ms: 0, item_count: NOTES.length, approx_tokens: 300 }] as T;
  if (cmd === "shelf_list") return NOTES as T;
  return (await appsInvoke(cmd, args)) as T;
}

const mg = (name: string, pids: number[], cpu: number, memoryMb: number, diskBps = 0, prot = false) => ({ name, exe: null, pids, cpu, memoryMb, diskBps, protected: prot });
const MONITOR = {
  telemetry: { cpuUsage: 34, memUsedGb: 11.2, memTotalGb: 16, memPercent: 70, uptimeMinutes: 2 * 1440 + 95 },
  perf: { gpuPct: 12, diskReadBps: 2_400_000, diskWriteBps: 900_000, diskBusyPct: 6, netRxBps: 820_000, netTxBps: 64_000 },
  apps: [mg("Lens Browser", [4100, 4101, 4102, 4103], 64, 1180, 120_000), mg("Code", [5120, 5121], 41, 920), mg("Spotify", [8010, 8011], 6, 310), mg("explorer", [5004], 3, 160, 0, true)],
  processCount: 212,
  cpuCount: 16,
  takenMs: Date.UTC(2026, 11, 7, 18, 0, 0),
};

const nt = Date.UTC(2026, 11, 7, 18, 0, 0);
const note = (id: string, title: string, text: string, pinned: boolean, age: number, order: number) => ({ id, shelf: "notes", kind: "text", title, text, tags: ["lens-note"], pinned, local_only: false, created_ms: nt - age, updated_ms: nt - age, order, chars: text.length, approx_tokens: Math.ceil(text.length / 4) });
const NOTES = [
  note("s1", "Friday dinner", "# Friday dinner\n\n- [x] Book Harbor & Vine for 8:00\n- [ ] Ask Sam about the set menu\n- [ ] Bring the wine", true, 300_000, 0),
  note("s2", "Ideas", "# Ideas\n\n- Pin the weather to the new tab\n- A playlist for focus time", false, 86_400_000, 1),
  note("s3", "Groceries", "# Groceries\n\n- [ ] Oat milk\n- [ ] Coffee beans\n- [x] Lemons", false, 3 * 86_400_000, 2),
];
