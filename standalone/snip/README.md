# Lens Snip

One key to snip any part of any screen, mark it up, and ask Lens about it. Everything you'd do with a snip happens before it's saved.

This repo is Lens Snip on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **Snip the way Snipping Tool does.** `Ctrl+Alt+X` freezes the screen: Rectangle, Window, Full screen or Freeform, plus Scrolling and Record. Esc or a right-click always gets you out.
- **One key, if you like.** Home, End, Pause or another spare key can start a snip, or Lens Snip can take over Print Screen and hand it back when you turn it off.
- **Mark it up first.** Arrows, boxes, text, numbered steps, highlight, blur, crop, and a frame around it.
- **Hide private details.** Lens spots emails, phone numbers, card numbers and keys in the snip and offers to hide them. Hidden areas are gone from the picture and from any text Lens copies.
- **Copy the words in it.** Select text right on the image, copy links and codes in one press, or translate in place.
- **Ask Lens about it.** Summarise, explain, check code for bugs, or turn a table into CSV, picked from what's in the snip.
- **Then one key.** Copy, save, pin it on top, keep it in Lens's clipboard, paste it to Claude, or send it to an app. You press Send; Lens never sends a message for you.
- **A history on your PC.** Every snip you keep is searchable by its text, sealed to your account, and never synced.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/snip/` | The editor: markup, hiding, live text, Magic moves, pins, recording, history |
| `src-tauri/src/snip/` | The Rust side: the native snip overlay, capture, text recognition, hiding suggestions, scrolling capture, recording |
| `docs/` | Lens Snip's own docs and plans |
| everything else | Shared Lens pieces Lens Snip imports (themes, motion, the Lens Magic client), copied exactly |

Every file sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Snip runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases) and turn it on in Settings › Lens Snip.

Running this repo as its own app is wave 3 of Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md): a small host that opens only Lens Snip.

Lens Snip is checked on a Windows desktop in Lens's test runs, but some of it hasn't been tried on a real PC yet, such as mixed-scale multi-monitor setups, HDR screens and scrolling capture in every app. [`docs/SNIP.md`](docs/SNIP.md) lists what still needs real hardware.

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
