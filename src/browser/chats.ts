// Lens chats in Lens Browser: every conversation with Ask is kept on this PC (the frame's own storage)
// and listed under Chats in the sidebar, newest first. A chat opens in the middle of the window,
// where the page is. Nothing here leaves the PC.
import type { AgentItem } from "./agent";

export interface StoredChat {
  id: string;
  title: string;
  /** Last activity (ms). */
  at: number;
  items: AgentItem[];
  /** The project (folder of chats) it's filed in, if any. */
  project?: string;
}

const KEY = "lens.browser.chats.v1";
export const MAX_CHATS = 40;
const MAX_ITEMS = 200;
const TITLE_MAX = 60;

let seq = 0;
/** A fresh chat id (a chat is only listed once it has a message). */
export const newChatId = () => `c${Date.now().toString(36)}${(++seq).toString(36)}`;

/** The chat's name: its first message, without a "Steer:" prefix, cut to one short line. */
export function chatTitle(items: AgentItem[]): string {
  const first = items.find((i) => i.kind === "user");
  const t = first && first.kind === "user" ? first.text.replace(/^Steer:\s*/i, "").replace(/\s+/g, " ").trim() : "";
  if (!t) return "New chat";
  return t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1).trimEnd()}…` : t;
}

/** Puts a chat's latest items in the list (first message → the chat appears; newest first). */
export function upsertChat(list: StoredChat[], id: string, items: AgentItem[], now = Date.now()): StoredChat[] {
  if (!items.some((i) => i.kind === "user")) return list;
  const kept = items.slice(-MAX_ITEMS);
  const old = list.find((c) => c.id === id);
  const last = kept.reduce((m, i) => Math.max(m, i.at || 0), 0) || now;
  const next: StoredChat = { id, title: old?.title && old.title !== "New chat" ? old.title : chatTitle(kept), at: last, items: kept, ...(old?.project ? { project: old.project } : {}) };
  return [next, ...list.filter((c) => c.id !== id)].sort((a, b) => b.at - a.at).slice(0, MAX_CHATS);
}

export function removeChat(list: StoredChat[], id: string): StoredChat[] {
  return list.filter((c) => c.id !== id);
}

const valid = (c: unknown): c is StoredChat =>
  !!c && typeof c === "object" && typeof (c as StoredChat).id === "string" && typeof (c as StoredChat).title === "string" && typeof (c as StoredChat).at === "number" && Array.isArray((c as StoredChat).items);

export function loadChats(): StoredChat[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(valid).slice(0, MAX_CHATS) : [];
  } catch {
    return [];
  }
}

export function saveChats(list: StoredChat[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_CHATS)));
  } catch {
    // Storage full or blocked: the chats still work for this session.
  }
}

/** When a chat was last active, as the sidebar shows it: "18:02" today, "Mon" this week, "Sep 28" before. */
export function chatTime(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const n = new Date(now);
  if (d.toDateString() === n.toDateString()) return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const days = (new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000;
  if (days > 0 && days < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ---- Projects: folders of chats on the chat page's left (2026-12-07, Campton: "show what foldered
// projects look like"). Kept on this PC beside the chats.

export interface ChatProject {
  id: string;
  name: string;
  /** Shown open in the list. */
  open?: boolean;
}

const PROJECTS_KEY = "lens.browser.chatProjects.v1";
export const MAX_PROJECTS = 30;
export const newProjectId = () => `p${Date.now().toString(36)}${(++seq).toString(36)}`;

/** Files a chat in a project (null takes it out). */
export function fileChat(list: StoredChat[], id: string, project: string | null): StoredChat[] {
  return list.map((c) => {
    if (c.id !== id) return c;
    const { project: _was, ...rest } = c;
    return project ? { ...rest, project } : rest;
  });
}

/** Adds a project with a unique, trimmed name. */
export function addProject(list: ChatProject[], name: string, id = newProjectId()): ChatProject[] {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40) || "New project";
  return [...list, { id, name: clean, open: true }].slice(-MAX_PROJECTS);
}

/** Removes a project; its chats go back to the dated list. */
export function removeProject(projects: ChatProject[], chats: StoredChat[], id: string): { projects: ChatProject[]; chats: StoredChat[] } {
  return { projects: projects.filter((p) => p.id !== id), chats: chats.map((c) => (c.project === id ? fileChat([c], c.id, null)[0] : c)) };
}

export function loadProjects(): ChatProject[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PROJECTS_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((p): p is ChatProject => !!p && typeof p.id === "string" && typeof p.name === "string").slice(0, MAX_PROJECTS) : [];
  } catch {
    return [];
  }
}

export function saveProjects(list: ChatProject[]) {
  try {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: projects last this session.
  }
}
