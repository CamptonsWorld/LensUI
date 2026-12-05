# Lens Browser: hover tooltips, bigger and bolder, no bottom/right frame

Asked 2026-12-05 by Campton: "Lens browser needs hover tooltips, and everything is again too budged and small and pencily", and "Remove the framing that Lens browser has on the bottom right side and center bottom."

## Study
- No control in the frame showed its name on hover. DESIGN.md bans native `title` tooltips, so the labels only lived in `aria-label`.
- The page view is a native webview drawn above the frame, so a pill drawn over the page area would be hidden under it.
- Sizes before: 15-16px icons with a 2px stroke, 13px rows 29px tall, 10.5px section labels, 30px foot keys, a 34px address pill; the page sat in a card 8px in from the bottom and right with a hairline, and the frame's scrollbars kept their arrow buttons.

## Plan (wave 1, this PR)
- `HoverTips.tsx`: one listener on the frame. Any button, link or role=button with an aria-label (or `data-tip`) gets an Obsidian pill after 450 ms, at once while moving along a row. No pill when the visible text already says it; a truncated tab name shows in full. Placement tries below, above, right, left and skips any spot over the page area.
- `bolder.css`: 20px top-row icons at 2.5 stroke, 2.25 stroke everywhere else, 42px address pill at 15px, 36px rows at 14px, 42px tiles, 40px foot keys, bigger Settings nav, search, titles and rows, bigger new-tab tiles. Default pane width 248 -> 272.
- `frameLook.css`: the page runs to the bottom and right edges; only the corner by the pane is rounded. Slim scrollbars with no arrows.

## Later
- Keyboard shortcut hints inside the pill (e.g. "Reload  Ctrl R").
- Per-control `data-tip` text where the aria-label is long.
- A real-PC check of tooltips over a live page view.
