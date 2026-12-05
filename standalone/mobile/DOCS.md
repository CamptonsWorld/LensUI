# Lens Mobile: how it works

The bottom doc. [README.md](README.md) says what Lens Mobile is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
PC (Lens)                                          phone (any browser, same network)
 ├─ HTTP server  :43121, private /24 only     ──>  page/   index.html · mobile.css · mobile.js · seal.js
 └─ WebSocket    /ws?d=<id>                   <──> sealed frames, both ways
      ├─ proto.rs   validate every command
      ├─ input.rs   SendInput (pointer, keys, text, media)
      ├─ screen.rs  one JPEG at a time of the main screen
      └─ mod.rs     Chat (ai_ask) · Agents (win_mcp queue)
```

- **Off by default.** Nothing listens until Settings › Lens Mobile is on; turning it off drops every phone. The phone icon in the Top Bar (`src/mobile/MobilePill.tsx`) shows while it's on.
- **Pairing.** The QR code holds `http://<ip>:43121/#p=<id>.<key>`. The key rides in the URL fragment, which browsers never send. First use swaps it for a fresh key of the phone's own, so the code is useless afterwards. Paired phones are sealed with DPAPI in `%APPDATA%\LensUI\mobile_devices.bin`.
- **Sealed link.** After a random challenge, every message both ways is ChaCha20-Poly1305 with the challenge as associated data and a counter that only goes up. The page is plain HTTP (a home PC has no certificate a phone would trust), so WebCrypto isn't available and `page/seal.js` does the AEAD in plain JavaScript.
- **Two levels.** Everything (Desk, Chat, Agents, trackpad, typing) or Media, apps and games. `proto::Cmd::needs_full` decides which commands need Everything.
- **Pull, not push.** The phone asks for the next picture after drawing the last one, one in flight per phone, only while Desk is open and visible.

The full design, the security model and what it doesn't protect against are in [`docs/MOBILE.md`](docs/MOBILE.md) and the header of `src-tauri/src/mobile/mod.rs`. What's next is in [`docs/plans/lens-mobile-control.md`](docs/plans/lens-mobile-control.md).

## Map of the code

### PC side (`src/mobile/`)

| File | Job |
|---|---|
| `MobilePill.tsx`, `mobilePill.css` | Top Bar chips for Lens Mobile and camera gestures; one click opens Settings › Lens Mobile |
| `api.ts` | The commands Settings and the Top Bar call, and the event names |

### Host (`src-tauri/src/mobile/`)

| File | Job |
|---|---|
| `mod.rs` | Start and stop, the HTTP and WebSocket loop (`serve`), sessions, pairing, running commands, Chat (`ask`, `on_ai`) and Agents (`agents_json`) |
| `proto.rs` | What a phone may ask for, validated: levels, buttons, keys, text length, ranges |
| `seal.rs` | Sealed frames with `ring`, the same layout as `page/seal.js` |
| `ws.rs` | The smallest WebSocket Lens needs: handshake and frames, masked and size-capped |
| `screen.rs` | Desk pictures: capture, shrink, JPEG, one at a time per phone, taps mapped back to screen points |
| `input.rs` | Pointer, keys, text and media through `SendInput`; held buttons released when a phone drops |
| `devices.rs` | Paired phones and their keys, sealed with DPAPI, at most 8 |

### Phone page (`src-tauri/src/mobile/page/`)

| File | Job |
|---|---|
| `index.html` | The page: Desk, Chat, Agents, Apps and Remote (Trackpad, Keys, Media, Play), the pairing note and lock notes |
| `mobile.js` | Pairing, the sealed socket, every tab's behaviour, the first-run tour and the settings sheet |
| `seal.js` | ChaCha20-Poly1305 in plain JavaScript, checked against RFC 8439 vectors and against Rust |
| `mobile.css` | The phone look, portrait and sideways |
| `manifest.json`, `icon.svg` | Add to Home Screen |

The page is embedded in the app and served as-is, ASCII only, with nothing loaded from the internet.

## Seams: where Lens Mobile meets the rest of Lens

Lens Mobile reaches a lot of Lens, because the phone acts as the person at the PC. What it imports is copied into this repo exactly, so nothing dangles, but it's Lens's to change:

| Seam | From | Why Lens Mobile needs it |
|---|---|---|
| Screen capture | `src-tauri/src/snip/` | `capture_rect` and the monitor list behind Desk |
| Stored keys | `src-tauri/src/clip/` | The DPAPI sealer for paired phones |
| Network helpers | `src-tauri/src/music/` | The LAN address, tokens, the peer check and the rate limiter, shared with the music remote |
| Windows and apps | `src-tauri/src/win_windows.rs`, `win_workspaces.rs`, `win_sessions.rs`, `coreapps/` | Open, focus and close windows, switch desktops, pinned apps |
| Media and volume | `src-tauri/src/win_media.rs`, `win_quick_settings.rs`, `media/` | Now playing, media keys, the system volume |
| Gestures, toasts | `src/gestures/catalog.ts`, `src/ui/` | The camera chip's hint line and error toasts |
| Everything else | `src-tauri/src/{agentsafe,bridge,browser,shelf,magic_waves,...}` | Pulled in by the modules above |

Not carried, because the mirror stops at Lens's hubs (`rustSeams` in `standalone/parts.json` in Lens): `src-tauri/src/commands/ai.rs` (`ai_ask` and the `TauriSink` that feeds `mobile::on_ai`), `src-tauri/src/win_mcp.rs` (the approval queue and audit log), `src-tauri/src/commands/mobile.rs`, Lens Magic in `src-tauri/src/ai/`, and the settings page `src/settings/pages/MobilePage.tsx`.

`MIRROR.json` lists every carried file and the Rust modules it reaches. The Rust host is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that runs only Lens Mobile is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

Lens Mobile's tests live in Lens: unit tests in every Rust file of `src-tauri/src/mobile/` (`cargo test mobile::`), `src/__tests__/mobileSeal.test.ts` (the phone's AEAD against RFC 8439 and Rust), and `tools/parity/mobile/e2e.mjs`, which pairs a headless Chromium phone with a real server and checks that pointer, clicks, text, keys and media arrive. `tools/parity/mobile/shoot.mjs` and `pc.mjs` take the phone and PC screenshots. They run on every Lens change before this repo is rebuilt.

Not checked yet: Desk, Chat and Agents on a real PC, including capture speed at 1080p, 1440p and 4K, DPI scaling and admin windows refusing input. `input.rs` runs only on Windows.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` before changing a screen. Any new phone command goes through `proto.rs` with a level and a test; keep `page/seal.js` and `seal.rs` byte-for-byte compatible. `LENS_FOR_AGENTS.md` describes everything Lens does.
