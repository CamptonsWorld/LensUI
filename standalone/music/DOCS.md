# Lens Music: how it works

The bottom doc. [README.md](README.md) says what Lens Music is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
Windows media controls (GSMTC)        every player that publishes a media session
 └─ music::service (Rust)             event-driven watcher, one snapshot  ->  lens://music/now
     ├─ nowplaying   React webview    Now Playing, and Immersive when full screen
     ├─ lyricsline   React webview    one lyric line, click-through, never focused (opt-in)
     └─ Dock, Top Bar                 mini player and Dock pop-out, mounted in Lens's own surfaces
```

- **Read and control, nothing more.** Lens Music only uses the documented media-session API. It never injects into a player, never records audio (the glow and the scene read one peak level from Windows' endpoint meter), and only touches the network for features the person turned on. The safety model is in [`docs/MUSIC_RESEARCH.md`](docs/MUSIC_RESEARCH.md).
- **No polling.** Windows reports position "as of" a time; the UI extrapolates from `positionMs` and `updatedMs` (`timeline.rs`, mirrored in `model.ts`). A slow tick (1 s while playing, 5 s otherwise) drives only the sleep timer, Last.fm listening time and a safety refresh.
- **One session shown.** When several apps play, `session.rs` picks one: the person's per-app priority, then whatever is playing, then whatever played last. Denied apps are never shown.
- **Spotify without a developer app.** Spotify is a media-session app like any other. The optional Spotify Web API connector (`spotify.rs`) is for developers, folded away in Settings, and Now Playing never asks for it.
- **Files.** Everything under `%APPDATA%\LensUI`: `music.json` (settings), `music\history.json` (last 100 tracks), `music\lyrics\` and `music\translations\` (caches), `music\offsets.tsv` (per-song timing), and DPAPI-sealed `.bin` files for connector tokens, deleted by Disconnect.

The full design, every opt-in and what still needs real hardware are in [`docs/MUSIC.md`](docs/MUSIC.md). The settings plan for the next waves is [`docs/plans/lens-music.md`](docs/plans/lens-music.md); the window's layout pass is [`docs/plans/music-window.md`](docs/plans/music-window.md).

## Map of the code

### Screens (`src/music/`)

| File | Job |
|---|---|
| `NowPlaying.tsx`, `NowPlayingSurface.tsx`, `music.css` | The `nowplaying` window: title bar, hero, lyrics, Your songs or Spotify's queue, the player bar |
| `Immersive.tsx`, `immersiveModel.ts`, `immersive.css`, `command.ts` | Now Playing full screen, its view model, and opening it from Lens Command ("immersive") |
| `MiniPlayer.tsx`, `useMiniPlacement.ts` | The mini player pill for the Dock or the Top Bar, and where it lives |
| `DockMusicCard.tsx`, `dockMusicCard.css`, `soundGlow.ts` | The Dock pop-out, its sound glow and level meter, and the maths behind them |
| `LyricsLineSurface.tsx` | The `lyricsline` window: the line being sung, on the desktop |
| `tint.ts`, `art.ts`, `themeFollow.ts` | Accents from the artwork (checked to 4.5:1), generated placeholder covers, the accent that follows the music |
| `translate.ts`, `useTranslation.ts` | Lyric translation through Lens's AI client, cached per song and language |
| `localLikes.ts`, `like.ts` | "Liked" kept on this PC for every player, and the Spotify save button when connected |
| `MusicSettingsExtras.tsx`, `setup.ts`, `spotifyConnect.tsx` | Settings › Music additions: first-run setup, Immersive, translation, Discord, Tweaks, the folded-away Spotify sign-in |
| `RemotePill.tsx`, `remotePill.css`, `remoteText.ts`, `qr.ts` | Lens Remote's Top Bar pill, its state in words, and the pairing QR code |
| `scene.ts` | The Playground "Now Playing" scene |
| `LensMusicMark.tsx` | The small Lens Music mark in the title bar |
| `api.ts`, `model.ts` | Calls into the Rust side, the live now-playing hook, and the pure helpers every screen shares |

### Rust (`src-tauri/src/music/`)

| File | Job |
|---|---|
| `mod.rs` | The module: settings, the sleep timer, and the entry points the commands call |
| `service.rs` | The media-session watcher: rebuilds one snapshot and emits `lens://music/now` |
| `session.rs`, `timeline.rs`, `history.rs` | Which session is shown, position maths, "Played before" |
| `lrc.rs`, `lyrics.rs`, `offsets.rs`, `translate.rs` | LRC parsing, LRCLIB and the `.lrc` folder, per-song timing, the translation cache |
| `immersive.rs`, `desktop_lyrics.rs`, `spotify_overlay.rs` | When Immersive may open and where, the lyrics line window, "Cover Spotify with Lens Music" |
| `levels.rs` | The speaker's peak level, one number, no audio |
| `lastfm.rs`, `scrobble.rs` | Last.fm sign-in with the person's own key, and when a track counts |
| `discord.rs` | Discord Rich Presence over the local Discord pipe; Lens makes no network call for it |
| `eq.rs` | The Equalizer APO bridge: writes one marked file and one marked line, and removes exactly those |
| `remote.rs` | Lens Remote, a Tester-mode preview: a small LAN web remote for a phone |
| `spotify.rs`, `spicetify.rs`, `color.rs`, `hash.rs` | The optional Spotify Web API connector, the Spicetify theme export, colour and hash helpers |

## Seams: where Lens Music meets the rest of Lens

Lens Music imports a few things that belong to all of Lens. They are copied into this repo exactly, so nothing dangles, but they are Lens's to change:

| Seam | From | Why Lens Music needs it |
|---|---|---|
| Buttons, motion, toasts | `src/ui/`, `src/components/` | The shared look, the open/close motion, the traffic lights |
| Themes and accent | `src/themes/` | Light/dark, the person's accent, the scoped accent the music tints |
| Approval card | `src/approval/`, `src/agentsafe/` | The Send / Don't send card before a lyric translation goes to a cloud AI |
| Lens Magic | `src/ai/` | The AI the person picked, for lyric translation |
| Playground | `src/playground/` | The scene registry the Now Playing scene plugs into |
| Rust core | `src-tauri/src/{clip,keep,win_quick_settings,win_focus_dim,win_notifications,...}` | Sealed storage, settings files, system volume, full-screen checks, the Notification Overlay |

Some pieces stay in Lens and aren't carried: the commands in `src-tauri/src/commands/music.rs`, the Settings card (`src/components/MusicCard.tsx`, `src/settings/pages/MusicPage.tsx`) and the Dock and Top Bar surfaces that mount the mini player.

`MIRROR.json` lists every carried file and the Rust modules the code reaches. The Rust side is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that opens only Lens Music is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

Lens Music's tests live in Lens: Rust unit tests in each `music/*.rs`, `src/__tests__/music.test.ts`, `musicUpgrade.test.ts`, `musicRemoteEq.test.ts`, `like.test.ts` and `soundGlow.test.ts`, and the screenshot gallery in `tools/parity/music/`. They run on every Lens change before this repo is rebuilt.

None of that is a real PC. Players' timeline and artwork reports, the level meter while output devices change, the Last.fm and Spotify sign-ins, the lyrics line over full-screen games and Lens Remote on real networks are still listed under "Needs real hardware" in `docs/MUSIC.md`.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` before changing a screen. `LENS_FOR_AGENTS.md` describes everything Lens does.

Keep the rules `docs/MUSIC.md` sets: every connector starts off and says what it sends, Lens never patches a player or captures audio, and Lens Music itself never asks anyone to make a Spotify developer app.
