# Lens Mobile

Your PC from your phone, over your own network. See your desktop live, tell Lens what to do, and answer what's waiting for you from the sofa.

This repo is Lens Mobile on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **Your desktop, live.** Tap to click, hold to right-click, drag, pinch to zoom the picture. Turn the phone sideways and the desktop fills it.
- **Chat with Lens.** Ask from your phone and Lens works on the PC, through the AI you picked. Its steps show under the answer.
- **What's waiting, in one place.** Requests from Lens and from apps connected to Lens, with Allow and Don't, plus what's running now with Stop.
- **Apps and windows.** Open your pinned apps, switch to or close open windows, Overview, Snip and Lock.
- **A remote one tab down.** Trackpad, keys, music and slides, and a game controller for the Lens Arcade.
- **No app, no account.** Scan a QR code once and the page opens in your phone's browser. Add it to your Home Screen to open it full screen.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/mobile/` | The Top Bar pill and the calls Settings makes |
| `src-tauri/src/mobile/` | The Rust host: the small server on your network, pairing, the sealed link, your desktop's picture, pointer and keys |
| `src-tauri/src/mobile/page/` | The phone page itself: plain HTML, CSS and JavaScript, served by Lens |
| `docs/` | Lens Mobile's own docs and plan |
| everything else | Shared Lens pieces Lens Mobile reaches (screen capture, stored keys, windows, media, the approval queue), copied exactly |

Every file sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Mobile runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases), open Settings › Lens Mobile, turn it on and press **Pair a phone**. Your phone and PC need to be on the same Wi-Fi.

Running this repo as its own app is the next step: a small host that runs only Lens Mobile. It's wave 3 of Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

The PC side of the live desktop, Chat and the requests view hasn't been checked on a real PC yet. Your desktop shows your main screen only.

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
