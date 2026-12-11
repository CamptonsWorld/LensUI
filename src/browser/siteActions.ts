// Site buttons (src-tauri/src/browser/site_actions.js) and the marks' "Download video": what Lens
// does with each click it collects from the page's queue. The page only queues; everything that
// writes a file, runs yt-dlp or opens Lens happens here, with the page's words treated as data.
import { captions, mediaDownload, saveTexts, type CaptionReply, type MenuEvent } from "./api";
import { parseCaptions, toText, transcriptFiles } from "./captions";

export const SITE_ACTION_IDS = ["yt_transcript", "yt_video_setup", "yt_transcript_download", "yt_summarize", "media_download", "post_copy", "post_summarize", "mark:save-video"] as const;
export type SiteActionId = (typeof SITE_ACTION_IDS)[number];

/** Where people set up yt-dlp (Lens never downloads it for them). */
export const YTDLP_SETUP_URL = "https://github.com/yt-dlp/yt-dlp#installation";
/** How much of a transcript goes to Lens for a summary. */
export const SUMMARY_CHARS = 60000;

export const isSiteAction = (ev: Pick<MenuEvent, "action">): ev is MenuEvent & { action: SiteActionId } =>
  (SITE_ACTION_IDS as readonly string[]).includes(ev.action);

/** Video downloads are still off (browser/media_dl.rs NOT_ALLOWED): offer the setting. */
export const videosOff = (err: unknown) => /\bdownloads are off\b/i.test(String(err));

/** yt-dlp isn't on this PC (browser/media_dl.rs NO_YTDLP): offer the setup page. */
export const needsYtdlp = (err: unknown) => /\bneeds? yt-dlp\b/i.test(String(err));

export interface SiteDeps {
  aiOn: boolean;
  lang: string;
  flash(msg: string): void;
  /** Opens Lens's Ask panel with a summary request (selection = the text to summarise). */
  summarise(q: { selection?: string; url: string; title: string; page: boolean }): void;
  /** A toast with one action button. */
  offer(msg: string, label: string, run: () => void): void;
  openTab(url: string): void;
  /** Opens the Transcript panel beside the page (captions, or local whisper when there are none). */
  openTranscript(): void;
  /** Opens Settings › Lens Magic › Transcription, where video downloads are turned on. */
  openVideoSettings(): void;
}

export interface SiteIo {
  captions(lang: string): Promise<CaptionReply>;
  saveTexts(stem: string, url: string, files: [string, string][]): Promise<string[]>;
  mediaDownload(url: string): Promise<number>;
  copy(text: string): Promise<void>;
}

const defaultIo: SiteIo = {
  captions: (lang) => captions(lang),
  saveTexts,
  mediaDownload,
  copy: (text) => navigator.clipboard.writeText(text),
};

const msg = (e: unknown) => String(e).replace(/^Error:\s*/, "");

/** Handles one site-button click. Never throws; every outcome ends in a toast or a panel. */
export async function runSiteAction(ev: MenuEvent & { action: SiteActionId }, d: SiteDeps, io: SiteIo = defaultIo): Promise<void> {
  const link = ev.linkUrl || ev.url;
  try {
    switch (ev.action) {
      case "yt_transcript":
        return d.openTranscript();
      case "yt_video_setup":
        return d.openVideoSettings();
      case "yt_transcript_download": {
        const r = await io.captions(d.lang);
        const cues = r.done && !r.error && r.body ? parseCaptions(r.body) : [];
        if (!cues.length) return d.flash(r.error === "no_captions" ? "This video has no captions to save" : r.error === "ad_playing" ? "Try again once the ad ends" : "YouTube didn't hand over the captions. Try again in a moment.");
        const { stem, files } = transcriptFiles(r.video, cues, { title: ev.title, url: link });
        await io.saveTexts(stem, link, files);
        return d.flash("Transcript saved to Downloads");
      }
      case "yt_summarize": {
        if (!d.aiOn) return;
        // No captions (or none readable): Lens summarises the page instead.
        const r = await io.captions(d.lang).catch((e): CaptionReply => ({ done: true, error: String(e) }));
        if (r?.error === "ad_playing") return d.flash("Try again once the ad ends");
        const text = r && r.done && !r.error && r.body ? toText(parseCaptions(r.body)).slice(0, SUMMARY_CHARS) : "";
        return d.summarise(text ? { selection: text, url: link, title: ev.title, page: false } : { url: link, title: ev.title, page: true });
      }
      case "post_summarize":
        if (!d.aiOn) return;
        return d.summarise({ selection: ev.selection?.trim() || undefined, url: link, title: ev.title, page: !ev.selection?.trim() });
      case "post_copy":
        if (ev.copied) return; // the page copied it and showed "Copied" on the button
        await io.copy(ev.selection);
        return d.flash("Copied the post");
      case "media_download":
      case "mark:save-video":
        await io.mediaDownload(link);
        return d.flash("Saving the video to Downloads");
    }
  } catch (e) {
    if (needsYtdlp(e)) return d.offer(msg(e), "Set up video downloads", () => d.openTab(YTDLP_SETUP_URL));
    if (videosOff(e)) return d.offer(msg(e), "Open Settings", d.openVideoSettings);
    d.flash(msg(e));
  }
}
