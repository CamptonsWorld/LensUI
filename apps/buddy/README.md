# Lens Buddy, on its own

A small Windows app for working on Lens Buddy without Lens: the Buddy's studio in a window, and
Lens Mobile's Chat with the Buddy under **Show › Phone**. It is a tester. When the Buddy is ready it
ships as a part of Lens (docs/plans/lens-buddy.md), and this app goes away.

There is one copy of the Buddy. The app is built from the same files Lens uses: `src/buddy`, the
studio through the parity preview (`tools/parity/buddy/entry.tsx`, built with `__BUDDY_APP__`), and
the phone page in `src-tauri/src/mobile/page` on the playground's stand-in PC (`tools/buddy/play`).
Nothing here changes what Lens ships: the Buddy stays hidden in Lens until `LENS_BUDDY=1`.

```
bun run buddy:app          the app, with every edit to the Buddy rebuilt and reloaded
bun run buddy:app:build    the app as one exe, in the cargo target folder's release/lens-buddy.exe
```

## What is real and what is a sample

- **Real:** everything about the figure. its name and body, turning all the way round, the looks, shape, things to wear, moves and
  the reel, turning by hand, keep and share (`.lensbuddy` files and `lensbuddy:` lines), the theme
  packs, and the Settings page. The voice is real too: a Voicebox voice when Voicebox runs on this
  PC (it is asked at 127.0.0.1 only), and otherwise Windows' own voice, which is what Lens Voice is
  inside Lens.
- **Samples:** the brain. Without Lens there is no Claude to ask, so Lens answers with a few
  sample lines, and the Talk panel says so under its name. The Claude plan brain shows its setup
  and says the app can't start it. The phone's answers come from the playground's stand-in PC and
  are canned too.
- **Not here:** the microphone, which waits on Lens Voice's dictation inside Lens.

The app keeps its own data (`app.lens.buddy.studio`), apart from Lens's.
