# New tab: one calm dashboard

Video review 2026-12-04 18:57 (asks 3, 4, 5, 6; frame `video-review-1857/frames/001.png`). Campton:
"Lens Browser text should be a bit more stylised and bigger. The lens itself should be bigger. Trim
all of this to create a dashboard or the most used, but do a design pass on the bulk." The centre
search "should be inlaid as well, with the same look as the top browser bar".

## What the person gets

A new tab that opens on the Lens orb, a proper "Lens Browser" wordmark and one search box, then the
eight sites they use most in one row, a way back to the tab they just closed, and their widgets.
Nothing repeats and nothing needs scrolling at a normal window size.

## Research

- Before: orb (104 px) and a 22 px heading, a flat search box, then four stacked sections: Most
  visited (8), Bookmarks (8), Widgets and Recently closed (4 rows). The two tile rows often showed
  the same site twice (Mail, Calendar, Spotify in the parity seed).
- Chrome and Edge show one row of shortcuts (most visited or your own) with edit/remove on hover;
  Arc and Safari keep a short favourites grid. Nobody shows visits and bookmarks as two rows.
- Brand kit (`/mnt/project-files/brand-kit`): the face is Arial Rounded MT Bold (`--font-sans`),
  the lockup sets "Lens" at 800 weight with tight tracking (`kit.css .hero h1`). No new fonts.
- DESIGN.md §4.2: fields are recessed pills. The top address bar (`.lb-addr`) is a dark inlaid pill
  with a hairline.

## Decisions

- **Mark:** `LensBrand` takes a `size`; the new tab passes 160 and CSS clamps it to 112–160 px by
  window height. The wordmark is a lockup: "Lens" heavy in full ink, "Browser" a step quieter,
  32–44 px, -0.03em. The first word is the lead, so other titles still work.
- **Search:** its own component, `NewTabSearch` (`src/browser/NewTabSearch.tsx`), one form with
  the same `onGo`, so the instant-answers `<SearchBox>` can replace it in one line. Inlaid like
  the address bar a size up: 52 px, 16 px radius, a soft edge (hairline + darker inner ring + faint
  lip below), semi-clear so a backdrop reads as a well. Accent edge on focus.
- **Most used:** `mostUsed()` in `nav.ts`: top sites by visits, topped up with bookmarks, one tile
  per host, max 8. A bookmark's title names its site ("Mail" beats "mail.example.com");
  otherwise the host without a common ending ("github"). Drawn on one quiet panel.
- **Hide a tile:** a small key in the tile's corner on hover or focus. Hidden hosts live in
  `Appearance.newtabHidden` (Rust `newtab_hidden`, repaired: lower case, no `www.`, deduped,
  capped at 64). "Show N hidden" in the row's head brings them all back.
- **Recently closed:** folded into a centred row of chips: "Reopen <last tab>" (the real reopen,
  with its place in the tab list) and up to two more closed pages.
- **Widgets:** kept behind `appearance.newtabWidgets`, as a compact grid of raised cards.
- **Empty:** one friendly panel: "Your most used sites will gather here as you browse." and
  "Bring bookmarks from another browser".
- **Scheme:** the page follows the browser's own light/dark ("Make it yours") when it differs
  from Lens's (`.lb-root[data-lb-scheme]`), so the paper theme no longer gets dark widget cards.

## Built (wave 1)

`src/browser/Pages.tsx` (StartPage, LensBrand), `src/browser/NewTabSearch.tsx`,
`src/browser/newTab.css` (old new-tab rules removed from Browser.css), `src/browser/nav.ts`
(`mostUsed`, `shortHost`), `Appearance.newtabHidden` (TS + Rust + generated types),
`BrowserSurface.tsx` wiring. Tests: `browserNav.test.ts` (most used, hidden, short names), Rust
`newtab_hidden_sites_are_cleaned_and_capped`. Parity: `newtab`, `newtab-empty`, `newtab-aurora`,
`newtab-paper`, and new `newtab-small` (1024×700, one site hidden).

## The live orb and the sunken search (2026-12-09)

ORION asked for the browser orb to have "our same effect as hero image on site including mouse over
effects", and for the search bar to have "the sunked in effect too".

- **Orb:** every Lens logo above 48 px (new tab, chat page, setup, the agent panel's empty state) is now
  `HeroOrb.tsx`, a port of the site's `docs/site/js/logo.js`: the same shader turns, warps and tints the
  nebula; a few stars twinkle, drawn in that same shader; pointing at it speeds it up 1.6×, leans the glare towards the pointer and
  tips the orb (scale 1.03, −4°) with the site's lilac glow. The art is split from the one master string in
  `heroLogo.ts` (`HERO_NEBULA_URL`, `HERO_TWINKLES`, `heroOverlay()`), so the site and the app can't drift.
- **Cost:** the still art paints first; the live layer starts once the page is idle, runs only while on
  screen in a visible window, draws at about 15 fps at rest and sleeps in between (full rate while pointed
  at), and never starts with reduced motion. Hidden behind an open tab, as the chat page's orb is while you
  browse, it draws nothing and looks once a second whether it can be seen. Measured in the parity harness
  on 2026-12-25 (page work per second, no graphics card): 118 ms before and 48 ms now in view, 50 ms before
  and about 1 ms now behind a tab. Most of it was the stars, which repainted the whole art on top 60 times
  a second. Small logos
  (tab icons, 48 px and under) stay a plain image.
- **Search:** the centre search is a well pressed into the page: a dark rim instead of a light hairline,
  a deep shade along the top inside, a faint light on the lower inner wall and a lip of light below. Focus
  deepens it and adds a soft accent halo rather than a bright outline.

## Wave 2: Lens Home on the new tab (waiting on PR 61)

Campton (2026-12-05) wants the new tab to show the same Lens Home as the full-screen Dashboard
(docs/plans/lens-home.md §2). PR 61 isn't merged, so the integration is ready as a patch:
`docs/plans/new-tab-lenshome.patch` (adds `src/browser/NewTabHome.tsx` and `newTabHome.css`,
a `home` prop on StartPage, and the wiring in BrowserSurface). It applies cleanly on this branch;
prototyped against PR 61's files and it renders.

Props used: `section`/`onSection` (local state; "store" opens the browser's store pane),
`storeSection`/`onStoreSection` (→ `setStore`), `apps` (Most used sites mapped to HomeApp),
`icon` (SiteIcon), `onOpenApp` (→ onGo), `onAsk` (→ Ask panel), `onSettings` (→ customise
panel), `onBrowser` (back to Home), `pluginWidgets` (the Dashboard widgets lane), `store={null}`,
`now`. No `onClose`.

What LensHome is missing for the browser (asks for its owner, not edited here):

1. A way to leave out its rail and its big clock hero (the browser has its own pane and mark);
   the patch hides them with CSS for now.
2. A "site" app kind (or a `url` on HomeApp); the patch carries the URL in `id` with kind "lens".
3. Apps before widgets (sites are what a new tab is for), or a section order prop.
4. Its colours only exist under `.lnh-window` (Obsidian only); the patch maps `--lnh-*` to the
   browser's `--lb-*`. A light Home is needed for the light browser themes.
5. Five fixed 152 px widget cells need 824 px; the new tab is ~760 px at 1024 wide.
6. Per-app actions (hide a site) and a slot for the Reopen row.

## Open

- Edit a tile (rename, change its address, pin your own): only hide is built.
- Instant answers and autocomplete: another agent's `<SearchBox>` replaces `NewTabSearch`.
- Windows check: Arial Rounded MT Bold at 800 weight is synthesised from the Bold face; check the
  wordmark looks right on Windows and the inlaid search's edge at 125 % and 150 % scaling.
