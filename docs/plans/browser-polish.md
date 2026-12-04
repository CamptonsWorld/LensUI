# Lens Browser polish: keys, wells and room to drag

Asked by Campton, 4 Dec 2026, with two references: the left pane's app tiles ("less transparent, raised grey tiles with click feel like buttons") and a small dark search pill ("how things should feel, like message bubbles").

## What changed (first pass)
- **App tiles are raised keys.** Solid plate one step lighter than the pane, a faint top highlight, a darker bottom edge and a hairline. The icon keeps its colour; the plate only hints at it (6 %). Pressed: sinks 1 px and goes into a recess. Reduced motion: no movement.
- **Fields are wells.** Search anything, find a tab, the new tab's search and the chat box sit in a dark rounded recess (the darkest surface, a hairline and a soft inner shade), like the reference pill.
- **Address bar is frosted and centred.** A see-through tint with a top highlight. It stops at 600 px, 40 px tall, and centres, so the top row keeps empty room on both sides to drag the window. No backdrop blur: DESIGN.md's performance budget bans `backdrop-filter` in new code.
- **Bubbles.** Your messages are soft rounded keys (18 px, tail corner 6 px); answers get 16 px corners and more padding.
- **Spacing.** Rows 32 px everywhere in the left pane, pane padding 10 px, 8 px above section labels, folders padded 4 px, and the foot icons spread evenly across the pane.

## Still to look at
- On Campton's PC: whether the drag room feels big enough at their window width, and whether the light theme's keys read as raised.
- Visual goldens for the browser states change; re-record them from the CI log (tools/visual/from-log.mjs).

## Top row, simpler (Campton, 4 Dec 2026, second note)
- The site's own icon at the start of the bar opens its permissions (like Chrome's site button); the separate sliders button is gone.
- The shield shows only once it has blocked something or blocking is off for the site.
- Picture in picture shows only when the page has a video.
- The bar is shorter (600 px max) and a little thicker (40 px).
