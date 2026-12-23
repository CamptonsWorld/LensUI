# Conduct Lens: pause, undo, saved runs and routines that start themselves

Status: waves 1 and 2 built for 0.7.6, not yet tried on a real PC. Waves 3 to 5 not started   ·   Owner thread: "Assess Rattle for running Lens" (Lens Desktop project)

## The ask

2026-12-22, Campton: "google and understand Rattle if its useful to write this in and more useful ways
to conduct lens". Rattle is not a fit (§8). Of the four ways to conduct Lens offered instead, Campton
chose "Plan all four", then said "do everything you suggest" when asked to build Pause and Undo first.

| | What you get |
|---|---|
| **Pause agents** | One switch that holds everything agents do through Lens until you resume |
| **Undo a run** | Take back what Lens Magic just changed, one step or all of it |
| **Save this run** | Turn something Lens just did into a routine you can run again |
| **Routines that start themselves** | At a time, when an app opens, when a display is plugged in |

## 1. Where Lens stands today

Read from the code on `main` at 7741ba5e. Nothing here was run on a PC.

**Stopping**
- Stop (the orb, the banner, `Esc`, `Ctrl+Alt+Pause`) refuses that agent's next steps for 10 seconds
  (`STOP_HOLD_MS`, `presence/queue.rs`). After that it can carry on.
- Stop only reaches agents that took a step in the last 5 seconds (`RUN_IDLE_MS`, `active_kinds`). One
  that is thinking for longer is missed, so its next step still goes through.
- Stop on the phone's Agents tab cancels Lens's own requests only (`mobile/mod.rs`, `Cmd::Stop`). It
  doesn't stop an outside app such as Claude Code.
- Settings calls the hotkey "Pause Lens", but it does a Stop. Lens Browser has a real Pause, for its own chat only.

**Undo**
- Lens Control already records undo for `lens_*` changes, keeps 50, and survives a restart (`control/engine.rs`).
- Lens Magic mostly uses the older tools (`snap_window`, `set_volume`, `set_theme_pack`), which leave no
  record. For the `lens_*` ones, `run_internal` returns only the text and drops the undo id.
- The Agent Space can draw Undo and Undo all, but nothing passes it `onUndo`, so the buttons never show.
- Voice has its own undo for 12 tools (`voice/undo.rs`): a snapshot before, the opposite step after.
- Undo writes the old value back without checking whether you changed it again since.

**Routines**
- A routine is a name and up to 12 plain-language steps in `magic.json`, checked by the offline engine
  and run through the same approvals as anything else (`ai/magic.rs`, `run_routine`).
- They start by hand only: from the orb, Lens Command or Settings.
- A step that needs your OK waits 2 minutes, then counts as declined.
- Steps are text. What a run did is a tool plus its details, which can't always be said as a phrase.

## 2. Rules for all four

1. **You outrank every agent.** Only you can resume, save a routine or give it a trigger. No agent tool does these.
2. **Nothing gets easier to approve.** A saved or self-started step asks whenever it would have asked before.
3. **Say what really happened.** "3 of 4 undone. Spotify is still open" beats "Undone".
4. **No AI needed.** All four work with AI answers off, and none adds a network call.
5. **Off means off.** Triggers don't run in Safe Mode, while paused, or when AI actions are off.

## 3. Pause agents

**What it holds:** steps a model planned, outside apps (Claude Desktop, Claude Code, any connected
app), Lens Browser tasks and self-started routines.

**What still works:** everything you do yourself, including typed and spoken commands and a routine you start by hand.

**What it can't do:** pause what an app does outside Lens. Claude Code can still edit files and run its own
commands. The switch says "Agents can't use Lens until you resume", never "Everything is paused".

**How it behaves**
- A step already under way finishes. Nothing after it starts.
- Lens's own run waits where it is and carries on when you resume. The 2-minute approval clock stops.
- An outside app gets an answer straight away, for reads as well as changes: "Paused in Lens by the person.
  Don't retry until they say so." Holding its call open would hit the 90-second limit in the connector.
- Cards that wait for your OK stay, with Resume where Allow was. Their 10-minute clock stops too.
- Pause survives a restart and a crash.
- **Resume needs a press** on the PC, or on a phone paired at the Everything level. Voice can pause but
  not resume, so sound from a video can't let agents go again.

**Where it lives**
- `Ctrl+Alt+Pause` pauses, and pressed again resumes. `Esc` stays Stop. This changes what the hotkey does
  today, so What's new says so.
- The Lens menu (right-click the orb), the "is controlling Lens" banner beside Stop, and the phone's Agents tab.
- While paused, the Top Bar orb goes still with a small pause mark, and its flyout opens with Resume at the top.

**How it's built**
- One `AgentPause` state in `presence/`, checked where Stop is checked now (`before_control`, `before_tool`),
  and again after the 150 ms lead, so a pause in that gap counts.
- The check needs to know who planned a step. Today a typed command and a model's step can both arrive as
  "internal", so the origin travels with the call (`StepSafety::person()` already marks it in `ai/mod.rs`).
- Lens's own loops wait between steps and between model turns (`run_request`, `AgentPanel.tsx`).
- Paused is saved as its own small file. If the file is there but unreadable, Lens stays paused.
- In the same wave, fix Stop: it reaches agents that are thinking, and the phone's Stop reaches outside apps.

## 4. Undo a run

**What you get:** Undo beside each step that can be taken back, and Undo all when there are two or more.
Undo all goes newest first.

| Undone | Not undone, and the step says so |
|---|---|
| Look: colour mode, accent, theme, Dock style, wallpaper | Opening or closing an app |
| Sound, brightness, night light, Do not disturb, focus mode, calm mode | Notes and timers |
| Windows: snap, move, tile, minimise, maximise, pin | Locking the PC |
| Switching workspace | Anything done on a web page |

**Rules**
- **Your later change wins.** If you moved the volume after the run did, Undo leaves it and says so. This
  check goes into the engine, so it protects every Undo in Lens.
- A window is put back only if it is still the same window: same handle, process and process start time.
- Tiling is one undo for all the windows it moved.
- Undo shows only when a step has a real record. The hard-coded list in `harness.ts` goes.
- Undo works while paused, because it is yours.

**How it's built**
- Changed while building: instead of an opposite step per tool, `control/undo.rs` looks at the desktop
  before and after a step and records only what really changed. Voice and Lens Magic share it, and
  `voice/undo.rs` is gone.
- `ToolHost::run` returns the undo id with the text, `finish_step` adds it to `ToolResultEvent`, and the
  Agent Space calls `control_undo`. This finishes Wave 5 of [agent-space.md](agent-space.md).
- Fast PC control plugs in through `Foreign` and `undo_foreign` (`control/tools.rs`): its own undo, kept in its
  own place, listed and called from here.
- `lens_undo` from an outside app means that app's own last change, and stays limited by that app's permissions.

## 5. Save this run

**What you get:** after a run, **Save as routine**. A sheet opens with a name and the steps that worked.
Untick what you don't want, then Save. **Try it** runs the routine from the same sheet.

**Rules**
- Only steps that worked are offered. Undone steps are left out.
- Steps that only make sense once are left out, with the reason: a particular window, a web page, a
  search. "Snap the focused window left" can be saved. "Snap window 4128" can't.
- Lens shows every detail a step will save, such as an app name or a note's text, before you press Save.
- Running it again doesn't ask an AI. It does the same steps, so it is quick and works offline.
- What a web page or file said is never saved as an instruction.

**How it's built**
- A step becomes either text, as today, or a tool with its details. Tool steps are validated on save and
  on every run, because a hand-edited file could hold anything.
- Routines with tool steps, and every trigger, live under their own top-level keys in `magic.json`. If you go
  back to an older Lens, `keep.rs` keeps top-level keys it doesn't know, but it would drop new fields inside
  the `routines` list.
- As built: `saved_runs` in `magic.json`, each step a tool and its details (`ai/saved_run.rs`). The sheet is
  under a finished ask in the Lens Magic flyout (`agent/SaveRun.tsx`). Lens Command's own cards don't have it yet.
- The list of tools a routine can keep is closed. A new tool is refused until someone adds it.
- An outside app's run can be saved only if you start the save. It is a later addition, not part of Wave 3.

**For docs/LENS_MAGIC.md when it ships** (that page feeds the in-app Guide, so it waits here, and so does
its changelog line):

- **Saved routines.** When Lens finishes something for you, press **Save as routine** under it.
  You see each step and everything it keeps, such as the full text of a note. Untick what you
  don't want, then Save. **Try it** runs it on the spot. Lens repeats the same steps without asking
  an AI. Steps that only made sense once are left out, and the list says why: a particular window,
  a web page, a search. Steps you took back with Undo aren't offered. In Settings › Lens Magic you can
  rename a saved routine, take a step out or delete it.

## 6. Routines that start themselves

**What you get:** each routine has a **Starts** row: By hand (the default), At a time, When an app opens,
When a display is plugged in.

| Trigger | Choices | How Lens knows |
|---|---|---|
| At a time | Time and weekdays | A clock in Lens Core, checked again after sleep and time changes |
| When an app opens | One app | The first window of that app, from `window_store.rs`. No new hooks |
| When a display is plugged in or removed | Any, or this one | `display_version()`, after 3 seconds without changes |

**Rules**
- **You see it.** A small note says which routine ran and why, with Undo and "Don't start by itself".
- **Steps that need your OK don't pop up over your work.** The routine does the rest, and the waiting step
  sits in the orb and on the phone for 10 minutes.
- **It waits its turn.** In a full-screen app, a game or a call, it holds for up to 15 minutes, then skips
  and says so in the list.
- **No loops.** A routine never starts another one. An app opened by a routine doesn't count as an app
  opening. Each trigger rests for 60 seconds after it fires, and 5 starts in 10 minutes switches it off
  with a note.
- **A missed time is skipped** if the PC was asleep or Lens was closed. Run it late is a choice under More options.
- One routine runs at a time.
- Only while Lens is running. Lens adds nothing to Windows Task Scheduler, so Remove all Lens changes has nothing new to undo.

**Later, once these are solid:** joining a Wi-Fi network, unlocking the PC, plugging in power, and a
routine that starts at a moment in your calendar.

## 7. Waves

Save comes before self-starting, which swaps the order in the first list. Saving settles what a routine
step is, and a routine that runs unasked should come last, once Pause and Undo are there to catch it.

- [x] **Wave 1: Pause agents.** Built, tests pass; the try on Campton's PC is open. State, both gates, Lens's own loops, hotkey, menu, banner, orb, phone.
  Stop's two gaps. Docs: PRESENCE, MCP, MOBILE, LENS_FOR_AGENTS.
- [x] **Wave 2: Undo a run.** Built, tests pass; the try on Campton's PC is open. Undo ids through to the Agent Space,
  "your later change wins". Docs: CLAUDE_CONTROL, VOICE, agent-space.
- [x] **Wave 3: Save this run.** Built, tests pass; the try on Campton's PC is open. Tool steps, the sheet, Try it,
  and the list in Settings. Docs: LENS_MAGIC, AI.
- [ ] **Wave 4: Routines that start themselves.** The three triggers, the guards, the note, the Starts row.
- [ ] **Wave 5: Start a routine from your phone or Claude.** Phone: a list on the Chat tab. Connected
  apps: `lens_routine_list` and `lens_routine_run`, where each step passes that app's own permissions.
  They can't make, change or schedule one.

Waves 1 and 2 are one PR into `release/0.7.6`, on without a flag: they only add ways to stop and take back,
and Campton's test build is where they get tried. 0.7.6 doesn't ship until they pass there. Each later wave is
one PR with before and after screenshots, behind a build flag until it is tested on Campton's PC (CLAUDE.md rule 5). Wave 3's flag is `LENS_SAVE_RUN`: on in
Lens Live, where Campton tries it, and off in every build until that try passes. 0.7.6 goes into `main` when Campton says yes.

### Done means

| Wave | Tests in CI | On Campton's PC |
|---|---|---|
| 1 | Every path into Lens is refused while paused; typed commands still run; pause survives a restart; an unreadable file stays paused | Pause Claude Code mid-task, restart Lens, still paused, then resume |
| 2 | Each undoable tool goes there and back; a later change by you is kept; a reused window handle is left alone | A 4-step run, Undo all, desktop as before |
| 3 | Save and run gives the same calls; a bad tool step is refused; an older file still loads; going back to an older Lens loses nothing | Save a real run, restart, run it |
| 4 | Fake clock: sleep, daylight saving, changed time. Loops, rest time and pause | Dock and undock a display 5 times; open the chosen app 10 times |
| 5 | A blocked permission blocks that step; no tool can edit a routine | Start one from the phone and one from Claude |

The pause and trigger rules are small, pure functions, so they get `proptest` cases like the ones in
`tests/robustness`. Kani could later prove the same rules for every input (§8).

## 8. Research

- **Rattle** ([anthropics/rattle](https://github.com/anthropics/rattle), read 2026-12-22): a Rust-like
  language whose programs carry checked proofs. It supports x86-64 Linux only, is an unmaintained research
  preview, and says not to use it in production. Its proofs don't rule out running out of memory. Not for
  Lens. Look again if the [Open Rattle fork](https://github.com/openrattleorg/rattle) ships Windows support.
- **Kani** ([model-checking/kani](https://github.com/model-checking/kani)): checks ordinary Rust against
  every input within set limits. It installs on Linux and macOS, so it would run in CI on pure code only.
  Good first targets: the restart limit in `guardian/relaunch.rs`, then the pause rule. Not part of these waves.
- **In Lens already:** Lens Browser's Pause, voice's undo and the Agent Space's Undo buttons are the
  patterns to extend. No other product was studied for this plan. Before Wave 4, compare the trigger
  screens in Apple Shortcuts and PowerToys.

## 9. Questions for Campton

The plan uses the recommended answer until Campton says otherwise.

1. **Should `Ctrl+Alt+Pause` pause instead of stop?** Recommended: yes. `Esc` still stops.
2. **Should Pause survive a restart?** Recommended: yes, with the orb showing it, so a restart never lets
   an agent loose.
3. **Which triggers come first?** Recommended: the three in §6.

## Decisions

- 2026-12-22: Campton chose to plan all four, in waves, for review before any code.
