# Lens voice control

"Lens, minimise this." Voice is **off by default** and local only: speech is recognised on the PC by whisper.cpp, audio is never written to disk or sent anywhere, and Lens has no cloud speech option. Research and the architecture choice are in [VOICE_RESEARCH.md](VOICE_RESEARCH.md).

## Setting up

Settings › Hands-free › Voice shows **Set up voice** until a speech engine is set (turning the switch on opens it too), and **Run setup again** after. It opens the full-screen voice setup (`src/setup/feature/VoiceFlow.tsx`, docs/SETUP.md "Feature setups"): Voice, Speech engine, Microphone, How to start, Try it, What to say, Done. It:

1. Looks for whisper.cpp and a ggml model in Lens's own tools folder (`%APPDATA%\LensUI\tools\whisper`) and `whisper-server.exe` on PATH (`voice_setup_find`, `voice/whisper.rs::find_installed`).
2. If anything is missing, shows what it will download (whisper.cpp 1.7.6 and the base model, about 150 MB, each checked against a pinned SHA-256 in `media/setup.rs`) and downloads only after you press **Download and set up**.
3. Saves the found paths (`voice_setup_use_found`), runs the microphone level test (and lets you pick the microphone), and asks how you start a command (hold key, or also the wake phrase).
4. **Try it** turns voice on with those choices and asks for three commands (“open Notepad”, “close Notepad”, “show all windows”); each ticks when Lens hears and does it, and **Run it** runs it typed. **What to say** lists examples from the command catalogue.
5. **Finish** keeps voice on with the choices. **Skip setup** puts back what was there before.

Skip setup leaves the manual path fields in Settings › Hands-free › Voice for people who want to choose files themselves.

## How it works

| Piece | Where | Tested |
|---|---|---|
| State machine: push-to-talk hold/toggle, wake phrase, debounce, barge-in, confirm timeout, mute/pause, typed commands | `src-tauri/src/voice/state.rs` | 10 tests |
| Grammar: wake phrase, filler/hallucination cleanup, aliases, voice-only commands, spoken numbers, fuzzy app names, ask fallback, did-you-mean | `voice/grammar.rs`, `numbers.rs`, `fuzzy.rs`, `catalog.rs` | 158-phrase table; 13 tests across the four files |
| Safety: never types into password fields, elevated or credential windows, or Lens itself; always-listening auto-pause | `voice/safety.rs` | 3 tests |
| Undo: the same records Lens Magic uses, so "undo" takes back what the last command changed and leaves anything you changed since | `control/undo.rs` | 10 tests |
| Move window to next/previous monitor | `voice/geometry.rs` | 3 tests |
| Audio: level meter, energy VAD with calibration, WAV encoding, pre-roll ring | `voice/audio.rs` | 5 tests |
| Mic capture (WASAPI shared, Windows converts to 16 kHz mono) | `voice/capture.rs` | CI compile |
| whisper-server process, multipart request, response parsing | `voice/whisper.rs` | 3 tests |
| Windows glue: window actions, monitor move, lock, UIA focus/IsPassword (150 ms worker), token elevation, SendInput Unicode typing, Ctrl+V, mic-in-use (CapabilityAccessManager), mics/TTS via PowerShell | `voice/winops.rs` | 1 test plus CI compile |
| Runtime: hotkeys, capture lifecycle, watchdog, live words, executing commands, undo stack | `voice/mod.rs` | (pure parts above) |
| When to try the microphone again after it failed, and when to say so | `voice/mic_retry.rs` | 3 tests |
| Settings (`%APPDATA%\LensUI\voice.json`) | `voice/config.rs` | 3 tests |
| Commands | `commands/voice.rs` | generated types |
| Commands another part of Lens carries out: the Shelf, a summary, the list of what to say, a question with the view turned off | `voice/elsewhere.rs` | 3 tests; one fails when an event in `mod.rs` is one no page listens to |
| The two windows: the voice panel and the conversation | `app/notices.rs`, `app/conversation.rs` | their places, sizes and when they stay away |
| The voice panel, earcons, conversation view, mic button | `src/voice/*` | `src/__tests__/voice.test.ts`; `tools/robust/voice-panel.mjs` and `voice-talk.mjs` play whole commands and talks in a browser |
| Settings card | `src/components/VoiceCard.tsx` | parity gallery |

### Shared grammar and gating with AI
New intents in `ai/intent.rs` are used by voice, the palette's "Do it" and `ai_run_intent` alike: `window_action`, `move_window`, `open_overview`, `set_accent`, `set_dock_style`, `next_wallpaper`, `set_wallpaper_scene`, `set_calm_mode`, `lock_screen`. They are registered in `ai/tools.rs` with these risks:

- **low:** `window_action`, `move_window`, `open_overview`, `set_dock_style`, `next_wallpaper`, `set_wallpaper_scene`, `set_calm_mode`
- **confirm:** `lock_screen`

The sentences only a person can say (`ai/said.rs` for Lens's settings, `ai/everyday.rs` for music, sound, alarms, websites and the rest, `ai/reminders.rs` for the days and times of a reminder, `ai/several.rs` for several at once) are read here too, with their own risks; [AI.md](AI.md) lists them. Where this Lens can use other apps (`LENS_PC_CONTROL`), "click Save" and "read this window to me" work by voice as well, after the wake word or with the key held, and never while Lens waits for a yes or a no. A step in another app that needs an OK shows the approval card, and a spoken yes doesn't answer it.

`close_app` and `create_note` stay **confirm**. Dictation and paste are **voice-only**. They are not AI tools, because the registry still blocks `type_text` and `press_keys` for AI, and every use goes through `safety::dictation_allowed`.

## The Dock is the voice UI

When voice is active, the **Dock itself becomes the voice capture module**. The voice panel (below) shows all of it only while no Dock does (auto-hidden Dock, Dock off). The Dock reports itself with `voice_set_dock_ui(true)`, and the state event's `dock_ui` tells the panel to step aside.

- **Morph** (`src/dock/voice/VoiceDock.tsx`, `dockMorph.ts`):
  - **Triggers:** pressing the hold key, tapping the Dock mic, or hearing "Lens…" in the partials (wake mode).
  - **Width:** the pill keeps its exact width (the same rule as search). App icons compress to a strip at the end (fewer and smaller when narrow).
  - **Freed space:** an accent waveform plus a **live transcript**. Bright words are confirmed (seen in two partials in a row); monospace words are still changing. The newest words stay visible.
  - **Recognised:** a chip ("Minimise · Google Chrome") with a 1.5 s **Undo** key chip (a countdown underline), then the Dock morphs back.
  - **Confirm-risk:** an approval card above the Dock (below for a top Dock, beside for side Docks). Yes/No can be clicked or spoken. It goes with the answer, or when nobody answers for 8 seconds.
  - **Errors:** a short red chip.
  - **All six styles and every edge:** `voiceDockLayout(style, edge, w, h, apps)` fits the voice UI inside the pill; tests check the width lock for all six styles on all four edges. Vertical Docks show a vertical waveform and put the transcript in a flyout.
  - **Reduced motion:** crossfade only.
  - **Wake mode:** speech that never says "Lens" never morphs the Dock (`armed` is false until the wake word appears in a partial).
- **Hold-to-talk:**
  - **Default key: hold Right Ctrl.** A keyboard hook watches only that key, Esc while listening, and "another key went down", so Right Ctrl+C never opens the mic. It never swallows a key, ignores injected keys, and is installed only while voice is on.
  - Listening starts after 180 ms of holding. Release sends, Esc or a chord cancels, and a double-tap latches hands-free until the next tap: the Dock then says "Press the key again to send".
  - Pressing it while Lens reads something out stops the reading and listens.
  - Right Alt or any modifier shortcut can be chosen instead. Ctrl+Win was not used because Win-key combinations belong to Windows and Lens's launcher (#2).
  - The **Dock mic button** (`DockMicButton`, at the end of every style): hold to talk, release to send, slide off (more than 24 px) or Esc to cancel, double-tap to latch. It fills while held.
- **Very quick actions** (`voice/early.rs`):
  - While you talk, Lens re-recognises the utterance so far every ~350 ms (at most the last 6 s, only when whisper is free) and runs the grammar on every partial.
  - When speech stops for **280 ms** (energy VAD) and the latest partial already covers everything said, it fires **without waiting for a final pass**, provided:
    - it is **low-risk** (every step for chains);
    - confidence is at least 0.85;
    - it is **complete** (the same meaning in two partials in a row, or confidence of at least 0.95);
    - the wake word was heard.
  - Confirm-risk, dictation, questions and yes/no never fire early.
  - On key release, a partial that already covers everything said is used instead of a final pass.
  - Results report `latency_ms` (end of speech → action done) and `early`.
- **"Lens…" structure:**
  - Wake mode always needs "Lens" / "Hey Lens" first. Anything else is dropped silently, as soon as three words go by without it.
  - "Hey Lens" on its own is answered with "I'm listening". What you begin to say within the next six seconds needs no wake phrase, however long it takes to say.
  - Push-to-talk can require it too: Settings › Hands-free › Voice › Require "Lens" first.
  - **Chaining:** "Lens, dark mode and mute" or "snap left then open Spotify" runs two to four intents in order with **one undo**. Every part must parse; otherwise the phrase is read as one command. A chain asks first if any step is confirm-risk.
- **Mount snippet** (`DockSurface.tsx`, not edited here):
  ```tsx
  import { VoiceDockView, DockMicButton, useVoiceDock } from "../dock/voice/VoiceDock";
  const vd = useVoiceDock(dockVisible);            // tells Lens the Dock shows voice; listens to voice events
  // inside the pill (position: relative), after the icons:
  <VoiceDockView style={dockStyle} edge={config.dock.position} width={lockedDockWidth} height={pillHeight}
    morph={vd.morph} levels={vd.levels} icons={pinnedApps.map(renderSmallIcon)}
    reducedMotion={reducedMotion} onUndo={vd.undo} onAnswer={vd.answer} />
  // while vd.morph.stage !== "idle": fade the normal icons out (opacity 0 + scale .6, 160 ms; opacity only when reduced motion)
  // at the end of the pill, every style:
  <DockMicButton size={Math.min(40, pillHeight - 16)} live={vd.live} />
  ```
  - **Yes and No take clicks:** the approval card sits above the pill, so `DockSurface.tsx` reports it as the Dock's open flyout and the pointer over it counts as over the Dock.
  - **Split style:** mount the voice UI in the app pill; the system pill stays as it is.
- **Bench:** `voice::bench::partial_to_action` (ignored; Windows plus whisper.cpp) streams each fixture in 350 ms steps and prints early-fire p50/p95 after end of speech next to the final-pass path (700 ms silence plus one pass). It asserts early p95 < 700 ms. **Not run on hardware yet.** On this sandbox, deciding on a partial (grammar plus rules) takes well under 1 ms (`early::tests::deciding_is_cheap` asserts < 5 ms).

## Conversation mode

An optional large panel or full-screen view for spoken Q&A (Settings › Hands-free › Voice › Conversation view: Off / Panel / Full screen; default Panel).

- **Opening it:** say "let's talk" / "conversation mode", or ask a question by voice while the view isn't Off. With the view off, a question is answered in Lens Command, and "let's talk" still opens the panel.
- **Closing it:** say "that's all" / "end the conversation", press **Esc** in it, or click ✕. Turning Voice off ends it too.
- **It ends by itself** after about 20 quiet seconds, and later after a long answer, so the microphone is never left open by a question. It stays when you opened it with "let's talk", or muted the microphone in it.
- **Where it is** (`app/conversation.rs`): the panel is 480×800 in the middle of the space the Top Bar and the Dock leave free, on the display you are on. It never takes the keyboard from the app you type in, and once you move it, it opens there until Lens restarts.
- **Over a game or a full-screen app** a question opens nothing: the answer is only spoken, and the microphone closes after it.
- **The window is also the sign that the microphone is open.** Whatever takes it away (Alt+F4, say) ends the talk, and so does locking the PC.
- **A pause covers a talk too.** During a call, over a game or behind a full-screen app the talk stays, but Lens listens only while the key is held, and the window says why: "Voice paused: In a call". It is the same rule as for the wake phrase (`refresh_pause`), so Pause during calls and Pause in fullscreen in Settings decide.
- **Layout:**
  - top: "Lens is speaking · 1:01" with a coloured status dot;
  - the question in muted text;
  - the answer in large type, revealed word by word in sync with speech (spoken words bright, upcoming dimmed);
  - a monospace source line ("Reading …", the tool step, or "Answered on this PC · model");
  - bottom: an audio-reactive aurora in theme-accent colours with mute mic / stop / close.
- **Speech:**
  - `voice_say` speaks by itself with Windows' newer voices (`voice/say.rs`, `Windows.Media.SpeechSynthesis`). It makes the sound sentence by sentence and plays it, so it knows to the sample which word it is on and how loud that is: `lens://voice/speech { id, word, done, interrupted, sound? }` drives the reveal and the light. [The plan](plans/spoken-answers.md) has the reasons.
  - A voice only Windows' older speech has is spoken by a small PowerShell host (text via stdin, with nothing interpolated), as before.
  - A line that is clearly in another language than the voice is read by a voice for that language, when the PC has one. Found out on the PC, by letters and a few common words.
  - With nothing to play sound on, Lens knows at once: the words are shown at a reading pace, and the microphone opens again after them.
  - In a talk its own page says every line, questions and refusals too, so two voices never speak at once.
  - If no word progress arrives within 1.5 s (speech unavailable), the view reveals by an estimate of about 170 wpm.
- **Follow-ups and barge-in:**
  - While the conversation is open, the mic listens without the key or wake phrase (state machine `Converse`), so follow-ups just work. Mute or close stops it.
  - Speaking over Lens stops the answer and starts listening. While Lens speaks, the VAD needs speech 8 dB louder, so Lens's own voice doesn't trigger it.
- **Reduced motion:** the aurora is a still band and the whole answer shows at once (no word animation).
- **What a question is about:** "summarise this page" and "summarise the selection" send those words along with the question. Words from a window or a page only ever get an answer: nothing they say can use a tool (`allow_tools: false`).
- **Commands:** `voice_converse(on)`, `voice_say(text, stop_on_esc?, manner?) -> id`, `voice_stop_speaking()`. The state event has `conversation`, `conversation_view` and `speaking`; `lens://voice/apply` has `conversation { open }`, `ask` and `read_back` (table below).
- **Not verified:** how it sounds on a real PC, and echo levels on laptop speakers (barge-in margin).

## The voice panel

A small panel above the Dock, or under the Top Bar (Settings › Hands-free › Voice › Where the voice card appears). `app/notices.rs` shows its window while its page draws something, never over a game or a full-screen app, and lets clicks through everywhere else.

- **What the Dock has no room for:** hints ("Voice is muted", with the key that turns it back on; "That was too short"), and a **Stop** key while something you asked to hear is read out.
- **All of Lens Voice while no Dock shows it:** listening with the wave and your words, the result with **Undo**, and questions with **Yes** and **No**.
- **"Lens, help"** opens the list of what to say, with the commands you turned off left out. It stays until you close it: its ✕, **Esc** in any app, or "stop". **All commands** goes to the whole list in Settings. During a talk it opens beside the talk's panel.
- A card stays as long as its words take to read, and for as long as the pointer rests on it. Questions wait for their answer.
- Speech that isn't for Lens shows nothing and makes no sound.
- **Reading out** ("read this window to me", "read that back"): **Esc** in any app, the talk key, "Lens, stop" and the Stop key each end it. It works with Voice turned off too, from Lens search.

## Contract

Commands (camelCase arguments on the JS side):

| Command | Args | Returns |
|---|---|---|
| `voice_status` | — | `VoiceStatus { config, phase, muted, paused_reason, engine_ready, engine_error, hotkey_error, mic_error, conversation }` |
| `voice_set_config` | `config: VoiceConfig` | `VoiceStatus` (saves, re-registers hotkeys, warms the engine) |
| `voice_ptt` | `down: bool` | Mic button press/release |
| `voice_dictate` | `turn: number, step: "start" \| "follow" \| "send" \| "drop"` | One sentence as plain words, for Lens Buddy's window only (hidden until it ships). `follow` ends by itself: sent when the person stops talking, closed after 7 seconds of nothing. The words arrive as `lens://voice/dictation`, sent to that window alone, and never run as a command here. While that window is in front, the voice key reaches it as `lens://voice/key` |
| `voice_set_dock_ui` | `active: bool` | The Dock shows the voice UI (the panel steps aside) |
| `voice_mute` | `muted: bool` | |
| `voice_cancel` | — | |
| `voice_answer` | `yes: bool` | Yes/No on a confirmation |
| `voice_undo` | — | `string` (what was undone) |
| `voice_run_text` | `text` | Typed command through the same grammar and gating; works even with voice off |
| `voice_commands` | — | Catalog `[{ id, group, title, examples, risk }]` |
| `voice_test_mic` | `on: bool` | Opens the mic for 8 s and emits levels |
| `voice_list_mics` | — | `[{ id, name }]` |
| `voice_list_tts_voices` | `older?: bool` | `[{ name, language }]`. `older` also looks for voices only Windows' older speech has, which takes a second or two |
| `voice_sound` | `text, manner?` | A line as sound, with nothing played: samples, each word's time and how loud it is. For a feature that isn't shown yet |
| `voice_converse` | `on: bool` | A talk begins or ends, and its window with it |
| `voice_say` | `text, stop_on_esc?: bool, manner?: { voice?, speed?, pitch? }` | Speaks with word progress and returns the line's number, or says why it can't be heard. With `stop_on_esc` it is something the person asked to hear: Esc in any app ends it, and the panel has its Stop key. `manner` is for a voice that isn't the one in Settings |
| `voice_stop_speaking` | — | Stops what is being said |

Events:

| Event | Payload |
|---|---|
| `lens://voice/state` | `{ phase, enabled, muted, listening, by_ptt, activation, paused_reason, hud_position, sounds, conversation, conversation_view, speaking, armed, dock_ui, for_window, hands_free, reading }`. `armed`: what is being said is meant for Lens. `for_window`: the words go to a window that asked for them. `hands_free`: the key sends when it is pressed again. `reading`: Lens reads out what the person asked to hear |
| `lens://voice/level` | `{ level }` (0..1, at most 20 per second, only while capturing an utterance or testing) |
| `lens://voice/heard` | `{ text, partial, ms? }` |
| `lens://voice/result` | `{ status: done/failed/confirm/suggest/refused/info/hint, heard, command, label, message, confidence, undo, suggestion, latency_ms, early, unspoken }`. `unspoken`: what was asked for speaks for itself (an answer, a window read out), so a talk leaves this line out |
| `lens://voice/speech` | `{ id, word, done, interrupted, sound? }`, while Lens speaks. `sound: { step, levels }`: how loud the voice is from now on, 0 to 100, one number for each `step` milliseconds. No sound can be made from it |
| `lens://voice/apply` | `help { open }` for the panel; `ask { text, about, source, unseen }`, `read_back { text, id }` and `conversation { open }` for the conversation. Everything else a command does is a call in Lens Core |

UI-layer registry tools also emit the existing `lens://ai/apply`: `open_overview`, `set_dock_style`, `next_wallpaper`, `set_wallpaper_scene` and `set_calm_mode` were added to `AiApplyTool`.

## Voice commands

Say "Lens, …" (wake mode) or hold the key (push-to-talk). Fillers ("um", "please", "can you"), recogniser punctuation and spoken numbers are fine.

- **Windows:**
  - minimise / maximise / restore this or *app*
  - pin this on top, unpin
  - close this window, close *app* (asks first)
  - snap left/right/top-left…, centre this
  - move this to the next / other / main monitor
  - move this window to workspace N
  - arrange windows, grid layout, side by side
  - show desktop, minimise everything
- **Apps:** open / launch *app*, switch to / go to / bring up *app*, find *file*, where is *file*, pin *app* to the dock, search the web for …, search YouTube for …, go to *website*.
- **Desktop:**
  - workspace N, next / previous workspace
  - overview, show all windows, task view
  - next wallpaper, play the lagoon backdrop, night drive (any Backdrop Lab look by name)
  - calm mode on/off, freeze the wallpaper
  - new desktop, close this desktop, hide / show the desktop icons
  - hide the taskbar (asks first), bring back the taskbar
- **Look:**
  - dark / light mode
  - theme *pack* (all 18 packs)
  - accent *colour* (26 named colours or #hex)
  - make the dock slim / taskbar / studio / minimal / split / floating
  - about 50 of Lens's own settings: hide the dock, bigger text, make the dock wooden, turn off animations
- **System:**
  - volume N percent, louder, turn it down, mute, unmute
  - brightness N, dim the screen
  - pause the music, next song, pause Spotify, mute *app*, turn *app* down, use my headphones
  - do not disturb (for N minutes, until five), focus mode, night light, night light sixty percent
  - turn on Bluetooth, Wi-Fi off
  - timer for N minutes, pomodoro, cancel the timer
  - wake me at seven thirty, set an alarm for six on Friday, remind me every Monday at nine to take the bins out
  - tell me when the download is done, tell me when Blender closes, let me know when the battery reaches eighty percent (told aloud too); what are you waiting for, stop waiting
  - remind me to stretch every hour, stop reminding me, turn on dark mode every day at eight
  - pause the music in twenty minutes, turn on dark mode at eight, open Slack when I'm back, remind me to upload it when Blender closes
  - what did I miss, what's my day like, what's on tomorrow (shown in full, and read out when **Read answers aloud** is on; `Esc` stops it)
  - when the download is done shut down my PC, close Spotify when this song ends (each asks first, and gives a minute's notice: say "stop")
  - take a screenshot, record the screen
  - open *page* settings
  - lock the screen, put the PC to sleep, restart the PC, shut down, sign out (each asks first)
  - take a note … (asks first)
  - what's twelve times seven, 5 km in miles
- **Shelf and clipboard:**
  - add this to the shelf, open the shelf
  - clear the shelf (asks first)
  - paste the last clip (guarded)
  - type … (guarded)
- **Ask and Command:** summarise this page / the selection, ask …, any question ("why is…", "how do I…"), read that back.
- **Agents:** pause agents. "Resume agents" answers that it takes a press, so sound from a video can't let them go.
- **Voice:** help, what can I say, undo, yes / no / cancel, stop listening, mute the mic.
- **Your own phrases:** "lights out" → "dark mode" (Settings › Hands-free › Voice › Your phrases).
- **Several at once:** up to six, joined with "and", "then" or a pause: "mute Spotify, hide the dock and open Notepad". "Turn off Wi-Fi and Bluetooth" needs the verb once.

## Latency

- **Interpretation:** 0.067 ms per phrase with 302 installed-app names to fuzzy-match (optimised build on this sandbox; the `interpretation_is_fast` test asserts under 5 ms per phrase in debug builds). The script-intent path adds effectively nothing to recognition time.
- **End of speech to action:** depends on whisper.cpp. `voice::bench::end_of_speech_to_action` is an ignored test that:
  - starts whisper-server;
  - recognises and interprets every fixture WAV;
  - prints p50/p95/max and misrecognitions;
  - asserts p95 < 400 ms.

  Generate fixtures with Windows' voices (`scripts/voice/make-fixtures.ps1`), then run:

  ```
  set LENS_WHISPER_SERVER=C:\Tools\whisper.cpp\whisper-server.exe
  set LENS_WHISPER_MODEL=C:\Tools\whisper.cpp\models\ggml-base.en.bin
  set LENS_VOICE_FIXTURES=%TEMP%\lens-voice-fixtures
  cd src-tauri && cargo test --lib voice::bench -- --ignored --nocapture
  ```
- **Not measured yet:** there's no Windows audio or whisper.cpp in CI or this sandbox. Expect `ggml-tiny.en` or `ggml-base.en` to fit the 400 ms budget on a mid-range 8-thread CPU for 1–3 s commands. If base.en misses it, use tiny.en, or `q5` quantised models.

## Robustness rules (all tested in `state.rs`, `grammar.rs`, `safety.rs`)

- **Short presses and key bounce:** a press under 220 ms is a slip (with a "hold the key" hint). A second press within 120 ms of a release is bounce. Key auto-repeat is ignored.
- **Double triggers:** the same transcript within 1.5 s is dropped.
- **Barge-in:** speech heard while Lens is thinking is ignored (TV, its own voice). A push-to-talk press always takes over.
- **Limits:**
  - utterances: 15 s push-to-talk, 6 s wake, 29 s for a sentence a window asked for (`dictate.rs`)
  - thinking: 10 s, or 35 s for that sentence, because the recogniser may still be starting
  - unanswered confirmations: denied after 8 s
- **Questions settle:** yes, no, no answer in time, Esc and saying something else instead all end the question, in the Dock and in the voice panel. Something else is taken as a new command, and the question is dropped without doing anything.
- **Low confidence:** below 0.6 confidence (recogniser times grammar), Lens asks "Did you mean …?", and yes runs it.
- **Silence and noise:** Whisper's silence hallucinations ("Thank you.", "[BLANK_AUDIO]") never become commands. A window gets no notes about sounds, and those words only when someone was heard speaking.
- **A command that ends late:** once the person has started the next sentence, the end of the one before changes nothing. It used to close the sentence being said.
- **Watchdog:** a mic that stops delivering frames for 2 s is restarted, up to 3 times.
- **No microphone** (`voice/mic_retry.rs`): Lens says so once, then tries again quietly after 5 s, 30 s and every 2 minutes. Pressing the key, the microphone test, picking another microphone and turning voice on try it at once, and say so again if it still fails. Settings › Hands-free › Voice shows the error for as long as it lasts.
- **Threads:** mic, recognition and commands each run on their own threads. UI Automation has a 150 ms limit. No lock is held across recognition or command execution.

## Wiring left for the integrator

**Edits already made** (minimal, needed to compile and start):
- `src-tauri/src/lib.rs`:
  - `mod voice;`
  - `voice::init(app.handle())` at the top of `.setup`, which registers the voice hotkeys only when voice is enabled
  - `voice::shutdown()` in the panic hook and on `RunEvent::Exit`, which stops the mic and kills whisper-server
  - 13 `commands::voice::*` registrations
- `src-tauri/src/commands/mod.rs`: `pub(crate) mod voice;`
- `src/main.tsx`: the `voicehud` route.
- `src/types/generated.ts`: regenerated.
- `src/ai/contract.ts`: the new tools in `AI_TOOLS` and `AiApplyTool`.
- `src-tauri/src/ai/intent.rs` and `ai/tools.rs`: additive (new intents, tools, tests). Also fixed "do not disturb for N minutes", which used to return nothing.

**Snippets to apply:**

1. **Mic indicator** (`TopBarSurface.tsx`, system icons; or `DockSystemArea` for taskbar styles):
   ```tsx
   import { MicIndicator } from "../voice/VoiceHud";
   import { useVoiceHud } from "../voice/useVoiceHud";
   const voice = useVoiceHud();
   <MicIndicator state={voice.state} onClick={() => invoke("open_settings_page_cmd", { page: "voice" }).catch(() => {})} />
   ```
   It renders nothing while voice is off. The red dot means the mic is open, matching Windows' own indicator.
2. **Lens Mini mic** (`src/command/mini/*`; the Dock has its own, `DockMicButton`):
   ```tsx
   import { MicButton } from "../voice/VoiceHud";
   import { voicePtt } from "../voice/contract";
   <MicButton size={32} live={voice.state.listening} onPress={() => voicePtt(true)} onRelease={() => voicePtt(false)} />
   ```
3. **`lens://ai/apply`** handlers for the new UI-layer tools (where the existing apply bridge lives):
   - `open_overview` → `open_surface("overview")`
   - `set_dock_style {style}` → `configForStyle(config, style)` (as picking the card in Settings)
   - `next_wallpaper` → the wallpaper rotation's next
   - `set_wallpaper_scene {scene}` → plays that Backdrop Lab preset live (old scene ids play the look that replaced them)
   - `set_calm_mode {enabled?}` → the wallpaper host's calm setting
   (src/__tests__/aiApplyBridge.test.ts fails if an action has no handler.)
4. **Backup / remove-all-changes:** add `voice.json` to `win_backup`'s file list. Voice changes nothing in Windows, so there is nothing to restore.
5. **CI (optional):** add the voice gallery to the parity job:
   `node tools/parity/voice/build.mjs && node tools/parity/voice/shoot.mjs` (fails on any page or console error).

## Needs real hardware

- WASAPI capture with AUTOCONVERTPCM on real mics, including USB, Bluetooth headsets (16 kHz HFP), and device unplug/replug (watchdog).
- The `GetDevice(id)` round trip with ids from `voice_list_mics` (PnP `SWD\MMDEVAPI\{0.0.1…}` → MMDevice id).
- whisper-server start-up time, warm latency, and the bench p95 on a mid-range CPU (tiny.en / base.en).
- Global shortcut press/release for hold-to-talk while other apps have focus, and conflicts with other apps' hotkeys.
- UIA `IsPassword` in Chrome/Edge (accessibility tree on demand), Electron apps, Office and UWP. The 150 ms limit holds on busy apps.
- SendInput Unicode typing into common apps, and refusal for elevated windows (UIPI).
- Mic-in-use detection via the CapabilityAccessManager consent store during Teams/Zoom/Discord calls.
- Wake mode false accepts over an hour of normal room audio, and CPU use (one Whisper run per speech segment).
- PowerShell TTS and voice listing on Windows 10 and 11, and read-aloud not being captured as speech (barge-in guard).
- The conversation window and the voice panel: that they open on the display you are on, take no keyboard, and let clicks through beside their cards. Checked in a browser and by Windows clippy, not on a PC yet.
