# Lens commercials and motion graphics

Study plan for Campton's ask (2026-12-07): a home for Lens commercials, content and videos, starting
with a snappy motion graphic that opens on the Lens word and its orb, shows the Docks, Dock settings and
appearance maker, Lens Browser and its work tools, the open-source apps in the store, Lens Magic, and
the wallpaper maker (particle galaxy, live sun), and ends on lensdesktop.com. Calm sound effects now,
music later. Easy to iterate without re-rendering big files.

## Decision: Remotion in `tools/media/films`

`docs/plans/launch-v1.md` §5.2 already chose a small Remotion project here. Why it fits:

- **Code, not a timeline.** Words, timing and order live in `storyboard.ts`; a change is an edit.
- **Cheap iteration.** Studio previews live; `npm run stills` draws one PNG per scene in seconds;
  `npm run preview` renders the whole film at half size in about a minute. Final 1080p only when locked.
- **Real Lens.** It plays the recordings from `docs/media` and runs Lens's own code (the Living Themes
  painter in `src/playground/living` draws the sun scene frame by frame; Magic's lines come from
  `src/lensmagic/brand.ts`), so the film can't drift from the app.
- Own `package.json`, so Lens's dependencies don't change. `tools/media/**` is already ignored by CI.

## Film 1: "Lens" hero, about 43 s

| # | Scene | What shows |
|---|---|---|
| 1 | Open | "Lens"; the site's hero logo (live nebula, same shader as docs/site/js/logo.js) slides out of the word and round it |
| 2 | Docks | Today's default desk (Dune Dusk, Matte Dock) switching through all 8 styles, the matching key lit |
| 3 | Make it yours | Settings › Dock & Bar, then Appearance sliding up |
| 3b | Themes | Whole Lens desks in Bevel 95, Gel Candy, Sky Glass, Phosphor; then Linux Suite packs |
| 4 | Lens Browser | 5 real views (new tab, sidebar, split, palette, Customise), then the built-in tools |
| 5 | Lens Apps | ArtCraft, WordCraft, DeckCraft (storytold), Concat (jub0t's video editor), AFFiNE, Ollama |
| 6 | Lens Magic | The billowing orb, the brand line, the real Magic flyout |
| 7 | Lens Studio | Particle galaxy, then City Night racing from afternoon to night with a clock |
| 8 | End | Lockup, lensdesktop.com |

"Concat" in the request is the store's Concat: a free, local video editor by jub0t (catalog/apps).

## Waves

1. **Done (this PR):** project, storyboard, 9 scenes, sound effects, stills/preview/final scripts.
   Round 2 (Campton): the real site hero logo, current Matte Dock in every style and the retro/Linux
   themes, all shot from the real frontend by `npm run shoot` into `public/shots`.
   Photoreal city wallpaper that follows the sun: its own thread (Campton's pick); the film swaps it in
   for the pixel-art City Night when it lands.
   Round 3 (Campton): previews render at 1080p so the logo stays sharp; nothing floats (sunken
   wells, raised Lens keys, recessed pill, flush caption bars); flat Arial type instead of Nunito.
   Round 4 (Campton): every slide full screen and focused on one thing, the Dock alone going through
   its 8 styles, browser close-ups, Lens docs shown, quicker and flatter: bold colour blocks, flat
   Arial, hard cuts and masked text, no floating. Built as a slide system in `src/cut` with five cuts
   (below), reviewed by a Fable pass. The Lens docs shot comes from PR 83 (not merged yet).
2. **Campton's review:** words, pacing, which shots. Edit `storyboard.ts` and re-preview.
3. **Fresher footage:** the Dock settings flyout from the Dock gear (needs a recording; today it uses
   Settings › Dock & Bar), the galaxy straight from the Lens Studio renderer once PR 100 merges, a
   real Dock finish sweep, Lens Browser motion instead of stills.
4. **Cuts:** 10–15 s per feature, 9:16 vertical versions, captions (launch plan §5.2).
5. **Music:** one licensed track as an extra `Audio` track in `Hero.tsx`.
6. **Final:** re-record on the 0.9 build and render 1080p for the README, site and launch posts.

## Round 4: five cuts (`src/cut`)

| Cut | What it is | Length |
|---|---|---|
| `tour` | Everything, as a site walkthrough (too long for an ad) | ~63 s |
| `blocks` | "Your Dock." / "Your look." / "Your browser." / "Your apps." / "Your wallpaper." on solid colour, each answered by hero shots (the lead) | ~33 s |
| `dock-themes` | Only the desktop look: 8 Dock styles, retro and Linux looks | ~22 s |
| `browser` | Close-ups of each built-in browser tool and Lens docs | ~24 s |
| `vertical` | 9:16 for Shorts, Reels and TikTok | ~30 s |

Slides live in `src/cut/library.ts` (one entry per shot, with its crop and caption); cuts are orders of
slides in `src/cut/cuts.ts`. `npm run sheet` draws a contact sheet per cut in about a minute;
`npm run preview -- cut:<id>` renders one.

## Open questions

- Opening line under the logo ("Your desktop, your way.") is a placeholder for Campton's pick.
- Site name only on the end card for now; add a corner mark if the cuts go to social.
