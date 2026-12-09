// Lens Forum: what the app knows about boards, topics and posts, and the small pure rules the
// screens share (how replies nest, what "2 of 6" means, how a draft is kept). The server's side of
// the same shapes is tools/lens-server/src/forum.mjs. Reference: docs/FORUM.md.
import type { LensServer } from "./server";

import type { Picture } from "../identity/picture";

export type Role = "member" | "helper" | "mod" | "maker";
export type ReactionKind = "helpful" | "thanks" | "same" | "like";
export type FollowLevel = "all" | "replies" | "none";
export type Sort = "latest" | "top" | "new";
export type View = "home" | "following" | "unanswered" | "saved" | "mine";

export interface Board { id: string; name: string; about: string; kind: "open" | "qa" | "announce"; topics: number; last_post_at: number | null; canPost: boolean }
export interface Member { id: string; short: string; name: string; role: Role; created: number; posts: number; likes_received: number; trust: 0 | 1 | 2 }
export interface Topic {
  id: number; board: string; author: string; author_name: string; author_short: string; author_role: Role; author_picture?: Picture;
  title: string; excerpt: string; tags: string[]; created: number; last_post_at: number;
  replies: number; likes: number; views: number; pinned: boolean; locked: boolean; solved: boolean; solved_post: number; hasPoll: boolean; unread?: boolean;
}
export interface Poll { question: string; choices: string[]; closes: number; votes: number[]; mine: number | null }
export interface Post {
  id: number; topic: number; author: string; author_name: string; author_short: string; author_role: Role; author_picture?: Picture;
  body: string; removed?: "author" | "mod"; reply_to?: number; created: number; edited?: number;
  reactions: { kind: ReactionKind; n: number; mine: boolean }[];
}
export interface TopicPage { topic: Topic & { poll: Poll | null }; posts: Post[]; answer: Post | null; next: number | null; mine: { follow: FollowLevel; saved: boolean; read: number; canPick: boolean; canModerate: boolean } | null }
export interface Notice { id: number; kind: "reply" | "mention" | "answer" | "picked"; topic: number; post: number; at: number; seen: boolean; title: string; actor_name: string }

/** Words on the screen. Labels over icons (DESIGN §4.2): a reaction says what it means. */
export const REACTION_LABELS: Record<ReactionKind, string> = { helpful: "Helpful", thanks: "Thanks", same: "Same here", like: "Like" };
export const FOLLOW_LABELS: Record<FollowLevel, { label: string; hint: string }> = {
  all: { label: "Every reply", hint: "A notification each time" },
  replies: { label: "Replies to me", hint: "And when I am mentioned" },
  none: { label: "Nothing", hint: "Mute this topic" },
};
export const SORT_LABELS: Record<Sort, string> = { latest: "Latest", top: "Top", new: "New" };
/** Only roles that mean something to a reader get a badge; "member" shows nothing. */
export const ROLE_LABELS: Record<Role, string | null> = { member: null, helper: "Helper", mod: "Moderator", maker: "Maker" };
export const NOTICE_TEXT: Record<Notice["kind"], (who: string) => string> = {
  reply: (who) => `${who} replied`,
  mention: (who) => `${who} mentioned you`,
  answer: (who) => `${who} answered`,
  picked: (who) => `${who} picked your reply as the answer`,
};

// ---------------------------------------------------------------- the calls

export const forumApi = (s: LensServer) => ({
  /** `asMe` signs in first, so each board's `canPost` is about this person and not about a reader. */
  boards: (asMe = false) => (asMe ? s.write<Board[]>("GET", "/forum/boards") : s.read<Board[]>("/forum/boards")),
  topics: (q: { board?: string; sort?: Sort; view?: View; tag?: string; q?: string; before?: number } = {}) =>
    (q.view && q.view !== "home" && q.view !== "unanswered" ? s.write<{ topics: Topic[]; next: number | null }>("GET", "/forum/topics?" + query(q)) : s.read<{ topics: Topic[]; next: number | null }>("/forum/topics", { ...q, view: q.view === "home" ? undefined : q.view })),
  topic: (id: number, after?: number) => s.read<TopicPage>(`/forum/topics/${id}`, { after }),
  newTopic: (t: { board: string; title: string; body: string; tags?: string[]; poll?: { question: string; choices: string[]; days?: number } }) => s.write<{ topic: number; post: number }>("POST", "/forum/topics", t),
  reply: (topic: number, body: string, reply_to?: number) => s.write<{ post: number }>("POST", `/forum/topics/${topic}/posts`, { body, reply_to }),
  edit: (post: number, body: string, extra: { title?: string; tags?: string[] } = {}) => s.write<{ post: number }>("PATCH", `/forum/posts/${post}`, { body, ...extra }),
  remove: (post: number) => s.write<{ ok: true }>("DELETE", `/forum/posts/${post}`),
  react: (post: number, kind: ReactionKind, on: boolean) => s.write<{ ok: true }>("POST", `/forum/posts/${post}/react`, { kind, on }),
  pickAnswer: (topic: number, post: number | null) => s.write<{ ok: true }>("POST", `/forum/topics/${topic}/answer`, { post: post ?? 0 }),
  vote: (topic: number, choice: number | null) => s.write<Poll>("POST", `/forum/topics/${topic}/vote`, { choice }),
  follow: (topic: number, level: FollowLevel) => s.write<{ level: FollowLevel }>("POST", `/forum/topics/${topic}/follow`, { level }),
  save: (topic: number, on: boolean) => s.write<{ saved: boolean }>("POST", `/forum/topics/${topic}/save`, { on }),
  markRead: (topic: number, post: number) => s.write<{ ok: true }>("POST", `/forum/topics/${topic}/read`, { post }),
  notices: () => s.write<{ notifications: Notice[]; unseen: number }>("GET", "/forum/notifications"),
  seen: (ids?: number[]) => s.write<{ ok: true }>("POST", "/forum/notifications/seen", ids ? { ids } : {}),
  member: (id: string) => s.read<{ member: Member; recent: { id: number; title: string; board: string; created: number }[]; muted: boolean }>(`/forum/members/${encodeURIComponent(id)}`),
  mute: (member: string, on: boolean) => s.write<{ muted: boolean }>("POST", "/forum/mute", { member, on }),
  report: (kind: "post" | "topic" | "member", id: number | string, reason: "spam" | "abuse" | "illegal" | "off-topic" | "other", note = "") => s.write<{ ok: true }>("POST", "/forum/report", { kind, id, reason, note }),
});

const query = (q: Record<string, unknown>) => Object.entries(q).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");

// ---------------------------------------------------------------- rules the screens share

export interface PostNode { post: Post; replies: Post[] }

/**
 * Replies nest one level and no deeper: a reply to a reply sits under the same first post, in
 * time order, so a long back-and-forth never walks off the right edge of the window.
 */
export function nest(posts: Post[]): PostNode[] {
  const byId = new Map(posts.map((p) => [p.id, p]));
  const rootOf = (p: Post): number => {
    let cur = p;
    for (let i = 0; i < 50 && cur.reply_to && byId.has(cur.reply_to); i++) cur = byId.get(cur.reply_to)!;
    return cur.id;
  };
  const nodes = new Map<number, PostNode>();
  for (const p of posts) {
    const root = rootOf(p);
    if (root === p.id) nodes.set(p.id, { post: p, replies: [] });
    else nodes.get(root)?.replies.push(p);
  }
  return [...nodes.values()];
}

/** The timeline at the side of a topic: "2 of 6", and how far down the track the thumb sits. */
export function timeline(postIds: number[], current: number, total: number): { label: string; at: number } {
  const index = Math.max(0, postIds.indexOf(current));
  const n = Math.max(total, postIds.length, 1);
  return { label: `${index + 1} of ${n}`, at: n <= 1 ? 0 : index / (n - 1) };
}

/** "18 min ago", "Yesterday", "Dec 3". Short, and never a countdown that ticks. */
export function ago(at: number, now: number): string {
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 24 * 3600) return `${Math.floor(s / 3600)} h ago`;
  if (s < 48 * 3600) return "Yesterday";
  const d = new Date(at);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}${d.getFullYear() === new Date(now).getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}

/** 1 240 reads as "1.2k": counts stay short so rows line up. */
export function short(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return (Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "") + "k";
  if (n < 1_000_000) return Math.floor(n / 1000) + "k";
  return (Math.floor(n / 100_000) / 10).toFixed(1).replace(/\.0$/, "") + "m";
}

export function pollShares(poll: Poll): { choice: string; votes: number; percent: number; mine: boolean }[] {
  const total = poll.votes.reduce((a, b) => a + b, 0);
  return poll.choices.map((choice, i) => ({ choice, votes: poll.votes[i] ?? 0, percent: total ? Math.round(((poll.votes[i] ?? 0) / total) * 100) : 0, mine: poll.mine === i }));
}

/** Pressing a reaction changes it on screen at once; the server's answer replaces it later. */
export function withReaction(post: Post, kind: ReactionKind, on: boolean): Post {
  const had = post.reactions.find((r) => r.kind === kind);
  if (!!had?.mine === on) return post;
  const n = Math.max(0, (had?.n ?? 0) + (on ? 1 : -1));
  const rest = post.reactions.filter((r) => r.kind !== kind);
  return { ...post, reactions: n ? [...rest, { kind, n, mine: on }] : rest };
}

// ---------------------------------------------------------------- drafts

export interface Draft { title?: string; body: string; board?: string; tags?: string[]; at: number }
export type Drafts = Record<string, Draft>;
export const draftKey = (topic?: number, replyTo?: number): string => (topic ? `t${topic}${replyTo ? `:r${replyTo}` : ""}` : "new");
export const MAX_DRAFTS = 30;

/** What you were writing is kept on this PC until you post it or clear it; empty drafts aren't kept. */
export function keepDraft(drafts: Drafts, key: string, draft: Omit<Draft, "at">, now: number): Drafts {
  const { [key]: _old, ...rest } = drafts;
  if (!draft.body.trim() && !draft.title?.trim()) return rest;
  const next = { ...rest, [key]: { ...draft, at: now } };
  const keys = Object.keys(next).sort((a, b) => next[b].at - next[a].at);
  return Object.fromEntries(keys.slice(0, MAX_DRAFTS).map((k) => [k, next[k]]));
}

/** Whether a new topic can be posted, and the one line to show if it can't. */
export function topicProblem(t: { board?: string; title: string; body: string }): string | null {
  if (!t.board) return "Pick a board for this topic.";
  if ([...t.title.trim()].length < 8) return "Give the topic a title of a few words.";
  if (!t.body.trim()) return "Write something first.";
  return null;
}
