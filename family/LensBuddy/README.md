# Lens Buddy

A little figure that keeps you company on your desktop. It looks at you, wears the Lens cloud, shows
what Lens is doing, and answers when you talk to it. You name it, dress it and pick how it looks.

**Try it in your browser:** https://camptonsworld.github.io/LensBuddy/
**Watch it go:** https://camptonsworld.github.io/LensBuddy/show.html

- **Make it yours.** Two bodies, six hairstyles, sixteen ready-made looks from six materials (glass,
  matte, clay, chrome, hologram, line) and ten sets of colours, four eye shapes, and twenty-six things to
  wear: hats, glasses, a scarf, a cape, wings, a mug, a balloon, a wand.
- **Turn it all the way round.** Drag it, or let it spin. It is drawn whole from every side.
- **Twenty-two moves,** each on a key: wave, wink, nod, shrug, cheer, dance, jump, bow and more, and a reel
  that plays them as a show.
- **It shows what Lens is doing.** It thinks when Lens thinks, looks up from its work when Lens needs
  your OK, and smiles when the job is done.
- **Talk to it.** Type or speak, and it answers in a bubble and out loud, with the AI you picked in Lens.
  It talks; it never does anything on your PC by itself.
- **Share it.** Keep a few Buddies, and pass one on as a `.lensbuddy` file or a `lensbuddy:` line.
- **Light on your PC.** It draws only while you can see it, with one canvas and no asset files.

The browser page is the same studio Lens shows, with Lens itself standing in: the talk there knows a
few sample lines and says so. In [Lens](https://github.com/CamptonsWorld/LensUI) it lives in
Settings › Lens Buddy and on the Lens Mobile phone page.

## What's in here

| Folder | What it holds |
|---|---|
| [src/buddy/](src/buddy/) | The Buddy: its engine, looks, things to wear, moves, talk, the studio, and the WebGL 2 renderer |
| [tools/parity/buddy/](tools/parity/buddy/) | The browser preview, the show page, screenshots and the sweeps that check the figure never comes apart |
| [tools/buddy/](tools/buddy/) | The playground (`bun run buddy:play`): the studio and the phone page, reloaded on every edit |
| [apps/buddy/](apps/buddy/) | Lens Buddy as a small Windows app of its own, for working on it without Lens |
| [docs/plans/lens-buddy.md](docs/plans/lens-buddy.md) | Every ask, decision and wave, kept current |

How it is built, file by file, is in [DOCS.md](DOCS.md).

This repo is a read-only copy, synced from LensUI every time a Lens version is published (the tag matches
the Lens version). To change it, open a pull request on [CamptonsWorld/LensUI](https://github.com/CamptonsWorld/LensUI).

MIT licence, like Lens. Lens Buddy is a rewrite, in Lens's own stack, of the idea behind
[joeblau/broski](https://github.com/joeblau/broski): no code or art is shared. Credits are in LensUI's
docs/THIRD_PARTY_NOTICES.md.
