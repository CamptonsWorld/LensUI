# Lens Music: top line, live cover, Home (2026-12-12)

Study plan (CAMPTON_PHILOSOPHY §12) for three asks from ORION on 12-12, each with a screenshot:

1. "raise the buttons to this level about in lens music": Shuffle, Repeat and the window buttons
   sat 40 px down; the arrow pointed near the top edge.
2. "and visualizer / live playing effect", "grab from spotify / use our own method of visualizer",
   with Spotify's Now Playing view (the looping Canvas behind the song).
3. "improved home menu too whatever you suggest", with Spotify's Home (quick tiles, Picked for you,
   Recents, Made for you).

## 1. Top line

- `--lm-top-line` 40 → 22 px (`src/music/musicAlign.css`). The search field, Shuffle and Repeat and
  the traffic lights stay on one line, as the 12-09 alignment pass set. The search field's top now
  meets the stage's top (6 px).
- The stage's own keys row keeps its 66 px height, so the big cover doesn't move.
- The Shuffle/Repeat row no longer shrinks when Recent is long (it sat 2 px off the line).
- Under 1180 px (no right column) the stage starts 44 px down, below the lights.

## 2. Live cover (our own visualizer)

**Why not Spotify's Canvas.** Spotify's Web API has no Canvas endpoint, and the audio-analysis
endpoints were closed to new apps in Nov 2024. The Canvas videos are only reachable through
Spotify's private web-player API with its internal token, which the Developer Terms don't allow.
Lens follows every player anyway, so the effect has to work for all of them.

**What Lens has.** `music::levels::peak()`: one number 0..1 from Windows' endpoint meter (no audio
is captured), already used by the Dock pop-out's sound glow and Immersive's glow, through
`music_glow_level`.

**The look.** The Now playing row in the right column becomes a card: the cover fills it and
drifts slowly (transform only), an aura in the cover's colours breathes with the level, the title
and artist sit on a soft scrim at the bottom, and a row of thin bars along the bottom edge moves
with the level. Click the card to open the song on the stage.

**Cost.** One rAF loop, only while: the card is on screen, the window is visible, something is
playing, motion isn't reduced and the setting is on. It asks for the level at most 30 times a
second (`LEVEL_ASK_MS`), as the pop-out does. Paused: the drift stops and the bars rest.
Reduced motion, or Performance › Light: a still pose (as the Dock player's bars on Light).

**Setting.** Music › Appearance (More options): "Live cover" (`liveVisual`, on by default). Off,
the column shows the old one-line row. `music_glow_level` answers when it's on.

## 3. Home

Built only from this PC (no catalogue needed), like the rest of the library:

- A greeting by time of day instead of "Home".
- Quick tiles (up to 8, two columns, four on wide windows): Liked songs, pins, Lens playlists, then
  recent albums. A tile shows the playing bars when its music is playing.
- **Picked for you**: one big card for an album you've played a lot but not in the last hour
  (falls back to the most played). Click opens the album page.
- Then the rows we had: Listen again (recent albums), Your artists, Most played, and a new
  **Rediscover** row (albums not played in 3 days) when there are any.
- Not built on purpose: radio, daily mixes, podcasts (need a service catalogue; see
  `lens-music.md`).

## Checks

Rig `tools/parity/music` (obsidian, alabaster-daylight, art tint; 1440, 1280, 1100, 900 wide),
before/after shots, `bun test` on music tests, tsc, `cargo test music::`.
