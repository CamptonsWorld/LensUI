// The Feeds & Messages setup (docs/plans/social-feed-inbox.md, "Onboarding"): its pages, its
// draft, and what Finish writes. Pure, so it is unit-tested (src/__tests__/socialSetup.test.ts).
//
// The rules are Lens setup's (docs/SETUP_PATTERN.md). A sign-in is real the moment it succeeds,
// so the setup holds every source it adds as a draft that is switched off: Finish switches the
// drafts on, Skip setup removes them and their sealed sign-ins, and nothing shows in Lens Feeds
// in between.
import type { SlidePage } from "./SetupSlides";
import { CHANNELS, channel, type Channel, type ConnectKind } from "../../feeds/channels";
import type { FeedsSettings, MessagesSettings, SourceView } from "../../types/generated";

export const SOCIAL_PAGES: readonly SlidePage[] = [
  { id: "welcome", label: "One feed, one inbox" },
  { id: "channels", label: "Your channels" },
  { id: "feed", label: "Your feed" },
  { id: "inbox", label: "Your inbox" },
  { id: "calm", label: "Keep it calm" },
  { id: "done", label: "Done" },
];

export type AlertChoice = "all" | "vip";

export interface SocialDraft {
  /** Channel ids ticked on the channels page, in the order ticked. */
  picked: string[];
  quiet: boolean;
  quietStartMin: number;
  quietEndMin: number;
  refreshMinutes: number;
  digest: boolean;
  alerts: AlertChoice;
}

export const REFRESH_CHOICES: readonly { minutes: number; label: string; line: string }[] = [
  { minutes: 15, label: "Every 15 minutes", line: "Fresh whenever you look." },
  { minutes: 30, label: "Every 30 minutes", line: "A lighter touch on your connection." },
  { minutes: 60, label: "Every hour", line: "A few calm updates a day." },
];

export const ALERT_CHOICES: readonly { id: AlertChoice; label: string; line: string }[] = [
  { id: "all", label: "Everyone", line: "Any new message can show an alert." },
  { id: "vip", label: "VIPs and mentions", line: "Only people you mark as VIP, and messages that mention you. Badges still count the rest." },
];

/**
 * A first draft. Quiet hours start on (they stay inside Lens and are one switch to undo, so they
 * earn Recommended); no channel starts ticked, because every channel reaches the network.
 */
export function socialDraft(feeds: Partial<FeedsSettings> | null | undefined): SocialDraft {
  const r = Number(feeds?.refreshMinutes);
  const refresh = REFRESH_CHOICES.some((c) => c.minutes === r) ? r : 15;
  const min = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? ((Math.round(v) % 1440) + 1440) % 1440 : d);
  return {
    picked: [],
    quiet: true,
    quietStartMin: min(feeds?.quietStartMin, 22 * 60),
    quietEndMin: min(feeds?.quietEndMin, 7 * 60),
    refreshMinutes: refresh,
    digest: feeds?.digestEnabled !== false,
    alerts: "all",
  };
}

/** Ticks or unticks a channel, keeping the order things were picked in. */
export function togglePick(picked: readonly string[], id: string): string[] {
  if (!channel(id)) return [...picked];
  return picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id];
}

export const pickedIn = (d: SocialDraft, group: Channel["group"]): Channel[] =>
  d.picked.map(channel).filter((c): c is Channel => !!c && c.group === group);

/**
 * The connect cards the feed page shows: one per kind of sign-in the picked feed channels need,
 * in the order picked. Threads rides on Mastodon's card, so picking both shows one card.
 */
export function feedCards(d: SocialDraft): { kind: Exclude<ConnectKind, "none" | "matrix" | "beeper">; channels: Channel[] }[] {
  const cards: { kind: Exclude<ConnectKind, "none" | "matrix" | "beeper">; channels: Channel[] }[] = [];
  for (const c of pickedIn(d, "feed")) {
    if (c.connect === "none" || c.connect === "matrix" || c.connect === "beeper") continue;
    const card = cards.find((x) => x.kind === c.connect);
    if (card) card.channels.push(c);
    else cards.push({ kind: c.connect, channels: [c] });
  }
  return cards;
}

/** Picked feed channels that open side by side: what Finish writes to FeedsSettings.side. */
export function sideIds(d: SocialDraft): string[] {
  return pickedIn(d, "feed").filter((c) => !!c.url).map((c) => c.id);
}

/** Picked messengers that open side by side: the Lens Messages catalogue ids. */
export function messengerApps(d: SocialDraft): string[] {
  return pickedIn(d, "inbox").flatMap((c) => (c.app ? [c.app] : []));
}

// ------------------------------------------------------------------------------- drafts

/** Sources that appeared since the setup opened: the ones it added. */
export function draftIds(before: readonly string[], now: readonly Pick<SourceView, "id">[]): string[] {
  const was = new Set(before);
  return now.map((s) => s.id).filter((id) => !was.has(id));
}

// ------------------------------------------------------------------------------- finish

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

/** What Finish writes to Lens Feeds: on, the calm choices, and the side-by-side channels added. */
export function feedsPatch(base: FeedsSettings, d: SocialDraft): FeedsSettings {
  return {
    ...base,
    enabled: true,
    quietEnabled: d.quiet,
    quietStartMin: d.quietStartMin,
    quietEndMin: d.quietEndMin,
    refreshMinutes: d.refreshMinutes,
    digestEnabled: d.digest,
    side: union(base.side ?? [], sideIds(d)),
  };
}

/** What Finish writes to Lens Messages; null when no inbox channel was picked (nothing changes). */
export function messagesPatch(base: MessagesSettings, d: SocialDraft): MessagesSettings | null {
  if (pickedIn(d, "inbox").length === 0) return null;
  return { ...base, enabled: true, apps: union(base.apps ?? [], messengerApps(d)) };
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export { hhmm };

export function parseHhmm(s: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return fallback;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h < 24 && mi < 60 ? h * 60 + mi : fallback;
}

/**
 * The receipt on the Done page: one line per thing Finish will do, and nothing it won't.
 * `connected` are the draft sources' labels; `matrix` is the signed-in Matrix user, if any;
 * `beeper` is true when this setup linked Beeper.
 */
export function socialSummary(d: SocialDraft, connected: readonly string[], matrix: string | null, beeper = false): string[] {
  const rows: string[] = [];
  if (connected.length) rows.push(`In your feed: ${connected.join(", ")}`);
  const side = pickedIn(d, "feed").filter((c) => c.connect === "none");
  if (side.length) rows.push(`Side by side: ${side.map((c) => c.label).join(", ")}`);
  const inbox = pickedIn(d, "inbox").filter((c) => c.connect === "none");
  if (inbox.length) rows.push(`Inbox badges: ${inbox.map((c) => c.label).join(", ")}`);
  if (beeper) rows.push("Beeper: linked, with its chats in your inbox");
  if (matrix) rows.push(`Matrix: signed in as ${matrix}`);
  const any = rows.length > 0;
  if (!any) return ["Channels: none yet. Add them any time in Settings › Focus & Notifications"];
  rows.push(`Quiet hours: ${d.quiet ? `${hhmm(d.quietStartMin)} to ${hhmm(d.quietEndMin)}` : "off"}`);
  if (connected.length) {
    rows.push(`Refresh: ${REFRESH_CHOICES.find((c) => c.minutes === d.refreshMinutes)?.label.toLowerCase() ?? `every ${d.refreshMinutes} minutes`}`);
    rows.push(`AI digest: ${d.digest ? "on" : "off"}`);
  }
  if (inbox.length || matrix || beeper) rows.push(`Alerts: ${ALERT_CHOICES.find((a) => a.id === d.alerts)?.label ?? "Everyone"}`);
  return rows;
}

/** Is there anything for Finish to switch on? (Otherwise Finish only closes the setup.) */
export function hasChanges(d: SocialDraft, drafts: readonly string[], matrix: string | null, beeper = false): boolean {
  return drafts.length > 0 || d.picked.some((id) => channel(id)?.connect === "none") || !!matrix || beeper;
}

/** Channels as the channels page groups them. */
export const CHANNEL_GROUPS: readonly { group: Channel["group"]; title: string; line: string }[] = [
  { group: "feed", title: "Feeds", line: "What the people and places you follow have posted." },
  { group: "inbox", title: "Messages", line: "Where people write to you." },
];

export { CHANNELS };
