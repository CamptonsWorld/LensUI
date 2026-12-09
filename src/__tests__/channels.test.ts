// The channel list (src/feeds/channels.ts): every channel says one honest thing about itself,
// and the list stays in step with Lens Feeds' sources and Lens Messages' catalogue.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHANNELS, SIDE_FEED_IDS, channel, channelsIn, isThreadsHandle, shownSource, sideChannels } from "../feeds/channels";
import { SOURCES, sourceMeta, withShownSources } from "../feeds/model";
import type { TimelineDto } from "../types/generated";

const root = join(import.meta.dir, "..", "..");

describe("channels", () => {
  test("ids are unique and fit FeedsSettings.side (short, lowercase, digits and hyphens)", () => {
    const ids = CHANNELS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,24}$/);
    expect(SIDE_FEED_IDS.length).toBeLessThanOrEqual(16);
  });

  test("every channel has a tag and one line, with no dashes or exclamation marks", () => {
    for (const c of CHANNELS) {
      expect(c.tag.length).toBeGreaterThan(2);
      expect(c.tag.split(" ").length).toBeLessThanOrEqual(3);
      expect(c.line.endsWith(".")).toBe(true);
      expect(`${c.label} ${c.tag} ${c.line}`).not.toMatch(/[—–!]/);
    }
  });

  test("an open feed channel names a source Lens Feeds knows; a side-by-side one has an https address", () => {
    for (const c of channelsIn("feed")) {
      if (c.connect === "none") {
        expect(c.route).toBe("side");
        expect(c.url).toMatch(/^https:\/\//);
      } else {
        expect(c.route).toBe("open");
        expect(SOURCES[c.source ?? ""]).toBeDefined();
      }
    }
  });

  test("every side-by-side messenger is in Lens Messages' catalogue, and the catalogue has no messenger setup leaves out", () => {
    const rust = readFileSync(join(root, "src-tauri", "src", "messages", "catalogue.rs"), "utf8");
    const apps = [...rust.matchAll(/App \{ id: "([a-z]+)"/g)].map((m) => m[1]);
    expect(apps.length).toBeGreaterThan(8);
    const mine = channelsIn("inbox").flatMap((c) => (c.app ? [c.app] : []));
    expect([...mine].sort()).toEqual([...apps].sort());
  });

  test("a channel that rides on another names one that exists and connects the same way", () => {
    for (const c of CHANNELS.filter((x) => x.via)) {
      const host = channel(c.via as string);
      expect(host).toBeDefined();
      expect(host?.connect).toBe(c.connect);
    }
  });

  test("a tab reader is only ever offered for a feed site that opens side by side; never LinkedIn or TikTok", () => {
    for (const c of CHANNELS.filter((x) => x.reader)) {
      expect(c.group).toBe("feed");
      expect(c.url).toMatch(/^https:\/\//);
    }
    expect(channel("linkedin")?.reader).toBeFalsy();
    expect(channel("tiktok")?.reader).toBeFalsy();
  });

  test("the Feeds column's side chips keep catalogue order and drop ids it doesn't know", () => {
    expect(sideChannels(["reddit", "x", "nope", "whatsapp"]).map((c) => c.id)).toEqual(["x", "reddit"]);
    expect(sideChannels(null)).toEqual([]);
  });

  test("every channel has a dot, even with no feed source of its own", () => {
    expect(sourceMeta("instagram").label).toBe("Instagram");
    expect(sourceMeta("threads").mono).toBe("@");
    expect(sourceMeta("bluesky").label).toBe("Bluesky");
  });
});

describe("Threads through Mastodon", () => {
  test("a handle on the Threads host is a Threads account", () => {
    expect(isThreadsHandle("zuck@threads.net")).toBe(true);
    expect(isThreadsHandle("@Someone@Threads.net ")).toBe(true);
    expect(isThreadsHandle("me@threads.com")).toBe(true);
  });

  test("local handles, other servers and look-alike hosts are not", () => {
    expect(isThreadsHandle("alice")).toBe(false);
    expect(isThreadsHandle("alice@mastodon.social")).toBe(false);
    expect(isThreadsHandle("alice@notthreads.net")).toBe(false);
    expect(isThreadsHandle("alice@threads.net.evil.example")).toBe(false);
    expect(isThreadsHandle("@threads.net")).toBe(false);
    expect(isThreadsHandle(null)).toBe(false);
  });

  test("only Mastodon items are re-marked, and an unchanged timeline is returned as it came", () => {
    expect(shownSource("mastodon", "a@threads.net")).toBe("threads");
    expect(shownSource("bluesky", "a@threads.net")).toBe("bluesky");
    const item = (source: string, authorHandle: string | null) => ({ source, authorHandle }) as TimelineDto["items"][number];
    const plain = { items: [item("mastodon", "a@mastodon.social"), item("rss", null)], hiddenByMutes: 0, quiet: false, sources: [] } as TimelineDto;
    expect(withShownSources(plain)).toBe(plain);
    const mixed = { ...plain, items: [item("mastodon", "a@threads.net"), item("mastodon", "b@fosstodon.org")] } as TimelineDto;
    expect(withShownSources(mixed).items.map((i) => i.source)).toEqual(["threads", "mastodon"]);
    expect(mixed.items[0].source).toBe("mastodon");
  });
});
