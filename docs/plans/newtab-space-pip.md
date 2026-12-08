# New tab space, Customise key, and picture in picture only when something plays

Campton, 2026-12-06: "We have a new tab in the Lens browser. It still has the artifacts from the
Lens glow. It needs to have that glow in addition to the very light glassmorphic space background
that interacts with the mouse, and then a very obvious way to customize the look of Lens within
that area. And remember to [hide] the top right picture in picture button unless there's actual
media playing on any web page, so that they can pop it out. Make sure that you add that button to
the actual in-lane YouTube video player and other media players such as on Twitter and Reddit."

Branch `claude/project-thread-u5pg8v`, stacked on PR 85 (`claude/project-thread-r9sykt`, layouts
and new-tab widgets). Screens: `/mnt/project-files/newtab-pip/`.

## What was wrong

- On main, the new tab still carried `.lb-glow`: the coloured oval behind the orb and its dark
  falloff ring. With the Halo backdrop nothing hid them, so the oval's edge showed (the
  "artifacts"). PR 85 hid them with overrides; this change removes `.lb-glow` from the new tab.
- The toolbar's picture-in-picture key showed whenever the page *had* a `<video>`, playing or not.
- X and Reddit post bars had no picture-in-picture key; other sites had none at all.

## What changed

**New tab (`src/browser/Pages.tsx`, `SpaceField.tsx`, `NewTabLook.tsx`).**
- A stage (`.lb-newtab-stage`) holds what stays put while the page scrolls: the background, the
  halo (or the picked backdrop), the stars and the Customise key. The scrolling page sits on top,
  clear.
- `SpaceField`: three depths of faint stars and two very soft clouds in the accent colour, drawn
  once into off-screen canvases. The field leans with the pointer (nearer stars move more) and a
  soft light follows the pointer, like glass catching it. A frame is three `drawImage` calls and
  one gradient; frames run only while it eases toward the pointer and stop once it settles. No
  frames while still, hidden or on another tab. Reduced motion: stars stay put, nothing follows.
- Glass panels: Most used, Clock and the plain Note get a faint wash brighter at the top and a lit
  top edge. No blur (DESIGN.md §9: no `backdrop-filter`); the stars show through.
- `Customise` key, bottom right, always in view. Its sheet: Theme, Backdrop, "Stars that follow
  your pointer", and "More in Settings" (Settings › Appearance). Picks apply at once.
- New pref `appearance.newtab.space` (on by default), mirrored in Rust `NewTabPrefs.space`.

**Picture in picture.**
- Toolbar key (`BrowserSurface.tsx`): shows only while a video on this page is playing
  (`status.playing && hasVideo`, `nav.videoPlaying`), or another tab is playing sound and isn't
  already in the mini player. In that second case it pops out *that* tab's video without leaving
  the page you're on (`browser_pip(tab)`).
- On the page (`site_actions.js`, shared logic in `marksLogic.js` `siteButtons`):
  - YouTube: already had Picture in picture in Lens's player bar (unchanged).
  - X and Reddit: the post bar gains Picture in picture when the post has a video. Reddit's video
    sits in `shreddit-player`'s shadow root; `videoIn()` looks there.
  - Every other site: one key at the top right of the video under the pointer (videos at least
    200 × 112, not `disablePictureInPicture`, not fullscreen). YouTube's home and search pages are
    left alone (hover previews). Off with the same "site buttons" switch.
  - The key is a real click inside the page, so `requestPictureInPicture()` works without Lens's
    devtools gesture. Pressing it again brings the video back.

## Proof

- `bun test` for nav, site buttons; parity: `newtab`, `newtab-look`, `newtab-aurora`,
  `newtab-paper` clean in Obsidian and Alabaster Daylight; agent checks 31/31 including three new
  ones for the any-site key (shows, sits in the corner, not on a thumbnail-sized video).
- Not yet tried on a real PC: real YouTube/X/Reddit markup, WebView2's PiP window from the
  any-site key, and the star field's CPU on CAMPTOP (expected ~0 when still).

## Next

- Speed chip and skip-sponsor in the mini player (browser-features.md #3, #13).
- Optional: a tab-level "has video" flag so the toolbar key skips music-only tabs (today a tab
  playing only audio shows the key, and pressing it says the tab has no video).
