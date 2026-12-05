# Lens Music

A now-playing layer for Windows that works with whatever you already play music in. Synced lyrics, a window tinted by the artwork, a full-screen Immersive mode, and a mini player in the Dock or the Top Bar.

This repo is Lens Music on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **Any player.** Spotify, Apple Music, a browser tab, VLC: anything that shows up in Windows' media controls. Lens Music shows and controls it; it doesn't play audio itself.
- **Synced lyrics.** From LRCLIB or your own `.lrc` files, with a timing nudge per song and, if you want, translation by Lens. One line can also sit on the desktop under the Top Bar.
- **Now Playing and Immersive.** Big artwork, lyrics, your songs ("Played before" and "Liked"), a sleep timer. Immersive fills one screen and never covers a game or a film.
- **A mini player** in the Dock or the Top Bar, and a Dock pop-out with a soft glow that moves with the music.
- **Your colours follow the song,** if you turn it on, and go back to your own accent when the music stops.
- **The extras you'd look for:** Last.fm scrobbling, "Listening to" on Discord (with a Discord application ID you paste in), and equaliser presets through Equalizer APO if you have it installed.
- **Off until you turn it on.** Lyrics, scrobbling, Discord and the rest are each their own switch in Settings › Music.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/music/` | The screens: Now Playing, Immersive, the mini player, the Dock pop-out, the lyrics line, the Music settings additions |
| `src-tauri/src/music/` | The Rust side: the media-controls watcher, lyrics, Last.fm, Discord, the equaliser bridge, the phone remote preview |
| `docs/` | Lens Music's own docs and plans |
| everything else | Shared Lens pieces Lens Music imports (buttons, motion, themes, the approval card), copied exactly |

Every file sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Music runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases) and turn it on in Settings › Music.

Running this repo as its own app is wave 3 of Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md): a small host that opens only Lens Music.

Some of it hasn't been tried on a real PC yet, such as how each player reports its timeline and artwork, and the lyrics line over full-screen games. [`docs/MUSIC.md`](docs/MUSIC.md) lists what still needs real hardware.

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
