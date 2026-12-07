# The Lens orb on YouTube videos

Campton, 2026-12-07 (on main build 0.5.2-main.116, with a screenshot of YouTube's controls and no
orb): "make sure on youtube videos our lens orb is present with the features described,
transcribe, download video, etc".

## What the person gets

On any YouTube video in Lens Browser, the Lens orb sits in the player's own controls, just left of
autoplay, CC, settings and full screen. It fades in and out with those controls. Pressing it opens
a short list above it:

| Row | Shows when | What happens |
|---|---|---|
| Transcript: "Read along, or transcribe on this PC" | Lens Magic and transcripts are on | Opens the Transcript panel beside the page. It reads the video's captions, or offers local whisper when there are none. |
| Save transcript: "Text and subtitles to Downloads" | Always | Saves `.txt` and `.srt` to Downloads. |
| Download video: "Saves to Downloads" | Video downloads are on | yt-dlp saves it to Downloads, with progress in Downloads. |
| Turn on video downloads: "Off until you turn it on in Settings" | Video downloads are off | Opens Settings › Lens Magic › Transcription, at the switch and its note about sites' terms. Downloads stay off until the person turns them on. |
| Summarise: "The short version, from Lens" | Lens Magic is on | Sends the transcript to Lens's Ask panel. |
| Copy link at this time | The page has a video | Copies `youtu.be/<id>?t=<seconds>`, in the page. |
| Picture in picture | The page has a video | Pops the video out. |

Keyboard: Enter or ↓ on the orb opens the list, ↑/↓/Home/End move through it, Esc closes it and
puts focus back on the orb, Tab leaves and closes it. After a pick the row says what happened
("Saving to Downloads") and the list closes itself.

## Why it wasn't showing

YouTube enforces Trusted Types (`require-trusted-types-for 'script'`): a page, and any script in
it, may not assign an HTML string to `innerHTML`. `site_actions.js` drew its bar with
`innerHTML`, so on YouTube the first draw threw ("This document requires 'TrustedHTML'
assignment"), the render's catch swallowed it, and nothing appeared. X and Reddit don't enforce
Trusted Types, which is why their bars worked. Reproduced in the parity harness by serving the
fixture with the same header; before the fix `siteStatus().youtube` was `null`.

The fix builds every node with `createElement` / `createElementNS` and sets text with
`textContent`. That works whatever names the site's policy allows, so no Trusted Types policy is
needed. A unit test now fails if `site_actions.js` uses `innerHTML`, `outerHTML`,
`insertAdjacentHTML`, `DOMParser` or `createContextualFragment`.

## How it's built

- `src-tauri/src/browser/site_actions.js`: the orb (`lens-yt-orb`, closed shadow root) goes first
  in `.ytp-chrome-bottom .ytp-right-controls`. If YouTube changes that row's shape, it sits over
  the player's bottom-right corner instead and fades with `ytp-autohide`. The list
  (`lens-yt-menu`) is placed inside the player above the orb, so full screen works.
- The orb's face is the Lens mark from the page agent (the same art as the right-click menu's
  Lens section), with the drawn rainbow cloud as a fallback.
- `marksLogic.js` `youtubeRows(settings, ctx)`: which rows show, pure and unit-tested.
- `page_agent.js`: the site port accepts `yt_transcript` and `yt_video_setup`, and its settings
  carry `transcripts` and `mark`.
- `src/browser/siteActions.ts`: `yt_transcript` opens the panel, `yt_video_setup` opens the
  setting, and a download refused because downloads are off offers "Open Settings".

## Checks

- `src/__tests__/browserSiteActions.test.ts`: rows per setting, the new actions, no HTML strings.
- `tools/parity/browser/shoot.mjs`: a YouTube-like player served with Trusted Types on. The orb
  shows before CC, nothing is blocked, the list has the right rows, Esc closes it, a pick is
  queued and never reaches the player, the list closes after a pick, and the orb goes away when
  the Lens menu is off.

## Open

- Not yet tried on a real PC against live YouTube (class names `ytp-right-controls`,
  `ytp-chrome-bottom`, `ytp-autohide`, Shorts' player). Try a watch page, full screen, theatre
  mode and a Short.
- The right-click Lens menu and the Magic snip in `page_agent.js` also draw with `innerHTML`, so
  they hit the same Trusted Types wall on YouTube. That fix belongs with the context menu work
  (docs/plans/context-menu.md). The in-page marks (`marks.js`, off by default) have the same
  problem.
- SponsorBlock and dislikes (opt-in, docs/plans/browser-extras.md) would join this list as rows
  once they're built.
