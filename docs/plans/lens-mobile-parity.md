# Lens Mobile: design and site parity

Asked by Campton, 2026-12-07: make sure Lens Mobile is true to Lens's design and to how the site and README show it, run a Fable assessment on it, and keep the visual parity tight. Android first for testing.

## Assessment (2026-12-07, main at f905751)

How far the phone page (`src-tauri/src/mobile/page`) had drifted from desktop Lens:

| Rule | Desktop | Phone page before | Wave |
|---|---|---|---|
| P11 Lens mark is hero art | `LensMark` draws `docs/brand/lens-logo.svg` | A grey CSS ball on Pair and in Chat | 1 |
| §2.1 Matte, no glare or gradients | Hairline, faint top highlight, 1px lip | Gradient keys and cards, radial "glossy" Play, Next slide, A button, joystick, trackpad | 1 |
| §2.1 No blur | Solid surfaces | `backdrop-filter` on the lock overlay and the Music/Slides switch | 1 |
| §4.2 Buttons are raised keys | `.lens-key`: solid face, edge, lip, 10-12px corner, bold label; pressed sinks | Faces without edges, grey labels, presses that only darken | 1 |
| §4.2 Fields are recessed pills | Dark pill, inner top shadow | Flat outlined boxes (Chat, Desk type box) | 1 |
| §4.2 On stays pressed in / selected is a key | Selected segment is the raised key on a recessed track | Translucent white wash | 1 |
| §4 Fill bars, never a dot slider | `PillFillBar`, 4x20 thumb | Dot thumb on a 4px line (seek, volume, pointer speed) | 1 |
| §2.2 Section labels | 11px, semibold, `#a1a1aa`, 0.04em | 12px, `#71717a` | 1 |
| §5.0 Motion tokens | Spring open, soft close, fixed durations | Raw `.2s`, `.28s`, own curves | 1 |
| Site and README | Site iframes the real page; README still is drawn from it | Followed the page, so drifted with it; README still showed the old look | 1 (still redrawn) |
| Accent | Accent tokens per window (§4.1) | Fixed monochrome | 2 |
| Light mode | Lens follows Windows light/dark | Phone page is dark only | 2 |

The site exhibit (`docs/site/mobile`, built by `tools/site/build.mjs`) and the README still (`docs/media/showcase/mobile.webp`, `tools/media/showcase.mjs`) are drawn from the real page, so fixing the page fixes both. `mobileDesign.test.ts` now keeps the page on the rules above.

## Fable assessment

Read for correctness and robustness: the connection code, the agents view, the Desk frame loop entry points.

- Fixed: a phone back from sleep or a Wi-Fi change could keep a socket that says "open" but reaches nothing, so the page showed "Connected" and taps went nowhere. The PC never answers pings, so the page now starts a fresh connection when it comes back after more than 45 s away.
- Fixed: a malformed plain-text frame threw inside `onmessage` (now ignored like a bad sealed one).
- Fixed: Agents showed three bare headings until the PC answered; the empty lines are now in the page from the start.
- Not fixed (wave 2, needs Rust): the PC should answer `ping` with `pong` so the page can spot a dead socket while it is open, not only after sleep. Same for a short "Connected" check before Desk asks for frames.
- Known (from the testing plan): plain HTTP means no Wake Lock, so the screen can sleep during Desk.

## Waves

1. **Done in this PR:** everything marked 1 above, the reconnect fix, the README still redrawn, `tools/parity/mobile/shoot.mjs` covers Desk, Chat and Agents with a pretend PC that answers Agents.
2. **Next:** accent from the PC (send the accent tokens in `welcome`, apply them on the phone), light mode following the phone, `pong` from the PC, desk-frame stale check. Each needs a Rust change and a real-phone check.
3. **Real phone (Android, Pixel class):** pair, Desk sideways, press feel on keys, fill bars by thumb, lock-screen return reconnects. One sitting on CAMPTOP with Campton's phone (see `lens-mobile-testing.md` L3/L4).

## How to look

`ROBUST_PLAYWRIGHT=$(npm root -g)/playwright/index.mjs node tools/parity/mobile/shoot.mjs <outdir>` draws all 14 screens.
