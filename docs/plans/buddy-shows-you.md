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
  line that Lens has just said, as something read in an app and never as your words: a button called "Delete everything" is no order, and what
  that AI does next asks first. No picture.
- **An app's words don't stay in the talk.** An AI is sent the talk so far, and there it says "I told you where it is." and no more.
- **"Do it for me" is your word for that one step.** It goes through the same rules, cards and Undo as "click Save". Where that would need a
  card, the AI does the step the usual way and the card comes. What Lens presses for nobody (paying, signing in) has no such key.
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

- One look at the window (`pc::win`), and the best name in it (`pc/show.rs`): the same one, then one that starts with it, then one that holds it. Things
  that can be used come before words that only stand there.
- Classic menus are read without opening them (`GetMenu`). For the rest there is a short list of what is usually where (`usual`).
- The way there can have two parts, the menu and the thing in it. The second begins when it shows.
- "Where's Paris?" isn't about an app. So a name alone counts only when the window in front has it. "The … button", "the … tab", "… in Notepad"
  always count, and Lens says when it isn't there.
- **Lens search and Lens Command** read the same sentences. They show the words as the answer when there is nothing to ring, and get out of the way
  when there is.

### The ring

`src-tauri/src/pc/showing.rs` says how it goes on, `pc/win/point.rs` looks, `presence/ring.rs` puts it on the screen and `src/presence/RingLayer.tsx` draws it.
([PRESENCE](../PRESENCE.md) has nothing about it while it is hidden, because Lens's own Help is made from that page.)

- It is drawn in the overlay that shows Lens at work, with an event of its own (`lens://presence/ring`). **Nothing is pressed**, so it starts no run, has no orb, and
  there is nothing to stop. Clicks go through it to the button.
- It stays until the thing has been pressed, the window is gone, Esc, or a while has passed (a minute for your own question). Where it is comes from Windows and not
  from a picture: the window is looked at every 40 ms and the control every 250, so the ring goes along when that moves or scrolls, is nowhere while the control
  can't be seen, and goes on to what is in a menu once that is open.
- It shows also when "Lens at work" is off, because you asked for it. Over a full screen app and on a locked PC it is nowhere, like every step. Without animation it is
  there at once, and doesn't pulse.
- Pressed: the mouse was let go in it, or it was used some other way (a menu opened, a box was ticked, a tab was picked, the field got text). What
  is typed in a field is only ever compared, never kept.
- **Whose words stand at it.** Lens's own line, or what Lens's own AI says about the step. An outside app's words have its name before them, at most 160 letters. With a
  Buddy on the desktop the Buddy says them and the ring has none, except for an outside app's.
- **One at a time.** Each round says which show it belongs to, so the end of one can't take away the next. `presence_ring` gives a page that has only now loaded the one
  that is up.
- Esc ends it, and where an AI shows it, that run too.
- Two lines, one in the accent and one in the ink that goes on it, so it is seen on light and dark apps with any accent. In a contrast theme both are the colour of words.
- While Lens waits for your pointer to come to rest, the ring goes along with it. What you only asked about ("what's this?") has it for as long as
  the answer takes to read.

### Your Buddy

- A new goal in `buddy/goal.rs`: beside a place on the screen. Neither its body nor its bubble covers the thing, nor the place where a menu
  opens from it. Near the foot of the screen it stands over it and points down.
- At the top of the screen there is no room for its words over its head, so there they are **under its feet**, talk box and all. Its window is
  longer for that (`edge.rs`), and only the places with something in them take clicks.
- It keeps pointing while the ring is up, taps at it and looks at you in between, and nods when you pressed it. Then it goes back to where
  it was: after 2.5 seconds, or 9 when an AI may have more to show. Dragged meanwhile, or told "stay here", it stays.
- It doesn't walk for what you only asked about, and not while it is put away.

### One step at a time

- A tool of its own, `lens_pc_show`: which control, and what to say. It answers once the person has done it, with what changed in the window, so the next
  step needs no other look. "They said next", "they asked you to do it" and "not yet" are answers too.
- For Lens's own assistant it waits up to three minutes. An outside app gets "not yet" after 45 seconds, because Claude Code gives up on a call after 60.
- One at a time: a new one takes the place of the last.
- "Next", "do it for me" and "stop" are pressed, typed, or said with the talk key, and none of them ends what the AI is doing but the last. Anything else
  that is said meanwhile is a question of its own.
- What you did yourself ("The user pressed Insert") isn't the AI's work, so it doesn't count as something it did. The steps shown stay in the talk, so
  "what was the first one again?" has an answer.
- Every AI that uses Lens's tools is told: asked how to do something, show it one control at a time, and do it only when asked to.

## Not now

- Pointing at something in a picture, for apps that give no names.
- Pages in Lens Browser. It has tools of its own for that ([browser](browser-build-loop-tools.md)).
- Drawing arrows from one thing to another ("drag this there").

## Next, on top of this

All three are in [It learns by watching you](buddy-watches-you.md):

- **Tell me as I point** (built). It says what each thing is that the pointer comes to rest on, until you say stop. For an app you have never used.
- **Watch me** (built). You do it once, and it keeps the steps as a routine.
- **Keep it as a lesson.** A way it showed you becomes a routine of "show me …" steps. The next time it needs no AI.

## Checked

- [x] About 200 sentences, those that mean something else among them (`pc/show/tests.rs`)
- [x] What is under the pointer in Notepad: 0.8 s after the pointer came to rest, and "and this?" in 0.1 s
- [ ] The same in File Explorer, Edge, Windows Settings, on the taskbar, the desktop and Lens's own windows
- [x] Where something is in a classic menu, which Lens reads without opening it, and what isn't there: 0.2 to 0.4 s, the ring up 0.1 s later and your Buddy beside it after 2 s
- [ ] The same in a menu of a new app, and for a name that is there twice
- [x] The ring, without Windows: follows a window that moves, goes on with a menu, goes when it is pressed, on two screens of a different scale (`pc/showing/tests.rs`,
      `presence/ring.rs`)
- [x] It stands beside things in every corner, at every size, and covers neither them nor their name (`buddy/goal.rs`)
- [x] One step at a time: pressed, next, do it for me, stop, too late, the window closed (`buddyShows.test.tsx`)
- [x] With animation off, in a contrast theme, with the keyboard alone, and what a screen reader hears
- [x] What it refuses, and that an app's words are never taken for the person's
- [x] On GitHub's Windows PC (`tests/e2e/buddy.mjs`, part `shows`): a real Notepad, with an AI's step pressed by the person, and the AI told what was pressed
- [ ] On a real PC

### What the first try on Windows found

Tests without Windows had passed. The try found these, each fixed with a test that fails without it:

- **The keys in its bubble took no clicks while an AI showed a step.** Its window lets clicks through while Lens presses something, so that Lens never presses the
  Buddy. A step that was waiting for the person counted as pressing. Now that is only so for a second after a step was announced.
- **"Where's Time/Date?" went to Lens's Guide.** The Guide goes first when no app has the thing, and "it is in the menu Edit" didn't count as having it.
- **The first ring after Lens starts was hardly seen.** Its window has to load then, which takes three seconds on a slow PC, and the ring's own time ran meanwhile.
  The time starts when the ring is drawn now.
- **It held up its wand in place of pointing**, because the AI was at work. While the person has a step to do, it points.
- **It didn't go home after an AI's last step.** Its talk box closes when the keyboard goes to another window. The step was over before that happened, so nothing closed it.

### And the second

- **"What's this?" on a menu or a tick box ringed it for a blink.** A ring goes once its thing was used, which Lens tells by how the thing is: open, ticked, picked.
  For something that is only pointed out it began with nothing known, so the first look at a menu that is closed already counted as a change. The first look is what
  it is held against now.
- **The rest failed because of the test tool, not Lens.** Playwright tells every page that it has the keyboard, so its talk box stayed open after a press in Notepad.
  The try attaches without that now, so the pages know what they know on everyone's PC.

### And the third, with pages that know who has the keyboard

- **A click on it opened its talk box and closed it again at once**, and its menu as well. When its window takes the keyboard, its page is without it for a moment:
  Windows gives it to the window first, and the window hands it on. The page took that moment for "the keyboard is in another window now". It waits 0.4 s now and
  looks again (`src/buddy/keyboard.ts`). This had been so since it first came to the desktop, and every try before had missed it, because of what the test tool
  told the pages. The try also waits before it types now, as someone does who thinks first.

### And the fourth, with clicks that take no time

- **A quick click on a line in a menu wasn't noticed**, and it asked for the menu once more. Lens looked at the mouse 25 times a second, and a tap on a touchpad is down
  and up between two looks. Windows keeps a note of that, but one for every program that asks, and Lens's own watcher had read it. The clicks are counted by
  Lens's mouse hook now while a ring is up (`pc/clicks.rs`). That also tells it when somebody goes through a menu with the button held, or presses what closes or
  minimises the window.
- **"Where's Time/Date?" still got an answer about Windows Settings.** The menu has F5 beside it, in a column of its own. Lens only took keys off a name there when they had
  a plus sign, so the name was "Time/Date F5".
- **Its talk box stayed open after an AI's step**, because the stand-in for Claude read out everything that Notepad has in its window, which takes a minute. While
  it speaks, the box stays, because Stop is in it. The stand-in is brief now, and the try clicks into the box before it types there.
