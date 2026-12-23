// Parity mock for Lens Browser: base harness mock plus browser and AI commands.
import { invoke as baseInvoke } from "../mock/core";
// The Lens Store opens inside the browser: its commands answer with the apps harness's sample data.
import { invoke as appsInvoke } from "../apps/mockCore";
import { emitLocal } from "../mock/event";
import { demoCommands } from "./demoCore";
export { convertFileSrc, isTauri } from "../mock/core";

/** Runs one of the website demo's tab commands on the scene's view and keeps the result. */
function step(cmd: string, a: any) {
  const g = globalThis as any;
  if (!g.__lensBrowserView) return g.__lensBrowserView;
  g.__lensBrowserView = demoCommands[cmd](g.__lensBrowserView, a);
  return g.__lensBrowserView;
}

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
  browser_download_open: () => null,
  browser_download_control: () => null,
  browser_download_drag: () => null,
  browser_downloads_missing: () => [],
  browser_downloads_folder: () => null,
  browser_leave_downloads: () => null,
  browser_set_holes: () => null,
  browser_tab_duplicate: () => (globalThis as any).__lensBrowserView,
  // Moving a tab: the same ordering as browser::model::move_tab, so drag tests see the new order.
  browser_tab_move: (a) => {
    const v = (globalThis as any).__lensBrowserView;
    const t = v.state.tabs.find((x: any) => x.id === a.id);
    if (!t) return v;
    const ids = v.state.tabs.filter((x: any) => x.spaceId === t.spaceId && x.id !== a.id).sort((x: any, y: any) => x.order - y.order).map((x: any) => x.id);
    ids.splice(Math.min(a.index, ids.length), 0, a.id);
    const tabs = v.state.tabs.map((x: any) => (ids.includes(x.id) ? { ...x, order: ids.indexOf(x.id), ...(x.id === a.id ? { folderId: a.folder ?? undefined } : {}) } : x));
    const next = { ...v, state: { ...v.state, tabs } };
    (globalThis as any).__lensBrowserView = next;
    return next;
  },
  // Switching, closing and pinning tabs: the website demo's model (demoCore.ts, which follows the
  // core's model.rs), so a close lands on the same tab it does in Lens.
  browser_tab_activate: (a) => step("browser_tab_activate", a),
  browser_tab_close: (a) => step("browser_tab_close", a),
  browser_tab_pin: (a) => step("browser_tab_pin", a),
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

// ?ask=chat: the chat shots (chat-shots.mjs). A plain reply streams in a few pieces; a page task
// gets a plan that stops at "Complete reservation" for an OK. &via=app stands in for Lens Magic
// answering in the Claude app: only an ask the person typed (handoff) may open it.
const chatMode = new URLSearchParams(globalThis.location?.search ?? "");
if (chatMode.get("ask") === "chat") {
  let n = 0;
  const viaApp = chatMode.get("via") === "app";
  const snap = {
    url: "https://tables.example/harbor-and-vine", title: "Harbor & Vine · Tables",
    text: "Harbor & Vine. Seafood and plant mains. Book a table: party size, date, time.",
    elements: [
      { ref: 7, tag: "select", text: "", label: "Party size", inputType: "", href: "", name: "party", autocomplete: "", rect: [120, 300, 180, 36] },
      { ref: 9, tag: "input", text: "", label: "Date and time", inputType: "datetime-local", href: "", name: "when", autocomplete: "", rect: [120, 350, 180, 36] },
      { ref: 41, tag: "button", text: "Complete reservation", label: "", inputType: "submit", href: "", name: "", autocomplete: "", rect: [120, 480, 180, 40] },
    ],
  };
  extra.browser_page = (a) => (a?.op === "snapshot" ? snap : a?.op === "readable" ? { text: snap.text, url: snap.url } : { canBack: true, canForward: false, ready: "complete", error: "", hasVideo: false });
  extra.browser_shareable_url = () => snap.url;
  extra.browser_agent_act = (a) => {
    const el = a?.req?.element;
    if (el === 41 && !a?.req?.approvalToken) return { decision: { risk: "ask_first", category: "booking", reason: "This books the table. Harbor & Vine charges $25 a person if you don't show." }, ran: false, needsOk: true, message: "", approvalToken: "tok-1" };
    return { decision: { risk: "safe", category: "fill", reason: "" }, ran: true, needsOk: false, message: "" };
  };
  extra.browser_agent_describe = () => ({
    ok: true,
    target: { tag: "button", role: "", inputType: "submit", name: "", label: "", text: "Complete reservation", autocomplete: "", href: "", inForm: true, formHasPassword: false, formHasCard: false, isCaptcha: false },
    rect: [120, 480, 180, 40], dpr: 1,
    look: { bg: "rgb(212, 56, 60)", fg: "rgb(255, 255, 255)", radius: "8px", font: "system-ui", weight: "600" },
    context: "Complete your reservation. Harbor & Vine · Fri 7:00 PM · 2 people",
    fields: [{ label: "When", value: "Fri · 7:00 PM" }, { label: "Party", value: "2" }, { label: "Name", value: "Sen W." }],
    notes: ["$25 per person no-show fee", "Cancellation is free until Thu 7:00 PM"],
    host: "tables.example", title: "Harbor & Vine · Tables", at: Date.now(),
  });
  extra.ai_ask = (a) => {
    const req = a?.req ?? {};
    // Claude on your plan (claude_via "plan", through Claude Code) answers right here, like a key.
    const app = viaApp && req.provider !== "local" && req.claude_via !== "plan";
    if (app && !req.handoff) throw "Lens Magic answers in the Claude app, and this needs an answer inside Lens. Pick a local model or add a Claude API key in Settings › Lens Magic.";
    const id = `chat-${++n}`;
    const prompt = String(req.prompt ?? "");
    const task = prompt.startsWith("You operate a web page") && /book a table/i.test(prompt);
    const text = app
      ? "Opened in Claude with your question typed. Check it and press Enter there; Claude answers on your Claude plan and uses Lens for anything on your desktop."
      : task
        ? JSON.stringify({ say: "Harbor & Vine has a table for two at 7:00 on Friday. I filled it in; booking waits for you.", label: "Filled in the booking", steps: [{ do: "select", ref: 7, value: "2", why: "Two people" }, { do: "type", ref: 9, text: "Fri 19:00", why: "Friday at 7" }, { do: "click", ref: 41, why: "Book the table" }], done: false })
        : /wine with oysters/i.test(prompt)
          ? "A crisp, bright white. **Muscadet** is the classic match: salty, light and lemony. Chablis or a dry Champagne work too."
        : /book a table/i.test(prompt)
          ? "Harbor & Vine has tables for two at 7:00 and 8:00 on Friday. The 7:00 one is by the window."
          : "Hey. What are you working on? I can answer questions, explain things, or help with the page you have open.";
    const parts = task ? [text] : text.match(/.{1,18}(\s|$)/g) ?? [text];
    parts.forEach((part, i) => setTimeout(() => emitLocal("lens://ai/delta", { id, text: part }), 120 + i * 60));
    setTimeout(() => emitLocal("lens://ai/done", { id, provider: app ? "claude" : "local", model: app ? "claude-app" : "llama3.2:3b" }), 200 + parts.length * 60);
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
