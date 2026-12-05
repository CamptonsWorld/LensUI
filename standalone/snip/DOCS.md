# Lens Snip: how it works

The bottom doc. [README.md](README.md) says what Lens Snip is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
Shortcut (Ctrl+Alt+X, one key, or Print Screen)
 └─ overlay_win   native Win32 popup per display     frozen screen, selection, toolbar (own thread, no WebView)
     └─ clipboard (CF_DIB + PNG), then:
         ├─ snip        React webview                 the editor, sized to the snip
         ├─ snip-<id>   React webview per pin         always on top, up to 12
         └─ rec / recbar                               recording border and bar, excluded from capture
```

- **The selection is native.** Since 0.6 the overlay is one plain Win32 window per display on its own thread with its own message loop, not a WebView. The old WebView overlay froze Lens's main thread on mixed-DPI multi-monitor PCs (B-151). Lens's main thread is used only after the overlay is gone. All the picking logic is pure and unit tested (`overlay.rs`).
- **Always a way out.** Esc (also polled without focus), right-click, ✕, 3 idle minutes, 15 minutes at most. A panic cancels the snip. If the overlay can't open, Windows' own Snipping Tool opens instead.
- **No overlay over full-screen games.** The display is snipped straight to the clipboard and a note says so.
- **Everything stays on the PC.** Text recognition is Windows OCR with the language packs on this PC. Hiding suggestions run on its words. Ask moves go to Lens Magic only when a model is on, through the AI privacy setting.
- **Files.** `%APPDATA%\LensUI\snip\settings.json`, and the history index and images sealed with DPAPI under `%APPDATA%\LensUI\snip\history`. History keeps what you exported, never an unredacted copy.

The full design, the keys, the end-to-end checks and what still needs real hardware are in [`docs/SNIP.md`](docs/SNIP.md). What the best screenshot tools do and what Lens Snip takes from them is [`docs/SNIP_RESEARCH.md`](docs/SNIP_RESEARCH.md); the editor's design pass and one-key snip are [`docs/plans/lens-snip-default.md`](docs/plans/lens-snip-default.md).

## Map of the code

### Editor (`src/snip/`)

| File | Job |
|---|---|
| `SnipSurface.tsx`, `Overlay.tsx` | Entry for every Snip window, and the editor window that hosts the studio |
| `Studio.tsx`, `studioShapes.tsx`, `snip.css` | The pre-save studio: tools, colours, the actions bar, and the shape helpers split out of it |
| `annotations.ts`, `render.ts` | The markup model with undo/redo, and burning it into pixels (hidden areas are gone for good) |
| `actions.ts`, `keys.ts`, `Tip.tsx` | The actions bar's number keys, who gets a key press, the custom tooltip |
| `StudioPopover.tsx` | The card that says what goes where before an action leaves the studio |
| `liveText.ts`, `LiveTextLayer.tsx` | Live text: select, copy, highlight or hide the words OCR found, and the one-press chips |
| `studioMagic.ts` | The Magic snip moves that fit what's in the picture |
| `Pin.tsx` | A pinned snip |
| `Record.tsx`, `recordModel.ts` | The recording frame and bar, and trim bounds |
| `HistoryView.tsx`, `historyModel.ts` | The local snip library, and deleting with a few seconds to Undo |
| `Select.tsx`, `geom.ts` | The older WebView selection, kept for the parity screenshots, and its region maths |
| `api.ts` | Calls into the Rust side |

### Rust (`src-tauri/src/snip/`)

| File | Job |
|---|---|
| `mod.rs` | The module and its map |
| `overlay.rs`, `overlay_win.rs` | The selection overlay: pure logic (modes, toolbar, drag, lasso), and the Win32 windows that draw it |
| `geom.rs` | Region maths in physical virtual-desktop pixels, mixed-DPI safe |
| `win.rs` | Monitors, screen and window capture, UI Automation rects, clipboard, wheel scrolling, local time |
| `ocr.rs`, `redact.rs` | Windows OCR, and the hiding suggestions found in its words |
| `stitch.rs` | Scrolling capture: stitches frames, keeping sticky headers and footers once |
| `record.rs` | ffmpeg `gdigrab` arguments for region recording |
| `image.rs`, `template.rs` | PNG encode, crop and thumbnails; file names that never overwrite |
| `config.rs`, `service.rs` | Settings with safe defaults; the frozen frame, recent snips, and the sealed history |
| `history.rs` | The library: OCR text, tags, retention by age, count and size |
| `printscreen.rs`, `onekey.rs` | Print Screen takeover with an exact restore, and one-key snipping |
| `recent.rs`, `share.rs` | Recent Send to targets, and the Windows share sheet |

## Seams: where Lens Snip meets the rest of Lens

Lens Snip imports a few things that belong to all of Lens. They are copied into this repo exactly, so nothing dangles, but they are Lens's to change:

| Seam | From | Why Lens Snip needs it |
|---|---|---|
| Lens state | `src/hooks/`, `src/types/` | The live Lens state and the generated command types |
| Themes, motion | `src/themes/`, `src/ui/` | The state hook paints the person's theme and look on every Snip window |
| Lens Magic | `src/ai/`, `src/agentsafe/` | The AI the person picked for Ask and Translate, and the safety banners on its answers |
| Magic snip helpers | `src/browser/magicSnip.ts` | Language names and table-to-CSV, shared with Lens Browser's Magic snip |
| Crash safety | `src/failsafe/`, `src-tauri/src/failsafe/` | Plain failure lines in the UI, and guards around every Windows callback |
| Rust core | `src-tauri/src/{clip,keep,win_summon,win_tiler,...}` | Sealed storage and settings files; the default shortcut's clash checks in tests |

Some pieces stay in Lens and aren't carried: the commands, hotkeys, pins and recording control in `src-tauri/src/commands/snip.rs`, and the Settings card (`src/components/SnipCard.tsx`, shown in `src/settings/pages/AiCommandPage.tsx`).

`MIRROR.json` lists every carried file and the Rust modules the code reaches. The Rust side is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that opens only Lens Snip is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

Lens Snip's tests live in Lens: Rust unit tests in each `snip/*.rs` (property tests for `geom.rs`, table tests for `redact.rs`, synthetic pages for `stitch.rs`), a test that opens the real overlay over two made-up displays at 100 % and 150 % and fails if it stops answering, `src/__tests__/snip.test.ts` and `snipStudioMagic.test.ts`, the screenshot gallery in `tools/parity/snip/`, and `tests/e2e/snip.mjs`, which drives every mode with the real cursor, keyboard and clipboard on a Windows desktop in CI with a freeze detector running. They run on every Lens change before this repo is rebuilt.

The CI desktop isn't a real PC. Mixed-DPI multi-monitor setups, HDR displays, OCR accuracy on small text, clipboard paste into other apps, recording at 60 fps and scrolling capture in real apps are still listed under "Needs real hardware" in `docs/SNIP.md`.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` before changing a screen. `LENS_FOR_AGENTS.md` describes everything Lens does.

Keep the rules `docs/SNIP.md` sets: nothing is uploaded or sent on its own, no capture you didn't start, no overlay over full-screen games, and hidden words stay hidden in every copy. Agents may start a snip; `snip_open_in` and `snip_share` hand content to other apps and are never exposed to agents.
