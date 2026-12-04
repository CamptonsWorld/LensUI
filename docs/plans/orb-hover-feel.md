# Lens orb hover feel

2026-12-04, Campton: the helper orb (bottom right of the website, and every Lens orb in the app)
jittered left, right, up and down on hover instead of answering the pointer. It should flow like the
hero words and the logo on the website.

## Why it jumped

`lens-cloud.css` had `:hover > .lens-cloud { --lc-speed: 0.55; animation-duration: 9s }`. Changing a
running CSS animation's duration re-maps its progress to the new length, so every blob snapped to a
new spot each time the pointer crossed the orb's edge, and snapped back on the way out.

## What we did

- No hover rule touches `animation-duration` or `--lc-speed` any more (a test keeps it that way).
- `src/presence/cloudFeel.ts`: one rAF loop, the same exponential easing as the hero words
  (`docs/site/js/site.js` rainbowFlow). On hover it eases the cloud's `playbackRate` 1 → 1.8 (rate
  changes keep each animation's current time, so nothing moves) and leans the blobs toward the
  pointer through `translate` (`--lc-px/--lc-py`, each blob by its own depth `--lc-k`). Quick to
  follow (0.16 s), slow to settle (0.7 s). The loop sleeps when nothing is hovered.
- Off for touch and reduced motion (Lens's `data-motion` rule, then the OS setting).
- The website runs a generated copy, `docs/site/js/cloudfeel.js` (`bun tools/site/cloudfeel.ts`).

Measured in Chromium, wiggling across the orb edge: largest blob move in one frame went from 6.2 px
(the jump) to 0.55 px (the eased lean).

## Ideas for later

- Let the bezel catch a soft highlight on the pointer side (the logo's glare does this).
