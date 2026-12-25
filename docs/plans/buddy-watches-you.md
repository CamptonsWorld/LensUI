# It learns by watching you

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more"), on top of
> [fast PC control](fast-pc-control.md) and [showing](buddy-shows-you.md). Hidden with both (`LENS_BUDDY=1`, `LENS_PC_CONTROL=1`).
> Study plan, started 2026-12-25.

"Watch me", you do the thing once, "done". Lens has written down what you pressed, in words you can read. Keep it under a name, and "do the
weekly report" does it again. Or "show me the weekly report", and your Buddy takes somebody else through it, one ring at a time.

## Why

Routines exist, and a sentence such as `click "Format" in Notepad` is a step of one. But nobody writes ten of those. They know how to do the
thing, not what the buttons are called. Doing it once is the shortest way to say it.

What others do:

- **macOS** has had Watch Me Do in Automator since Leopard. It keeps the mouse and the keys as they were, so
  [everything has to be where it was, and it goes on when a window is slow to open](https://dssw.co.uk/blog/2014-11-10-automator-watch-me-do/).
- **[Power Automate](https://learn.microsoft.com/en-us/power-automate/desktop-flows/recording-flow)** records by the names of the controls. It is right, and it is for people who build
  flows: a recorder window, a designer, variables. Its own page says that it can miss steps in the Start menu, and that a recording often has to be cleaned up.
- **[Claude Cowork's "Record a skill"](https://the-decoder.com/claude-cowork-learns-new-skills-through-screen-recordings-and-voice-over-explanations/)** and
  [ChatGPT's Record & Replay](https://learn.chatgpt.com/docs/extend/record-and-replay.md) (2026) watch the screen, and an AI writes a skill from it. They understand *why* you did
  something. An AI also has to do it again each time, with its own look at the screen, and OpenAI's page says to keep secrets out of what you record.

Lens reads the names of the controls from Windows, as it does for "what's this button?". So it needs no film, no picture and no AI, and nothing leaves
the PC. The steps are sentences that anybody can read and change, and doing them again takes about as long as an app needs to react.

## What you see

1. **"Watch me."** Your Buddy puts on its glasses, takes a pencil and says "Go ahead, I'm watching." A bar at the top of the screen says that Lens is watching, how
   many steps it has and what was noted last, with **Not that one**, **Cancel** and **Done**. It is there as long as Lens watches, also without a Buddy, and can be dragged aside.
2. **You do it, as always.** Each thing you press gets a short ring: that one is noted. The bar has it in words: `Clicked "Word Wrap"`.
   What Lens can't name, it says at once, so you can do it another way: "That one has no name I can read. Is there a menu or a key for it?"
   What you tell Lens meanwhile ("hide the Dock", or a routine by its name) is a step as well, in your own words.
3. **"Done."** The bubble has the list, and without a Buddy the bar asks. **Keep it** takes the name you said ("watch me do the weekly report"), or one that says what it was
   about ("Word Wrap in Notepad"). "Call it page break" gives it another. When a routine has that name, **Replace it** and **Keep both** are there. **Do it now** tries it first, and
   **Forget it** drops it. "Forget step 3" leaves one out.
4. **"Do the weekly report"** runs it, like every routine: from your Buddy, Lens search and Lens Voice.
5. **"Show me the weekly report"** runs it as a lesson. Nothing is pressed. A ring goes round the first thing, your Buddy walks there, and it goes on when you
   have pressed it.
6. **After an AI took you through something**, "keep that as page break" makes a lesson of it that needs no AI any more.
7. **"Tell me as I point"**: wherever your pointer rests, Lens says what that is, until you say stop.

| Say | What it does |
|---|---|
| watch me, watch this, learn this, let me show you something | Watches until you say you're done |
| watch me do the weekly report, learn how to make a page break | The same, and has a name for it |
| done, that's it, that's all | Says what it learned, for you to keep or not |
| not that one, forget the last one | Takes off the last step |
| stop, stop watching | Stops, and asks what to do with what there is |
| cancel, never mind | Stops, and keeps nothing |
| keep it, call it page break, replace it, keep both | Makes a routine of it |
| do it now, what did you learn, forget step 3, forget it | Tries it, lists it, leaves one out, drops it |
| do the weekly report, run my weekly report again | Does it |
| show me the weekly report, show me how I did the weekly report | Takes you through it |
| tell me as I point, tell me what things are | Says what each thing is that your pointer rests on |

**No running by itself later.** "When the download is done" and "every Monday at 9" only take things that don't depend on the window in front (`tellme/then.rs`), and the steps of
an app do. A reminder with the routine's name in it ("remind me every Monday at 9 to do the weekly report") offers **Do it now** instead (part 5).

## How

### Rules

- **You start it, and nobody else.** It is no tool of an AI, no routine's step, and nothing that another app can ask for. Only your own sentence starts it,
  or **Show Lens how** in Settings › Lens Magic › Make it yours.
- **You always see it.** The bar is there for as long as Lens watches. If the bar can't be shown, Lens doesn't watch.
- **It ends by itself:** when the PC is locked or a security prompt is up, over a full screen app, after five minutes in which you did nothing, when Windows stops telling
  Lens what is pressed, and at the most a routine can hold (24 steps).
- **It stays out of what looking stays out of:** password managers and the rest of the private list, private browser windows, AI apps, games. A press there is no step, and
  Lens says that it didn't look.
- **It never hears letters.** The hook gets every key, as Lens's shortcuts do. One that writes something leaves it as "a letter", without which one (`act_of`), and only a key with
  Ctrl or Alt, or one like Enter or F5, has a name. What you typed is read from the field, as "read this to me" does. A password field is never read: "I left the password out. You
  type it each time."
- **It is in memory, and dropped.** Nothing is saved until you keep it, no picture is taken, no AI is asked and nothing is sent. A test holds that. The log only says that Lens watched.
- **Doing it again has the same doors.** Every step is a sentence like one you typed, so sending, paying and deleting still have their card, and "not in this app" holds.
- **What counts on a step that didn't work is left out.** The next one could land in the wrong place, so Lens goes on with the next app, and says which one didn't work.

### What makes a step

- The control under the pointer when the button goes down, because a menu is gone when it comes up. Lens has usually read it before that: people come to rest on a thing before
  they press it. The same reading as for "what's this?" (`pc/win/point.rs`), from the smallest thing up to the first that has a name and can be used.
- The press counts when the button comes up over the same thing. A drag isn't a step, and Lens says so. One of several with the same name has its number: `click the second "Open"`.
- A menu and what is in it become one sentence: `click "Format" in Notepad, then turn on "Word Wrap"`. What can be on is turned on or off, so doing it twice doesn't undo it.
  Lens looks at such a thing once more after the press, for up to a second: what it is by then is the step, whether the app was slow or the hand was quicker than Lens.
- **Quick hands.** What was done waits in line while Lens reads the app for the first time. Letters after a press on a field belong to that field, wherever the keyboard is by the time
  Lens looks. When they were typed before Lens could read what was there, a field is noted as a whole (`fill in …`), and of a page Lens says that it was too quick.
- **Keys:** Ctrl and Alt with a letter, and Enter, Esc, Tab, Delete, the arrows and F1 to F12. Alt+F4 and the buttons in a window's corner become `close Notepad`, `minimise`, `maximise`
  and `restore`. The Windows key only says that another app may come up.
- **Text:** what a field has when you leave it, if that is something else than when you came. A field of one line gets just that: `fill in "Subject" with "Hello" in Outlook`. In a text
  area only what is new is typed. Up to 600 letters, in pieces that fit a line.
- **Apps:** the first step in a window is preceded by `go to Notepad`, which brings it to the front, or opens it.
- A click that only brings a window to the front, or into a field to type in, is no step of its own.

Each step is a sentence that Lens's own reading of plain commands (`pc/instant.rs`) reads back as exactly that step. A test holds every one to it.

### Doing and showing

- It is kept as a routine in words (`ai/magic.rs`), so Settings › Lens Magic shows it, and every line can be changed there.
- **By its name.** "Run", "do", "start" or the word "routine" and the name, with or without "the" and "my" (`magic::asked_for`). One reading in Lens Core for Lens search, Lens Voice and the
  Buddy, asked before Lens's own commands. Spoken, a letter or two may be wrong, but only where the sentence is no other command. A routine can't run another one.
- **A lesson** is the same routine with nothing pressed: each step is asked for with `Ask::Step` (`pc/showing.rs`), and the keys under it are the ones an AI's steps have:
  **Next**, **Do it for me**, **Stop**. Apps are opened for you. What is typed is said: `Type "Hello" here.`

### Where it is

| Part | File |
|---|---|
| What people say | `pc/watch.rs` |
| Presses, keys and fields become what somebody did | `pc/watch/hands.rs` (pure) |
| That becomes sentences | `pc/watch/notes.rs` (pure) |
| From "watch me" to "done", and what was learned | `pc/watch/session.rs` (pure) |
| Windows: the hooks, UI Automation, the windows Lens stays out of | `pc/win/watch.rs` |
| The bar's window and the short rings | `presence/watching.rs`, `src/presence/WatchBar.tsx` |
| Beginning, keeping, trying | `control/lens/watches.rs`; `pc_watch`, `pc_watch_now`, `pc_watch_say`, `pc_watch_drag` |
| The Buddy: what it asks, the list, glasses and pencil | `src/buddy/talk/watching.ts`, `src/buddy/wear.ts` |

## Steps

1. [x] What people say, and "tell me as I point"
2. [x] What makes a step: pure, with the sentences read back
3. [x] Watching on Windows: the pointer, the keys, fields, windows, and everything it stays out of
4. [x] The bar, your Buddy's glasses and pencil, the list, keeping it, doing it now, and running it by its name
5. [ ] Lessons: "show me the weekly report", keeping what an AI showed, and a reminder that offers to do it
6. [ ] The try on Windows with a real Notepad and a sign-in window (`tests/e2e/buddy.mjs`, part `watches`: written), film

## Checked

**Tell me as I point.** `Ask::Each` in `pc/show.rs`, what is worth saying in `pc/pointing.rs`, the talk in `src/buddy/talk/showing.ts`.

- [x] It looks once the pointer has rested for 0.45 s, says each thing once, and says it again only when that thing changes, such as a switch that is pressed (`pc/pointing.rs`)
- [x] The Buddy itself and the window it was typed in are not what they mean. Over a full screen app and while the PC is locked Lens doesn't look
- [x] "stop", "that's enough", Esc and the key in the bubble end it, and so does a minute and a half with nothing new
- [x] The ring round each thing is a quiet one, and with a Buddy on the desktop the words are in its bubble
- [x] On GitHub's Windows PC: View and Edit in Notepad, one after the other, and Esc (`tests/e2e/buddy.mjs`, part `shows`)

**Watching.** Tested without Windows, with a clock, eyes and a bar from outside.

- [x] Every sentence it writes is read back as that step, or it is no step and Lens says why
- [x] What is typed for a password is in no field of what it keeps, and that field is never asked for its text
- [x] It ends when the PC is locked, over a full screen app, without its bar, without the hooks, after five quiet minutes and when the routine is full
- [x] A press that is over before Lens has looked still counts, and a letter typed before Lens knows the field does too
- [x] A whole form filled in while Lens takes its first look at the app: every step is there, the box that was ticked is turned on, and the password isn't in it
- [x] The bar and the bubble in dark, light and a contrast theme, with 1, 3 and 13 steps, and a long name
- [ ] On GitHub's Windows PC: a menu with quick clicks, typing, F5, "not that one", telling Lens something meanwhile, "done", "do it now", "keep it", "run the weekly note"; a sign-in window
  with a password, without a Buddy; and a full screen app
