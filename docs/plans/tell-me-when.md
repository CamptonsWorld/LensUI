# Tell me when: study plan

"Tell me when the download is done." "Let me know when Blender closes." People leave a PC working and keep
walking back to look at it. This is how Lens waits for them. Started 2026-12-24 as part of Lens Buddy's round
six ([lens-buddy.md](lens-buddy.md)), where it was the first idea on the list; it is for everyone who uses Lens
search, Lens Voice or Lens Magic, with no AI needed.

## What people do today

- **Look again every few minutes.** Browsers show a download in their own window, a render in its own, and
  neither says anything once you have gone to do something else.
- **Small utilities.** [Tell When Done](https://betanews.com/tips/track-programs-progress-with-tell-when-done) and
  [ResLoad Notifier](https://sourceforge.net/projects/resloadnotifier/) watch the processor and speak up when it
  has calmed down. They are set up with a window of thresholds.
- **Phones and speakers** can set a timer by voice, but know nothing of the PC.

A sentence is all it should take, and the numbers behind it are Lens's business.

## What can be waited for

| Say | Lens watches | It is over when |
| --- | --- | --- |
| when Blender closes, quits | the app's windows | the last one is gone, twice in a row |
| when Photoshop opens, has started | the open windows | one of them is that app's |
| when Blender is done, when the render is done (the app in front) | how much of the processor the app and the programs it started are using | it has worked for 4 seconds, and has gone quiet for 20, or it closed |
| when the PC is done | the whole processor | the same, for 30 seconds |
| when the download is done | half-finished files in Downloads, and Steam | none of the ones that were running is left. With a shutdown or the like to follow, also none that began later |
| when the files are copied | Windows' own copy window | it is gone |
| when the battery is full, at 80%, below 20% | the battery | it gets there; "full" is also when it stops charging before 100% |
| when the charger comes out, is back in | the battery | it changes |
| when the internet is back, goes out | what Windows says about the connection | it changes and stays so |
| when this song ends | what is playing | another one starts, or it stops at its end |
| when it says "ready" | the words in the window in front | they are there |
| when it's 5, when 10 minutes are up | Lens Timer | an alarm or a timer, as before |
| when I'm back, when I leave (for a reminder, or something to do) | how long the keyboard and mouse have been still | input after 3 minutes without any; 5 minutes without any |

- **Once, not every time.** It tells you, and it is done.
- **Already so:** Lens says so at once ("Blender isn't open.", "You're online already.") and waits for nothing.
- **Not a thing Lens can see** (a meeting, a parcel, an upload in a web page): it isn't read as this command at
  all, so an AI you connected gets the question.
- **Reading a window** needs fast PC control, which isn't shown yet (`LENS_PC_CONTROL`), so neither is this row.

## How it says it

- What was promised, in one line, with the way back: `Lens will tell you when Blender closes. Say "stop waiting"
  to call it off.`
- What happened is a Lens notification: **Blender has closed** · You asked 2 hours ago.
- **Honest about what it knows.** Processor use is a sign, not proof: "Blender looks done" and "It has hardly used
  the processor for 20 seconds."
- **It comes through Do Not Disturb**, like an alarm, because you asked for it. (Lens Timer's own rings were held
  back there until now, against what Lens says about them. Found while building this, and fixed with it.)
- **Show it** on the notification goes to the file in Downloads or the app's window.
- Asked for aloud, it is told aloud too.
- Buddy on the desktop jumps up and says it. It keeps what happened while you were away until you are back, and
  says it aloud if it speaks its answers.

## The way back

- "stop waiting", "stop waiting for Blender", "never mind the download".
- "what are you waiting for" lists them.
- **Lens Timer** shows them under **Waiting for**, each with a key to remove it.

## How it works

1. `src-tauri/src/ai/tell.rs` reads the sentence. Whole sentences only, no model, like the other everyday
   commands (`everyday.rs`). An app has to be one this PC has, or the sentence goes to a model.
2. `src-tauri/src/tellme/mod.rs` is the thinking: what is waited for, one look at a time, against a `Pc` it is
   given. It has no Windows in it, so every row of the table is tested with a stand-in and a clock.
3. `src-tauri/src/tellme/pc.rs` is the real PC.
4. `src-tauri/src/tellme/watch.rs` owns the list and the thread. **Nothing runs while nothing is waited for.** While
   something is, Lens looks every 2 seconds, and every 5 after the first ten minutes.

**The choices behind it**

- *Busy and quiet.* An app counts as working after 4 seconds above a third of a processor core. It is quiet below
  an eighth of a core, or below a twelfth of the most it used, because a big app is never quite still. The
  programs it started count (a build in Terminal is `cargo`, not Terminal).
- *A program with no window of its own.* PowerShell, `cargo` and `ffmpeg` run inside Windows Terminal, whose title
  may name them. When no app of that name has a window, Lens looks for a running program of that name and watches
  that one alone, not the window around it.
- *Downloads.* Chrome, Edge, Brave and Lens Browser write `.crdownload`, Firefox `.part`, Opera `.opdownload`, and
  the name changes when it is done. A half file left over from last week is not a download: it has to have been
  made today, or be growing. When one goes without a finished file in its place, Lens says it was stopped. An older
  file of the same name isn't the finished one: it has to be as new as the download. One that hasn't grown for ten
  minutes is told once: "The download has stalled."
- *Asked before it begins.* With nothing coming in, the next one is meant. Some programs give a file its last name
  first and fill it then, so a new file counts once two looks in a row find it the same size.
- *Videos.* yt-dlp, which saves the videos you download in Lens Browser, fetches the picture and the sound in
  pieces and then joins them. All of that is one download, and it is done when the whole video is there.
- *Steam* keeps a file for each game that says whether it is whole (`StateFlags`). Steam swaps that file while it
  works, so a game counts as gone only when two looks in a row don't find it.
- *The internet* is what Windows itself believes (`INetworkListManager`). Lens asks no server.
- *After sleep* the first look only takes new readings, so a night asleep isn't "quiet for 20 seconds".

**Kept** in `tellme.json` beside Lens's settings, so an update of Lens doesn't forget. A new sign-in to Windows does:
apps are closed by then and downloads have ended. Lens then says once what it stopped waiting for. It isn't in the
backup.

**Safety.** It only looks. It reads names, sizes and numbers, and none of it leaves the PC. Like every everyday
command, only the person's own sentence starts it: a model or another program that asks is told what the person
can say.

## Then do something about it

"When the download is done, shut down the PC." "Pause the music in 20 minutes." "Turn on the night light at 10."
The same waiting, with a plain command after it. Started 2026-12-24, the same day.

**What people say**

| Say | Lens |
| --- | --- |
| when the download is done, shut down the PC | does it then |
| pause the music when Blender closes | the same, said the other way round |
| tell me when it's done and turn on the sound | the same: it always tells you as well |
| put the PC to sleep in 20 minutes, after this song | a length of time, or something that ends |
| turn on dark mode at 8, tonight at 10, at 7 tomorrow | a time of day |
| when I'm back, open Slack; lock the PC when I leave | nobody at the keyboard for 5 minutes, and then somebody |
| when Blender is done, close it, mute it | "it" is the app that was named |
| when the download is done, show it | File Explorer opens with the file picked. Lens never opens the file itself |
| remind me to upload it when Blender closes | tells you in your own words |
| mute Spotify and shut down the PC when it's done | both, then. The row and the card say what happens and when before you agree |

**What can be put off**

- *Anything Lens does without a card* and that doesn't depend on the window in front: music, sound, Wi-Fi and
  Bluetooth, looks and backdrops, Lens's own settings, Do Not Disturb, opening an app, a folder or a website,
  ending a recording. When the time comes Lens does it, and says so in the same notification, with **Undo** where
  there is one.
- *Sleep, restart, shut down, sign out, lock and closing an app.* The card shows when you ask, for exactly that
  sentence. When the time comes there is **a minute's notice with Stop on it**. (Locking needs none.)
- *Nothing else.* No typing or clicking in apps, no window moves, no notes, no deleting. Asked for one of those,
  Lens says so and offers to tell you instead.

**Why closing an app is on that list after all.** The first outline left it out. "Close Spotify when this song
ends" is what people try first, shutting down closes every app anyway, and the app itself asks about unsaved work.

**The minute's notice**

- "Shutting down in a minute" · The download is done. An app with unsaved work asks you first. **Stop**.
- It stays up for the whole minute, comes through Do Not Disturb, and goes when it is stopped any other way:
  "stop waiting", the key in Lens Timer. It has no X, a click on it doesn't put it away, and newer
  notifications come in above it and never push it out: gone from the screen, it would still shut the PC down.
- **Not over a game or a film.** With an app in full screen in front, a notice can't be seen, and a gamepad doesn't
  count as somebody at the keyboard. The minute starts once the full-screen app has gone from the front. A film
  nobody has touched the PC during for 15 minutes counts as over.
- **Never late.** If the PC slept or Lens was closed when the time came, or during the minute, Lens leaves it out and
  says so. Nobody wants last night's shutdown at breakfast. After more than five minutes without Lens, nobody knows
  when a download ended, so what was to follow is over, and Lens says that at its start. A time of day still comes.
- After a shutdown Lens says at the next start when it was, and why.

**Not after a download that was stopped.** Cancelled, broken off, or standing still when the others are done: that
isn't what they were waiting for. "Lens didn't shut down the PC. The download was stopped. It ended without a
finished file." With several, Lens says so the moment one is stopped, while they may still be at the PC: "Lens
won't shut down the PC. A download was stopped. b.zip is still coming in. Ask again to wait for it." A half file
that never moved since they asked is an old one: it holds nothing up, and clearing it away stops nothing unless
it was the only one.

**Not while another one is coming in.** After a download, whatever gives a minute's notice also waits for the ones
that began since they asked: a second film before going to bed, or the next game in Steam's queue, which Steam
begins only when the one before is done. If the notice is up already, Lens takes it down and says "Lens is waiting
for another download." One that stood still and goes on again counts too. A later download only holds things up
while it is coming in. Nothing else changes when it is stopped, paused or done first, because it isn't what the
person asked about. The one exception is a later game paused in Steam: Lens can't tell it from one that waits its
turn, so it waits until the game is done or taken out of the queue.

**Safety** ([AGENTS.md](../../AGENTS.md) §5)

- Only the person's own sentence sets it up. A model, a page or another program that asks for it is told what the
  person can say (`NOT_FOR_AI`).
- The card's approval is for the whole sentence: what, and after what. It is used at once, to set it up. What is kept
  on disk is a name and its details, checked again before it runs, against the same short list.
- Whatever is waited for is on show in Lens Timer and in "what are you waiting for", with what follows.
- Already so when asked ("You're online already."): the harmless ones are done at once. The ones with a card are
  not: Lens says so, and you can ask for it now.

**How it works**

1. `src-tauri/src/ai/once.rs` reads the sentence: where the condition ends and the command starts, with the readers
   there are already (`tell.rs`, `intent.rs`, `several.rs`). A sentence that is a command as a whole stays one.
2. Two tools, because risk goes by the tool's name: `when_do` (runs straight away) and `when_ask` (card first).
   Arguments are plain: `when: {what, …}` as in `tell_when`, and `do: [{tool, args}]`.
3. `src-tauri/src/tellme/`: a `Wait` has what follows, and how far its notice is. `mod.rs` decides (tested with a
   stand-in and a clock), `then.rs` does it, `watch.rs` keeps the list.

## Again and again

"Remind me to stretch every hour." "Turn on the night light every evening at 9." The two things people ask of a
reminder that a timer can't do. Started 2026-12-24.

| Say | Lens |
| --- | --- |
| remind me to stretch every hour, every 20 minutes remind me to look away | says it every time that long has passed at the PC |
| turn on dark mode every day at 8, open Slack every weekday at 9 | does it then, each time |
| remind me at 9 every morning to take my pills | an alarm in Lens Timer, as before |

- **It counts the time you are at the PC.** Five minutes away is the break the reminder was for, so the hour starts
  again when you are back. In a game or a film it waits until that is over, and then says it once.
- **From 5 minutes to 12 hours.**
- **The way back is on it.** Each one has **Stop**, "stop reminding me" ends it, and Lens Timer lists it.
- **It outlasts a restart.** The hour then starts from there.
- **At a time of day, only what needs no card.** A shutdown is agreed to once, for one evening. Asked for every
  evening, Lens says that it can do tonight's. A time the PC slept through is left out without a word: the next one
  comes.

## Checked

- [x] Every row of the table with the stand-in, and the sentences people use for it (`tellme/tests.rs`, `ai/tell.rs`)
- [x] Sentences that look like it and aren't ("tell me when the war ended", "tell me when the shop closes")
- [x] What was asked, stopped or asked again while Lens looked stays as the person left it
- [x] Do Not Disturb lets it, timers and alarms through, on the way out of Lens and on the page
- [x] Buddy hands the whole sentence over, jumps, says it aloud or shows it, and keeps it for you while you are away
- [x] What follows: read, put off, done, undone, stopped, held back by a game, left out after sleep, left out when the
  download was stopped, waiting for one that began later
- [x] Again and again: the time away, a game in between, a restart, the same time every day, "stop reminding me"
- [x] On GitHub's Windows PC: Notepad closing, a half file turning into a whole one, a busy program going quiet
- [x] There too: the Dock hidden and put back with Undo, and a notice that Stop ends or that runs out
- [ ] On a real PC: a real download in three browsers, Steam, a real render, a laptop's charger
