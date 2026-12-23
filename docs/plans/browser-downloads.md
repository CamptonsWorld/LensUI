# Downloads that work like Chrome's: study plan

Status: **built on `claude/chrome-downloads`**; the checks are at the end.

## The ask

Campton, 2026-12-22: "make downloads in browser work identically to ux ui of chrome" (typing tidied).

The behaviour is Chrome's: where things are, when they appear, what each press does. The look stays
Lens's: its colours, type, corners and words (DESIGN.md), light and dark.

## Before

A download only showed in a list in the left pane, with no size, speed or time left. It couldn't be
paused or cancelled, a click didn't open the file, and closing the tab stopped it.

## What Chrome does, and what Lens does now

Numbers are from Chromium's source (links below).

| Part | Chrome | Lens |
|---|---|---|
| Toolbar button | Appears with the first download, goes 60 min after the last one ends | Same |
| Ring | Radius 9, all running downloads together; turns when a size isn't known | Same |
| Number on the button | From two in progress | Same |
| Button colour | Active while running, and for 1 min after or until pressed | Same, in your accent |
| Pop-out on its own | When everything is done or paused; 5 s; at most one per 15 s; waits while pointed at; not in full screen | Same |
| Pressed pop-out | Last 24 hours, newest first, up to 450 px, then scrolls | Same |
| Row | Icon, name, size and time left, 3 px bar; click opens; quick keys on hover | Same |
| Right-click | Open, always open this kind, show in folder, copy link, pause, resume, cancel, remove | Same |
| Drag a finished file out | Yes | Same |
| `Ctrl+J` | The Downloads page: search, by day, Clear all, Open downloads folder | Same, as a Lens tab |
| Same name twice | `file (1).ext` | Same |
| Tab that only opened to download | Closes itself | Same |
| Closing the window while downloading | Asks | Same |

## How it works

- **Engine.** `src-tauri/src/browser/downloads.rs` takes WebView2's `DownloadStarting` and keeps each
  `ICoreWebView2DownloadOperation` on the UI thread. It sends bytes, speed, pause and the reason a
  download stopped to the frame, at most a few times a second.
- **A pop-out over a live page.** Pages are native windows above the frame, so other panels hide the
  page behind a still picture. A pop-out that comes by itself can't freeze a video, so its place is
  cut out of the page's window instead (`SetWindowRgn`, `host::pierce`, `src/browser/holes.ts`). Other
  pop-outs can move to this later.
- **Closed tabs.** A tab with a download running is hidden and muted instead of closed, and goes when
  its last download ends.
- **Opening by itself.** *Open when done* and *Always open* skip every kind that runs, installs or
  changes Windows (`opens_by_itself`). A click still opens anything, as in Chrome.

## Limits

- A file the engine blocks as dangerous says so. There is no Keep or Discard, because WebView2 doesn't
  offer that choice.
- Videos saved with yt-dlp and Save link as can be cancelled but not paused. A cancelled video can
  leave its `.part` file in Downloads.
- A paused download doesn't survive quitting Lens. It shows as stopped, with Try again.
- Chrome's Incognito, Drive and phone rows have no match in Lens.

## Checks

- `bun test src/__tests__/browserDownloads.test.ts`, and `cargo test browser::downloads` and
  `browser::host` for names, kinds, speed and the holes.
- Screens: `PARITY_SCENES=downloads,downloads-done,downloads-page,downloads-leaving,downloads-empty`
  with `tools/parity/browser/`.
- On a real PC: a big file (ring, time left, pause, resume, cancel), a video playing under the
  pop-out, close the tab during a download, a link that opens a tab only to download, drag into
  Explorer, close the window during a download, 100 % and 150 % scaling.

Tried on Windows 11 in a clean VM (4da9675): the ring, time left, pause, resume, cancel, try again, the
pop-out over a playing video, the one that comes by itself, open, right-click, drag to the desktop,
`Ctrl+J`, a download-only tab and closing a tab mid-download all worked. Two flaws came out of it and
are fixed after that build: a hover tip covered the pop-out's title, and Try again closed the pop-out.
A second round on Windows,
79f0671, checked both fixes, closing the window mid-download, 150 % scaling, a closed tab's download
running to the end, and a download finishing under a full-screen video: all worked. It showed two tips
at once on the pop-out's small buttons, fixed after that build (`bolder.css`).

## Sources

- <https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/download/bubble/download_display_controller.cc>
- <https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/download/bubble/download_bubble_ui_controller.cc>
- <https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/ui/views/download/bubble/download_toolbar_button_view.cc>
- <https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/ui/views/download/bubble/download_bubble_row_view.cc>
- <https://9to5google.com/2023/08/02/chrome-download-tray-bar/>
