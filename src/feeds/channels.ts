// Every channel Lens Feeds and Lens Messages can carry, and the one honest way Lens reaches each
// (docs/plans/social-feed-inbox.md, "The route ladder"). Pure, so it is unit-tested
// (src/__tests__/channels.test.ts). The Feeds & Messages setup, the Feeds column and Settings all
// read this list, so a channel says the same thing about itself everywhere.
//
// Routes, safest first:
//   * open:   an open format or the service's own API with your sign-in. Lens reads posts.
//   * side:   the service's own site, side by side in Lens Browser. Lens reads only the unread
//             count the page puts in its title; nothing inside the page.
//   * reader: (off unless you turn it on, one site at a time) Lens reads the posts a page has
//             already drawn in a tab you opened and signed in to. It never scrolls, reloads,
//             clicks or posts, and what it reads stays on this PC. Most sites' terms don't allow
//             it, so it is marked Experimental and lives in Settings, never in setup.
// A channel is listed only with routes that work today (IDENTITY promise 10: not ready, not shown).

export type Route = "open" | "side";
export type Group = "feed" | "inbox";

/** How the setup connects a channel. "none": nothing to do, it opens side by side. */
export type ConnectKind = "rss" | "youtube" | "bluesky" | "mastodon" | "github" | "matrix" | "beeper" | "none";

export interface Channel {
  id: string;
  label: string;
  group: Group;
  /** Monogram and colour for the dot (never a logo image). */
  mono: string;
  color: string;
  route: Route;
  /** The route in two or three words, shown on the channel's tile. */
  tag: string;
  /** What Lens does for this channel, in one line. */
  line: string;
  connect: ConnectKind;
  /** The Lens Feeds source kind a connection creates (open feed channels). */
  source?: string;
  /** The Lens Messages catalogue id (side-by-side messengers). */
  app?: string;
  /** Where a side-by-side channel opens. */
  url?: string;
  /** Connects through another channel's sign-in (Threads rides on Mastodon). */
  via?: string;
  /** A passive tab reader exists for this site (Settings › Feeds › Read from my own tabs). */
  reader?: boolean;
}

const SIDE_FEED = "Opens side by side in Lens Browser, with its own sign-in.";
const SIDE_INBOX = "Opens side by side in Lens Browser. Lens shows its unread count.";

export const CHANNELS: readonly Channel[] = [
  // ---------------------------------------------------------------------------------- feeds
  { id: "rss", label: "Sites and blogs", group: "feed", mono: "R", color: "#f97316", route: "open", tag: "No account", line: "Any site, newsletter or podcast with a feed. Paste its address, or bring a whole reader over.", connect: "rss", source: "rss" },
  { id: "youtube", label: "YouTube", group: "feed", mono: "Y", color: "#dc2626", route: "open", tag: "No account", line: "New videos from the channels you add.", connect: "youtube", source: "youtube" },
  { id: "bluesky", label: "Bluesky", group: "feed", mono: "B", color: "#3b82f6", route: "open", tag: "Sign in", line: "Your home feed, and posting with a hold to approve.", connect: "bluesky", source: "bluesky" },
  { id: "mastodon", label: "Mastodon", group: "feed", mono: "M", color: "#8b5cf6", route: "open", tag: "Sign in", line: "Your home feed on any server, and posting with a hold to approve.", connect: "mastodon", source: "mastodon" },
  { id: "threads", label: "Threads", group: "feed", mono: "@", color: "#0f172a", route: "open", tag: "Through Mastodon", line: "Threads accounts you follow from Mastodon show up here. Your Threads home feed opens side by side.", connect: "mastodon", source: "mastodon", via: "mastodon", url: "https://www.threads.com/", reader: true },
  { id: "github", label: "GitHub", group: "feed", mono: "G", color: "#71717a", route: "open", tag: "Your token", line: "Your notifications: reviews, mentions and releases.", connect: "github", source: "github" },
  { id: "x", label: "X", group: "feed", mono: "X", color: "#27272a", route: "side", tag: "Side by side", line: SIDE_FEED, connect: "none", url: "https://x.com/home", reader: true },
  { id: "instagram", label: "Instagram", group: "feed", mono: "I", color: "#db2777", route: "side", tag: "Side by side", line: SIDE_FEED, connect: "none", url: "https://www.instagram.com/", reader: true },
  { id: "facebook", label: "Facebook", group: "feed", mono: "f", color: "#2563eb", route: "side", tag: "Side by side", line: SIDE_FEED, connect: "none", url: "https://www.facebook.com/", reader: true },
  { id: "reddit", label: "Reddit", group: "feed", mono: "r", color: "#ef4444", route: "side", tag: "Side by side", line: SIDE_FEED, connect: "none", url: "https://www.reddit.com/", reader: true },
  { id: "linkedin", label: "LinkedIn", group: "feed", mono: "in", color: "#0369a1", route: "side", tag: "Side by side", line: SIDE_FEED, connect: "none", url: "https://www.linkedin.com/feed/" },
  { id: "tiktok", label: "TikTok", group: "feed", mono: "T", color: "#111827", route: "side", tag: "Side by side", line: SIDE_FEED, connect: "none", url: "https://www.tiktok.com/following" },
  // ---------------------------------------------------------------------------------- inbox
  { id: "whatsapp", label: "WhatsApp", group: "inbox", mono: "W", color: "#16a34a", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "whatsapp" },
  { id: "telegram", label: "Telegram", group: "inbox", mono: "T", color: "#0ea5e9", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "telegram" },
  { id: "discord", label: "Discord", group: "inbox", mono: "D", color: "#6366f1", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "discord" },
  { id: "slack", label: "Slack", group: "inbox", mono: "S", color: "#7c3aed", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "slack" },
  { id: "messenger", label: "Messenger", group: "inbox", mono: "m", color: "#2563eb", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "messenger" },
  { id: "instagram-dm", label: "Instagram DMs", group: "inbox", mono: "I", color: "#db2777", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "instagram" },
  { id: "linkedin-dm", label: "LinkedIn DMs", group: "inbox", mono: "in", color: "#0369a1", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "linkedin" },
  { id: "signal", label: "Signal", group: "inbox", mono: "S", color: "#2563eb", route: "side", tag: "Desktop app", line: "Opens Signal on this PC. Signal has no web version.", connect: "none", app: "signal" },
  { id: "teams", label: "Teams", group: "inbox", mono: "T", color: "#4f46e5", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "teams" },
  { id: "gmail", label: "Gmail", group: "inbox", mono: "G", color: "#dc2626", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "gmail" },
  { id: "outlook", label: "Outlook", group: "inbox", mono: "O", color: "#0284c7", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "outlook" },
  { id: "googlechat", label: "Google Chat", group: "inbox", mono: "C", color: "#059669", route: "side", tag: "Side by side", line: SIDE_INBOX, connect: "none", app: "googlechat" },
  { id: "beeper", label: "Beeper", group: "inbox", mono: "B", color: "#4f46e5", route: "open", tag: "Link Beeper", line: "If you use Beeper, its chats from WhatsApp, Telegram, Signal and more show here with real messages, and replies with a hold to approve.", connect: "beeper" },
  { id: "matrix", label: "Matrix", group: "inbox", mono: "#", color: "#0d9488", route: "open", tag: "Sign in", line: "Your rooms, the newest message in each, and replies with a hold to approve.", connect: "matrix" },
];

const BY_ID = new Map(CHANNELS.map((c) => [c.id, c]));

export function channel(id: string): Channel | undefined {
  return BY_ID.get(id);
}

export function channelsIn(group: Group): Channel[] {
  return CHANNELS.filter((c) => c.group === group);
}

/** Feed channels that open side by side: the ids FeedsSettings.side may hold. */
export const SIDE_FEED_IDS: readonly string[] = CHANNELS.filter((c) => c.group === "feed" && !!c.url).map((c) => c.id);

/** The side-by-side chips the Feeds column shows, in catalogue order; unknown ids are dropped. */
export function sideChannels(ids: readonly string[] | null | undefined): Channel[] {
  const want = new Set(ids ?? []);
  return CHANNELS.filter((c) => c.group === "feed" && !!c.url && want.has(c.id));
}

// ------------------------------------------------------------------------- Threads through Mastodon

/** Hosts whose accounts are Threads profiles when they arrive through the fediverse. */
const THREADS_HOSTS = ["threads.net", "threads.com"];

/**
 * A Mastodon home feed carries posts from Threads accounts the person follows (those that turned
 * on fediverse sharing). Their handle ends in the Threads host; Lens shows them with the Threads
 * mark so the feed says where a post really came from.
 */
export function isThreadsHandle(handle: string | null | undefined): boolean {
  const h = (handle ?? "").trim().toLowerCase();
  const at = h.lastIndexOf("@");
  if (at <= 0) return false;
  return THREADS_HOSTS.includes(h.slice(at + 1));
}

/** The source to show for an item: "threads" for a Threads account seen through Mastodon. */
export function shownSource(source: string, authorHandle: string | null | undefined): string {
  return source === "mastodon" && isThreadsHandle(authorHandle) ? "threads" : source;
}

/** Sites with a passive tab reader, in feed order. Kept in step with `SITES` in
 *  src-tauri/src/feeds/reader.rs by src/__tests__/feedReader.test.ts. */
export function readerChannels(): Channel[] {
  return CHANNELS.filter((c) => c.reader);
}
