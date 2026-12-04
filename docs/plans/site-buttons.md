# Site buttons: YouTube, X and Reddit

Campton: "on YouTube videos an extra button on the bottom right, a bonus buttons area; on posts on
Twitter/X and such: copy post, summarize, grab the video; a YouTube transcript downloader and a
YouTube video downloader."

## What the person gets

- On a YouTube video: save its transcript to Downloads in one click, download the video, get the
  short version from Lens, pop it out.
- On a post: copy it with its link, get the short version, save its video.

## Shape

- Visible bars, not a menu: the in-page marks (docs/IN_PAGE_LENS.md) are an orb that opens a
  list and are off until turned on; these are always there on three sites, small and matte.
- One source of truth for which buttons show: `LensMarks.siteButtons` in marksLogic.js, shared
  with the marks (which gain "Download video" on posts with a video in Lens Browser).
- The page only queues clicks; Lens writes files and runs yt-dlp.
- yt-dlp comes from Settings › Transcription's setup, behind its note about sites' terms. Off by
  default. Never DRM sites. Lens never downloads binaries.

## Built

`site_actions.js`, `media_dl.rs`, `siteActions.ts`, `browser_save_texts`,
`browser_media_download`, downloads progress. Tests: `browserSiteActions.test.ts`, Rust tests in
`media_dl.rs`, parity checks "site buttons: …".

## Open

- **open:** a separate Settings switch for the bars (today they follow the Lens menu switch).
- **open:** a Settings › Transcription row that says plainly "Download videos with yt-dlp" (today
  the terms note there turns saves on).
- Not yet run on a real PC: YouTube's live player classes, X's corner buttons, Reddit's
  `shreddit-post` attributes, and yt-dlp's progress lines need a Windows pass.
