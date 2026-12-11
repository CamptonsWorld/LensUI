// The website's click-around browser (browser.html?site=1&home=1): a small stand-in for the core's tab
// model (src-tauri/src/browser/model.rs), so every tab, folder, space and split action a visitor tries
// changes the browser the way it does in Lens. Each command takes the current view and answers the next
// one; entry.tsx keeps that view. Pages never load: the page area is a placeholder (DemoPage).
import type { BrowserView, Split, Tab } from "../../../src/browser/api";
import { nextAfterClose } from "../../../src/browser/model";

type V = BrowserView;
type Cmd = (v: V, a: any) => V;

const st = (v: V, patch: Partial<V["state"]>, live = v.live): V => ({ ...v, live, state: { ...v.state, ...patch } });
const tabsIn = (v: V, space: string) => v.state.tabs.filter((t) => t.spaceId === space && !t.archivedMs).sort((a, b) => a.order - b.order);
const members = (x: Split) => [x.left, x.right, ...(x.more ?? [])];
const hostOf = (url: string) => { try { return new URL(url).host.replace(/^www\./, "") || url; } catch { return url; } };

/** Takes a tab out of any split; a split left with one tab ends (model.rs leave_split). */
function leaveSplit(splits: Split[], id: string): Split[] {
  return splits.flatMap((x) => {
    if (!members(x).includes(id)) return [x];
    const rest = members(x).filter((m) => m !== id);
    return rest.length < 2 ? [] : [{ ...x, left: rest[0], right: rest[1], more: rest.slice(2) }];
  });
}
/** The tab to show when the open one goes away: model.ts nextAfterClose (mirrors the core's
 *  next_after), with the tab it was opened from while you haven't left it. */
let cameFrom: [string, string] | null = null;
function nextActive(v: V, gone: Tab): string | null {
  return nextAfterClose(v.state, gone, cameFrom && cameFrom[0] === gone.id ? cameFrom[1] : null);
}
function newTab(v: V, url: string, o: Partial<Tab> = {}): [Tab, number] {
  const id = `v${v.state.nextId}`;
  const space = o.spaceId ?? v.state.activeSpace;
  const order = Math.max(-1, ...tabsIn(v, space).map((t) => t.order)) + 1;
  return [{ id, spaceId: space, url, title: hostOf(url), pinned: false, muted: false, audible: false, life: "live", lastActiveMs: Date.now(), order, zoom: 1, scrollY: 0, ...o }, v.state.nextId + 1];
}
/** What the address bar sends: an address opens, anything else searches with the browser's search. */
function toUrl(v: V, input: string): string {
  const s = input.trim();
  if (/^[a-z]+:\/\//i.test(s) || s.startsWith("lens://")) return s;
  if (/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(s)) return `https://${s}`;
  const search = (v.state.settings as any).searchUrl || "https://duckduckgo.com/?q={q}";
  return search.replace("{q}", encodeURIComponent(s));
}

export const demoCommands: Record<string, Cmd> = {
  browser_state: (v) => v,
  browser_tab_activate: (v, { id }) => {
    // Picking another tab forgets where the new one came from (model.rs activate).
    if (cameFrom && cameFrom[0] !== id) cameFrom = null;
    return st(v, { activeTab: id, tabs: v.state.tabs.map((t) => (t.id === id ? { ...t, life: "live", lastActiveMs: Date.now() } : t)) }, [...new Set([...v.live, id])]);
  },
  // A pinned tab is put away (asleep, still pinned); anything else closes and can come back.
  browser_tab_close: (v, { id }) => {
    const tab = v.state.tabs.find((t) => t.id === id);
    if (!tab) return v;
    const splits = leaveSplit(v.state.splits ?? [], id);
    const active = v.state.activeTab === id ? nextActive(v, tab) : v.state.activeTab;
    if (v.state.activeTab === id) cameFrom = null;
    if (tab.pinned) {
      const tabs = v.state.tabs.map((t) => (t.id === id ? { ...t, ...(v.state.settings.pinCloseResets === false ? {} : { url: t.pinUrl ?? t.url, title: t.pinTitle ?? t.title }), life: "sleeping" as const } : t));
      return st(v, { tabs, splits, activeTab: active }, v.live.filter((x) => x !== id));
    }
    const closed = [...(v.state.closed ?? []), { tab, closedMs: Date.now() }].slice(-25);
    return st(v, { tabs: v.state.tabs.filter((t) => t.id !== id), splits, closed, activeTab: active }, v.live.filter((x) => x !== id));
  },
  browser_reopen_closed: (v) => {
    const last = v.state.closed?.at(-1);
    if (!last) return v;
    const spaceOk = v.state.spaces.some((s) => s.id === last.tab.spaceId);
    const tab = { ...last.tab, spaceId: spaceOk ? last.tab.spaceId : v.state.activeSpace, life: "live" as const };
    return st(v, { tabs: [...v.state.tabs, tab], closed: v.state.closed!.slice(0, -1), activeTab: tab.id, activeSpace: tab.spaceId }, [...v.live, tab.id]);
  },
  browser_tab_pin: (v, { id, on }) => st(v, { tabs: v.state.tabs.map((t) => (t.id !== id ? t : on ? { ...t, pinned: true, pinUrl: t.pinUrl ?? t.url, pinTitle: t.pinTitle ?? t.title } : { ...t, pinned: false, pinUrl: null, pinTitle: null })) }),
  browser_tab_sleep: (v, { id }) => st(v, { tabs: v.state.tabs.map((t) => (t.id === id ? { ...t, life: "sleeping" as const } : t)) }, v.live.filter((x) => x !== id)),
  browser_tab_mute: (v, { id, on }) => st(v, { tabs: v.state.tabs.map((t) => (t.id === id ? { ...t, muted: on } : t)) }),
  browser_tab_volume: (v, { id, volume }) => st(v, { tabs: v.state.tabs.map((t) => (t.id === id ? { ...t, volume } : t)) }),
  browser_tab_rename: (v, { id, name }) => st(v, { tabs: v.state.tabs.map((t) => (t.id === id ? { ...t, customTitle: name?.trim() ? name.trim() : null } : t)) }),
  browser_tab_reload: () => true as any,
  browser_tab_duplicate: (v, { id }) => {
    const src = v.state.tabs.find((t) => t.id === id);
    if (!src) return v;
    const [tab, nextId] = newTab(v, src.url, { title: src.title, spaceId: src.spaceId, folderId: src.folderId ?? null });
    const tabs = v.state.tabs.map((t) => (t.spaceId === src.spaceId && t.order > src.order ? { ...t, order: t.order + 1 } : t));
    return st(v, { tabs: [...tabs, { ...tab, order: src.order + 1 }], activeTab: tab.id, nextId }, [...v.live, tab.id]);
  },
  // Same ordering as model.rs move_tab: the tab takes `index` among its space's other tabs.
  browser_tab_move: (v, { id, index, folder }) => {
    const tab = v.state.tabs.find((t) => t.id === id);
    if (!tab) return v;
    const ids = tabsIn(v, tab.spaceId).filter((t) => t.id !== id).map((t) => t.id);
    ids.splice(Math.min(index, ids.length), 0, id);
    return st(v, { tabs: v.state.tabs.map((t) => (ids.includes(t.id) ? { ...t, order: ids.indexOf(t.id), ...(t.id === id ? { folderId: folder ?? null } : {}) } : t)) });
  },
  browser_tabs_to_space: (v, { ids, space }) => {
    const base = Math.max(-1, ...tabsIn(v, space).map((t) => t.order)) + 1;
    let splits = v.state.splits ?? [];
    for (const id of ids) splits = leaveSplit(splits, id);
    const tabs = v.state.tabs.map((t) => (ids.includes(t.id) ? { ...t, spaceId: space, folderId: null, order: base + ids.indexOf(t.id) } : t));
    const active = ids.includes(v.state.activeTab ?? "") ? null : v.state.activeTab;
    return st(v, { tabs, splits, activeTab: active });
  },
  browser_open: (v, { url }) => {
    if (!url) return st(v, { activeTab: null });
    const [tab, nextId] = newTab(v, url);
    cameFrom = v.state.activeTab ? [tab.id, v.state.activeTab] : null;
    return st(v, { tabs: [...v.state.tabs, tab], activeTab: tab.id, nextId }, [...v.live, tab.id]);
  },
  browser_open_background: (v, { url }) => {
    const [tab, nextId] = newTab(v, url, { life: "sleeping" });
    return st(v, { tabs: [...v.state.tabs, tab], nextId });
  },
  browser_navigate: (v, { input, newTab: fresh }) => {
    const url = toUrl(v, String(input ?? ""));
    const cur = v.state.tabs.find((t) => t.id === v.state.activeTab);
    if (!fresh && cur) return { view: st(v, { tabs: v.state.tabs.map((t) => (t.id === cur.id ? { ...t, url, title: hostOf(url), customTitle: null } : t)) }), ask: null } as any;
    return { view: demoCommands.browser_open(v, { url }), ask: null } as any;
  },
  // ---- Folders ----
  browser_folder_toggle: (v, { id }) => st(v, { folders: v.state.folders.map((f) => (f.id === id ? { ...f, collapsed: !f.collapsed } : f)) }),
  browser_folder_add: (v, { space, name }) => st(v, { folders: [...v.state.folders, { id: `vf${v.state.nextId}`, spaceId: space, name: name || "New folder", collapsed: false }], nextId: v.state.nextId + 1 }),
  // Removing a folder keeps its tabs, loose in the space (model.rs remove_folder).
  browser_folder_remove: (v, { id }) => st(v, { folders: v.state.folders.filter((f) => f.id !== id), tabs: v.state.tabs.map((t) => (t.folderId === id ? { ...t, folderId: null } : t)) }),
  browser_tabs_save_folder: (v, { ids, name }) => {
    const id = `vf${v.state.nextId}`;
    const tab = v.state.tabs.find((t) => ids.includes(t.id));
    const space = tab?.spaceId ?? v.state.activeSpace;
    const next = st(v, { folders: [...v.state.folders, { id, spaceId: space, name: name || "Saved tabs", collapsed: false }], tabs: v.state.tabs.map((t) => (ids.includes(t.id) ? { ...t, folderId: id } : t)), nextId: v.state.nextId + 1 });
    return { view: next, folder: id, saved: ids.length } as any;
  },
  // ---- Spaces ----
  browser_space_switch: (v, { id }) => {
    const last = tabsIn(v, id).filter((t) => v.live.includes(t.id)).sort((a, b) => b.lastActiveMs - a.lastActiveMs)[0];
    return st(v, { activeSpace: id, activeTab: last?.id ?? null });
  },
  browser_space_add: (v, { name }) => {
    const id = `vs${v.state.nextId}`;
    return st(v, { spaces: [...v.state.spaces, { id, name: name || "New space", profile: "default" }], activeSpace: id, activeTab: null, nextId: v.state.nextId + 1 });
  },
  browser_space_set: (v, { id, name, color }) => st(v, { spaces: v.state.spaces.map((s) => (s.id === id ? { ...s, name: name || s.name, color } : s)) }),
  // The last space can't go; a removed space's tabs move to the first one left (model.rs remove_space).
  browser_space_remove: (v, { id }) => {
    if (v.state.spaces.length < 2) return v;
    const spaces = v.state.spaces.filter((s) => s.id !== id);
    const to = spaces[0].id;
    const tabs = v.state.tabs.map((t) => (t.spaceId === id ? { ...t, spaceId: to, folderId: null } : t));
    const folders = v.state.folders.filter((f) => f.spaceId !== id);
    return st(v, { spaces, tabs, folders, activeSpace: v.state.activeSpace === id ? to : v.state.activeSpace, activeTab: v.state.activeSpace === id ? null : v.state.activeTab });
  },
  // ---- Split view: "with" pairs two tabs, "add" puts another in (up to four), "leave", "close", "ratio" ----
  browser_split: (v, a) => {
    let splits: Split[] = (v.state.splits ?? []).map((x) => ({ ...x, more: [...(x.more ?? [])] }));
    if (a.action === "with" && a.tab && a.other) { splits = leaveSplit(leaveSplit(splits, a.tab), a.other); splits.push({ left: a.tab, right: a.other, ratio: 0.5, more: [] }); }
    else if (a.action === "add" && a.tab && a.other) {
      const sp = splits.find((x) => members(x).includes(a.tab));
      if (!sp) splits.push({ left: a.tab, right: a.other, ratio: 0.5, more: [] });
      else if (!members(sp).includes(a.other) && members(sp).length < 4) { splits = leaveSplit(splits, a.other); splits.find((x) => members(x).includes(a.tab))!.more!.push(a.other); }
    } else if (a.action === "leave" && a.tab) splits = leaveSplit(splits, a.tab);
    else if (a.action === "close" && a.tab) splits = splits.filter((x) => !members(x).includes(a.tab));
    else if (a.action === "swap" && a.tab) splits = splits.map((x) => (members(x).includes(a.tab) ? { ...x, left: x.right, right: x.left } : x));
    else if (a.action === "ratio" && a.tab && typeof a.ratio === "number") splits = splits.map((x) => (members(x).includes(a.tab) ? { ...x, ratio: Math.min(0.85, Math.max(0.15, a.ratio)) } : x));
    else return v;
    const live = [...new Set([...v.live, ...(a.tab ? [a.tab] : []), ...(a.other ? [a.other] : [])])];
    return st(v, { splits }, live);
  },
};
