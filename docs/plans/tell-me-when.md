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
| when the download is done | half-finished files in Downloads, and Steam | none of the ones that were running is left |
| when the files are copied | Windows' own copy window | it is gone |
| when the battery is full, at 80%, below 20% | the battery | it gets there; "full" is also when it stops charging before 100% |
| when the charger comes out, is back in | the battery | it changes |
| when the internet is back, goes out | what Windows says about the connection | it changes and stays so |
| when this song ends | what is playing | another one starts, or it stops at its end |
| when it says "ready" | the words in the window in front | they are there |
| when it's 5, when 10 minutes are up | Lens Timer | an alarm or a timer, as before |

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
- *Downloads.* Chrome, Edge, Brave and Lens Browser write `.crdownload`, Firefox `.part`, Opera `.opdownload`, and
  the name changes when it is done. A half file left over from last week is not a download: it has to have been
  made today, or be growing. When one goes without a finished file in its place, Lens says it was stopped. One that
  hasn't grown for ten minutes is told once: "The download has stalled."
- *Steam* keeps a file for each game that says whether it is whole (`StateFlags`).
- *The internet* is what Windows itself believes (`INetworkListManager`). Lens asks no server.
- *After sleep* the first look only takes new readings, so a night asleep isn't "quiet for 20 seconds".

**Kept** in `tellme.json` beside Lens's settings, so an update of Lens doesn't forget. A new sign-in to Windows does:
apps are closed by then and downloads have ended. Lens then says once what it stopped waiting for. It isn't in the
backup.

**Safety.** It only looks. It reads names, sizes and numbers, and none of it leaves the PC. Like every everyday
command, only the person's own sentence starts it: a model or another program that asks is told what the person
can say.

## Then do something about it

"When the download is done, shut down the PC." The same waiting with a plain command after it:

- What Lens does without a card today (music, sound, the Dock, opening an app) it does when the time comes, and says
  so in the same notification.
- **Sleep, restart, shut down and sign out** show the card when you ask, for exactly that. When the time comes there
  is a minute's notice with **Stop** on it.
- Nothing else can be put off like this: no typing in apps, no closing them, nothing with a card of its own.

## Checked

- [x] Every row of the table with the stand-in, and the sentences people use for it (`tellme/tests.rs`, `ai/tell.rs`)
- [x] Sentences that look like it and aren't ("tell me when the war ended", "tell me when the shop closes")
- [x] What was asked, stopped or asked again while Lens looked stays as the person left it
- [x] Do Not Disturb lets it, timers and alarms through, on the way out of Lens and on the page
- [x] Buddy hands the whole sentence over, jumps, says it aloud or shows it, and keeps it for you while you are away
- [ ] On GitHub's Windows PC: Notepad closing, a half file turning into a whole one, a busy program going quiet
- [ ] On a real PC: a real download in three browsers, Steam, a real render, a laptop's charger
