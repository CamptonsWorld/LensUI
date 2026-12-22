# Two engines: the Dock's own, and one for the rest

Living plan. Campton said yes on 2026-12-22, after memory spikes left dead pages over the lower part
of the screen. Ranked first in [`architecture-assessment.md`](architecture-assessment.md)
(Addendum, 2026-12-22). Built on the page recovery work in
[`stability-pass.md`](stability-pass.md), which decides what Lens does when an engine dies. This
decides how much dies with it.

## The problem

An engine here is a WebView2 renderer: the process that runs a page's script and lays it out. Since
0.7.3 every Lens page shares one (`--process-per-site`, `app/page_share.rs`), which took private
memory on CAMPTOP from 876 MB to 448 MB. It also means a page that freezes or crashes, such as a
Backdrop scene, takes the Dock, Top Bar and desktop tab with it.

## The split

| Engine | Pages |
|---|---|
| Desktop | Dock, Top Bar, desktop tab, and their copies on other displays |
| Rest | Backdrop, Settings, notifications, widgets, Lens Browser's own frame and every other page |

`page_share::engine_of(label)` decides. A new window lands in the rest engine unless it is added
there. Only add a page people can't use the PC without.

## How the two stay apart

The desktop pages are served with one more response header,
`Document-Isolation-Policy: isolate-and-credentialless`. Chromium never puts a page with that policy
in a process with pages that lack it, and `--process-per-site` then keeps one renderer of each kind.

Other ways, and why not:

- **A second address** (the first idea). It also splits `localStorage`, so the Dock would lose its
  saved choices, and permissions and IPC would need a second set of rules.
- **COOP and COEP headers.** They also split the renderer, but COEP blocks frames that don't opt in,
  which breaks plug-ins in the Dock and Top Bar.
- **A second WebView2 environment.** Survives even a browser process crash, but adds a browser and a
  graphics process, and splits storage.

Tauri builds the Dock, Top Bar and desktop tab itself with no chance to add a header, so Lens builds
those three first thing in setup (`build_desktop_windows`), where Tauri would have. Rebuilt and extra
windows go through `.lens_engine(label)`.

## With the recovery work

A hung engine is confirmed, limited and ended on its own: `renderer::end_when_hung` asks a page of
the same engine, `end_shared_renderer` ends only the renderer whose pages belong to it (WebView2
lists them, `GetProcessExtendedInfos`), and each engine has its own limit of three ends in half an
hour.

## Limits

- Both renderers belong to one WebView2 browser process. If that ends, both go, and Lens starts
  fresh (`loadguard::browser_gone`). The graphics process is shared too.
- It costs the memory of one more renderer. Not measured yet.
- WebView2 before version 137 ignores the header and runs one engine, as in 0.7.5.
- Dev mode (`tauri dev`, so Lens Live too) loads pages from Vite, where Lens Core can't add the header. The dev
  server sends it instead (`tools/dev/desktop-engine.ts`). Until 2026-12-22 it didn't, and a freeze test on
  CAMPTOP found every Lens Live page in one renderer.

## Way back

"Lens pages share engines" off, or Safe Mode, gives every page its own engine.
`LENS_ONE_ENGINE=1` puts them all in one for a run.

## Checks

- Headless Chromium 159, 2026-12-22, six pages: two renderers with the header; a frozen or crashed
  page in one left the other answering; `localStorage` and its events crossed over; frames, images
  and requests to other addresses still loaded.
- Unit tests in `app/page_share.rs` and `app/renderer.rs`.
- `tests/e2e/failsafe.mjs`, `engine-split`, on the real app on Windows: freezes, then crashes, a page
  in the rest engine and checks the desktop pages keep answering and were never reloaded. It runs the
  freeze with one engine first and expects the Dock to stop, so the check can't pass by accident. Passed on GitHub's
  Windows runner on 2026-12-22, with the other 14 failsafe scenarios and the two-display Dock checks.

## Still to do

- Measure memory and start time on CAMPTOP with `measure.ps1`, against 0.7.5.
- Hang a renderer on a real PC and check only that engine is ended (`end_when_hung`): the Windows
  test freezes a page for 4 s, too short to reach it.
- Check plug-ins in the Dock and Top Bar, and Backdrop on three displays, on a real PC.
