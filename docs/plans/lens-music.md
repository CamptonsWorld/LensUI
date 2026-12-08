# Lens Music: themes, full settings and placement (waves 2+)

Asked 2026-12-04 by Campton: "have a themes and setting, and then build out the settings to be as replete as Spotify, but with ultimate customization ability… find what I'm missing, take the best from everything and what the users want the most… customization for the placement of all of these things… rounded Arial text, thicker, minimalistic icons, whiter icons, no faded grays… Lens Music branding and logo somewhere. Small, minimalistic, sleek and keen."

Wave 1 shipped in PR 46 (see [music-window.md](music-window.md) and [docs/MUSIC.md](../MUSIC.md)): one unified surface, the play key with a progress ring, white thick icons, the Lens Music mark, Like for every player, the Dock card's Minimize and Close, and the mini pill's hover state and scroll-for-volume.

## What Lens Music is (and isn't)

Lens Music shows and controls what another app plays (Windows media controls). It doesn't play audio itself. So Spotify settings about streaming (audio quality, downloads, crossfade, gapless, normalisation) can't apply. Lens offers the parts it can actually change, and is honest about the rest. Equalizer APO already covers sound shaping.

## What people ask for most

From Spotify, Apple Music, Cider, Plexamp, MusicBee, foobar2000 and Rainmeter now-playing skins, plus their forums and subreddits. These requests come up again and again:

1. **A mini player that stays where I put it**: always on top, any corner or edge, any size, click-through when wanted. This is the most requested thing Spotify removed.
2. **Lyrics everywhere**, big and readable: font size, alignment, karaoke highlight, and translation.
3. **Themes that follow the artwork**, plus fixed themes for people who don't want them to.
4. **Keyboard and media-key control**: global shortcuts for like, volume and seek.
5. **Hide what I don't use**: every panel and button can be turned off or moved.
6. **A queue I can see**: the real queue where the app shares one, and local history where it doesn't.
7. **Sleep timer, scrobbling, Discord status**: Lens already has these.
8. **Look**: compact versus roomy density, corner radius, artwork shape, and blur on or off.

## What was missing (found in this pass)

- A **Themes** section for Lens Music. Today it only has "theme follows the music" and the art tint.
- **Placement** for every music surface: the mini pill (Dock, Top Bar, floating, off), the desktop lyrics line (top, bottom, under the bar), and the window's start position and size.
- **Per-panel visibility**: Library, Your songs or Up next, lyrics, the hero actions, and the player bar's right-hand group.
- **Shortcuts**: Like, volume up and down, seek ±10 s, and show or hide Lens Music.
- **Mini pill options**: show the app name or not, scroll for volume or for seek, and what a click does (open the window, or play and pause).
- **Notifications**: a small "now playing" toast on song change, with an option to turn it off.
- **Import and export** of Lens Music settings and Liked songs.
- **Accessibility**: larger hit targets, reduced motion for the marquee and ring, and high-contrast lyrics.

## Settings layout (Settings › Music)

There are seven groups. Each is a collapsible section with search keywords, so the Guide can find every row.

| Group | Rows (new rows marked •) |
|---|---|
| **Sources** | Lens Music on, app priority, allow or deny apps, Spotify (connected state only; developer steps folded away) |
| **Themes** | • Theme: Follow the artwork / Lens theme / Midnight / Paper / High contrast · • Accent from artwork on or off · art tint · • Background: artwork blur / solid / none · • Density: compact / comfortable · • Corner radius · • Artwork shape: square / rounded / circle |
| **Window** | • Panels to show (Library, Your songs, lyrics, hero actions, bar right group) · • Opens at: last place / centre / over Spotify · window style (expanded / compact) · Cover Spotify with Lens Music |
| **Mini player** | Placement: Dock / Top Bar / • floating / off · • Floating: corner, always on top, click-through · • Shows: app name, progress line · • Scroll does: volume / seek · • Click does: open / play-pause |
| **Lyrics** | on, LRCLIB, .lrc folder, timing, translation, view · • Size, alignment, karaoke highlight · desktop lyrics · • Desktop lyrics position |
| **Playback** | sleep timer default · • Shortcuts · • Song-change toast · history, Clear · Liked songs: • export / import / clear |
| **Share** | Last.fm, Discord, Lens Remote, Spicetify theme |

Everything is stored in `MusicConfig` (Rust `music/config.rs` + `MusicCard.tsx` DEFAULT), so backup and uninstall keep working. New fields default to today's behaviour.

## Wave 2a: the reference layout (2026-12-04)

Campton sent a reference player and asked for "visual parity… be relentless… use our iconography and aesthetic suite brandkit". Done in this wave: a rail (search, Lyrics / Played before / Liked, the apps playing), a rounded stage tinted from the artwork (big cover, chips, Play and Shuffle pills, lyrics or a song list) with the player bar floating at its foot, and a Now playing column (the song, then Playing next or Played before, and an end-time pill with the sleep timer). Lucide icons at stroke 2.4, white; Arial Rounded; raised keys and pill inputs.

What the reference shows that Lens Music can't, and why: the album's full track list, BPM and key. Windows' media controls share only the song that is playing, so the stage lists your own songs (Played before, Liked) instead, and Playing Next needs Spotify's library.

## Wave 2b: exact match (2026-12-06)

Campton: "It should exactly match the screenshot I sent." Side by side, the gaps closed: no title bar row (window buttons over the right column, the mark at the rail's foot), toolbar keys grouped in dark pills, the song list as the default (album-style rows with a dot, number, stacked meta and a "…" menu), Add to Shelf and "…" beside Play and Shuffle, chips with icons, Shuffle/Repeat and a song count above Now playing, and Playing next with a "From" line.

## Wave 2c: the mini pill (2026-12-06)

Campton, on the Dock pill: "have more hover over options… tabs where people can close this out, adjust the volume up notches and down notches… a visualizer within this small dock icon and the ability to move it from the bottom dock to the top dock… within the settings wheel… juicy in design… add our button feel."

Done: a deeper pill sunk into the bar like the Top Bar search well, with flat keys inside; visualizer bars beside the title; a hover face (Previous, Like, Volume − / meter / +, the gear, Hide until the next song); a settings face behind the gear (move to the Top Bar or Dock, left or right end of the Dock, visualizer, app name, All Lens Music settings); points per notch (2, 4, 5, 10). The same rows sit in Settings › Music. The raised feel now covers the player bar keys and the stage toolbar too. A pop-out wider than the pill would be clipped by the Dock window, so the extra controls are faces inside the pill instead.

## Wave 2d: overlay match (2026-12-06)

Campton: "continue to match the exact placements and functions and sizes of everything, use this image as a transparent overlay." The reference is laid over our window at 50% (1342 × 619) and every box was re-measured: a 142px rail with 24px rows, the stage at 142–1083, a 242px cover, the hero text sitting on the cover's foot, 25px pills, 33px song rows, a 63px player bar with a 354px song card, and the Now playing column at 259px with 40px rows. The progress ring around the play key is gone (Campton), and the mini pill now sits sunk into the bar like the Top Bar search well.

## 0.7 landing fixes (2026-12-07)

From the 0.7 release plan: merged today's main (its drag-to-size grips now size the rail and the Now playing column); the mini player's visualizer is one timer about 8 times a second that stops when the window is hidden and holds still whenever Lens's motion setting or Windows says reduce (no per-frame loop); text under 11px lifted (10.5px only for the uppercase chips and rail headings), so the rail is 152px; the stacked layout rules collapsed into one rule per element.

## Waves and agents

Each wave is one PR, sized for one or two agents working in parallel on files that don't overlap. Every wave runs the voice check and parity screenshots, and gets the `ready` label before it merges.

| Wave | Scope | Agents (files they own) |
|---|---|---|
| **2. Themes** | `MusicConfig.theme`, density, radius, artwork shape, background mode; theme tokens on `.lm-np` / `.lm-mini`; Themes group in Settings with a live preview tile | A: `music.css` + `NowPlaying.tsx` tokens. B: `MusicCard.tsx` Themes group + Rust config fields |
| **3. Placement** | Floating mini player (new `miniplayer` window: always on top, corner snap, click-through), desktop lyrics position, window opening position; capability pattern added | A: Rust window + capabilities. B: `MiniPlayer.tsx` floating variant + Settings rows |
| **4. Panels and shortcuts** | Panel visibility, global shortcuts (via `global-shortcut`), song-change toast, mini pill scroll/click options | A: `NowPlaying.tsx` panel switches. B: shortcuts + toast (Rust `music/` + Notification Overlay) |
| **5. Lyrics look and data** | Lyrics size, alignment, karaoke highlight, high contrast; Liked export / import; settings search keywords and Guide entries | One agent; then the full UI/UX QA pass over every music surface |

## Rules every wave keeps

- Arial Rounded (`--font-sans`) everywhere, weight 700 for labels, Lucide icons at stroke 2.4, white icons, secondary text never below 76% white.
- Raised keys and pill inputs from `src/styles/raised.css` (DESIGN.md §4.2). Motion is opacity and transform only, and honours reduced motion.
- The Lens Music mark stays small, in the title bar and the Dock card row only.
- Never ask anyone to make a Spotify developer app in Lens Music itself.

## Open questions for Campton

- A floating mini player is a new always-on-top window. Should it be on by default when the Dock mini player is off, or only when chosen?
- Song-change toast: off by default (recommended), or on?
