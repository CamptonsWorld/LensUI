# Lens 0.7.7: say what you want, now or later

Status: being finished. On 25 December 2026 Campton chose **Pause everything new**: all work goes into
finishing this version, and Lens Buddy, Lens Worlds and new ideas wait. City Night (#216) was the last
new thing in. There is no date.

## What it is

You type or say what you want in your own words, and Lens does it: at once, later, or when something
else has happened. "Mute Spotify." "Wake me at 7 on Friday." "When the download is done, shut down the
PC." It runs on your PC and needs no AI. The rest is in the [changelog](../../CHANGELOG.md).

## What waits

Lens Buddy, Lens Worlds, Lens Pets, Lens Forum and chat between people, Lens Arcade, Save as routine,
and Lens using other apps stay behind their switches (`src/features.ts`). Nobody who downloads Lens sees
them. Lens Live has Lens Buddy, Lens Worlds, Save as routine and Lens using other apps on, so what runs on
Campton's PC every day is not what strangers get.

## What still goes in, in this order

Only fixes. Each is one pull request into `release/0.7.7`. It goes in once the full Windows check has
passed on it and Campton has said yes, because every merge restarts Campton's Lens.

1. **The small problems found on 25 December. In.** Reminders on weekdays, "What did I miss?" by voice, a
   shutdown notice that only Stop puts away, Skip in setup, and words that named a page Lens no longer has.
2. **The fixes from December's read-through of all of Lens**, in four pull requests. Each takes the
   lines it fixes off the [known issues](../tester/known-issues.json). What each one brings is in
   [whole-app-fixes.md](whole-app-fixes.md).
   - Safe and private: what you save stays saved, and what you lock stays locked. **In.**
   - Never stuck. **In.**
   - Everyday glitches. **In.**
   - Lighter at rest. **In.**
3. **Reminders, said more ways. In.** "Tomorrow at 9 remind me to call the bank", "wake me up at 6 for work"
   and "remind me to buy dog food tomorrow after work at 5:30" ring on the day and at the time they say. For
   "until June" or "next month", which Lens Timer can't keep, Lens sets nothing.
4. **What the tries below turn up.**

## It can go out when

- [ ] Everything above is in, and the known issues say only what is still true.
- [ ] Every line of the two lists below has a result, or says why it was left out.
- [ ] The installed Lens, not Lens Live, has run on Campton's PC for a few days of normal use.
- [ ] It has run on a Windows 10 PC and on a laptop with its screen at 125 or 150 percent.
- [ ] The website check is green, and the full Windows check has passed on exactly the files that go
      out. `release.yml` refuses a tag without that ([RELEASING.md](../RELEASING.md)).

Merging into `main`, the tag and publishing each need Campton's yes.

**Two things to settle on the way**

- **The number.** If a smaller fix release goes out from `main` first, that one is 0.7.7 and this one
  becomes 0.7.8. The version, `docs/tester/LATEST.json` and this page change together.
- **The size of the merge.** The worlds in `public/worlds` are 215 MB of files that no build shows yet.
  Take them out before the last check, and merge as one squashed commit. Put the tag on that commit on
  `main`. Once Lens Live follows the next branch, delete `release/0.7.7` and the branches made from it on
  GitHub. Then nobody who copies the repository has to download the worlds.

## Try it on a real PC

Lens Live is fine for this list. It takes about an hour at the PC, and a day of waiting for the last
ones in "Then get on with something else". Write what happened in the last column.

**Type it.** Press `Alt+Space`.

| Type | It's right when | Result |
|---|---|---|
| "mute Spotify", "switch the sound to my headphones", "turn on Bluetooth" | Each happens, and Lens says what it did | |
| "hide the Dock", "bigger text", "make the Dock wooden" | Each happens, and Undo puts it back | |
| "mute Spotify, hide the Dock and open Notepad" | All three, in that order | |
| "what is focus mode", then "should I restart" | You only get an answer | |
| "icon size" | Settings opens there, with a ring round it | |
| "tomorrow at 9 remind me to call the bank", then "remind me every weekday at 5 to get up and stretch" | Lens Timer has both, on the days and at the times you said | |
| "switch to Spotify", with Spotify in front | Spotify stays open | |
| "close this window" | Lens asks first, then closes the app you were in | |

**Say it.** Turn on Settings › Hands-free › Voice, and Read answers aloud there too. Hold `Right Ctrl` while
you talk.

| Say | It's right when | Result |
|---|---|---|
| "Open Notepad", and right after it "mute Spotify" | Both happen, and the first doesn't cut off the second | |
| "What did I miss?" | Lens answers aloud and on screen. `Esc` stops it talking | |
| Any question | A panel opens and answers, listens for the next one, and closes after a short silence | |
| Choose Both under How Lens listens. Without the key, say "Hey Lens" with the desktop in front, pause, then say a long sentence | Lens waits for all of it | |
| "Lens, help" | The list stays until you close it | |
| "Add this to the Shelf", "open the Shelf", "summarise this", "read that back" | Each one happens | |
| "Close Notepad", then "no" | The question goes away, and Notepad stays open | |
| Anything, with the voice muted | Lens says that it is muted, and which key turns it on | |
| "Pause the music", with the Dock hidden | A small panel shows what Lens heard and did | |

**Then get on with something else.** Save your work before the ones that end the session.

| Do | It's right when | Result |
|---|---|---|
| Start a download in Chrome, Edge and Lens Browser. For each: "tell me when the download is done" | One message each, with the file's name | |
| "Pause the music in 5 minutes" | It stops on time | |
| "Remind me to stretch every hour", with a film or a game on when it is due | It comes when the film or the game is over, and again an hour later | |
| "Wake me at 7 tomorrow" | It rings | |
| "When the download is done, shut down the PC", then cancel the download | Lens says that it didn't shut down the PC | |
| The same again, and start a second download. If you have Steam, do it with two games in its queue too | The notice comes only when both are there. Press Stop | |
| The same again. Press Stop on the minute's notice | The PC stays on | |
| The same again. Leave it alone | The PC shuts down after the minute | |
| "Put the PC to sleep", "restart the PC", "sign out" | Each asks first | |
| Leave for half an hour while Slack or Outlook gets messages, then "what did I miss" | It says how long, what finished and who wrote | |

**Look at it**

| Do | It's right when | Result |
|---|---|---|
| Choose City Night, and look at it by day and after dark | It fits every screen, and its light is right for the hour | |
| Choose Falling Sand on two screens, then scroll over the desktop | The sand follows the mouse on both, and the brush keeps its size | |
| Turn on a contrast theme in Windows, and open Settings | You can see every switch, slider and key | |
| In Settings, pick a theme and press Undo | Your look is back as it was | |
| In Lens Browser: right-click, Copy, Paste, Save image and Save link on a site you are signed in to | Each works with the mouse and with the keyboard, and the files open | |

**From December's read-through**

| Do | It's right when | Result |
|---|---|---|
| Record ten minutes in Lens Snip, and end Lens in Task Manager halfway | The video plays up to where it stopped | |
| Start a talk with Lens, then press `Win+L` | The talk is over when you come back | |
| Lock a space in Lens Browser, and restart Lens | It is still locked, and shows no tab until you unlock it | |
| Make a backup, change your theme and a window rule, then restore it | Both are back as they were | |
| Ask Lens Magic something, close it while it answers, and open it a few minutes later | The answer is there, with its steps and its Undo | |
| Ask something long, and press Stop before the answer starts | It stops at once | |
| End the browser engine in Task Manager with Lens Browser open, then press Reload | The page comes back | |
| Tile your windows while one program has stopped answering | The others go to their places | |
| Set Night light to a schedule with two screens on, and let the PC sleep through its start | Both screens are warm when it wakes | |
| Start a download in Lens Browser and close its tab | The file arrives | |
| Sign in somewhere that opens a window of its own | The window opens, and you are signed in | |
| Drag files from Explorer onto the Shelf and into Lens Command | They land there | |
| Copy a picture and a file, then paste both from Clipboard history | You get the whole picture, and the file | |
| Turn on Alt+Tab in Overview, keep Task Manager on top, and switch between two other windows | You go back and forth between those two | |
| Choose a web page as the wallpaper, turn on Calm, then change Scale in Windows | It stays still, and never goes blank | |
| Unpin an app from the Dock, and restart Lens | It stays off | |
| Leave a page open in Lens Browser for ten minutes, then look at Lens in Task Manager | It uses close to no processor time | |

**Left over from 0.7.6**

| Do | It's right when | Result |
|---|---|---|
| Pause agents, then restart the PC | They are still paused | |
| Let an agent change three things, then Undo all | All three are back | |
| Open a game from the Dock of a side screen | It opens on that screen | |
| Select text in Chrome, Lens Browser and Word | The bar comes up by the pointer each time | |
| Open Steam | It keeps its own window buttons | |
| Play a video full screen in Chrome and in Lens Browser | It fills the screen, with no Lens buttons over it | |

## Try the installer

Use the installer from the pull request into `main`, on the PC or the virtual machine the line names. The
lines come from [RELEASING.md](../RELEASING.md).

| Check | On | Who, when | Result |
|---|---|---|---|
| A new Windows 11 PC or VM, standard account: install, setup with **Skip**. Windows looks as before, other apps' windows too | | | |
| The same with **Finish** | | | |
| A PC without WebView2: Lens says so, or the installer adds it | | | |
| 8 GB of memory, built-in graphics: the PC stays quick through the first start | | | |
| Lens ended in Task Manager while the taskbar is hidden: the taskbar is back within 6 seconds | | | |
| Uninstall: every change Lens made is gone | | | |
| Update from the version before: settings, Dock and look are as they were | Clean Windows Server 2025 and 2022 | GitHub, 26 December | From 0.7.4 and 0.7.6, with the setup started as Lens's updater starts it, and clicked through: every setting, the wallpaper, a window rule and an alarm as before. **Restart to update** in Lens itself isn't tried yet |
| A day of normal use, with one sleep: Dock and Top Bar are there, memory in the log is within its limit | | | |

## After it

- Older open pull requests get one decision each: bring it up to date, or close it.
- The next version picks up what waited here, one thing at a time.
