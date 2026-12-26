// Site buttons on YouTube, X and Reddit: which buttons show (shared marks logic), the files
// "Save transcript" writes, and what Lens does with each queued click.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CaptionReply, MenuEvent } from "../browser/api";
import { parseCaptions, transcriptFiles } from "../browser/captions";
import { isSiteAction, needsYtdlp, runSiteAction, YTDLP_SETUP_URL, type SiteDeps, type SiteIo } from "../browser/siteActions";
// @ts-ignore — classic script; attaches globalThis.LensMarks
await import("../../extensions/browser/src/content/marksLogic.js");
const M: any = (globalThis as any).LensMarks;
const json3 = readFileSync(join(import.meta.dir, "fixtures/yt-captions.json3.json"), "utf8");
const ids = (bs: { id: string }[]) => bs.map((b) => b.id);

describe("which bar a page gets", () => {
  test("YouTube only on watch and Shorts pages; X and Reddit everywhere on their sites", () => {
    expect(M.siteFor("www.youtube.com", "/watch")).toBe("youtube");
    expect(M.siteFor("m.youtube.com", "/shorts/abc123")).toBe("youtube");
    expect(M.siteFor("www.youtube.com", "/")).toBe(null);
    expect(M.siteFor("x.com", "/home")).toBe("x");
    expect(M.siteFor("mobile.twitter.com", "/a/status/1")).toBe("x");
    expect(M.siteFor("old.reddit.com", "/r/a")).toBe("reddit");
    expect(M.siteFor("example.com", "/watch")).toBe(null);
    expect(M.siteFor("notyoutube.com", "/watch")).toBe(null);
  });
});

describe("buttons", () => {
  const yt = { site: "youtube", hasVideo: true, url: "https://www.youtube.com/watch?v=abc", host: "www.youtube.com" };
  test("YouTube: Download waits for the terms note; Summarise for AI", () => {
    expect(ids(M.siteButtons({ ai: false, videoSaves: false }, yt))).toEqual(["yt_transcript_download", "pip"]);
    expect(ids(M.siteButtons({ ai: true, videoSaves: true }, yt))).toEqual(["yt_transcript_download", "media_download", "yt_summarize", "pip"]);
    expect(ids(M.siteButtons({ ai: true, videoSaves: true }, { ...yt, encrypted: true }))).not.toContain("media_download");
  });
  test("YouTube orb list: Transcript with AI, Download waits for the person, then the page's own keys", () => {
    expect(ids(M.youtubeRows({ ai: false, videoSaves: false }, yt))).toEqual(["yt_transcript_download", "yt_video_setup", "yt_copy_time", "pip"]);
    expect(ids(M.youtubeRows({ ai: true, transcripts: true, videoSaves: true }, yt))).toEqual(["yt_transcript", "yt_transcript_download", "media_download", "yt_summarize", "yt_copy_time", "pip"]);
    expect(ids(M.youtubeRows({ ai: true, transcripts: false, videoSaves: false }, yt))).toEqual(["yt_transcript_download", "yt_video_setup", "yt_summarize", "yt_copy_time", "pip"]);
    expect(ids(M.youtubeRows({ ai: true, videoSaves: true }, { ...yt, encrypted: true }))).not.toContain("media_download");
    expect(ids(M.youtubeRows({ videoSaves: false }, { ...yt, encrypted: true }))).not.toContain("yt_video_setup");
  });
  test("posts: Copy always, Summarise with AI, Download only with a video", () => {
    const post = { site: "x", url: "https://x.com/a/status/1", host: "x.com" };
    expect(ids(M.siteButtons({ ai: false }, post))).toEqual(["post_copy"]);
    expect(ids(M.siteButtons({ ai: true }, { ...post, hasVideo: true }))).toEqual(["post_copy", "post_summarize", "media_download", "pip"]);
    expect(ids(M.siteButtons({ ai: true }, { ...post, site: "reddit", hasVideo: true, encrypted: true }))).toEqual(["post_copy", "post_summarize", "pip"]);
  });
  test("any other page: just Picture in picture, and only over a video", () => {
    expect(ids(M.siteButtons({}, { site: "page", hasVideo: true, url: "https://vimeo.com/1", host: "vimeo.com" }))).toEqual(["pip"]);
    expect(ids(M.siteButtons({}, { site: "page", hasVideo: false, url: "https://vimeo.com/1", host: "vimeo.com" }))).toEqual([]);
  });
  test("every button has an icon and a sentence-case label", () => {
    for (const [, [icon, label]] of Object.entries(M.SITE_BUTTONS) as [string, [string, string]][]) {
      expect(icon).toBeTruthy();
      expect(label[0]).toBe(label[0].toUpperCase());
      expect(label.slice(1)).toBe(label.slice(1).toLowerCase());
    }
  });
  test("video saves: never DRM sites, never blob: or other schemes", () => {
    expect(M.videoSaveAllowed({ url: "https://x.com/a/status/1", host: "x.com" })).toBe(true);
    expect(M.videoSaveAllowed({ url: "https://www.netflix.com/watch/1", host: "www.netflix.com" })).toBe(false);
    expect(M.videoSaveAllowed({ url: "blob:https://x.com/123", host: "x.com" })).toBe(false);
    expect(M.videoSaveAllowed({ url: "javascript:alert(1)", host: "x.com" })).toBe(false);
  });
  test("the marks' menu offers Download video only in Lens Browser on a post with a video", () => {
    expect(ids(M.actionsFor({ kind: "post", host: "x.com" }))).not.toContain("saveVideo");
    expect(ids(M.actionsFor({ kind: "post", host: "x.com", canSaveVideo: true }))).toContain("saveVideo");
    expect(ids(M.actionsFor({ kind: "post", host: "x.com" })).slice(0, 3)).toEqual(["shelf", "md", "summarize"]);
  });
});

describe("links and copied text", () => {
  test("X post links drop photo, analytics and tracking", () => {
    expect(M.postLink("/lens/status/123/photo/1?s=20", "https://x.com/home")).toBe("https://x.com/lens/status/123");
    expect(M.postLink("https://twitter.com/lens/status/9/analytics")).toBe("https://twitter.com/lens/status/9");
    expect(M.postLink("/r/a/comments/1/title/#c", "https://www.reddit.com/")).toBe("https://www.reddit.com/r/a/comments/1/title/");
    expect(M.postLink("javascript:alert(1)", "https://x.com/")).toBe("");
  });
  test("copy is the text, a blank line, the link", () => {
    expect(M.postCopyText("Hello\r\n\n\n\nworld ", "https://x.com/a/status/1")).toBe("Hello\n\nworld\n\nhttps://x.com/a/status/1");
    expect(M.postCopyText("", "https://x.com/a/status/1")).toBe("https://x.com/a/status/1");
  });
  test("YouTube links lose playlists and times", () => {
    expect(M.youtubeLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&t=42")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(M.youtubeLink("https://www.youtube.com/shorts/abc123XYZ?feature=share")).toBe("https://www.youtube.com/shorts/abc123XYZ");
    expect(M.youtubeLink("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(M.youtubeLink("https://evil.example/watch?v=abcdef")).toBe("");
  });
  test("a post's bar sits left of the post's own corner buttons", () => {
    const post = { left: 100, top: 200, right: 700, bottom: 500 };
    const vp = { width: 1200, height: 800 };
    expect(M.postBarPosition(post, { left: 640, top: 210, height: 30 }, 102, vp)).toEqual({ left: 532, top: 210 });
    expect(M.postBarPosition(post, null, 102, vp)).toEqual({ left: 590, top: 208 });
  });
});

describe("Save transcript files", () => {
  const cues = parseCaptions(json3);
  test("Title [id].txt and .srt", () => {
    const f = transcriptFiles({ id: "x1", title: "Fish & chips at home" }, cues, { url: "https://www.youtube.com/watch?v=x1" });
    expect(f.stem).toBe("Fish & chips at home [x1]");
    expect(f.files.map(([e]) => e)).toEqual(["txt", "srt"]);
    expect(f.files[0][1].startsWith("Fish & chips at home\nhttps://www.youtube.com/watch?v=x1\n\n")).toBe(true);
    expect(f.files[1][1]).toContain(" --> ");
  });
  test("falls back to the page title", () => {
    expect(transcriptFiles(null, cues, { title: "Some video - YouTube" }).stem).toBe("Some video");
  });
});

describe("what Lens does with a click", () => {
  const ev = (action: string, o: Partial<MenuEvent> = {}): MenuEvent => ({
    action, selection: "", linkUrl: "", imageUrl: "", hasVideo: false, isYouTube: false, url: "https://www.youtube.com/watch?v=x1", title: "Fish - YouTube", videoTime: 0, at: 1, ...o,
  });
  const rig = (io: Partial<SiteIo> = {}, aiOn = true) => {
    const log: string[] = [];
    const saved: [string, string, [string, string][]][] = [];
    const asks: any[] = [];
    const d: SiteDeps = {
      aiOn, lang: "en",
      flash: (m) => log.push(`flash:${m}`),
      summarise: (q) => asks.push(q),
      offer: (m, label, run) => { log.push(`offer:${label}`); run(); },
      openTab: (u) => log.push(`open:${u}`),
      openTranscript: () => log.push("transcript"),
      openVideoSettings: () => log.push("video-settings"),
    };
    const full: SiteIo = {
      captions: async () => ({ done: true, video: { id: "x1", title: "Fish", author: "", seconds: 1 }, body: json3 }) as CaptionReply,
      saveTexts: async (stem, url, files) => { saved.push([stem, url, files]); return []; },
      mediaDownload: async () => 7,
      copy: async (t) => void log.push(`copy:${t}`),
      ...io,
    };
    return { d, io: full, log, saved, asks };
  };
  const run = (e: MenuEvent, r: ReturnType<typeof rig>) => (isSiteAction(e) ? runSiteAction(e, r.d, r.io) : Promise.reject(new Error("not a site action")));

  test("only site actions are handled here", () => {
    expect(isSiteAction({ action: "post_copy" })).toBe(true);
    expect(isSiteAction({ action: "mark:save-video" })).toBe(true);
    expect(isSiteAction({ action: "summarise" })).toBe(false);
  });
  test("the orb's Transcript and Allow video downloads open Lens's own panel and setting", async () => {
    const r = rig();
    await run(ev("yt_transcript"), r);
    await run(ev("yt_video_setup"), r);
    expect(r.log).toEqual(["transcript", "video-settings"]);
    const off = rig({ mediaDownload: async () => { throw "Video downloads are off. Turn them on in Lens Settings › Lens Magic › Transcription after reading the note about sites' terms."; } });
    await run(ev("media_download"), off);
    expect(off.log).toEqual(["offer:Open Settings", "video-settings"]);
  });
  test("Save transcript writes .txt and .srt into Downloads", async () => {
    const r = rig();
    await run(ev("yt_transcript_download"), r);
    expect(r.saved[0][0]).toBe("Fish [x1]");
    expect(r.saved[0][2].map(([e]) => e)).toEqual(["txt", "srt"]);
    expect(r.log).toEqual(["flash:Transcript saved to Downloads"]);
  });
  test("no captions: says so, writes nothing", async () => {
    const r = rig({ captions: async () => ({ done: true, error: "no_captions" }) });
    await run(ev("yt_transcript_download"), r);
    expect(r.saved).toEqual([]);
    expect(r.log).toEqual(["flash:This video has no captions to save"]);
  });
  test("Summarise a video sends its transcript; a post sends its text; nothing with AI off", async () => {
    const r = rig();
    await run(ev("yt_summarize"), r);
    expect(r.asks[0].page).toBe(false);
    expect(r.asks[0].selection).toContain("kitchen");
    await run(ev("post_summarize", { selection: "A post", linkUrl: "https://x.com/a/status/1" }), r);
    expect(r.asks[1]).toEqual({ selection: "A post", url: "https://x.com/a/status/1", title: "Fish - YouTube", page: false });
    const off = rig({}, false);
    await run(ev("post_summarize", { selection: "A post" }), off);
    expect(off.asks).toEqual([]);
  });
  test("Copy post: Lens copies only when the page couldn't", async () => {
    const r = rig();
    await run(ev("post_copy", { selection: "Hi\n\nhttps://x.com/a/status/1", copied: true }), r);
    expect(r.log).toEqual([]);
    await run(ev("post_copy", { selection: "Hi\n\nhttps://x.com/a/status/1", copied: false }), r);
    expect(r.log).toEqual(["copy:Hi\n\nhttps://x.com/a/status/1", "flash:Copied the post"]);
  });
  test("Download video uses the post's link; no yt-dlp offers the setup page", async () => {
    let asked = "";
    const r = rig({ mediaDownload: async (u) => { asked = u; return 3; } });
    await run(ev("media_download", { linkUrl: "https://x.com/a/status/1" }), r);
    expect(asked).toBe("https://x.com/a/status/1");
    expect(r.log).toEqual(["flash:Saving the video to Downloads"]);
    const none = rig({ mediaDownload: async () => { throw "Video downloads need yt-dlp, which isn't on this PC yet."; } });
    await run(ev("mark:save-video"), none);
    expect(none.log).toEqual(["offer:Set up video downloads", `open:${YTDLP_SETUP_URL}`]);
    expect(needsYtdlp("Video downloads are off. Turn them on in Lens Settings › Lens Magic › Transcription.")).toBe(false);
  });
});

describe("site_actions.js", () => {
  const src = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/site_actions.js"), "utf8");
  test("closed shadow roots, no network, no native tooltips, no IPC", () => {
    expect(src).toContain('{ mode: "closed" }');
    expect(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|__TAURI/.test(src)).toBe(false);
    expect(src).not.toContain("title=");
    expect(src).toContain("window.__lensSitePort");
  });
  test("draws without HTML strings, so YouTube's Trusted Types rule can't block it", () => {
    expect(/\.innerHTML\s*=|outerHTML|insertAdjacentHTML|DOMParser|createContextualFragment/.test(src)).toBe(false);
  });
});
