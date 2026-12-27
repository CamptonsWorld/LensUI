# Quick settings opens cleanly and at once

Status: built 2026-12-26 for `release/0.7.7`. To try on a real PC: the list at the end.

Campton, 2026-12-26: "Glitches with the quick menu starting up with the top bar. Fix it robustly.
Sometimes when hovering it's slow to load all the menus."

"Quick menu" is read as Quick settings, the flyout behind the Top Bar's gear and Volume.

## What went wrong

| | Cause | Now |
|---|---|---|
| 1 | The bar appears, or slides in, under a still pointer. The page took that for a pointer resting on the gear and opened the flyout. | The pointer has to move at least 2 px on the button first (`hoverOpen.ts`). |
| 2 | A hover while Lens was starting waited for the page to be built and then opened it, even with the pointer long gone. It also believed the pointer was still there, so it didn't close. | When the page is ready, Lens Core looks where the pointer is. A bar that hid can't leave "on the button" behind. |
| 3 | A hover could take the place of a click that was waiting for the same build. | The click wins. |
| 4 | Lens called a start-up page ready as soon as its window existed. A press just then showed an empty panel, then the wrong tab, with no glide. | It counts as ready when its page listens (`build_lazy_windows`), and Quick settings is built first of the pop-outs. |
| 5 | A page just built stood fully drawn behind its hidden window, so the first open flashed the finished panel before the glide. | It waits see-through (`surface_rests_closed_cmd`). |
| 6 | A close right behind an open left the panel drawn open until its window vanished. | One phase machine for all pop-outs, which drops the frames the open was waiting for. |
| 7 | Slow on hover: after 20 s hidden the page is suspended and its memory given back. It woke only when it had to be on screen. | It wakes when the pointer reaches the button (`surface_warm_cmd`), at least 350 ms earlier. This covers every control with `data-opens`. |
| 8 | Slow to fill: each pane started from "Checking…" on every visit, until Windows answered. | It starts from the last answer and asks again (`src/utils/lastAnswer.ts`). |

## Where the evidence comes from

- CAMPTOP's `lens.log`, 25 December: Lens took over the desktop after 3.5 s. Building the pages after
  that held the main thread for 2.5 s and 3.5 s, and Quick settings was the fourth of six to be built.
- `tools/robust/popouts-ready.mjs` on the page as it was before: 6 of its 9 checks fail (causes 1, 5, 6, 7 and 8).
- Causes 2, 3 and 4 were found by reading the code. Rust tests cover 2 and 3. For 4 there is no test yet.

## What it costs

Passing over the gear wakes a sleeping page, which goes back to sleep after 20 s. Nothing is
built early, and on Light, where these pages are closed after ten minutes, a hover still waits for the build.

## Try it on a real PC

- [ ] Start Lens with the pointer resting at the top right: no flyout opens by itself.
- [ ] As the bar appears, rest on the gear, then move away: nothing opens later.
- [ ] As the bar appears, click Volume: Sound opens once it is ready, and stays.
- [ ] Leave Lens alone for a minute, then rest on the gear: the panel is filled as it opens.
- [ ] A maximised window with the bar hidden: push the pointer into the top right corner. The bar comes, the flyout doesn't.
