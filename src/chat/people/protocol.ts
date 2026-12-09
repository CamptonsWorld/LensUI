// Lens Chat between people: what travels inside a sealed envelope, and how a conversation is
// rebuilt from those events on each PC. Pure (no Tauri, no network, no crypto): the relay carries
// ciphertext (tools/lens-server/src/relay.mjs), the Rust side seals and opens it, and this file is
// everything in between. Events can arrive late, twice or out of order, so applying them is
// idempotent and order-free. Reference: docs/CHAT_PEOPLE.md §4. Tests: chatPeople.test.ts.
import type { Message, Reaction, Receipt } from "../model";

export const PROTOCOL = 1;

/** `round` is a short video message in a circle; `gif` loops silently. */
export type FileKind = "image" | "video" | "voice" | "file" | "pack" | "gif" | "round";
export const EFFECTS = ["confetti", "hearts", "fire", "balloons", "gift", "loud", "gentle"] as const;
export type Effect = (typeof EFFECTS)[number];
export const PERMS = ["send", "add", "pin", "info"] as const;
export type Perm = (typeof PERMS)[number];

/** A file is sealed and stored apart from the message; the message carries where it is and its key. */
export interface FileRef {
  kind: FileKind;
  name: string;
  size: number;
  mime: string;
  /** Where the sealed bytes are, and the key that opens them (both only ever inside an envelope). */
  at: string;
  key: string;
  /** Voice: length and waveform. Pictures and video: size, for layout before it loads. */
  seconds?: number;
  peaks?: number[];
  width?: number;
  height?: number;
}

export type Body =
  | { t: "text"; text: string; replyTo?: string; mentions?: string[]; ttl?: number; silent?: boolean; effect?: Effect; forward?: string; topic?: string }
  | { t: "file"; file: FileRef; text?: string; replyTo?: string; ttl?: number; silent?: boolean; once?: boolean; spoiler?: boolean; topic?: string }
  | { t: "location"; lat: number; lon: number; label?: string; live?: number }
  | { t: "contact"; id: string; name: string }
  | { t: "wave" }
  | { t: "dice"; emoji: string; value: number }
  | { t: "viewed"; target: string }
  | { t: "pollClose"; target: string }
  | { t: "emoji"; emoji: string }
  | { t: "look"; look: Record<string, unknown> | null }
  | { t: "nick"; member: string; name: string }
  | { t: "about"; text: string }
  | { t: "perm"; key: Perm; who: "all" | "admins" }
  | { t: "slow"; seconds: number }
  | { t: "topic"; op: "open" | "rename" | "close"; id: string; name?: string }
  | { t: "sticker"; id: string; ttl?: number }
  | { t: "edit"; target: string; text: string }
  | { t: "delete"; target: string }
  | { t: "react"; target: string; emoji: string; on: boolean }
  | { t: "receipt"; state: "delivered" | "read"; upTo: number }
  | { t: "typing"; on: boolean }
  | { t: "pin"; target: string; on: boolean }
  | { t: "timer"; seconds: number }
  | { t: "poll"; question: string; choices: string[]; many?: boolean; anonymous?: boolean; correct?: number; topic?: string }
  | { t: "vote"; target: string; choices: number[] }
  | { t: "group"; op: "create"; name: string; members: string[] }
  | { t: "group"; op: "rename"; name: string }
  | { t: "group"; op: "add" | "remove"; member: string }
  | { t: "group"; op: "admin"; member: string; on: boolean }
  | { t: "group"; op: "leave" };

export interface ChatEvent {
  v: number;
  /** Unique per event: the sender's device makes it (random, 16+ characters). */
  id: string;
  chat: string;
  /** The sender's Lens ID. Trusted only because the envelope it came in was signed by them. */
  from: string;
  at: number;
  body: Body;
}

export interface PersonMessage {
  id: string;
  from: string;
  at: number;
  text?: string;
  file?: FileRef;
  sticker?: string;
  poll?: { question: string; choices: string[]; many: boolean; votes: Record<string, number[]>; anonymous?: boolean; correct?: number; closed?: boolean };
  location?: { lat: number; lon: number; label?: string; liveUntil?: number };
  contact?: { id: string; name: string };
  dice?: { emoji: string; value: number };
  wave?: boolean;
  /** Sent without a sound on the other side. */
  silent?: boolean;
  effect?: Effect;
  /** The name of who first wrote it, when it was passed on. */
  forward?: string;
  /** A group topic this message belongs to. */
  topic?: string;
  /** View once: the picture is shown one time, then `opened` and the pointer is dropped. */
  once?: boolean;
  opened?: boolean;
  spoiler?: boolean;
  replyTo?: string;
  mentions?: string[];
  edited?: number;
  /** Removed by its sender (or a group admin): the words are gone, a quiet line stays. */
  deleted?: boolean;
  reactions: Record<string, string[]>;
  pinned?: boolean;
  expiresAt?: number;
  /** A line in the middle of the chat ("Juno added Mori"). */
  system?: boolean;
}

export interface Conversation {
  id: string;
  kind: "direct" | "group";
  name?: string;
  members: string[];
  admins: string[];
  messages: PersonMessage[];
  /** Ids of every event already applied, so a repeat changes nothing. */
  seen: Record<string, true>;
  /** Per member: the time up to which they have received and read. */
  delivered: Record<string, number>;
  read: Record<string, number>;
  typing: Record<string, number>;
  /** Disappearing messages: seconds a new message lives, 0 for off. */
  timer: number;
  /** Edits, deletes, reactions and pins that arrived before the message they are about. */
  waiting: ChatEvent[];
  /** Shared by everyone in the chat: the one-press reaction, the look, nicknames. */
  emoji?: string;
  look?: Record<string, unknown>;
  nicks?: Record<string, string>;
  /** Groups: what it is about, who may do what, the gap between one person's messages, topics. */
  about?: string;
  perms?: Partial<Record<Perm, "all" | "admins">>;
  slow?: number;
  lastSent?: Record<string, number>;
  topics?: { id: string; name: string; closed?: boolean }[];
}

export const LIMITS = { text: 8000, reactionsPerMessage: 20, pins: 50, pollChoices: 10, groupMembers: 200, waiting: 200, skewMs: 5 * 60_000, typingMs: 6000, fileBytes: 100 * 1024 * 1024 } as const;
export const TIMERS = [0, 3600, 24 * 3600, 7 * 24 * 3600, 30 * 24 * 3600] as const;
export const SLOW = [0, 10, 30, 60, 300, 900, 3600] as const;
export const DICE = ["\u{1F3B2}", "\u{1F3AF}", "\u{1F3C0}", "\u{26BD}", "\u{1F3B3}", "\u{1F3B0}"] as const;
export const MAX_TOPICS = 100;

export function direct(me: string, peer: string): Conversation {
  return { ...empty(directId(me, peer)), kind: "direct", members: [me, peer].sort() };
}

/** Saved messages: a chat with yourself, for notes and things to keep. It syncs between your own devices like any chat. */
export const savedId = (me: string): string => "s:" + me;
export function saved(me: string): Conversation {
  return { ...empty(savedId(me)), kind: "direct", members: [me] };
}

/** The same id on both PCs, whoever starts the chat. */
export const directId = (a: string, b: string): string => "d:" + [a, b].sort().join("|");

const empty = (id: string): Conversation => ({ id, kind: "group", members: [], admins: [], messages: [], seen: {}, delivered: {}, read: {}, typing: {}, timer: 0, waiting: [] });

const isEmoji = (s: unknown): s is string => typeof s === "string" && s.length > 0 && [...s].length <= 8 && !/[\u0000-\u007f]/.test(s);
const cleanText = (s: unknown, max: number): string => (typeof s === "string" ? [...s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")].slice(0, max).join("").trim() : "");

function insert(list: PersonMessage[], m: PersonMessage): PersonMessage[] {
  let i = list.length;
  while (i > 0 && (list[i - 1].at > m.at || (list[i - 1].at === m.at && list[i - 1].id > m.id))) i--;
  return [...list.slice(0, i), m, ...list.slice(i)];
}

const patch = (c: Conversation, id: string, fn: (m: PersonMessage) => PersonMessage): Conversation => ({ ...c, messages: c.messages.map((m) => (m.id === id ? fn(m) : m)) });
const system = (ev: ChatEvent, text: string): PersonMessage => ({ id: ev.id, from: ev.from, at: ev.at, text, system: true, reactions: {} });

/**
 * Applies one opened event. Returns the same conversation when the event is a repeat, comes from
 * someone who isn't in the chat, or isn't allowed (an edit of someone else's message). Unknown
 * kinds from a newer Lens are ignored, never an error.
 */
export function apply(c: Conversation, ev: ChatEvent, now: number): Conversation {
  if (!ev || typeof ev.id !== "string" || ev.id.length < 8 || ev.id.length > 64 || c.seen[ev.id]) return c;
  if (ev.chat !== c.id || typeof ev.from !== "string" || !ev.body || typeof ev.body !== "object") return c;
  const creating = ev.body.t === "group" && ev.body.op === "create" && c.members.length === 0 && c.kind === "group";
  if (!creating && !c.members.includes(ev.from)) return c;
  const at = Math.min(Number.isFinite(ev.at) ? ev.at : now, now + LIMITS.skewMs);
  const e: ChatEvent = { ...ev, at };
  const next = applyBody({ ...c, seen: { ...c.seen, [ev.id]: true } }, e, now);
  if (next === null) return c;
  if (next.waiting.length && next.messages.length !== c.messages.length) return retry(next, now);
  return next;
}

/** Events about a message that hadn't arrived yet get another go once something new lands. */
function retry(c: Conversation, now: number): Conversation {
  let out: Conversation = { ...c, waiting: [] };
  for (const w of c.waiting) out = applyBody(out, w, now) ?? out;
  return out;
}

const wait = (c: Conversation, ev: ChatEvent): Conversation => ({ ...c, waiting: [...c.waiting, ev].slice(-LIMITS.waiting) });

function applyBody(c: Conversation, ev: ChatEvent, now: number): Conversation | null {
  const b = ev.body;
  const isAdmin = c.admins.includes(ev.from);
  const ttl = (v: unknown) => (typeof v === "number" && v > 0 ? ev.at + Math.min(v, 365 * 24 * 3600) * 1000 : c.timer ? ev.at + c.timer * 1000 : undefined);
  const replyTo = (v: unknown) => (typeof v === "string" && v.length <= 64 ? v : undefined);
  const notTyping = (): Record<string, number> => {
    const { [ev.from]: _gone, ...rest } = c.typing;
    return rest;
  };
  /** Group rules: who may do `key`. Direct chats have none. */
  const may = (key: Perm, fallback: "all" | "admins"): boolean => c.kind !== "group" || isAdmin || (c.perms?.[key] ?? fallback) === "all";
  const topicOf = (v: unknown): string | undefined => (typeof v === "string" && c.topics?.some((t) => t.id === v && !t.closed) ? v : undefined);
  /** Things a person posts (as against changes to them). Refused when posting is admins-only, or inside the slow-mode gap. */
  const posting = b.t === "text" || b.t === "file" || b.t === "sticker" || b.t === "poll" || b.t === "location" || b.t === "contact" || b.t === "wave" || b.t === "dice";
  if (posting) {
    if (!may("send", "all")) return null;
    if (c.kind === "group" && c.slow && !isAdmin && ev.at - (c.lastSent?.[ev.from] ?? -Infinity) < c.slow * 1000) return null;
    c = { ...c, lastSent: c.kind === "group" && c.slow ? { ...c.lastSent, [ev.from]: Math.max(ev.at, c.lastSent?.[ev.from] ?? 0) } : c.lastSent };
  }
  const post = (m: Partial<PersonMessage>): Conversation => ({ ...c, typing: notTyping(), messages: insert(c.messages, { id: ev.id, from: ev.from, at: ev.at, reactions: {}, ...m }) });
  switch (b.t) {
    case "location": {
      const lat = num(b.lat, -90, 90), lon = num(b.lon, -180, 180);
      if (lat === undefined || lon === undefined) return null;
      const live = num(b.live, 60, 8 * 3600);
      return post({ location: { lat, lon, label: cleanText(b.label, 80) || undefined, liveUntil: live ? ev.at + live * 1000 : undefined } });
    }
    case "contact": {
      const name = cleanText(b.name, 60);
      if (typeof b.id !== "string" || !b.id.startsWith("did:key:") || b.id.length > 120 || !name) return null;
      return post({ contact: { id: b.id, name } });
    }
    case "wave":
      return post({ wave: true });
    case "dice": {
      const value = num(b.value, 1, 64);
      if (!(DICE as readonly string[]).includes(b.emoji) || value === undefined || !Number.isInteger(value)) return null;
      return post({ dice: { emoji: b.emoji, value } });
    }
    case "emoji":
      return isEmoji(b.emoji) && may("info", "all") ? { ...c, emoji: b.emoji, messages: insert(c.messages, system(ev, "chat:emoji")) } : null;
    case "look": {
      if (!may("info", "all")) return null;
      if (b.look === null) return { ...c, look: undefined, messages: insert(c.messages, system(ev, "chat:look:off")) };
      // Kept as sent and checked field by field when worn (themes/chatThemes.ts chatFromPart); only its size is limited here.
      if (typeof b.look !== "object" || Array.isArray(b.look) || JSON.stringify(b.look).length > 4000) return null;
      return { ...c, look: b.look, messages: insert(c.messages, system(ev, "chat:look")) };
    }
    case "nick": {
      if (!c.members.includes(b.member) || !may("info", "all")) return null;
      const name = cleanText(b.name, 40);
      const { [b.member]: _old, ...rest } = c.nicks ?? {};
      return { ...c, nicks: name ? { ...rest, [b.member]: name } : rest, messages: insert(c.messages, system(ev, `chat:nick:${b.member}`)) };
    }
    case "about":
      return c.kind === "group" && may("info", "admins") ? { ...c, about: cleanText(b.text, 500) || undefined, messages: insert(c.messages, system(ev, "group:about")) } : null;
    case "perm":
      if (c.kind !== "group" || !isAdmin || !(PERMS as readonly string[]).includes(b.key) || (b.who !== "all" && b.who !== "admins")) return null;
      return { ...c, perms: { ...c.perms, [b.key]: b.who }, messages: insert(c.messages, system(ev, `group:perm:${b.key}:${b.who}`)) };
    case "slow":
      if (c.kind !== "group" || !isAdmin || !(SLOW as readonly number[]).includes(b.seconds)) return null;
      return { ...c, slow: b.seconds || undefined, lastSent: b.seconds ? c.lastSent : undefined, messages: insert(c.messages, system(ev, `group:slow:${b.seconds}`)) };
    case "topic": {
      if (c.kind !== "group" || !isAdmin || typeof b.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(b.id)) return null;
      const topics = c.topics ?? [];
      const had = topics.find((t) => t.id === b.id);
      const name = cleanText(b.name, 60);
      if (b.op === "open") return had || !name || topics.length >= MAX_TOPICS ? null : { ...c, topics: [...topics, { id: b.id, name }] };
      if (!had) return null;
      if (b.op === "rename") return name ? { ...c, topics: topics.map((t) => (t.id === b.id ? { ...t, name } : t)) } : null;
      return b.op === "close" ? { ...c, topics: topics.map((t) => (t.id === b.id ? { ...t, closed: true } : t)) } : null;
    }
    case "text": {
      const text = cleanText(b.text, LIMITS.text);
      if (!text) return null;
      const mentions = Array.isArray(b.mentions) ? b.mentions.filter((m) => c.members.includes(m)).slice(0, 20) : undefined;
      return post({ text, replyTo: replyTo(b.replyTo), mentions: mentions?.length ? mentions : undefined, expiresAt: ttl(b.ttl), silent: b.silent === true || undefined, effect: (EFFECTS as readonly string[]).includes(b.effect as string) ? b.effect : undefined, forward: cleanText(b.forward, 60) || undefined, topic: topicOf(b.topic) });
    }
    case "file": {
      const f = b.file;
      if (!f || !["image", "video", "voice", "file", "pack", "gif", "round"].includes(f.kind) || typeof f.at !== "string" || typeof f.key !== "string") return null;
      if (!(f.size > 0 && f.size <= LIMITS.fileBytes)) return null;
      const file: FileRef = { kind: f.kind, name: cleanText(f.name, 120) || "File", size: Math.round(f.size), mime: cleanText(f.mime, 80), at: f.at.slice(0, 500), key: f.key.slice(0, 200), seconds: num(f.seconds, 0, 3600), peaks: Array.isArray(f.peaks) ? f.peaks.slice(0, 64).map((p) => Math.min(1, Math.max(0, Number(p) || 0))) : undefined, width: num(f.width, 1, 20000), height: num(f.height, 1, 20000) };
      const once = b.once === true && (file.kind === "image" || file.kind === "video" || file.kind === "round");
      return post({ file, text: cleanText(b.text, LIMITS.text) || undefined, replyTo: replyTo(b.replyTo), expiresAt: ttl(b.ttl), silent: b.silent === true || undefined, once: once || undefined, spoiler: b.spoiler === true || undefined, topic: topicOf(b.topic) });
    }
    case "sticker": {
      if (typeof b.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(b.id)) return null;
      return { ...c, typing: notTyping(), messages: insert(c.messages, { id: ev.id, from: ev.from, at: ev.at, sticker: b.id, expiresAt: ttl(b.ttl), reactions: {} }) };
    }
    case "poll": {
      const question = cleanText(b.question, 200);
      const choices = (Array.isArray(b.choices) ? b.choices : []).map((x) => cleanText(x, 80)).filter(Boolean).slice(0, LIMITS.pollChoices);
      if (!question || choices.length < 2) return null;
      const correct = Number.isInteger(b.correct) && (b.correct as number) >= 0 && (b.correct as number) < choices.length ? (b.correct as number) : undefined;
      // A quiz has one right answer, so it is always one choice each.
      return post({ poll: { question, choices, many: correct === undefined && !!b.many, votes: {}, anonymous: b.anonymous === true || undefined, correct }, topic: topicOf(b.topic) });
    }
    case "edit":
    case "delete":
    case "react":
    case "pin":
    case "viewed":
    case "pollClose":
    case "vote": {
      const m = c.messages.find((x) => x.id === b.target);
      if (!m) return wait(c, ev);
      if (m.system) return null;
      if (b.t === "edit") {
        const text = cleanText(b.text, LIMITS.text);
        if (m.from !== ev.from || m.deleted || !text || m.text === undefined || (m.edited ?? m.at) > ev.at) return null;
        return patch(c, m.id, (x) => ({ ...x, text, edited: ev.at }));
      }
      if (b.t === "delete") {
        if (m.from !== ev.from && !isAdmin) return null;
        return patch(c, m.id, (x) => ({ id: x.id, from: x.from, at: x.at, deleted: true, reactions: {} }));
      }
      if (b.t === "react") {
        if (m.deleted || !isEmoji(b.emoji)) return null;
        const had = m.reactions[b.emoji] ?? [];
        const who = b.on ? [...new Set([...had, ev.from])] : had.filter((id) => id !== ev.from);
        const { [b.emoji]: _old, ...others } = m.reactions;
        if (b.on && !had.length && Object.keys(others).length >= LIMITS.reactionsPerMessage) return null;
        return patch(c, m.id, (x) => ({ ...x, reactions: who.length ? { ...others, [b.emoji]: who } : others }));
      }
      if (b.t === "viewed") {
        // Whoever it was sent to opened it: everyone drops the pointer, so it can't be opened again.
        if (!m.once || m.opened || m.from === ev.from) return null;
        return patch(c, m.id, (x) => ({ ...x, opened: true, file: undefined, text: undefined }));
      }
      if (b.t === "pollClose") {
        if (!m.poll || m.poll.closed || (m.from !== ev.from && !isAdmin)) return null;
        return patch(c, m.id, (x) => ({ ...x, poll: { ...x.poll!, closed: true } }));
      }
      if (b.t === "pin") {
        if (!may("pin", "admins")) return null;
        if (b.on && !m.pinned && c.messages.filter((x) => x.pinned).length >= LIMITS.pins) return null;
        return patch(c, m.id, (x) => ({ ...x, pinned: b.on || undefined }));
      }
      if (!m.poll || m.poll.closed || !Array.isArray(b.choices)) return null;
      // A quiz answer is final: the first one counts.
      if (m.poll.correct !== undefined && m.poll.votes[ev.from]) return null;
      const picks = [...new Set(b.choices.filter((i) => Number.isInteger(i) && i >= 0 && i < m.poll!.choices.length))].slice(0, m.poll.many ? LIMITS.pollChoices : 1);
      const { [ev.from]: _mine, ...rest } = m.poll.votes;
      return patch(c, m.id, (x) => ({ ...x, poll: { ...x.poll!, votes: picks.length ? { ...rest, [ev.from]: picks } : rest } }));
    }
    case "receipt": {
      const upTo = Math.min(Number(b.upTo) || 0, now + LIMITS.skewMs);
      const bump = (map: Record<string, number>) => ({ ...map, [ev.from]: Math.max(map[ev.from] ?? 0, upTo) });
      if (b.state === "read") return { ...c, read: bump(c.read), delivered: bump(c.delivered) };
      if (b.state === "delivered") return { ...c, delivered: bump(c.delivered) };
      return null;
    }
    case "typing":
      return b.on ? { ...c, typing: { ...c.typing, [ev.from]: ev.at + LIMITS.typingMs } } : { ...c, typing: notTyping() };
    case "timer": {
      if (c.kind === "group" && !isAdmin) return null;
      const seconds = (TIMERS as readonly number[]).includes(b.seconds) ? b.seconds : null;
      if (seconds === null) return null;
      return { ...c, timer: seconds, messages: insert(c.messages, system(ev, seconds ? `timer:${seconds}` : "timer:off")) };
    }
    case "group":
      return applyGroup(c, ev, b, isAdmin);
    default:
      return c;
  }
}

function applyGroup(c: Conversation, ev: ChatEvent, b: Extract<Body, { t: "group" }>, isAdmin: boolean): Conversation | null {
  if (c.kind !== "group") return null;
  const say = (text: string) => insert(c.messages, system(ev, text));
  switch (b.op) {
    case "create": {
      if (c.members.length) return null;
      const members = [...new Set([ev.from, ...(Array.isArray(b.members) ? b.members.filter((m) => typeof m === "string") : [])])].slice(0, LIMITS.groupMembers);
      return { ...c, name: cleanText(b.name, 60) || "Group", members, admins: [ev.from], messages: say("group:create") };
    }
    case "rename": {
      const name = cleanText(b.name, 60);
      return isAdmin && name ? { ...c, name, messages: say("group:rename") } : null;
    }
    case "add":
      if (!(isAdmin || c.perms?.add === "all") || typeof b.member !== "string" || c.members.includes(b.member) || c.members.length >= LIMITS.groupMembers) return null;
      return { ...c, members: [...c.members, b.member], messages: say(`group:add:${b.member}`) };
    case "remove":
      if (!isAdmin || !c.members.includes(b.member) || b.member === ev.from) return null;
      return { ...c, members: c.members.filter((m) => m !== b.member), admins: c.admins.filter((m) => m !== b.member), messages: say(`group:remove:${b.member}`) };
    case "admin":
      if (!isAdmin || !c.members.includes(b.member)) return null;
      if (!b.on && c.admins.length === 1 && c.admins[0] === b.member) return null;
      return { ...c, admins: b.on ? [...new Set([...c.admins, b.member])] : c.admins.filter((m) => m !== b.member) };
    case "leave": {
      const members = c.members.filter((m) => m !== ev.from);
      let admins = c.admins.filter((m) => m !== ev.from);
      // A group never ends up with nobody in charge: the longest-standing member takes over.
      if (!admins.length && members.length) admins = [members[0]];
      return { ...c, members, admins, messages: say("group:leave") };
    }
    default:
      return c;
  }
}

function num(v: unknown, min: number, max: number): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined;
}

/** Drops messages whose time is up, and typing marks that went stale. Call on a timer and on open. */
export function sweep(c: Conversation, now: number): Conversation {
  const messages = c.messages.filter((m) => !m.expiresAt || m.expiresAt > now);
  const typing = Object.fromEntries(Object.entries(c.typing).filter(([, until]) => until > now));
  if (messages.length === c.messages.length && Object.keys(typing).length === Object.keys(c.typing).length) return c;
  return { ...c, messages, typing };
}

/** Who is typing right now, other than you. */
export const typingNow = (c: Conversation, me: string, now: number): string[] => Object.entries(c.typing).filter(([id, until]) => id !== me && until > now).map(([id]) => id);

/** The ticks on one of your messages: read once everyone else has read it, delivered once anyone has it. */
export function receiptOf(c: Conversation, m: PersonMessage, me: string): Receipt {
  const others = c.members.filter((id) => id !== me);
  if (!others.length) return "sent";
  if (others.every((id) => (c.read[id] ?? 0) >= m.at)) return "read";
  if (others.some((id) => (c.delivered[id] ?? 0) >= m.at)) return "delivered";
  return "sent";
}

/** Messages after your own read mark that aren't yours; mentions of you among them. */
export function unreadOf(c: Conversation, me: string): { unread: number; mentions: number } {
  const mark = c.read[me] ?? 0;
  const fresh = c.messages.filter((m) => m.at > mark && m.from !== me && !m.system && !m.deleted);
  return { unread: fresh.length, mentions: fresh.filter((m) => m.mentions?.includes(me)).length };
}

/** The conversation as the chat window's own message list (src/chat/model.ts), so one UI draws both. */
export function toMessages(c: Conversation, me: string, opts: { sending?: string[]; failed?: string[] } = {}): Message[] {
  return c.messages.map((m) => {
    const mine = m.from === me;
    const reactions: Reaction[] = Object.entries(m.reactions).map(([emoji, who]) => ({ emoji, count: who.length, mine: who.includes(me) || undefined }));
    const receipt: Receipt | undefined = !mine || m.system ? undefined : opts.failed?.includes(m.id) ? "error" : opts.sending?.includes(m.id) ? "sending" : receiptOf(c, m, me);
    const f = m.file;
    return {
      id: m.id,
      from: mine ? "me" : m.from,
      at: m.at,
      text: m.deleted ? undefined : m.sticker ? `[sticker:${m.sticker}]` : m.text,
      system: m.system || m.deleted || undefined,
      receipt,
      replyTo: m.replyTo,
      reactions: reactions.length ? reactions : undefined,
      media: f && (f.kind === "image" || f.kind === "video") ? [{ kind: f.kind, src: f.at, alt: f.name }] : undefined,
      audio: f?.kind === "voice" ? { seconds: f.seconds ?? 0, peaks: f.peaks ?? [] } : undefined,
    };
  });
}

// ---------------------------------------------------------------- sending

export interface Outgoing {
  event: ChatEvent;
  tries: number;
  nextAt: number;
  /** Send later: held until then. The event's own time is set when it leaves. */
  scheduled?: boolean;
}

/** Holds a message until `when` (at most a year ahead). It can be changed or dropped until it leaves. */
export function schedule(event: ChatEvent, when: number, now: number): Outgoing {
  const at = Math.min(Math.max(when, now), now + 365 * 24 * 3600_000);
  return { event: { ...event, at }, tries: 0, nextAt: at, scheduled: true };
}

/** Poll results as a reader may see them: an anonymous poll never says who, a quiz hides the answer until you have answered or it closed. */
export function pollView(m: PersonMessage, me: string): { counts: number[]; voters: string[][] | null; mine: number[]; correct: number | null; total: number } | null {
  const p = m.poll;
  if (!p) return null;
  const counts = p.choices.map((_, i) => Object.values(p.votes).filter((v) => v.includes(i)).length);
  const voters = p.anonymous ? null : p.choices.map((_, i) => Object.entries(p.votes).filter(([, v]) => v.includes(i)).map(([id]) => id));
  const mine = p.votes[me] ?? [];
  return { counts, voters, mine, correct: p.correct !== undefined && (mine.length > 0 || p.closed) ? p.correct : null, total: Object.keys(p.votes).length };
}

/** The name to show for a member: the chat's nickname for them first. */
export const nameIn = (c: Conversation, member: string, fallback: string): string => c.nicks?.[member] ?? fallback;

/** Seconds a member must still wait in a slow-mode group, 0 when they may post. */
export function slowWait(c: Conversation, member: string, now: number): number {
  if (c.kind !== "group" || !c.slow || c.admins.includes(member)) return 0;
  return Math.max(0, Math.ceil(((c.lastSent?.[member] ?? -Infinity) + c.slow * 1000 - now) / 1000));
}

/** A message passed on to another chat: the words and file travel, the reactions, replies and receipts don't. */
export function forwardBody(m: PersonMessage, originalName: string): Body | null {
  if (m.deleted || m.system || m.once) return null;
  if (m.file) return { t: "file", file: m.file, text: m.text };
  if (m.text) return { t: "text", text: m.text, forward: originalName };
  if (m.location) return { t: "location", lat: m.location.lat, lon: m.location.lon, label: m.location.label };
  if (m.contact) return { t: "contact", id: m.contact.id, name: m.contact.name };
  return m.sticker ? { t: "sticker", id: m.sticker } : null;
}

/** How long to wait before try number `tries` (1 s, 2 s, 4 s … capped at 5 minutes). */
export const retryDelay = (tries: number): number => Math.min(5 * 60_000, 1000 * 2 ** Math.max(0, tries - 1));

/** What to send now. Typing marks and receipts older than a minute aren't worth sending late. */
export function due(queue: Outgoing[], now: number): { send: Outgoing[]; keep: Outgoing[] } {
  const fresh = queue.filter((o) => !((o.event.body.t === "typing" || o.event.body.t === "receipt") && now - o.event.at > 60_000));
  return { send: fresh.filter((o) => o.nextAt <= now), keep: fresh };
}

export const failed = (o: Outgoing, now: number): Outgoing => ({ ...o, tries: o.tries + 1, nextAt: now + retryDelay(o.tries + 1) });

export function newId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return [...random(12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function makeEvent(c: Conversation, me: string, body: Body, now: number): ChatEvent {
  return { v: PROTOCOL, id: newId(), chat: c.id, from: me, at: now, body };
}
