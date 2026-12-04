# Lens Music window: move, close, one place for everything

Asked 2026-12-04 by Campton, with a screenshot of the full Now Playing window: "It's undraggable with no way to close it… make sure there's no redundancies and things are easy to track and find. And buttons have more of our new aesthetic feel, and put that into our design plan."

## What was wrong

- The window is frameless (`decorations: false`) and had no drag row. Its only close was the Dock pop-out × (`FlyoutClose`), which shows only while the pointer is over it, so it read as "no way to close".
- The playing song showed four times: Library › Playing on this PC, the hero, Up next › Now Playing, and the player bar's track card.
- Play/pause and shuffle were in the hero and on the bar; shuffle and repeat again at the top of the queue.
- Two Connect Spotify prompts: a note under the hero and the button in the queue.
- "Recently played" in the Library and again in the queue.
- The source picker sat in the hero and the same sessions were listed in the Library.
- Song actions (Add to Shelf, Copy) were hidden behind a lone "…".
- Lyrics off said "Turn on lyrics in Settings → Music" instead of offering the switch.

## What changed (this PR)

| Before | After |
|---|---|
| No drag row, hover-only × | A title bar on every mode: drag anywhere on it, double-click maximises, Lens traffic lights (Window Buttons style and order). |
| Song ×4 | The hero only. |
| Pause / Shuffle pills + bar + queue toggles | Transport once, centred on the bar: shuffle · previous · play · next · repeat. |
| Two Connect Spotify | One, in Up next (the hero note only shows when Up next is hidden). |
| Recents ×2 | "Played before" in the Library; in Up next only while the Library is hidden. |
| Source picker in hero + sessions in Library | A pill picker in the title bar when more than one app plays, "Playing from Spotify" otherwise. |
| "…" menu | Raised buttons: Like (Spotify), Add to Shelf, Copy song. |
| Lyrics-off hint | "Lyrics are off." with a Show lyrics button. |
| Moon icon | "Sleep timer" labelled button. |

The button and input look is now a shared system: `src/styles/raised.css`, DESIGN.md §4.2 (raised matte keys that sink when pressed, toggles that stay pressed in, recessed dark pill inputs). DESIGN.md §3.5 adds: every frameless Lens window can be moved and closed.

## Checked

- `src/__tests__/nowPlayingWindow.test.tsx`: drag row and Close in normal and empty states, the song once, one play / shuffle / repeat, one Connect Spotify, the picker only in the title bar, the shared classes.
- Parity screenshots (`tools/parity/music`): expanded (generic and Spotify), compact, empty, 1000 px, Alabaster Daylight.
- Not checked on a real PC: dragging, Aero Snap and the traffic lights on the `nowplaying` window (`core:window:allow-start-dragging` / minimise / toggle-maximise are already granted to it in `capabilities/default.json`).

## Also in this PR (wave 1, 2026-12-04)

- Now Playing never asks for a Spotify developer app. Like works for every player and is kept on this PC (`localLikes.ts`). Without Spotify's library the right column is **Your songs** (Played before, Liked). The developer steps are folded away in Settings › Music › Spotify.
- One unified surface (no floating cards), the play key wears a progress ring, icons are white at stroke 2.4, and the title bar carries the Lens Music mark.
- Dock music card: Minimize and Close for the window. Mini pill: hover shows Previous and Like, scroll changes the volume.
- Waves 2+ (themes, full settings, placement): [lens-music.md](lens-music.md).

## Next (not in this PR)

- Move other surfaces onto `.lens-raised` / `.lens-pill-input` as they are touched (Settings, Lens Browser tiles and search, Cleaner, Apps).
- Make the Library's playlists open in Spotify on click.
