# Smooth first open: Lens Browser and Quick settings (0.7.4)

ORION, 2026-12-14: "Sometimes when the browser first opens, it has white all around it and fails
to load in quickly... Sometimes the quick settings at the top of the screen take a moment to load
into their correct thing as well."

## Lens Browser: why it was white

1. **Nothing told WebView2 or the window what colour to be.** `browser/host.rs open_frame` built the
   frame window and its UI web view with no background colour. Both paint white until the page's
   first frame. The window is shown right after the web view is added, before WebView2 has drawn
   anything, so a slow start (WebView2 warming up, a cold disk, Light tier with lazy windows) was a
   white window.
2. **White all around.** The UI web view is added at 1280 x 820 and the window is then placed and
   sized to its spot (`place_fresh_frame`) and its frame changed (`apply_frame`). The web view
   follows on the next resize pass; until then the window's own white background shows around it.
   (Not the 8 px frame of window-frame-guard: that was fixed in PR 144 and keeps its non-client
   area invisible.)
3. **Blank while loading.** While the browser's code chunk loaded, the page rendered nothing
   (`Suspense fallback={null}`), and while tabs were read it showed `.lb-loading`, whose
   `--lens-bg-base` is 96% opaque, over white.

## What changed

- `browser/boot_paint.rs`: the colour the page last painted, kept in `browser\boot-paint.json`
  (`browser_paint` command, sent by the page 400 ms after its colours settle or change). Before
  the page has ever reported, the browser's own Light (#f5f5f3) or Dark (#0a0a0b); "auto" follows
  Windows apps' light or dark.
- `open_frame` builds the window **and** the UI web view with that background colour, and passes
  it to the page (`?surface=browser&paint=rrggbb&tone=dark`).
- `BrowserBoot.tsx`: a placeholder in that colour (address bar, tab list, page shapes), shown while
  the code loads (main.tsx Suspense fallback, browser only) and while tabs are read. A 2 px loading
  bar and a soft shimmer fade in only after 250 ms, so a quick open never flashes them. Reduced
  motion: a still bar.
- The window is still shown at once (optimistic): it is never white, so there is nothing to hide.

## Quick settings: why it showed the wrong thing first

- `open_quicksettings` showed the window and only **then** sent `lens://qs-tab`. The page still
  held the last tab used, so the open glide showed it, then the new tab slid in on top.
- The sliders started at 50% volume / 80% brightness until Windows answered.

Fix: `qs-tab` is sent before `glide_show_surface` (events reach a page in order, so the tab is in
place before "pre"/"open"). A tab picked while the flyout is hidden appears without the pane slide
(`qs-quiet`); switching with it open still slides. The last values are kept in localStorage and
used as the starting values.

## Tests

- `src/__tests__/browserBoot.test.ts` (pure colour parsing, tone cut matches Rust, wiring, QS order).
- `browser::boot_paint::tests` (Rust, pure).

## Check on a real PC (matrix)

| Case | Expect |
| --- | --- |
| Light tier, lazy windows on, first browser open after boot | placeholder in the browser's colour, no white |
| Browser in Light scheme, Lens dark | light placeholder |
| Change browser theme, close, reopen | opens in the new colour |
| Quick settings: Quick, close, click the clock | Calendar from the first frame |
| Quick settings hover open (Top Bar) | no slide on open; flick still slides |

## Not done

- Tab web views (the sites themselves) still start white while a site loads, as in every browser.
- `suspend::catch_up` sends changed settings on a thread after a woken page is shown; a theme
  changed while a flyout slept can still land a frame late.
