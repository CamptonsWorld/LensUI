# Lens Mobile as full PC control: study plan

Status: **wave 1 built** (branch `claude/project-thread-zuxlcy`, PR open; the PC side is not yet seen on a real PC). Kept current until every wave is live.

## 1. The ask (Campton, 2026-12-04, verbatim)

> This is almost complete, but the phone itself should have a landscape version of the desktop and be able to navigate it and communicate with messages and stuff in addition to the trackpad. But the trackpad isn't the main attraction. It's the ability to control anything on the computer, including managing agents and so on. So highlight the main, more sensible features rather than just using it as a mouse or a glorified music pauser or unpauser, if you know what I mean.

It came with a screenshot of the site's Lens Mobile section ("Run your PC from the sofa", the phone on its Music tab).

## 2. What it's for

The phone is a second way into the whole PC, not a mouse. From the sofa you should be able to see your desktop and use it, tell Lens what to do, and keep your agents moving (answer what they ask, stop what they run). The trackpad, keys, music and Arcade stay, one tab down.

## 3. What Lens Mobile had (audit, 2026-12-04)

| Piece | State | Where |
|---|---|---|
| Phone page | 5 tabs: Trackpad, Keys, Media, Apps, Play. Plain JS, served by Lens on the home network, sealed WebSocket. | `src-tauri/src/mobile/page/` |
| Commands | Pointer (relative), buttons, scroll, text, keys, media, volume, launch/focus, Lens actions, voice, pad, arcade. Levels: Everything / Media, apps and games. | `src-tauri/src/mobile/proto.rs` |
| Screen | None. The phone never saw the PC. | |
| Lens Magic | Not reachable from the phone (only hold-to-talk voice). | |
| Agents | The shared approval queue (`win_mcp` pending actions: Lens's own steps, MCP clients like Claude, the TribeCode bridge, Lens Apps) had no phone view. | `src-tauri/src/win_mcp.rs` |
| Site | "Run your PC from the sofa", cycling Trackpad, Keys, Media, Apps, Play. | `tools/site/pages.mjs`, `docs/site/js/exhibits.js` |

## 4. Wave 1 (built)

Phone tabs are now **Desk, Chat, Agents, Apps, Remote**. Remote holds Trackpad, Keys, Media and Play behind a small segmented control, so nothing was removed.

- **Desk.** Live pictures of the main screen. The phone pulls one JPEG at a time (`frame`, 640 to 1600 px wide, quality 62) and asks for the next after drawing it, so a slow Wi-Fi gets fewer pictures instead of a backlog; one in flight per phone (`screen::claim`). Sideways, the header and tabs hide and the desktop fills the phone with a slim rail (tabs, Type, Overview, Search, Desktop, Switch). Tap clicks where you tap (`point` + `click`), hold right-clicks, one finger that moves drags, two fingers pinch and pan the picture (the PC doesn't change), the edge strip scrolls. Portrait shows the picture, the rail as buttons and the open windows. Code: `src-tauri/src/mobile/screen.rs` (shrink, JPEG via `jpeg-encoder`, tap mapping; unit-tested), capture is `snip::win::capture_rect` with the pointer drawn in.
- **Chat.** Messages go to Lens through the same `ai_ask` path as the PC (Lens Magic's provider, tools on, safety gate, approval queue). The phone sends its last few lines as context; `mobile::ask_prompt` tells Lens the person is on their phone. Answers stream back (`TauriSink` calls `mobile::on_ai`, which routes by request id to the phone that asked). Steps show under the answer; a step that waits says "Answer in Agents". If Lens Magic is off, the phone shows the same message the PC would.
- **Agents.** Waiting for you (the shared queue's pending items, with Allow and Don't, each sending that request's own one-time token, exactly like the card on the PC), Working now (live Lens runs with Stop, and Stop everything), Lately (the last 8 lines of the audit log). Pushed whenever the waiting or running set changes; a badge and a buzz when something new waits.
- **Who can.** All of it needs the Everything level (`Cmd::needs_full`), because it acts as the person at the PC. Remote-only phones see a lock note.
- **Site.** Headline "Your whole PC, on your phone." The live phone turns sideways for Desk (tap a window, drag Notes), then Chat (asks Lens to tidy, the monitor follows), Agents (allows Claude's request), Apps, Remote. `tools/site/mobile-demo.js` draws the pretend desktop for Desk and answers chat and agents.

## 4b. Fix-up pass (2026-12-08)

An audit tapped every button on the phone with the site's pretend PC (`tools/parity/mobile/buttons.mjs`, now part of the parity tools) and read what the PC does with each. The page itself was sound; the PC side had gaps, now fixed:

- **Dock pins.** Lens Browser (pinned by default), Lens Apps and the Lens apps did nothing from the phone: the phone opened pins as programs. It now opens them exactly as the Dock does (`launch_app_cmd`), shows their icons (URL-encoded SVG was refused by the page, and Lens Browser had none) and their running dot.
- **Lens Command** opened through the plain surface toggle, which skips Command's open handshake. It now opens like its hotkey held (`show_command`, full layout).
- **Overview and Desktop** went through the Dock's lazily painted AI bridge, so they did nothing until the Dock had drawn. They now take the hot corners' path. Camera gestures share this function.
- **Lens's own windows** (Lens Browser, Notes and the other Lens apps) were never in the phone's window lists, though the site shows them. They are now, and switching to them works.
- **Closing windows.** The docs promised it; there was no way. Each window row has an X (Everything level only), a polite close like the title bar's.

Rust in this pass is unchecked in the cloud (Windows-only crate); run `cargo check`, `cargo test --lib mobile::` and `tools/parity/mobile/e2e.mjs` on a Windows PC before merging.

## 4c. Wave 2: music, setup, gear and themes (2026-12-09)

The ask: Lens Music works with Lens Mobile, the phone is easy to link with a QR code, and the phone has a full gear, Simple and Advanced, with themes you can change from the phone. Built to the product docs: [DESIGN.md](../../DESIGN.md) §4.3 (Simple and Advanced are one sheet), [VOICE_AND_STYLE.md](../VOICE_AND_STYLE.md), [SETUP_PATTERN.md](../SETUP_PATTERN.md), [CAMPTON_PHILOSOPHY.md](../../CAMPTON_PHILOSOPHY.md).

What the audit found: pairing by QR was sound but lived only in Settings with no setup; the Media tab was Windows now-playing only; a second phone page, Lens Remote (`music/remote.rs`, port 43120, Tester mode, unsealed), did the same job less safely; the gear had three settings and one dark look.

- **Lens Music on the phone.** `music` command (`proto::MusicAsk`: source, sleep, shuffle, repeat, lyrics, played, open) and three pushes (`music`, `lyrics`, `played`). Both levels, since it reaches no further than the media keys did. The phone asks for lyrics and history only when their panel is open.
- **One phone page.** Settings › Music's Lens Remote rows became one row that opens Lens Mobile, and it stops the old Remote if it was on. `music/remote.rs` is still in the tree and unreachable from Settings; remove it with its commands in a later clean-up.
- **Setup.** Feature setup `mobile` (welcome, what phones can do, pair, what's on the phone, done). Opens the first time Lens Mobile is turned on with no phone paired, from Lens setup's queue, and from Setup › Open. Pairing needs the server, so the pair page turns Lens Mobile on (the device-check exception in SETUP_PATTERN); Skip restores on/off and the level and forgets phones paired during setup.
- **Gear.** Simple and Advanced as one sheet with More options. Phone settings live in the phone's storage (`DEFAULTS` in `mobile.js`).
- **Themes.** The phone's own look is CSS variables set from a theme (`applyLook`); light themes work. The PC's look changes through Lens Control (`control::tools::execute` as client "Lens Mobile": built-in theme packs, light/dark, accent), so it gets the same checks, audit line and undo as any other change. Everything level only. The phone can only name a built-in pack id or a hex colour.

Checked in the cloud: page and pretend PC (`buttons.mjs`), bun tests, setup screenshots, `proto.rs` tests standalone. The rest of the Rust is unchecked until a Windows PC runs `cargo check` and `cargo test --lib mobile::`.

Not in this wave: Like from the phone (likes live in the Lens Music window's storage), the artist and album pages, and the phone choosing custom themes made in Lens Studio.

## 5. Not yet (next waves)

1. **Real-PC check.** Capture speed and size at 1080p/1440p/4K, DPI scaling (SetCursorPos uses physical pixels; check per-monitor-aware), pointer drawn in the picture, admin windows refusing input. Measure frame time on CAMPTOP.
2. **Other monitors.** Desk shows the main screen only. Add a screen picker when there's more than one.
3. **Smarter pictures.** Skip unchanged frames (hash), send only changed tiles, or Windows Graphics Capture; lower quality while dragging.
4. **Lens Chat characters on the phone.** Chats live in the Lens Chat window's storage today (`src/chat/store.ts`); once they move to `%APPDATA%\LensUI\chat\` (Lens Chat wave 2), the phone can list them and talk to Lumina and friends, not only Lens.
5. **Agent runs with goals.** Runs started on the PC show as "A Lens Magic task from your PC"; carry the goal into the runtime so the phone can name it. TribeCode agents' own runs (not just their requests) once TribeCode reports them.
6. **Notifications.** A web page on plain HTTP can't push. When HTTPS lands (docs/MOBILE.md), add notifications for waiting requests.

## 6. Risks and answers

- **Seeing the screen is sensitive.** Only Everything-level phones, sealed like every other message, nothing stored on the phone, nothing captured while Desk isn't open and visible.
- **Approving from a phone.** Same queue, same token, same audit line as the PC card, and the PC card updates at the same time (`lens://mcp-changed`).
- **Battery and Wi-Fi.** Pull, not push; stops when the tab or the page is hidden.

## 7. Arcade release gate (2026-12-09)

Campton asked to hide the Lens Arcade for now ("lets remove this / hide this for now", 2026-12-09). It is hidden, not
deleted: the games, the Arcade window and their tests stay in every build.

- **Switch:** `LENS_ARCADE=1` at build or dev-server time. Vite sets `__LENS_ARCADE__` (`src/features.ts`,
  `ARCADE_ON`); Rust reads the same variable (`commands::mobile::arcade_available`).
- **What it closes while off:** Settings › Lens Mobile's Arcade tile and section (and their search words), Lens Apps'
  Games section, its Browse tile and the Overview's Arcade card (Lens Browser's store pane and Lens Home draw the same
  list), the setup's Your Lens line and its Games tile, the Guide's Arcade card, docs section and lesson step, Lens
  Magic's feature map line, `open_arcade_cmd` and a phone's `arcade` command (both do nothing), and the phone's
  Remote › Play tab and tour line (the welcome message carries `arcade: false`). Hands-free's "Only in games" reads
  "Only in Practice", which is what it does without the Arcade.
- **To test it:** `LENS_ARCADE=1 bun run tauri dev`, or set it for both halves of a build (`LENS_ARCADE=1 bun run
  tauri build`).
- **To ship it again:** make `ARCADE_ON` and `arcade_available` default to on, drop the line in CHANGELOG's Removed, and
  check the phone's Play tab on a real phone.

