# Fast PC control: study plan

Status: **wave 1 built, hidden behind `LENS_PC_CONTROL=1`, not yet run on a real PC** (branch `claude/project-thread-94b1tz`) · Asked for by Campton, 2026-12-22

## The ask

"make sure lens can control my pc as fast as skydive, find the viral windows github repo version use everything as a reference and make one built into lens, controlled here and through mcp bridges"

Lens could already change its own settings, move windows and act in Lens Browser. It could not see or use the controls inside other apps. This adds that, for Lens Magic and for every AI app connected over MCP, on top of the same permissions, cards and Stop.

## What Skydive is, and the repo picked

Skydive is OpenAI's desktop agent in ChatGPT, released 2026-12-14. It works from a live stream of the screen. Press coverage (interestingengineering.com) puts it at about 2 minutes on OSWorld 2.1 tasks where the earlier version took about 11.

| Repo | Licence | Stars, 2026-12-22 | Used for |
|---|---|---|---|
| `saadkamal/opensky` (**the reference**) | MIT | 7,371 | The most-starred clone found with a full Windows build. Batching, exact commands with no model |
| `walidboulanouar/freefall` | MIT | 39,970 | Most viral overall, but Mac first with a Windows preview. The order of accessibility patterns, never reading passwords |
| `lymvista/DeskDive` | MIT OR Apache-2.0 | 5,324 | The MCP shape: look, act, and get the new view in one reply |

No code is copied. Lens's version is written from scratch in Rust on the pieces Lens has; the ideas are credited here.

## Where the speed comes from

An agent's time goes on round trips: picture, model, one click, picture again. The engine takes out as many as it can.

1. **Read controls, not pixels.** Windows UI Automation gives the names, states and places of an app's controls in one cached read. A picture is only taken when asked for.
2. **Press without the pointer.** A button is invoked, a box is ticked and a field is filled through the app's accessibility patterns. The pointer moves only when an app offers no other way.
3. **Several steps in one call.** Up to 20 steps run in order, and Lens checks each one before it runs.
4. **Act and look in one reply.** The answer to a batch holds what changed, so there is no second call to look.
5. **Numbers that last.** A control keeps its number between looks, so a small change comes back as a few lines.
6. **Wait for the app, not the clock.** Lens reads again until the view settles, instead of sleeping a fixed time.

**Budget for Lens's own part** (targets, not yet measured on a PC): a look under 150 ms in ordinary apps, a pressed button under 30 ms, settle at most 600 ms. Every reply says how long Lens took. The total also depends on the model and network driving it, which Lens doesn't control: Claude over MCP will not feel like a streaming model until wave 3.

## The two tools

- **`lens_pc_look`** `{ window?, find?, picture?, since? }`: a short numbered outline of one window. `window` is an id, an app name, or left out for the app in front. `picture` adds a JPEG. `since` answers "nothing changed" when that is so.
- **`lens_pc_do`** `{ view | window, steps, look? }`: steps are `click`, `type`, `key`, `scroll` and `wait`. A control is given by its number, its name, or a spot in the picture.

```json
{ "view": "v12", "steps": [
  { "do": "type", "on": 4, "text": "Trip notes", "replace": true },
  { "do": "click", "on": "Save" },
  { "do": "wait", "for": "Saved" } ] }
```

## Safety

Everything in AGENTS.md holds, and these are built into the engine:

- **One new permission**, "See and use your apps". It asks first by default. "Approve similar actions" trusts one app (`notepad.exe`) for this run, a day or always.
- **Always a card**: anything that reads as send, post, submit, delete, install, download or allow; Enter outside a text editor or a search box; the Delete key; buttons with no name; everything in terminals, remote desktops and Windows' own system tools.
- **Never**: paying, signing in, password fields, card numbers, password managers, security prompts, games with anti-cheat, full-screen apps, private browser windows, banking pages, the Windows key, and Lens or another AI app's own window (an agent must not be able to press its own Approve).
- **Checked twice.** The card is worked out from the plan. Before each step Lens reads the live control again; if its name changed, or it needs a card the plan didn't show, the batch stops there and says so.
- **The person wins.** Esc or Stop ends a batch between steps. Moving the mouse, holding a modifier or bringing another window forward stops pointer and keyboard steps.
- **App text is someone else's text.** It is scanned and marked untrusted, like a web page.
- **The log** keeps the app and the kinds of steps, never what was typed or read.

Known limits: the risk words cover English and the commonest words in German, French, Spanish, Portuguese and Italian. An app that draws its own controls (many games, some editors) gives no names, so only the picture works there. Apps running as administrator can't be driven, because Lens doesn't run as administrator.

## Release gate

Built and in the code, but nobody sees it until it is ready, the way Pets works. In a normal build the two tools are not listed and are refused, the permission is not shown, the terminal help leaves the commands out, and no prompt or Guide page mentions them. Build with `LENS_PC_CONTROL=1` to turn it on (`pc::available` in `src-tauri/src/pc/mod.rs`, `PC_CONTROL_ON` in `src/features.ts`).

The switch comes off when all of these are true (docs/plans/release-0.7.6.md, lane 2):

1. **Pause agents** holds a running batch, not only the next call. The place for it is the engine's `stopped` check in `control/lens.rs` (`LensDesktop::pc`), which already runs before every step.
2. **Undo** is honest about these steps. Lens can't take back what another app did, so a batch says "not undone" unless it recorded a real way back (a field's old text is the first candidate).
3. It passed the real PC list under Testing.

On that day, add the two tools to `docs/CLAUDE_CONTROL.md` and `docs/MCP.md`, the commands to `docs/AGENT_CLI.md`, and an entry to `CHANGELOG.md`.

## Waves

1. **This branch**: the engine, both tools over MCP and in Lens Magic, `lens computer look`, `press`, `type`, `keys` and `steps` in the terminal, docs and tests.
2. **Instant commands**: "click Save" typed or spoken in Lens runs with no model at all.
3. **Live**: a streaming voice and screen model of the person's choice driving the same engine.

## Testing

- `cargo test --lib pc::` (any OS): reading arguments, numbering, changes, matching names, risk words, keys, card text.
- Clippy for Windows from Linux (`--target x86_64-pc-windows-gnu`), then the Windows run in CI with the `ready` label.
- On a PC, before it ships: Notepad, File Explorer, Edge, Settings and one Electron app; times from the replies; Esc, Stop and a moved mouse during a batch.
