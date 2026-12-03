# Handoff: website demos polish

For the next session picking this up. Plan and status: [docs/plans/site-demos-polish.md](../plans/site-demos-polish.md).

- Branch: `claude/project-thread-l9r7r5` (pushed often, even partly done, so Campton's PC can pull it).
- Build the site: `bun install && node tools/site/build.mjs` (outputs are git-ignored under docs/site).
- Serve `docs/site/` with any static server and open `index.html`; sections: `#f-dock`, `#f-browser`,
  `#f-mobile`, `#theme-gallery`, `#byo`.
- Site check: `PARITY_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/site/check.mjs`.

## State
- Done: Dock demo follows the header Light/Dark switch; header appearance popover removed.
- In flight: browser demo, browser walkthrough, Lens Mobile, Looks people build, "Lens does it".
