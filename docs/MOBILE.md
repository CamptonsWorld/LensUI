# Lens Mobile

See and use your PC from your phone: your desktop live (sideways it fills the phone), a chat with Lens that can act on the PC, and your agents' requests to allow, turn down or stop. A trackpad, keyboard, music and slides remote and a game controller for the Lens Arcade are there too. Lens Mobile is **off by default**. When you turn it on, Lens serves a small web page on your home network. You pair a phone once by scanning a QR code, and there's no app to install and no account. Nothing goes through the internet. Camera gestures, which work with the Arcade too, are in [GESTURES.md](GESTURES.md).

## Setting up

The first time you turn on **Lens Mobile** in Settings › Lens Mobile (or tick it in Lens setup), a short setup opens: what it is, what phones can do, the QR code to scan, and what's on the phone. Skip puts everything back and forgets any phone paired on the way. **Setup › Open** on the same page runs it again. It follows [SETUP_PATTERN.md](SETUP_PATTERN.md); pairing is its one try-it step, so Lens Mobile is on while the QR page shows.

By hand, in Settings › Lens Mobile:

1. Turn on **Lens Mobile**. Lens starts a small server on your PC's home-network address, port 43121, and a phone icon appears in the Top Bar.
2. Press **Pair a phone**. A QR code appears; scan it with the phone's camera. The page opens in the phone's browser and connects. The code works once and expires after five minutes.
3. Optional: on the phone, use **Add to Home Screen** so Lens opens full screen like an app.

**What phones can do** picks the level: **Everything** (the desktop, Chat, Agents, trackpad, typing, keys, media, apps) or **Media, apps and games** (media, slides, volume, Lens actions; no desktop, chat, agents, pointer or typing). Each paired phone is listed with when it was last seen, and **Forget** cuts it off at once.

**It stays reachable.** While Lens Mobile is on, Lens waits for the network at start-up, tries again
when Wi-Fi comes up late, and moves with the PC when its address changes (another network, a wake from
sleep). At a new address, scan the QR code again: the phone keeps its pairing for the old one.

## On the phone

| Tab | What it does |
|---|---|
| **Desk** | Your main screen, live. Tap to click where you tap, hold to right-click, drag with one finger to drag, pinch and pan with two fingers to zoom the picture, and use the strip on the right edge to scroll. Turn the phone sideways and the desktop fills it, with a slim rail: Type, Overview, Search, Desktop, Switch, and a button that brings the tabs back. Portrait also lists the open windows, each with an X to close it. |
| **Chat** | Message Lens. It answers through the AI you picked in Settings › Lens Magic and can act on the PC with Lens's tools. Steps it takes show under its answer; a step that needs your OK waits in Agents. |
| **Agents** | **Waiting for you**: requests from Lens and from apps connected to Lens (Claude and other MCP clients, TribeCode, Lens Apps), with Allow and Don't. They show on the PC at the same time; Allow works once, for that one request. **Working now**: what Lens and connected apps are doing, with Stop and Stop everything, which reaches those apps too. **Pause agents** holds every agent until you press Resume agents, here or on the PC. **Lately**: the last things agents did through Lens. |
| **Apps** | Open your pinned apps (Lens Browser, Lens Apps and the Lens apps too), and switch to open windows or close one with its X. Lens's own windows are listed with the rest. Lens buttons: Overview, Show desktop, Snip, Lens Command, Lock. Hold the mic button to talk to Lens voice (when voice is on). |
| **Remote** | **Trackpad**: one finger moves the pointer; tap clicks; two-finger tap right-clicks; two-finger drag scrolls; tap and hold, then drag, to drag things; three-finger swipes change desktop or open the Overview. **Keys**: types into whatever is focused, plus Esc, Tab, arrows and shortcuts. **Media**: Lens Music on your phone (see below) and slides. **Play**: a game controller for the Lens Arcade. |

Desk, Chat, Agents and Claude mode need the Everything level, because they act as you at the PC.

### Claude mode

When Claude (Claude for Windows) comes to the front on the PC, the phone turns into Claude: a screen of its own, without Lens Mobile's tabs, until you press Back. A card on Desk offers it too, and **Claude** at the top of Apps opens it any time (or opens Claude on the PC, at the Remote level). The gear's **Turn into Claude when it's in front** switches the automatic part off.

- **Chats**: the Claude/Code switch, **New chat**, your projects with what the app says about them (Running, Unread messages) and your recent chats. Tapping one opens it on the PC.
- **Chat**: the chat that's open, Claude's replies as they come, and a box that types your message into Claude's own box and sends it. **Stop** shows while Claude works. When the app's side panel has a thread open, **Thread** shows it and replies go there. **Copy last reply** and **Read it to me** stay on the phone.
- **Needs you**: what Claude waits for on screen (Allow and Deny on a permission prompt, the choices on a question card), grouped by question. Lens presses the button you pick, once.

Lens reads only what the Claude app shows, through Windows UI Automation (the same tree a screen reader uses); it doesn't sign in to Claude or read its files. Anything the app isn't showing (a chat in a closed side bar, another project's history) isn't on the phone. Requests Claude sends through Lens's own connector stay in **Agents**.

A short tour runs the first time; the gear can run it again.

### Lens Music on the phone

The Media tab is the phone's side of Lens Music. It shows the cover, title and artist, a bar you can drag to seek, play, next and previous, and volume. Under them:

- **Shuffle** and **Repeat** (off, all, one), when the playing app allows them.
- **Lyrics**: the same words Lens Music shows on the PC, following the song when they're timed.
- **Sleep**: stop after 15, 30, 45 or 60 minutes, or at the end of this song.
- **Played**: the last songs Lens Music saw.
- **On the PC**: opens Lens Music full screen on the PC.
- **Playing from**: when more than one app is playing, pick which one the buttons control.

These work at both levels, like the old media keys. The earlier Lens Remote preview (Settings › Music, Tester mode) is replaced by this: its row in Music settings now opens Lens Mobile. Likes aren't on the phone yet.

### The gear

One sheet, set out the way Lens settings are ([DESIGN.md](../DESIGN.md) §4.3): **Simple** shows the cards, **Advanced** shows the same sheet with **More options** open. Nothing is in one mode only.

| Card | What's there |
|---|---|
| **This phone's look** | Match my PC, Dark or Light; the colour (your PC's or one of eight); which tab opens first; vibrate on tap. |
| **Your PC's look** | Dark or Light, twelve themes (**All themes** shows the rest) and the colour. Each change goes through Lens's own change path and says what it did with an **Undo**. Everything level only. |
| **More options** | Pointer speed, scroll speed, natural scrolling, tap to click, desktop picture (Faster, Balanced, Sharper), text size, less motion, tab names, whether PC colour changes show on the phone, the tour, Add to Home Screen, Reset this phone's settings, Forget this PC. |

Phone settings are kept on the phone. Changing the PC's look never touches anything a theme doesn't, and Undo only takes back changes made from a phone.

## Lens Arcade

> **Hidden for now** (2026-12-09). Builds without `LENS_ARCADE=1` leave out every way in, the phone's Play tab
> included. How to test it and bring it back: [plans/lens-mobile-control.md §7](plans/lens-mobile-control.md).

Three small games on the PC screen, played with a phone's **Play** tab, your hand in front of the camera (when camera gestures are on), or the keyboard (arrows / WASD, Space = A). Open it from Settings › Lens Mobile › Lens Arcade or from the phone's Play tab.

- **Star Catcher**: catch the stars, dodge the rocks. Up to four ships, one per player.
- **Paddle Duel**: first to seven. A fair computer plays the other side when you're alone.
- **Lens Says**: repeat the growing sequence of moves. With a phone it asks for stick moves and A; with your hand it asks for swipes and pinches.

The rules are in `src/arcade/games.ts` (seeded and unit-tested in `src/__tests__/arcade.test.ts`); `src/arcade/ArcadeSurface.tsx` draws them.

## Security

The phone and PC talk over a sealed link, so someone else on the same Wi-Fi can't read or forge commands.

- **Pairing secret.** The QR code holds `http://<ip>:43121/#p=<id>.<key>`. The key is in the URL fragment, which browsers never send over the network. The page removes it from the address bar straight away.
- **New key on first use.** The first connection gives the phone a fresh key of its own, so the QR code (or a photo of it) is useless afterwards. A phone with a stale or unknown key is refused.
- **Sealed messages.** Each connection gets its own key, made from the phone's stored key, a random challenge from the PC and a random value from the phone, so no two connections ever seal with the same key. Every message both ways is ChaCha20-Poly1305 encrypted and authenticated with it, with the challenge as associated data and a counter that must keep increasing (no replays). PC side: `ring`; phone side: `src-tauri/src/mobile/page/seal.js` (cross-checked by test vectors in Rust and TypeScript).
- **Who may connect.** Only private IPv4 addresses on the PC's own /24 network; the Host and Origin headers must match Lens's own address. At most 8 paired phones and 4 connected at once. Messages are rate-limited, and a phone that goes quiet for 45 seconds is disconnected. Held mouse buttons are released when a phone drops.
- **Stored keys.** Paired phones are kept in `%APPDATA%\LensUI\mobile_devices.bin`, encrypted with Windows DPAPI for your account.
- **The screen, Chat and Agents.** Only Everything-level phones get them. Pictures are made only while Desk is open and the page is visible, one at a time, and are never stored. Chat goes through Lens Magic's usual path, safety gate and approval queue. Allow on the phone sends that request's own one-time token, the same as the card on the PC, and lands in the same audit log.
- **Off means off.** With Lens Mobile off, nothing listens. Turning it off disconnects every phone.

The page itself is plain HTTP because a home PC has no certificate a phone would trust; the sealed link is what protects the commands. That also means the phone's browser treats it as an insecure page, so features that need HTTPS (like the phone's own camera) aren't used.

## How it's built

| Piece | Where | Tested |
|---|---|---|
| HTTP + WebSocket server, gate, sessions, pairing | `src-tauri/src/mobile/mod.rs`, `ws.rs` | `cargo test mobile::` |
| Sealed frames | `src-tauri/src/mobile/seal.rs`, `page/seal.js` | Rust + `src/__tests__/mobileSeal.test.ts` |
| Commands and validation | `src-tauri/src/mobile/proto.rs` | `cargo test mobile::proto` |
| Desk pictures and taps | `src-tauri/src/mobile/screen.rs` (capture, shrink, JPEG, tap mapping) | `cargo test mobile::screen` |
| Chat and Agents | `src-tauri/src/mobile/mod.rs` (`ask`, `on_ai`, `agents_json`), fed by `commands/ai.rs` `TauriSink` and the `win_mcp` queue | `cargo test mobile::` |
| Input (pointer, keys, text, media) | `src-tauri/src/mobile/input.rs` (SendInput) | on Windows |
| Paired phones | `src-tauri/src/mobile/devices.rs` (DPAPI) | `cargo test mobile::devices` |
| Phone page | `src-tauri/src/mobile/page/` (embedded in the app) | `tools/parity/mobile/e2e.mjs` (real server + Chromium) |
| Phone gear and themes | `page/mobile.js` (`drawSettings`, `applyLook`), PC side `mod.rs` (`look_apply` through `control::tools`, theme list `mobile/packs.json` from `src/themes/packs.ts`) | `tools/parity/mobile/buttons.mjs`, `src/__tests__/mobilePage.test.ts` |
| Claude mode | `src-tauri/src/mobile/claude.rs` (reads the Claude app's tree, presses its controls), `proto.rs` (`ClaudeAsk`), `mod.rs` (`push_claude`, `claude_cmd`), `page/mobile.js` (Claude mode) | `cargo test mobile::claude`, `mobile::proto`, `buttons.mjs` |
| Lens Music on the phone | `mod.rs` (`music_json`, `lyrics_json`, `played_json`), `proto.rs` (`MusicAsk`) | `cargo test mobile::`, `buttons.mjs` |
| Setup | `src/setup/feature/MobileFlow.tsx`, `flows.ts` | `src/__tests__/featureSetup.test.ts`, `tools/parity/featuresetup/shoot.mjs` |
| Settings, Top Bar pill | `src/settings/pages/MobilePage.tsx`, `src/mobile/MobilePill.tsx` | parity screenshots |

`tools/parity/mobile/shoot.mjs` and `pc.mjs` take the phone and PC screenshots; `e2e.mjs` pairs a headless phone with a real server and checks that pointer, clicks, text, keys and media arrive.
