# Lens Search

The Launcher, the Dock search and the Command Palette share one search engine (`src/search/`),
so they find and order things the same way. Everything here runs on this PC; only `?` and the
"Search the web" row open your browser.

## What you can type

| Type | What happens |
|---|---|
| An app, window, file, folder or setting name | Fuzzy match with typo tolerance; things you pick often rise to the top |
| `icon size`, `click ripples`, `accent color` | One setting of Lens's own. Enter opens its page in Lens Settings and puts a ring round it |
| `2+2*3`, `15% of 80`, `5 km to mi` | Calculator and unit conversion; Enter copies the answer |
| `days until 25 Dec`, `days since 1 Jan 2025`, `in 30 days`, `2 weeks ago` | Dates |
| `time in Tokyo`, `3pm Tokyo in London` | Time zones (about 80 cities and countries) |
| `20 is what percent of 80`, `change from 50 to 75` | Percentages |
| `make text bigger`, `turn off notifications`, `free up space` | Search by meaning: about 40 everyday phrases lead to the Windows Settings page you meant |
| `> ipconfig` | Runs a command after a second Enter |
| `? something` | Searches the web in your browser |

## Filter chips

Start with a category and a colon to search only that kind of result, for example
`Files: budget` or `Images: holiday`. Categories: Apps, Windows, Files, Folders, Settings,
Commands, Documents, Presentations, Spreadsheets, Images, Video and Code. A category with nothing
after it lists everything in it A to Z (`Settings:` shows every Windows Settings page Lens knows).
With nothing typed, the Launcher shows the most used chips under **Search only**; pressing one
fills the box with it.

## Tab to complete

When the top result starts with what you typed, a **Tab** hint shows the full name beside the box;
press Tab to fill it in. Typing the start of a category name (`fil`) and pressing Tab turns it into
a chip (`Files: `). In the Dock, Tab still switches to Ask when there's nothing to complete. Tab
completion is in the Launcher and the Dock search; the Command Palette takes its text from the
Top Bar or Dock, so chips work there but the Tab hint doesn't show.

## Every setting in Lens

Search knows each setting and card in Lens Settings, about 480 of them, by the name it has there. The
row says where it is (**Lens Settings › Dock & Bar › Layout**), so you can tell the Dock's Auto-hide
from the Top Bar's. American spelling works too, and so do a few words people use for the same thing:
`transparency` finds Glass opacity, and `mouse speed` finds Pointer speed.

- Nothing else moves. An app or a page with that name comes first, and so does a file when you typed a
  single word: `report` is likelier to be your file than Report a problem.
- At most four show at a time. After `Settings:` there are up to twenty.

## Where the code is

`engine.ts` (ranking and the special rows), `quick.ts` (chips, Tab, meaning table),
`answers.ts` (dates, time zones, percentages), `calc.ts` (calculator and units),
`lensPlaces.ts` (Lens's own settings; its list, `lensPlacesData.ts`, comes from the Guide's index with
`node tools/guide/build-index.mjs` and is loaded when somebody first types),
`useUnifiedSearch.ts` (sources and the shared hook). Tests: `searchQuick.test.ts`,
`searchAnswers.test.ts`, `searchPlaces.test.ts`. Plan for the rest: `docs/plans/search-0.6.md`.
