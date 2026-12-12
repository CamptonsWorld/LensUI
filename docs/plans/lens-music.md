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

- Arial Rounded (`--font-sans`) on titles, the brand and lyrics; Windows' reading font (Segoe UI Variable) for lists and labels, at real weights (refine round, 2026-12-08). Lucide icons at stroke 2.4, white icons, secondary text never below 76% white.
- Raised keys and pill inputs from `src/styles/raised.css` (DESIGN.md §4.2). Motion is opacity and transform only, and honours reduced motion.
- The Lens Music mark stays small, in the title bar and the Dock card row only.
- Never ask anyone to make a Spotify developer app in Lens Music itself.

## Refine round (2026-12-08)

Asked by ORION with a screenshot of the window: "refine the design of Lens Music. It's close, but some of the text feels a little too small. The panes feel a little small. Some things are budging into each other in the top row and on the right side. I don't think the text font is great. Certain things are missing images. Certain searches are showing in the Lens Music area. The scroll bars look terrible. The Scrobbler scroll tracker is terrible too… And the window isn't round… don't lose the look too much."

Same layout, colours and keys; the last block of `src/music/music.css` ("Refine round") does the rest:

- **Sizes.** Lists and labels go from 11 px to 12–13.5 px, the title to 28–40 px, keys from 25 to 32–44 px. The rail starts at 196 px (was 152) and the Now playing column at 300 px (was 259); both still drag.
- **Air.** The stage sits lower, its keys come in from the rounded corner and the cover starts about 30 px below them (pass 2, after ORION's "still budged without room"). The Now playing column's top row holds only Shuffle and Repeat, beside the window buttons. The extra counters (a song count pill, a history count by Now playing, "Before <song>") are gone; each section says its count once.
- **Font.** Arial Rounded MT Bold has one weight, so every label read as heavy bold. Lists and labels use Segoe UI Variable Text at 500–700; titles, the brand and lyrics keep the rounded face.
- **Covers.** Every song row has a cover. Lens now keeps the cover it saw while a song played (`music\art\<md5 of the track key>.txt`, a data URL, pruned with the history; `history::save_art`, `with_art`, `prune_art`) and `music_history` sends covers for the newest 48. A song Lens never saw a cover for gets a quiet tile with a note, not a generated colour blob. Liked songs and Spotify's queue borrow a kept cover for the same song.
- **Music only.** Played before leaves out browser videos and clips: from a browser or video app a play needs an album or a YouTube "Artist - Topic" channel; anything with no letters in its title or longer than 20 minutes is out. Rust stops saving them (`history::is_music`); the window also hides ones an older Lens saved (`model.ts` `isMusic`, `playedSongs`). Tests: `musicPlayedBefore.test.ts`, `history.rs`.
- **Scroll bars.** Thin rounded thumbs that brighten on hover, no track or arrows. The song list stops above the player bar with a short fade, so rows no longer slide under it.
- **Seek line.** Times have fixed 52 px slots in tabular numbers, the line is 6 px, and the bar is taller with bigger keys and song text.
- **Rounded window.** The `nowplaying` window is transparent (tauri.conf.json, `shadow: false`) and `NowPlayingSurface` rounds it with the Lens radius, square when maximised or full screen.

Not checked on a real PC yet: Segoe UI Variable rendering, the rounded corners over the desktop, and covers arriving in Played before (needs `cargo check` + `cargo test --lib music::history` on CAMPTOP).

## Immersive looks (2026-12-08)

ORION asked for "modes like immersive… in our own style", with another app's full-window lyrics view as the reference. Immersive now has four looks, picked from a switcher in its controls or with M, and kept on this PC (`immersiveLook.ts`, localStorage `lens.music.immersiveLook.v1`):

- **Cover and lyrics**: the Immersive Lens already had.
- **Full picture**: the cover fills the window under a flat dark shade, the title sits large at the lower left, the lyrics are on a solid panel on the right and the controls float as one bar with the song in it. Matte: no blur or frosted glass.
- **Lyrics only**: the words centred and large; the song sits in the controls.
- **Cover only**: one large cover and the title; no lyrics.

## Library (2026-12-08)

ORION asked for another app's sidebar feature set, "the ones you think make most sense for our program". Lens Music follows other players and has no catalogue, so the library is built only from what played on this PC (`library.ts`, tests `musicLibrary.test.ts`):

- **Home**: Listen again (albums), Your artists, Most played. Since 12-12: a greeting, quick tiles, Picked for you and Rediscover first, and the right column's live cover ([lens-music-live.md](lens-music-live.md)).
- **Songs, Albums, Artists**: every song once with its play count; albums and artists grouped from those songs, with the covers Lens kept. A song with two artists counts for both.
- **Artist and album pages**: open from any artist name or the album chip in the hero, from Songs, Albums, Artists or Pins. The artist's picture is their photo (catalogue on) or newest cover; their top songs and the albums you've played. Back returns to where you were.
- **Pins**: pin an artist or album to the rail (localStorage `lens.music.pins.v1`).

Left out, because they need a music service's catalogue or account, not what Lens sees: New releases, Radio, Concerts, Music videos, Podcasts, a service's own playlists and tempo/key.

**Filled in from open databases (2026-12-08, opt-in "Fill in artist and album pages"):** the artist page gains a photo (Wikimedia Commons, credited), a short bio (Wikipedia), who they are and genre tags, and every album, EP and single with its year and cover (MusicBrainz, Cover Art Archive), each marked "Played" when it played here. The album page gains the year, kind, length and the full track list with played songs bright and the rest dim. Artists and albums Lens never saw play open as pages too (from a discography). Before the switch is on, each page offers it in one card. How it works and what it never touches: docs/MUSIC.md › Artist and album pages. Lens playlists aren't built: Lens can't play a list itself, only control the player.

## Fit and finish (2026-12-09)

Asked by ORION in a row of short notes. All in `src/music/musicAlign.css` (loaded after music.css) unless named.
- **One top line.** Search, the stage's row, the side column's pills and the window buttons share one centre line (`--lm-top-line`); the brand, the player bar's keys and the sleep pill share the foot line.
- **No buttons in the stage's top row.** Lyrics and the side column moved to the player bar; Sidebar (S), full screen (F) and the mini player (M) are keys and items on a right-click of the stage (its View menu). Back still shows on an artist or album page. The hero's Lyrics chip opens lyrics.
- **Left pane:** Home, Liked, Recent ("Played before" is now Recent everywhere), Library (Songs, Albums, Artists) and Pins below. Bottom left is only the Lens orb; it opens Music's settings.
- **Player bar fits any width** (a container query on the bar): the keys keep their width and only the song card shrinks. Then the volume slider folds into its icon (it opens above it on hover or focus), Shuffle, Repeat, Lyrics, the side column and Sound output move into More, the cover leaves the card, and last the card.
- **Hover tips** on every icon button (`data-tip`, `src/ui/ui.css`); top-row tips open below, right-end tips open leftwards.
- **Corners:** Windows 11 rounds the window itself (DWMWCP_ROUND, `round_music_window` in app/setup.rs) and the web view's background is see-through; the page uses the same 8 px. Fixes a light wedge outside the old 10 px corner.
- **Resize:** invisible 6 px edges and 14 px corners (`src/music/ResizeEdges.tsx`) call Windows' own resize (`startResizeDragging`, capability `capabilities/music.json`), so Snap still works. Off when maximised or full screen.
- Needs the real PC: the corner (DPI 125/150 %), resize at the edges, and that Tauri's own resize strips don't double up.

## Playlists and folders (2026-12-09)

ORION asked for easy playlists with folders and a whole easy flow (reference: a new playlist page with a cover tile, the name and a search to add songs). Built in Lens Music's own style.
- **Kept on this PC** (`src/music/playlists.ts`, localStorage `lens.music.playlists.v1`, synced across windows). Songs are ones Lens has seen (Recent and Liked).
- **Make one:** the + beside Playlists in the left pane (New playlist, New folder), a song's menu (Make a new playlist), or a folder's right-click (New playlist here). A new playlist opens its page with the name ready to type, then a search of songs you've played, each with Add.
- **Fill it:** a song's menu (Add to playlist), drag any song row onto a playlist in the left pane, Add the playing song on the page, or the page's search. Duplicates are skipped.
- **Tidy it:** rename (double-click in the pane, or click the title), choose a picture (shrunk to 320 px), drag rows to reorder (Alt+Up/Down too), remove songs, delete with Undo in the pane for 8 s. Folders open and close, are renamed, take playlists by drag or Move to, and removing one keeps its playlists.
- **Play (ORION's choice 12-09):** with the optional Spotify connection, Play on Spotify finds each song (Spotify search, first 50) and plays them in order (`music_spotify_play_list`, Premium; says which it couldn't find). Without it there is no Play button: each song's Open goes back where it played (a Spotify search, Apple Music, Deezer, TIDAL, SoundCloud, Amazon Music, or YouTube Music for browsers), and the page says so plainly.
- Drag and drop needs `dragDropEnabled: false` on the nowplaying window (Windows' file-drop handler otherwise swallows HTML drags).
- Needs the real PC: drag onto the pane, the Spotify play call with a real Premium account, spotify:search links.

## Search suggestions (2026-12-09)

The left pane's search suggests as you type (`src/music/searchSuggest.ts`, `SearchBox.tsx`): artists, albums, playlists and songs from this PC, a few of each, best match first (whole start, then a word start, then anywhere; accents ignored). Before typing it shows recent searches (kept on this PC, clear button) and what played lately. Up/Down/Enter/Escape; Enter without a pick keeps the typed search. Picking an artist, album or playlist opens its page; a song filters Recent to it. Offline: it reads only what Lens already keeps.

## Appearance (2026-12-09)

Settings › Music › Appearance (`src/music/looks.ts`, `looks.css`, config `look*` in `music/mod.rs`). Simple: Accent from the cover (the old "Artwork colours" switch), Background (the cover blurred, your theme's accent on a dark base, or plain), Size (small, normal, large: the whole window, by CSS zoom). Advanced, in Tweaks › Look: Type (Lens, Windows, Rounded), Cover corners (rounded, square, round), Song rows (comfortable, compact), and whether the left pane and right column show when the window opens. The default look sets no attribute, so the window is unchanged for anyone who doesn't touch them; a test checks every other choice has CSS. Text stays light on every background (each is a dark surface). The Music window reads the settings again whenever it comes forward.

## Lyric cards (2026-12-09)

A standout: Lyric card in the lyrics toolbar (the line being sung) or right-click any line. Draws a 1080 px square on this PC (`src/music/lyricCard.ts`): the cover blurred behind, the cover small at the top, the line (and the next when it's short) in the rounded face, the title in the accent, the artist, "Lens Music". Copied to the clipboard; saved to Downloads when the clipboard won't take a picture. Nothing is uploaded.
Not built from the plan: "Year so far" (Lens keeps only the last 100 songs, so a year's numbers would be wrong) and a sleep fade-out (needs a volume ramp in Rust's sleep timer; next Rust round).

## Open questions for Campton

- A floating mini player is a new always-on-top window. Should it be on by default when the Dock mini player is off, or only when chosen?
- Song-change toast: off by default (recommended), or on?
