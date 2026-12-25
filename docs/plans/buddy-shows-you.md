# It shows you things in any app

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more"), on top of
> [fast PC control](fast-pc-control.md). Hidden with both (`LENS_BUDDY=1`, `LENS_PC_CONTROL=1`). Study plan, started 2026-12-25.

"What's this?", and Lens tells you what the thing under your pointer is, what it does and which keys do the same. "Where's
Save?", and a ring lights up round it and your Buddy walks there and points. "How do I add a page break in Word?", and it takes you
through it one step at a time, and goes on when you have pressed the right thing.

## Why

Fast PC control does things for you. That is no help to somebody who wants to learn the app, or who is looking for one button. Until now
Lens could only point at its own settings (the Guide's **Show me**). In any other app it had to explain in words: "it's in the top right,
the third icon".

What others do:

- **macOS** has had the best version for years: type a command in the Help menu, and
  [it points an arrow at that command in its menu](https://www.macrumors.com/how-to/use-the-macos-help-menu). No AI, and always right. Windows has nothing like it.
- **Windows** once had [a question mark in the title bar](https://devblogs.microsoft.com/oldnewthing/?p=13953): click it, then click something, and it told you
  what that was. Every app had to write those texts itself, so it went away.
- [Copilot Vision's Highlights](https://blogs.windows.com/windowsexperience/2025/06/12/copilot-vision-on-windows-with-highlights-now-available-in-us/) shows where to click when you ask "show me how". You share the
  window with it first, as a picture that goes to Microsoft.
- [Clicky](https://github.com/farzaa/clicky) is a small figure beside the pointer that flies to things. It sends a screenshot to Claude and gets a spot in it
  back, so it is off by a little, and needs three API keys.
- [Tango](https://help.tango.us/en/articles/7885279-what-is-guidance) highlights the next thing to click on a website and goes on when you clicked it. Somebody has to
  record every guide first.

Lens reads the names and places of the controls from Windows itself. So the ring is exactly on the button, the first two of the three
need no AI and no picture, and nothing leaves the PC.

## What you see

1. **"What's this?"** Lens names what your pointer is on, says what the app says about it, and which keys do the same: `That's Bold, a
   button in Word. Makes your text bold. Ctrl+B does the same.` It says when something is on, off, or can't be used just now. Typed into your
   Buddy's talk box, the pointer is on the Buddy itself, so it says "Rest your pointer on it" and waits for that. "And this?" does the next one.
2. **"Where's Save?"** A ring goes round it. Your Buddy walks there, stands beside it without covering it, and points. "Show me the Insert tab",
   "point at Bold" and "where's Print in Notepad" work too. Two things of that name: it shows the first, with a key for the next one.
3. **It isn't on screen?** Then it is usually in a menu. Lens reads the menus of older apps without opening them, and knows where newer apps keep the
   usual things: "Save is in the File menu. Press File first." Press it, and the ring goes on to Save by itself.
4. **"How do I add a page break in Word?"** With an AI brain that may do things on this PC, your Buddy takes you there one step at a time. It says each step,
   points, and goes on when you have done it. The bubble has **Next**, **Do it for me** and **Stop**.
5. **"Where's my pointer?"** A ring closes in on it, and your Buddy goes there.
6. **Without a Buddy on your desktop** the ring has the words under it. Lens search, Lens Voice and Lens Magic take the same sentences.

| Say | What it does |
|---|---|
| what's this, what does this button do, what am I pointing at | Says what is under your pointer |
| and this?, and that one? | The same for the next thing |
| what app is this, whose window is this | Says which program the window belongs to |
| where's Save, where is the Save button, show me Save, point at Save | Rings it, and your Buddy points |
| where's Print in Notepad | The same in that app, which comes to the front |
| what's the shortcut for Save | Says the keys, and rings it when it shows |
| how do I …, show me how to … | One step at a time, with an AI brain |
| next, done, I did it | The next step |
| do it for me | Lens presses this one |
| where's my pointer, I lost my mouse | Rings the pointer |

## How

### Rules

- **Showing never presses, types or opens anything.** The one thing it does to a window is bring the app you asked about to the front.
- **The same doors as looking.** It needs "See and use your apps", and stays out of what looking stays out of: password managers and other
  apps on the private list, AI apps, security prompts, games with anti-cheat, full screen apps, private browser windows, a locked PC. A password field is
  named as one, and never read.
- **"What's this?" and "where's Save?" need no AI**, and nothing of them leaves the PC. **Tell me more** asks the brain you picked. It gets the
  name of the app and of the control, and what the app says about it. No picture.
- **"Do it for me" is your word for that one step.** It goes through the same rules, cards and Undo as "click Save".
- **A step that would need your OK says so.** When the thing an AI points at sends, pays, deletes, installs or lets somebody in, Lens adds its own
  line to the AI's: "This one can't be undone, so look it over first." An AI can't point at a security prompt or at Lens's own windows, so it can't talk
  you through approving it.
- **You see who is showing.** What an AI says about a step is cleaned, at most 140 characters, without links, and under an outside app's name.
- Your Buddy walks because you asked to be shown something. It never does by itself.

### What is under the pointer

- UI Automation has the control at a spot (`ElementFromPoint`). A picture or a word inside a button is not what is meant, so Lens goes up to the first
  thing with a name that can be used, and stops at the window.
- It asks for the name, the kind, the help text and the longer description, the keys (`AcceleratorKey`, `AccessKey`) and the state. Office and
  many others give their keys in the help text or in the name ("Bold (Ctrl+B)"): Lens takes them out of there.
- Where the app gives no name there is only the kind: "That's a button, but Notepad doesn't say what it's called."
- Lens's own windows answer too, because nothing is pressed: "That's Settings in the Dock."

### Where something is

- One look at the window (`pc::win`), and the best name in it: the same one, then one that starts with it, then one that holds it. Things that can be
  used come before words that only stand there.
- Classic menus are read without opening them (`GetMenu`). For the rest there is a short list of what is usually where (`usual`).
- The way there can have two parts, the menu and the thing in it. The second begins when it shows.
- "Where's Paris?" isn't about an app. So a name alone counts only when the window in front has it. "The … button", "the … tab", "… in Notepad"
  always count, and Lens says when it isn't there.

### The ring

- The overlay that shows Lens at work ([PRESENCE](../PRESENCE.md)) has a new kind of step, `show`. It stays until the thing has been pressed, the window is gone,
  Esc, or a while has passed. It follows the control when the window moves or scrolls.
- It shows also when "Lens at work" is off, because you asked for it. Without animation it is there at once, and doesn't pulse.
- Pressed: the mouse was let go in it, or it was used some other way (a menu opened, a box was ticked, a tab was picked, the field got text).

### Your Buddy

- A new goal in `buddy/goal.rs`: beside a place on the screen. Neither its body nor its bubble covers the thing. Near the top of the
  screen it stands under it and points up, near the foot it stands over it and points down.
- It keeps pointing while the ring is up, looks at you in between, and nods when you pressed it.

### One step at a time

- A tool of its own, `lens_pc_show`: which control, and what to say. It answers once the person has done it, with what changed in the window, so the next
  step needs no other look. "They said next", "they asked you to do it" and "not yet" are answers too.
- For Lens's own assistant it waits up to three minutes. An outside app gets "not yet" after 45 seconds, because Claude Code gives up on a call after 60.
- One at a time: a new one takes the place of the last.

## Not now

- Pointing at something in a picture, for apps that give no names.
- Pages in Lens Browser. It has tools of its own for that ([browser](browser-build-loop-tools.md)).
- Drawing arrows from one thing to another ("drag this there").

## Next, on top of this

- **Tell me as I point.** It says what each thing is that the pointer comes to rest on, until you say stop. For an app you have never used.
- **Keep it as a lesson.** A way it showed you becomes a routine of "show me …" steps. The next time it needs no AI.
- **Watch me.** You do it once, and it keeps the steps as a routine.

## Checked

- [ ] About 200 sentences, those that mean something else among them
- [ ] What is under the pointer: Notepad, File Explorer, Edge, Windows Settings, the taskbar, the desktop, Lens's own windows
- [ ] Where something is: on screen, in a classic menu, in a menu of a new app, twice, not there
- [ ] The ring: follows a window that moves, goes when it is pressed, on two screens of a different scale
- [ ] It stands beside things in every corner, at every size, and covers neither them nor their name
- [ ] One step at a time: pressed, next, do it for me, stop, too late, the window closed
- [ ] With animation off, in a contrast theme, with the keyboard alone, and what a screen reader hears
- [ ] What it refuses
- [ ] On GitHub's Windows PC (`tests/e2e/buddy.mjs`)
- [ ] On a real PC
