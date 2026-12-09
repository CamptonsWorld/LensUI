// The Feeds & Messages setup's rules (src/setup/feature/socialSetup.ts, docs/SETUP_PATTERN.md):
// nothing ticked to begin with, drafts held until Finish, and a receipt that lists only what
// Finish will do.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SOCIAL_PAGES, draftIds, feedCards, feedsPatch, hasChanges, messagesPatch, messengerApps, parseHhmm, sideIds, socialDraft, socialSummary, togglePick, type SocialDraft } from "../setup/feature/socialSetup";
import { FEATURES, FIND_LATER } from "../setup/catalogue";
import type { FeedsSettings, MessagesSettings } from "../types/generated";

const root = join(import.meta.dir, "..", "..");
const FEEDS: FeedsSettings = { enabled: false, mutes: ["spoilers"], quietEnabled: false, quietStartMin: 1320, quietEndMin: 420, refreshMinutes: 15, digestHours: 12, digestEnabled: true, columnWidth: 352, showMedia: true, hideNsfw: true, side: ["reddit"] };
const MSGS: MessagesSettings = { enabled: false, apps: ["slack"], vip: ["Sam"], keywords: [], mirrorToasts: false, showPreviews: false, dockBadges: true, matrixHomeserver: null, matrixUser: null, beeper: false };
const pick = (...ids: string[]): SocialDraft => ({ ...socialDraft(FEEDS), picked: ids });

describe("Feeds & Messages setup", () => {
  test("six pages, headlines of six words or fewer", () => {
    expect(SOCIAL_PAGES.map((p) => p.id)).toEqual(["welcome", "channels", "feed", "inbox", "calm", "done"]);
    for (const p of SOCIAL_PAGES) expect(p.label.split(" ").length).toBeLessThanOrEqual(6);
  });

  test("a first draft ticks no channel (each reaches the network) and starts quiet hours on", () => {
    const d = socialDraft(FEEDS);
    expect(d.picked).toEqual([]);
    expect(d.quiet).toBe(true);
    expect(d.refreshMinutes).toBe(15);
    expect(socialDraft({ refreshMinutes: 7 } as FeedsSettings).refreshMinutes).toBe(15);
    expect(socialDraft(null).quietStartMin).toBe(22 * 60);
  });

  test("ticking keeps the order picked and ignores ids that aren't channels", () => {
    let p = togglePick([], "mastodon");
    p = togglePick(p, "rss");
    p = togglePick(p, "not-a-channel");
    expect(p).toEqual(["mastodon", "rss"]);
    expect(togglePick(p, "mastodon")).toEqual(["rss"]);
  });

  test("one connect card per sign-in: Threads shares Mastodon's, side-by-side channels need none", () => {
    const cards = feedCards(pick("threads", "x", "rss", "mastodon", "instagram", "whatsapp", "matrix"));
    expect(cards.map((c) => c.kind)).toEqual(["mastodon", "rss"]);
    expect(cards[0].channels.map((c) => c.id)).toEqual(["threads", "mastodon"]);
    expect(feedCards(pick("x", "reddit"))).toEqual([]);
  });

  test("sources that appeared since the setup opened are its drafts", () => {
    expect(draftIds(["rss:a"], [{ id: "rss:a" }, { id: "bluesky:me" }])).toEqual(["bluesky:me"]);
    expect(draftIds([], [])).toEqual([]);
  });

  test("Finish turns Feeds on, keeps what was there and adds the side-by-side channels picked", () => {
    const d = { ...pick("x", "threads", "rss", "reddit"), quiet: false, refreshMinutes: 30, digest: false };
    const f = feedsPatch(FEEDS, d);
    expect(f.enabled).toBe(true);
    expect(f.mutes).toEqual(["spoilers"]);
    expect(f.side).toEqual(["reddit", "x", "threads"]);
    expect(sideIds(d)).toEqual(["x", "threads", "reddit"]);
    expect([f.quietEnabled, f.refreshMinutes, f.digestEnabled]).toEqual([false, 30, false]);
  });

  test("Lens Messages changes only when a messenger was picked, and keeps VIPs and earlier apps", () => {
    expect(messagesPatch(MSGS, pick("rss", "x"))).toBeNull();
    const m = messagesPatch(MSGS, pick("whatsapp", "instagram-dm", "matrix"));
    expect(m?.enabled).toBe(true);
    expect(m?.apps).toEqual(["slack", "whatsapp", "instagram"]);
    expect(m?.vip).toEqual(["Sam"]);
    expect(messengerApps(pick("signal"))).toEqual(["signal"]);
  });

  test("the receipt lists what Finish will do, and nothing else", () => {
    expect(socialSummary(pick(), [], null)).toEqual(["Channels: none yet. Add them any time in Settings › Focus & Notifications"]);
    expect(hasChanges(pick(), [], null)).toBe(false);
    const d = pick("rss", "x", "whatsapp");
    const rows = socialSummary(d, ["The Quiet Desk"], null);
    expect(rows).toEqual(["In your feed: The Quiet Desk", "Side by side: X", "Inbox badges: WhatsApp", "Quiet hours: 22:00 to 07:00", "Refresh: every 15 minutes", "AI digest: on", "Alerts: Everyone"]);
    expect(hasChanges(d, [], null)).toBe(true);
    // Only side-by-side channels: no refresh or digest to speak of, no alerts without an inbox.
    expect(socialSummary(pick("x"), [], null)).toEqual(["Side by side: X", "Quiet hours: 22:00 to 07:00"]);
    expect(socialSummary(pick("matrix"), [], "sam")).toContain("Matrix: signed in as sam");
    expect(hasChanges(pick("rss"), [], null)).toBe(false);
    expect(hasChanges(pick("rss"), ["rss:1"], null)).toBe(true);
  });

  test("times typed on the calm page are kept only when they are real times", () => {
    expect(parseHhmm("07:30", 0)).toBe(450);
    expect(parseHhmm("24:00", 5)).toBe(5);
    expect(parseHhmm("", 5)).toBe(5);
  });

  test("Lens setup offers it as its own setup, and no longer only says where Feeds is", () => {
    const f = FEATURES.find((x) => x.id === "social");
    expect(f?.tag).toBe("own-setup");
    expect(f?.later).toEqual({ kind: "flow", flow: "social" });
    expect(FIND_LATER.some((x) => x.guide === "feeds")).toBe(false);
  });

  test("the setup window knows the flow on both sides", () => {
    const rust = readFileSync(join(root, "src-tauri", "src", "commands", "feature_setup.rs"), "utf8");
    expect(rust).toContain('"social"');
    const surface = readFileSync(join(root, "src", "setup", "feature", "FeatureSetupSurface.tsx"), "utf8");
    expect(surface).toContain('flow === "social"');
  });

  test("a Beeper link is a change of its own and is on the receipt", () => {
    expect(feedCards(pick("beeper"))).toEqual([]);
    expect(messengerApps(pick("beeper"))).toEqual([]);
    expect(hasChanges(pick(), [], null, false)).toBe(false);
    expect(hasChanges(pick(), [], null, true)).toBe(true);
    const rows = socialSummary(pick("beeper"), [], null, true);
    expect(rows[0]).toBe("Beeper: linked, with its chats in your inbox");
    expect(rows.some((r) => r.startsWith("Alerts:"))).toBe(true);
    // Picked but not linked: Finish has nothing to switch on for it.
    expect(socialSummary(pick("beeper"), [], null, false)[0]).toMatch(/^Channels: none yet/);
  });
});
