# Fast PC control: study plan

Status: **waves 1 and 2 built. Using other apps is hidden behind `LENS_PC_CONTROL=1`, runs on GitHub's Windows machine and is not yet tried on a person's PC** (PR 200 into `release/0.7.6`, wave 2 on `release/0.7.7`) · Asked for by Campton, 2026-12-22

## The ask

"make sure lens can control my pc as fast as skydive, find the viral windows github repo version use everything as a reference and make one built into lens, controlled here and through mcp bridges"

Lens could already change its own settings, move windows and act in Lens Browser. It could not see or use the controls inside other apps. This adds that, for Lens Magic and for every AI app connected over MCP, on top of the same permissions, cards and Stop.

## What Skydive is, and the repo picked

Skydive is OpenAI's desktop agent in ChatGPT, released 2026-12-14, and in the Windows app since 2026-12-18. It works from a live stream of the screen.

What OpenAI published ([openai.com/index/meet-skydive](https://openai.com/index/meet-skydive/)) compares it only with its own earlier computer use: answers 17 to 26 times faster depending on the tier, and about 2 minutes per OSWorld 2.1 task where the earlier version took 11. It gives no time per step in milliseconds and no test PC. So Lens can't honestly claim to match or beat it from its own times. A fair comparison is the same OSWorld tasks with a model driving Lens, which nobody has run.

| Repo | Licence | Stars, 2026-12-22 | Used for |
|---|---|---|---|
| `saadkamal/opensky` (**the reference**) | MIT | 7,371 | The most-starred clone found with a full Windows build. Batching, exact commands with no model |
| `walidboulanouar/freefall` | MIT | 39,970 | Most viral overall, but Mac first with a Windows preview. The order of accessibility patterns, never reading passwords |
| `lymvista/DeskDive` | MIT OR Apache-2.0 | 5,324 | The MCP shape: look, act, and get the new view in one reply |

No code is copied. Lens's version is written from scratch in Rust on the pieces Lens has; the ideas are credited here.

## Where the speed comes from

An agent's time goes on round trips: picture, model, one click, picture again. The engine takes out as many as it can.

1. **Read controls, not pixels.** Windows UI Automation gives the names, states and places of an app's controls in one cached read of the whole window as a tree. Searching for the controls one by one takes longer: on the same run, File Explorer 127 ms against 88 and a page in Edge 55 against 27. A picture is only taken when asked for.
2. **Press without the pointer.** A button is invoked, a box is ticked and a field is filled through the app's accessibility patterns. The pointer moves only when an app offers no other way.
3. **Several steps in one call.** Up to 20 steps run in order, and Lens checks each one before it runs.
4. **Act and look in one reply.** The answer to a batch holds what changed, so there is no second call to look.
5. **Numbers that last.** A control keeps its number between looks, so a small change comes back as a few lines.
6. **Wait for the app, not the clock.** After a press, Lens reads again until something changed and held still, or until 220 ms went by with nothing happening. Where typing goes doesn't count as a change, because a press moves that at once while the app may still be working. A form is filled without reading the window again between fields.

**Budget for Lens's own part**: a look under 150 ms in ordinary apps, a pressed button under 30 ms, settle at most 600 ms. Every reply says how long Lens took. The total also depends on the model and network driving it, which Lens doesn't control: Claude over MCP will not feel like a streaming model until wave 3.

**Measured** on GitHub's Windows machines with a debug build, 2026-12-22. "Before" is the build that still searched for controls one by one. The machines differ a little from run to run, so part of each difference is the machine:

| What | Lens's own time | Before |
|---|---|---|
| A look at a small test form | 25 ms | 37 ms |
| A look at Notepad | 16 ms | 28 ms |
| A look at a page in Edge, 150 links | 30 ms | 82 ms |
| A look at File Explorer, 60 files | 95 ms | 195 ms |
| Four steps in the form, with the answer | 104 ms | 151 ms |
| Three steps in it, typing with real keys | 116 ms | 157 ms |
| A press the app answers 120 ms later | 310 ms | 275 ms |
| Typing a line in Notepad | 109 ms | 130 ms |
| A five-step form on a page in Edge | 177 ms | 360 ms |

A picture adds about 70 ms for the form and 150 to 230 ms for the bigger windows in a debug build. The step "PC control on real windows" in the Windows build prints all of this on every run, with where the time goes.

What the real apps taught, each now covered by those tests:

- **Browsers take a value first and show it a moment later.** Lens read the field too soon, thought it hadn't worked and typed it again, so "Ada" became "AdaAda". It now waits up to 300 ms for the value, and never types beside one.
- **A press moves the focus at once.** That counted as the change, so a slow button answered too early.
- **Rows repeat themselves.** A list row that only holds a link of the same name, File Explorer's name cells and the arrows of scroll bars are left out, so the model has less to read.

## The tools

- **`lens_pc_look`** `{ window?, find?, picture?, since? }`: a short numbered outline of one window. `window` is an id, an app name, or left out for the app in front. `picture` adds a JPEG. `since` answers "nothing changed" when that is so.
- **`lens_pc_do`** `{ view | window, steps, look? }`: steps are `click`, `type`, `key`, `scroll` and `wait`. A control is given by its number, its name, or a spot in the picture.
- **`lens_pc_show`** `{ view | window, on, say?, wait? }`, since 2026-12-25: puts a ring round one control for the person, says what to do, and answers once they have done it, with what
  changed. It presses nothing ([buddy-shows-you.md](buddy-shows-you.md)).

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
- **One name, one thing.** A name that fits two controls is an error that lists them, never a guess. Windows can tell of an open menu twice, as a window of its own and in the one it opened
  from: its lines count once. So do a tab and the button that fills it.
- **No menu is left open.** When a step of somebody's own sentence fails, the menu that was opened for it closes again. An AI's stays, because it reads on from there.
- **Checked twice.** The card is worked out from the plan. Before each step Lens reads the live control again; if its name changed, or it needs a card the plan didn't show, the batch stops there and says so.
- **The person wins.** Esc or Stop ends a batch between steps. Moving the mouse, holding a modifier or bringing another window forward stops pointer and keyboard steps.
- **App text is someone else's text.** It is scanned and marked untrusted, like a web page.
- **The log** keeps the app and the kinds of steps, never what was typed or read.

Known limits: the risk words cover English and the commonest words in German, French, Spanish, Portuguese and Italian. An app that draws its own controls (many games, some editors) gives no names, so only the picture works there. Apps running as administrator can't be driven, because Lens doesn't run as administrator.

## Release gate

Built and in the code, but nobody sees it until it is ready, the way Pets works. In a normal build the two tools are not listed and are refused, the permission is not shown, the terminal help leaves the commands out, and no prompt or Guide page mentions them. Build with `LENS_PC_CONTROL=1` to turn it on (`pc::available` in `src-tauri/src/pc/mod.rs`, `PC_CONTROL_ON` in `src/features.ts`).

The switch comes off when all of these are true (docs/plans/release-0.7.6.md, lane 2):

1. **Pause agents** holds a running batch, not only the next call. Done: `LensDesktop::pc` (`control/lens.rs`) asks `presence::may_act` before every step, and a look asks it too. A paused batch ends there and says how far it got. It doesn't carry on by itself on Resume, because the window may have changed.
2. **Undo** is honest about these steps. Done: text Lens set in a field and a box Lens ticked can go back, only while they still hold what Lens put there. Clicks, keys, scrolls and sends can't, and Lens says so. A batch is one entry in the undo list, which holds only an id (`pc::undo`); a batch with nothing that can go back offers no Undo. The old text of a field stays in memory for an hour at most and never reaches the list or the log.
3. It passed the real PC list under Testing.

On that day, add the two tools to `docs/CLAUDE_CONTROL.md` and `docs/MCP.md`, the commands to `docs/AGENT_CLI.md`, and an entry to `CHANGELOG.md`.

## Waves

1. **This branch**: the engine, both tools over MCP and in Lens Magic, `lens computer look`, `press`, `type`, `keys` and `steps` in the terminal, docs and tests.
2. **Instant commands**: a sentence typed or spoken in Lens runs with no model at all, also with Lens Magic off. Built for Lens search (the Dock, the launcher and the Top Bar), Lens Command, Lens Voice, routines and Lens Buddy. See [Instant commands](#instant-commands).
3. **Live**: a streaming voice and screen model of the person's choice driving the same engine.

## Instant commands

Lens Core reads the sentence itself and runs only what it read, so a window or a model can't pass steps off as the person's. `ai_intent` says what a sentence means, `ai_run_intent` reads it again and runs it. It takes about a millisecond, so search reads at every key.

| What | Code | Examples |
|---|---|---|
| In another app's window (behind `LENS_PC_CONTROL`) | `pc/instant.rs` | "click Save", "type hello in Notepad", "scroll down", "turn on Word Wrap", "tick Remember me", "fill in Name with Ada", "clear Name", "click the second Open", "press down 3 times", "read this window to me" |
| A routine by its name | `ai/magic.rs` (`asked_for`) | "run focus", "do the weekly report again", "start my wind down routine" |
| Lens's own settings, about 50 of them | `ai/said.rs` | "hide the Dock", "bigger text", "make the dock wooden", "turn off animations" |
| Everyday things | `ai/everyday.rs` | "pause the music", "mute Spotify", "switch the sound to my headphones", "turn on Bluetooth", "wake me at 7 on Friday", "search YouTube for cat videos", "new desktop", "hide the taskbar", "restart the PC" |
| Several in one sentence, up to six | `ai/several.rs` | "mute Spotify, hide the Dock and open Notepad" |

- **Read strictly.** Whole sentences only. A question ("what is focus mode", "should I restart") is never a command, and neither is a name nothing on this PC has: that is a guess, which waits at the bottom of the search results and which Lens Magic asks its AI about first. Every part of a longer sentence has to be something Lens can do, or it stays one sentence.
- **Names as people use them.** "VS Code", "Microsoft Word", "cmd", "ppt" and "GTA" find the app; so do the first letters of a name and the start of one.
- **What asks.** The person's own low-risk steps run without a card. Sleep, restart, shut down, sign out, hiding the taskbar, closing an app and everything on the risk list still show one. By voice, a spoken yes is not enough for a step in another app.
- **Only the person.** The tools in `everyday.rs`, `said.rs` and `several.rs` are not given to an AI or an MCP client, and refuse one that names them (`Origin::Person`).
- **By watching** (behind `LENS_PC_CONTROL`). "Watch me", and what the person does once becomes a routine of such sentences ([buddy-watches-you.md](buddy-watches-you.md)). Only their own sentence starts it: it is no tool, and no routine, AI or other app can ask for it.
- **Undo.** A changed setting, a pinned app and the taskbar go back with Undo. Music, sound devices, Wi-Fi and the PC's power have none, so what Lens says afterwards names the sentence that turns it round where there is one.
- **In order.** After "open Notepad" in a longer sentence, Lens waits until Notepad is in front before it types, so nothing lands in the wrong app.
- **Each has a switch** in Settings › Hands-free › Voice › Commands. Off there, Lens Voice doesn't do it.
- **Shipping.** `said.rs`, `everyday.rs` and `several.rs` are in every build, not behind the flag. Before 0.7.7 is released they need a run on a real PC: each row of the table in each place, a Bluetooth headset, two sound devices, an alarm that rings the next morning, and the three that end the session.

## Testing

- `cargo test --lib pc::` (any OS): reading arguments, numbering, changes, matching names, risk words, keys, card text.
- Clippy for Windows from Linux (`--target x86_64-pc-windows-gnu`), then the Windows run in CI with the `ready` label.
- `cargo test --lib pc::tests::live -- --ignored --nocapture --test-threads 1` (Windows, a desktop with nobody using it): a test form, Notepad, File Explorer and Edge, with times and where a look's time goes.
- On a PC, before it ships: Notepad, File Explorer, Edge, Settings and one Electron app; times from the replies; Esc, Stop and a moved mouse during a batch.
