// YouTube transcripts (page_agent.js "YouTube captions"): since 2025 a caption track's own address
// answers with an empty page unless it carries the player's proof-of-origin token. These run the
// page agent's captions section against a fake YouTube page and player.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const agent = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_agent.js"), "utf8");
const section = agent.slice(agent.indexOf("  // ---- YouTube captions:"), agent.indexOf("  // ---- Unsaved work:"));

const TRACK = (lang: string, kind = "") => ({
  baseUrl: `https://www.youtube.com/api/timedtext?v=vid1&exp=xpe&lang=${lang}${kind ? `&kind=${kind}` : ""}&signature=s`,
  languageCode: lang,
  kind,
  name: { simpleText: lang },
});
const BODY = JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "hello" }] }] });

function page(opts: { tracks?: any[]; ccOn?: boolean; ad?: boolean; address?: string; seen?: string[]; playerFetches?: boolean }) {
  let observer: ((names: string[]) => void) | null = null;
  const storage = new Map<string, string>([["yt-player-caption-persistence", "false"]]);
  const fetched: string[] = [];
  let on = !!opts.ccOn;
  const emit = (names: string[]) => observer && observer(names);
  const player = {
    classList: { contains: (c: string) => c === "ad-showing" && !!opts.ad },
    getPlayerResponse: () => ({
      videoDetails: { videoId: "vid1", title: "T", author: "A", lengthSeconds: "60" },
      captions: { playerCaptionsTracklistRenderer: { captionTracks: opts.tracks ?? [TRACK("de"), TRACK("en")], audioTracks: [{ defaultCaptionTrackIndex: 1 }] } },
    }),
    getOption: () => (on ? { languageCode: "en" } : {}),
    toggleSubtitles() {
      on = !on;
      storage.set("yt-player-caption-persistence", String(on));
      if (on && opts.playerFetches !== false) setTimeout(() => emit(["https://www.youtube.com/api/timedtext?v=vid1&lang=en&pot=TOKEN&potc=1&c=WEB&cver=2.1"]), 20);
    },
  };
  const D = {
    getElementById: (id: string) => (id === "movie_player" ? player : null),
    querySelector: () => null,
    head: { appendChild: () => {} },
    documentElement: {},
  };
  const W = { localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) } };
  const natFetch = async (url: string) => {
    fetched.push(url);
    const u = new URL(url);
    return { ok: true, text: async () => (u.searchParams.get("pot") === "TOKEN" ? BODY : "") };
  };
  class PO {
    constructor(cb: (l: { getEntries(): { name: string }[] }) => void) {
      observer = (names) => cb({ getEntries: () => names.map((name) => ({ name })) });
    }
    observe() {
      if (opts.seen) setTimeout(() => emit(opts.seen!), 0);
    }
  }
  const style = { remove() {} };
  const run = new Function(
    "W", "D", "location", "natFetch", "natCreate", "natAppend", "textSetter", "jobs", "clip", "PerformanceObserver",
    `${section}\nreturn { startCaptions };`,
  );
  const jobs = new Map<string, any>();
  const api = run(
    W, D, { hostname: "www.youtube.com", href: opts.address ?? "https://www.youtube.com/watch?v=vid1", pathname: "/watch" }, natFetch,
    () => style, () => {}, () => {}, jobs, (s: string, n: number) => (s.length > n ? s.slice(0, n) : s), PO,
  ) as { startCaptions(job: string, lang: string): void };
  const result = async (lang = "en") => {
    api.startCaptions("j", lang);
    for (let i = 0; i < 400; i++) {
      const r = jobs.get("j");
      if (r?.done) return r;
      await new Promise((r) => setTimeout(r, 20));
    }
    return null;
  };
  return { result, fetched, storage, ccOn: () => on };
}

describe("YouTube transcript reads captions the way the player does", () => {
  test("captions off: turns them on hidden for the token, reads the track, puts everything back", async () => {
    const p = page({});
    const r = await p.result("en");
    expect(r.error).toBeUndefined();
    expect(r.body).toBe(BODY);
    expect(r.track.lang).toBe("en");
    expect(p.fetched.at(-1)).toContain("pot=TOKEN");
    expect(p.fetched.at(-1)).toContain("fmt=json3");
    expect(p.ccOn()).toBe(false);
    expect(p.storage.get("yt-player-caption-persistence")).toBe("false");
  });

  test("a token the player already used is reused without touching captions", async () => {
    const p = page({ seen: ["https://www.youtube.com/api/timedtext?v=vid1&lang=de&pot=TOKEN&c=WEB"] });
    await new Promise((r) => setTimeout(r, 10));
    const r = await p.result("en");
    expect(r.body).toBe(BODY);
    expect(p.fetched.length).toBe(1);
  });

  test("during an ad it says so instead of reading the ad's captions", async () => {
    const r = await page({ ad: true }).result();
    expect(r.error).toBe("ad_playing");
  });

  test("an empty answer is never shown as a transcript", async () => {
    const r = await page({ playerFetches: false }).result();
    expect(r.error).toBe("captions_blocked");
    expect(r.body).toBeUndefined();
  }, 10000);

  test("no tracks: no captions; a page that moved on: not the old video's captions", async () => {
    expect((await page({ tracks: [] }).result()).error).toBe("no_captions");
    expect((await page({ address: "https://www.youtube.com/watch?v=other" }).result()).error).toBe("captions_blocked");
  });

  test("an unknown language falls back to the video's default track, not the first", async () => {
    const r = await page({}).result("xx");
    expect(r.track.lang).toBe("en");
  });
});
