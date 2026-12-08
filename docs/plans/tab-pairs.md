# Tab pairs in the left pane: study plan

Status: building wave 1   ·   Owner thread: "Pair tabs by dragging in Lens Browser" (Lens Desktop project)

## The ask

2026-12-07, Campton, with a short screen recording of another browser (no sound): "ADD THIS FEATURE FUNC"

What the recording shows (read from stills, confirmed in the thread): a browser with its tabs down
the left. One tab is dragged onto another tab in that list. The two join into one row with two
halves ("GPUI | Linear") and the page splits into two pages side by side. A tab can also be dropped
on the page, where a "Split on the left" card shows where it will land.

## What it's for

Lens Browser already had side by side (Ctrl+Shift+S, the drop zones when a tab is dragged over the
page, Open link in split view). What it lacked was the move people make without thinking: grab a tab
in the list and drop it on the one you want beside it. And once two tabs were side by side, the pane
still listed them as two unrelated rows, with a small icon as the only sign. Now the pane shows the
pair as one thing, the way you think of it.

## Research

- Arc (the reference in the clip's style): drag a tab onto another in the sidebar to make a split; the
  pair is one sidebar row with each page's icon and title; drag one out to split it up.
- Zen Browser and Vivaldi tab tiling: dropping on a tab tiles; the drop target needs to be told apart
  from reordering, which they do by the pointer's place in the row.
- Lens core already had everything needed: `browser_split` with `with` (pairs two tabs, either leaves
  any pair it was in) and `close`; `model.rs` `split_with` keeps both in one space.

## Gaps filled

- **Reorder still works.** The top and bottom quarter of a row (at least 6 px) reorder, with a line
  where the tab will go; only the middle pairs. `rowZone` in `src/browser/split.ts`.
- **Which side.** The half of the row you drop on is the side the dragged tab takes, and the row
  shows a dashed wash on that half before you let go.
- **Where the pair sits.** The dragged tab moves up beside the one it was dropped on (same folder),
  then the two pair, then the dragged one is focused.
- **Grouped lists.** Grouping by site or by time could put the two tabs in different groups; the
  later one moves beside the earlier one so a pair is always one row (`keepPairsTogether`).
- **Breaking up.** Drag a half anywhere else in the pane, or press the Separate key (hover the row).
  Either takes that one tab out (`leave`); the others stay side by side while two or more are left.
- **Three or four.** Drop a tab on the middle of a side by side row and it joins that split
  (`add`, up to four); the row becomes a small grid laid out like the page. A full row only reorders.
- **No-op drops.** A tab dropped just below the row it already follows, or on the right half of
  the tab it already follows, stays where it is (`moveAfter`, `placeAfter`).
- **Keyboard.** Each half is a focusable tab: Enter opens it, Delete closes it, arrows move
  through the list and across the two halves. The row is a group named "Side by side: A and B".
- **Icons-only pane.** Tabs stay separate tiles there (too narrow for halves), so a drop there
  only reorders: nothing pairs without a row to show it.
- **From the tab row.** A tab dragged from the tab row along the top shows the same drop marks.
- **Reduced motion:** the drop wash doesn't slide.
- **AI tier:** No AI.

## Design

- The pair row is recessed (a step darker, 1 px border) and holds two halves; the half on screen is a
  raised key inside it (`--lb-key`, `--lb-key-edge`, `--lb-key-lift`), the same raised/sunken matte as
  the rest of the pane. A thin divider sits between the halves when neither is raised next to it.
- Drop marks use the accent: a 2 px line for reorder, an accent ring plus a dashed half for pair.
- Separate is a small raised key over the right end of the row, only on hover or focus.
- Screenshots: `tools/parity/browser` scene `tab-pair` (both presets), plus the drag states in the PR.

## Waves

- [ ] **Wave 1** (this PR): drop to pair in the left pane, pair row, Separate, reorder kept,
  grouped lists, harness scene, unit tests in `src/__tests__/browserSplit.test.ts`.
- [ ] **Wave 2**: drag a whole pair (by the gap between halves) to move it; pairs in the top tab
  row (horizontal layout) drawn the same way; right-click a pair: Swap sides, Separate, Close both.
- [x] **Wave 3**: three or four tabs in one row (split view up to four landed in PR #109).

## Decisions

- 2026-12-07: built in Lens Browser's left pane (the clip is a browser with tabs on the left), on top
  of the existing split view rather than a new mode.

## Proof

- Unit: `bun test src/__tests__/browserSplit.test.ts` (zones, sides, rows, grouping, tab order).
- Harness: drop of "Pull requests" on "Hacker News" in the `frame` scene makes one pair row through
  the mock core; screenshots in the PR.
- Not yet tried on a real PC with real webviews.

## Handoff

Branch `claude/project-thread-f00isl`. Code: `src/browser/Sidebar.tsx` (`rowDrop`, `SplitRow`,
`Rows`), `src/browser/split.ts` (pure helpers), `src/browser/BrowserSurface.tsx` (`onPair`,
`onJoin`, `onUnpair`, drop takes a half out first), `src/browser/tabTools.css` (pair and drop styles),
`tools/parity/browser/mockCore.ts` (split mock keeps pairs). Next: wave 2 above.
