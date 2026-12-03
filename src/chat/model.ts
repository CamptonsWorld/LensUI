// Lens Chat: the pure model (no Tauri imports; unit-tested in src/__tests__/chatModel.test.ts).
// People, groups, AI agents, pets and bridged messengers are all contacts in one list.
// Plan: docs/plans/lens-chat.md.
import type { Conversation as InboxRow } from "../types/generated";

export type Presence = "online" | "away" | "offline" | "safety" | "protected";
export type AvatarShape = "circle" | "square";
export type Avatar =
  | { kind: "initials"; text?: string; color?: string }
  | { kind: "icon"; icon: "person" | "group" | "bot" | "pet"; color?: string }
  | { kind: "photo"; src: string }
  | { kind: "pet"; petId: string };

export type ContactKind = "person" | "group" | "agent" | "pet" | "bridge";
/** Which AI an agent talks through. "lens" is the built-in script (no model). */
export type AgentAi = "chatgpt" | "claude" | "gemini" | "local" | "lens";

export interface Contact {
  id: string;
  kind: ContactKind;
  name: string;
  avatar: Avatar;
  presence?: Presence;
  /** Agents: which AI, the model, and the personality line the person wrote. */
  ai?: AgentAi;
  model?: string;
  about?: string;
  petId?: string;
  /** Bridged rows: "space:slack", "matrix"… (from Lens Messages). */
  source?: string;
}

export type Receipt = "sending" | "sent" | "delivered" | "read" | "error";
export interface Reaction { emoji: string; count: number; mine?: boolean }
export interface Media { kind: "image" | "video"; src: string; alt: string }
export interface Audio { seconds: number; peaks: number[] }

export interface Message {
  id: string;
  /** Contact id, or "me". */
  from: string;
  text?: string;
  at: number;
  receipt?: Receipt;
  readAt?: number;
  deliveredAt?: number;
  replyTo?: string;
  reactions?: Reaction[];
  media?: Media[];
  audio?: Audio;
  /** Shown under the original, with "Text translated". */
  translated?: string;
  /** Replies in a thread under this message. */
  threadCount?: number;
  threadUnread?: number;
  /** The replies themselves, when Lens has them. */
  thread?: Message[];
  /** A small line in the middle of the chat ("Lumina changed their picture"). */
  system?: boolean;
}

export interface Chat {
  id: string;
  contact: Contact;
  /** Group members other than you (for sender names and faces). */
  members?: Contact[];
  messages: Message[];
  unread: number;
  mentions: number;
  /** Last line shown in the list when there are no local messages (bridged rows). */
  preview?: string;
  previewIcon?: "photo" | "video" | "audio";
  /** "John Paul: @Robert …": the mention is highlighted. */
  previewMention?: string;
  lastAt: number;
  pinned?: boolean;
}

// --- list ------------------------------------------------------------------------------------

/** Pinned first, then most recent. Unread doesn't jump the queue: the badge says it. */
export function sortChats(chats: Chat[]): Chat[] {
  return [...chats].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || lastAt(b) - lastAt(a));
}

export function lastAt(c: Chat): number {
  const m = c.messages[c.messages.length - 1];
  return Math.max(c.lastAt, m?.at ?? 0);
}

export function filterChats(chats: Chat[], q: string): Chat[] {
  const n = q.trim().toLowerCase();
  if (!n) return chats;
  return chats.filter((c) => `${c.contact.name} ${previewOf(c).text}`.toLowerCase().includes(n));
}

export interface Preview { text: string; icon?: "photo" | "video" | "audio"; sender?: string; mine?: boolean; receipt?: Receipt }

export function previewOf(c: Chat): Preview {
  const m = [...c.messages].reverse().find((x) => !x.system);
  if (!m) return { text: c.preview ?? "", icon: c.previewIcon };
  const mine = m.from === "me";
  const sender = !mine && c.contact.kind === "group" ? nameOf(c, m.from).split(" ")[0] : undefined;
  if (m.audio) return { text: "Voice message", icon: "audio", mine, sender, receipt: m.receipt };
  if (m.media?.length) {
    const icon = m.media[0].kind === "video" ? "video" : "photo";
    return { text: m.text || (icon === "video" ? "Video" : "Photo"), icon, mine, sender, receipt: m.receipt };
  }
  if (m.text && /^\[sticker:[a-z0-9-]+\]$/.test(m.text)) return { text: "Sticker", mine, sender, receipt: m.receipt };
  return { text: m.text ?? "", mine, sender, receipt: m.receipt };
}

export function nameOf(c: Chat, id: string): string {
  if (id === "me") return "You";
  if (id === c.contact.id) return c.contact.name;
  return c.members?.find((m) => m.id === id)?.name ?? "Someone";
}

export function contactOf(c: Chat, id: string): Contact | undefined {
  return id === c.contact.id ? c.contact : c.members?.find((m) => m.id === id);
}

export function badge(n: number): string {
  return n > 99 ? "99+" : String(n);
}

export function totalUnread(chats: Chat[]): number {
  return chats.reduce((t, c) => t + c.unread, 0);
}

// --- time ------------------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

/** "4:56 pm" for messages; the list uses listTime. */
export function clock(at: number): string {
  const d = new Date(at);
  const h = d.getHours();
  return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? "am" : "pm"}`;
}

/** Today: "4:30 pm"; yesterday: "Yesterday"; this week: "Mon"; older: "24/8/2026". */
export function listTime(at: number, now: number): string {
  const d = new Date(at);
  const day = dayKey(at);
  if (day === dayKey(now)) return clock(at);
  if (day === dayKey(now - 864e5)) return "Yesterday";
  if (now - at < 6 * 864e5) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayLabel(at: number, now: number): string {
  if (dayKey(at) === dayKey(now)) return "Today";
  if (dayKey(at) === dayKey(now - 864e5)) return "Yesterday";
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

export function stamp(at: number): string {
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}, ${clock(at)}`;
}

// --- thread layout ---------------------------------------------------------------------------

export type Row =
  | { kind: "day"; key: string; label: string }
  | { kind: "msg"; key: string; msg: Message; mine: boolean; first: boolean; last: boolean };

/** Day chips and runs: a run is consecutive messages from one sender within 5 minutes. */
export function layoutThread(messages: Message[], now: number): Row[] {
  const rows: Row[] = [];
  let day = "";
  messages.forEach((m, i) => {
    const k = dayKey(m.at);
    if (k !== day) {
      day = k;
      rows.push({ kind: "day", key: `d${k}`, label: dayLabel(m.at, now) });
    }
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const joins = (a?: Message, b?: Message) => !!a && !!b && !a.system && !b.system && a.from === b.from && dayKey(a.at) === dayKey(b.at) && Math.abs(b.at - a.at) < 5 * 60e3;
    rows.push({ kind: "msg", key: m.id, msg: m, mine: m.from === "me", first: !joins(prev, m), last: !joins(m, next) });
  });
  return rows;
}

// --- actions ---------------------------------------------------------------------------------

/** Tap a reaction: adds yours, or takes it back if it was yours. */
export function toggleReaction(m: Message, emoji: string): Message {
  const list = [...(m.reactions ?? [])];
  const i = list.findIndex((r) => r.emoji === emoji);
  if (i < 0) list.push({ emoji, count: 1, mine: true });
  else if (list[i].mine) {
    const count = list[i].count - 1;
    if (count <= 0) list.splice(i, 1);
    else list[i] = { ...list[i], count, mine: false };
  } else list[i] = { ...list[i], count: list[i].count + 1, mine: true };
  return { ...m, reactions: list };
}

export function sendText(chat: Chat, text: string, at: number, replyTo?: string): Chat {
  const t = text.trim();
  if (!t) return chat;
  const msg: Message = { id: `m${at}-${chat.messages.length}`, from: "me", text: t, at, receipt: "sending", replyTo };
  return { ...chat, messages: [...chat.messages, msg], lastAt: at };
}

export function markRead(chat: Chat): Chat {
  return chat.unread || chat.mentions ? { ...chat, unread: 0, mentions: 0 } : chat;
}

export function setReceipt(chat: Chat, id: string, receipt: Receipt, at: number): Chat {
  return {
    ...chat,
    messages: chat.messages.map((m) =>
      m.id !== id ? m : { ...m, receipt, deliveredAt: receipt === "delivered" || receipt === "read" ? m.deliveredAt ?? at : m.deliveredAt, readAt: receipt === "read" ? at : m.readAt }
    ),
  };
}

export const RECEIPTS: { id: Receipt; label: string }[] = [
  { id: "sending", label: "Sending" },
  { id: "sent", label: "Sent" },
  { id: "delivered", label: "Delivered" },
  { id: "read", label: "Read" },
  { id: "error", label: "Didn't send" },
];

export const QUICK_REACTIONS = ["😍", "🔥", "🥳", "👍", "❤️"];

// --- avatars ---------------------------------------------------------------------------------

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** A calm, stable colour per name for initials tiles (mid-tone, readable with white text). */
const TILE = ["#4b5563", "#57534e", "#3f6212", "#155e75", "#5b21b6", "#9d174d", "#1e40af", "#7c2d12"];
export function tileColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TILE[h % TILE.length];
}

// --- Lens Messages rows ----------------------------------------------------------------------

/** One Lens Messages inbox row as a chat: the app's name and badge, no message text we don't have. */
export function fromInbox(r: InboxRow): Chat {
  return {
    id: `inbox:${r.id}`,
    contact: { id: `inbox:${r.id}`, kind: "bridge", name: r.title, avatar: { kind: "initials" }, source: r.source },
    messages: [],
    unread: r.unread,
    mentions: r.mentions,
    preview: r.lastPreview ?? (r.unread ? `${r.unread} new in ${r.app}` : r.app),
    lastAt: r.lastTs,
  };
}

// --- AI ------------------------------------------------------------------------------------

export const AI_NAMES: Record<AgentAi, string> = { chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini", local: "On this PC", lens: "Lens" };

/** The last few lines as plain text for "Suggest a reply" and "Sum it up". */
export function transcript(c: Chat, last = 20): string {
  return c.messages
    .filter((m) => !m.system && (m.text || m.audio || m.media))
    .slice(-last)
    .map((m) => `${nameOf(c, m.from)}: ${m.text ?? (m.audio ? "[voice message]" : "[photo]")}`)
    .join("\n");
}
