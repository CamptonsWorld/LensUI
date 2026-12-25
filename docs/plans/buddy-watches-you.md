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

1. **"Watch me."** Your Buddy puts on its glasses, takes a pencil and says "Go ahead, I'm watching." A bar at the top of the screen says that Lens is watching,
   with **Done** and **Stop**. It is there as long as Lens watches, also without a Buddy.
2. **You do it, as always.** Each thing you press gets a short ring: that one is noted. The bubble has the last step in words: `Clicked "Word Wrap"`.
   What Lens can't name, it says at once, so you can do it another way: "That one has no name I can read. Is there a menu or a key for it?"
3. **"Done."** The bubble has the list. **Keep it** asks for a name (or has the one you said: "watch me do the weekly report"), **Do it now** tries it, and
   **Forget it** drops it. "Forget the last one" takes the last step off.
4. **"Do the weekly report"** runs it, like every routine: from your Buddy, Lens search, Lens Voice, a repeating reminder or "when the download is done".
5. **"Show me the weekly report"** runs it as a lesson. Nothing is pressed. A ring goes round the first thing, your Buddy walks there, and it goes on when you
   have pressed it.
6. **After an AI took you through something**, "keep that as page break" makes a lesson of it that needs no AI any more.
7. **"Tell me as I point"**: wherever your pointer rests, Lens says what that is, until you say stop.

| Say | What it does |
|---|---|
| watch me, watch this, learn this, let me show you something | Watches until you say you're done |
| watch me do the weekly report, learn how to make a page break | The same, and has a name for it |
| done, that's it, that's all | Says what it learned, for you to keep or not |
| forget the last one, not that one | Takes off the last step |
| stop, never mind | Stops, and keeps nothing |
| do the weekly report, run the weekly report | Does it |
| show me the weekly report, show me how I did the weekly report | Takes you through it |
| tell me as I point, tell me what things are | Says what each thing is that your pointer rests on |

## How

### Rules

- **You start it, and nobody else.** It is no tool of an AI, no routine's step, and nothing that another app can ask for. Only your own sentence starts it.
- **You always see it.** The bar is there for as long as Lens watches. If the bar can't be shown, Lens doesn't watch.
- **It ends by itself:** when the PC is locked or a security prompt is up, over a full screen app, after five minutes in which you did nothing, and at the most a
  routine can hold (12 steps).
- **It stays out of what looking stays out of:** password managers and the rest of the private list, private browser windows, AI apps, games. A press there is no step, and
  Lens says that it didn't look.
- **It never hears letters.** A key counts only with Ctrl or Alt, or when it is one like Enter or F5. What you typed is read from the field once you have left it, as "read this to me"
  does. A password field is never read: "I left the password out. You type it each time."
- **It is in memory, and dropped.** Nothing is saved until you keep it, no picture is taken, no AI is asked and nothing is sent. A test holds that.
- **Doing it again has the same doors.** Every step is a sentence like one you typed, so sending, paying and deleting still have their card, and "not in this app" holds.
- **A step that doesn't work ends it there.** The next one could land in the wrong place.

### What makes a step

- The control under the pointer when the button goes down, because a menu is gone when it comes up. Lens has usually read it before that: people come to rest on a thing before
  they press it. The same reading as for "what's this?" (`pc/win/point.rs`), from the smallest thing up to the first that has a name and can be used.
- The press counts when the button comes up over the same thing. A drag isn't a step, and Lens says so.
- A menu and what is in it become one sentence: `click "Format" in Notepad, then click "Word Wrap"`.
- **Keys:** Ctrl and Alt with a letter, and Enter, Esc, Tab, Delete, the arrows and F1 to F12. What Lens doesn't press for anybody (Alt+F4, the Windows key) is no step.
- **Text:** what a field has when you leave it, if that is something else than when you came: `type "Hello" into "Subject" in Outlook`. In a text area only what is new. More than
  160 letters is too long for a step, and Lens says so.
- **Apps:** the first step in a window is preceded by `open Notepad`, which comes to the front when it is open already.
- A click that only brings a window to the front, or into a field to type in, is no step of its own.

Each step is a sentence that Lens's own reading of plain commands (`pc/instant.rs`) reads back as exactly that step. A test holds every one to it.

### Doing and showing

- It is kept as a routine in words (`ai/magic.rs`), so Settings › Lens Magic shows it, and every line can be changed there.
- **A lesson** is the same routine with nothing pressed: each step is asked for with `Ask::Step` (`pc/showing.rs`), and the keys under it are the ones an AI's steps have:
  **Next**, **Do it for me**, **Stop**. Apps are opened for you. What is typed is said: `Type "Hello" here.`

## Steps

1. [ ] What people say, and "tell me as I point" (built; the sentences that start and end watching are next)
2. [ ] What makes a step: pure, with the sentences read back
3. [ ] Watching on Windows: the pointer, the keys, fields, windows, and everything it stays out of
4. [ ] The bar, your Buddy's glasses and pencil, the list, keeping it, doing it now
5. [ ] Lessons: "show me the weekly report", and keeping what an AI showed
6. [ ] The try on Windows with a real Notepad, docs, film

## Checked

**Tell me as I point.** `Ask::Each` in `pc/show.rs`, what is worth saying in `pc/pointing.rs`, the talk in `src/buddy/talk/showing.ts`.

- [x] It looks once the pointer has rested for 0.45 s, says each thing once, and says it again only when that thing changes, such as a switch that is pressed (`pc/pointing.rs`)
- [x] The Buddy itself and the window it was typed in are not what they mean. Over a full screen app and while the PC is locked Lens doesn't look
- [x] "stop", "that's enough", Esc and the key in the bubble end it, and so does a minute and a half with nothing new
- [x] The ring round each thing is a quiet one, and with a Buddy on the desktop the words are in its bubble
- [ ] On GitHub's Windows PC: View and Edit in Notepad, one after the other, and Esc (`tests/e2e/buddy.mjs`, part `shows`)
