# Changelog

All notable changes to Lens are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). Pre-1.0 releases may change settings formats; Lens backs
up and migrates `%APPDATA%\LensUI` where it can.

## [Unreleased]

### Added
- **Ask for it in your own words.** Type or say "mute Spotify", "wake me at 7 on Friday", "hide the
  Dock" or "search YouTube for cat videos" and Lens does it: in search, by voice and in Lens Magic. It
  runs on your PC with no AI, also with Lens Magic off. About 50 of Lens's settings answer to it, each
  with Undo. Sleep, restart, shut down and sign out ask first. Not yet checked on a real PC.
- **Several things in one sentence.** "Mute Spotify, hide the Dock and open Notepad" runs in that order.
- **Apps by the names you call them.** "VS Code", "Word", "cmd" and "GTA" find the app.
- **Alarms for tomorrow or a day of the week.** "Remind me on Friday at 5 to pay the rent", or "every
  Monday and Thursday at 9 to take the bins out", which comes every week. The time can come first:
  "tomorrow at 9 remind me to call the bank" works too. Lens Timer rings within a week, or every week until
  you stop it, so for "until June" or "next month" Lens sets nothing.
- **Search finds every Lens setting.** Type "icon size" or "click ripples" and `Enter` opens its page
  with a ring round it. Your apps and files still come first.
- **The Guide knows the pages about your PC.** Ask it about Night light, Wi-Fi, your time zone or what
  starts with Windows, and Show me takes you there. It had never heard of about 120 of them.
- **Settings' dials and the Color Wheel take the arrow keys.** `Home` and `End` go to the ends,
  `Page Up` and `Page Down` take bigger steps.
- **Lens Voice without the Dock.** While no Dock is on screen, a small panel shows what Lens hears,
  what it did with Undo, and its questions.
- **Stop what Lens reads out.** Press `Esc` in any app or the talk key, or click Stop.
- **Tell me when.** Type or say "tell me when the download is done", "tell me when Blender closes" or "let
  me know when the battery is at 80%", and get on with something else. It works for apps opening, closing or
  going quiet, downloads and Steam games, copying files, the battery, the internet and the end of a song. Lens
  Timer shows what Lens is waiting for. Not yet checked on a real PC.
- **And do something then.** "When the download is done, shut down the PC", "pause the music in 20 minutes",
  "turn on dark mode at 8", "open Slack when I'm back", "remind me to upload it when Blender closes". Shutting
  down, sleep and closing an app ask when you say it, and give a minute's notice with Stop when the time comes.
  Only Stop puts that notice away. Not over a game or a film, never late, and not after a download that was
  stopped: Lens tells you, and leaves the PC on. Before it shuts down after a download, Lens also waits for
  ones you start in the meantime. Not yet checked on a real PC.
- **Reminders that come again.** "Remind me to stretch every hour" counts the time you are at the PC and waits
  until a game or a film is over. "Turn on dark mode every day at 8 pm" and "open Slack every weekday at 9" work
  too. "Stop reminding me" ends them. Not yet checked on a real PC.
- **What did I miss?** Ask it in search or aloud when you sit down again, and Lens says how long you were away,
  what finished, and who wrote. "What's my day like" and "what's on tomorrow" tell you what is on your Lens
  calendar, your alarms and the weather from your widget. Not yet checked on a real PC.
- **City Night is a real city.** A photo of Johannesburg, lit by the sun and the moon where you are: gold in
  the evening, then street lights, then windows coming on one by one. Not yet checked on a real PC.
- **Windows' own frames.** Pick Windows' own in Settings › Appearance › Other apps' windows, and title bars,
  borders and corners stay as Windows draws them, whichever theme you choose. Your window rules and the border
  round the active window still work. Not yet checked on a real PC.
- **Run a routine by its name.** Type or say "run focus" or "start my wind down routine" in search and with Lens
  Voice. It only worked in Lens Command. A routine now holds 24 steps, not 12.
- **How fast Lens speaks.** Settings › Hands-free › Voice has Slower, Usual, Faster and Fastest, and Hear it.
- **Answers in other languages.** Lens reads one in a voice for its language, when your PC has one.

### Changed
- **"Needs your OK" comes up on your main screen.** It used to open on the screen your pointer was on. Now it
  shows with your other Lens notifications, at the bottom right of your main screen, or of the screen you
  picked for Lens. Not yet checked on a real PC.
- **Skip in setup changes no other app.** On a new PC, other apps now keep Windows' own frames and buttons after
  Skip. Before, Lens put its own on them. The last page of setup lists what Finish will change, and you can
  change it back in Settings › Appearance. Not yet checked on a real PC.
- **An answer you asked for in search shows during Do Not Disturb**, and stays up long enough to read.
- **A question is never a command.** Typing "what is focus mode" in search could turn it on. Now only a
  whole sentence that asks for something does anything.
- **Lens speaks with Windows' newer voices.** It starts sooner, and in a talk the word lit up is the one
  being said. Not yet checked on a real PC.
- **Lens Voice's settings are in the backup.** A restore never turns the microphone on.
- **The card that asks first says "Lens wants to"**, not "Lens assistant". After a No, Lens says that nothing
  changed.
- **Live wallpapers react on every screen.** Scenes that answer to your mouse, like Falling Sand, now do
  so on each of your screens, and Lens no longer hooks the mouse for it. Scrolling over the desktop no
  longer resizes the sand brush; its slider does. Not yet checked on a real PC.
- **Setting up a newer Lens keeps your settings.** Run the new setup.exe over an older Lens and your
  settings, and what Lens changed in Windows, stay. It no longer asks you to uninstall first. If you
  installed with the .msi, setup removes it first. Coming from the 0.7.6 .msi or older, turn your
  features on again. Not yet checked on a real PC.
- **Backups hold more of your Lens.** They now include your wallpaper choice, widgets, music, feeds,
  voice, Lens Snip, Lens Apps settings, and Lens Magic's routines and skills. Restore brings back
  your window rules too, then offers a Restart Lens button. Backups go to the Documents folder
  Windows shows you, also when OneDrive has moved it.
- **A voice conversation pauses for calls.** Lens stops listening in it while you are in a call, in a
  game or behind a full-screen app, and says so. Locking your PC ends it. Holding the key still
  works. Not yet checked on a real PC.
- **Locked spaces stay shut.** A locked space in Lens Browser opens no page and shows no tab until you
  unlock it, and AI apps and Lens Magic get nothing from its tabs, not even their titles. You can lock
  it again at any time, or choose Remove the lock.
- **Clear browsing data covers every unlocked space.** It clears spaces with no open tab too, and
  names any space it didn't clear.
- **A start that gets stuck starts over.** If Lens is still starting after a minute and a half, it
  closes and starts again by itself. Open Lens while it's frozen and it offers to close and start
  fresh. Not yet checked on a real PC.
- **An update that doesn't start can be taken back.** Lens keeps the version before an update until the
  new one has come up. If the new one fails twice, Lens offers to go back, with your settings. Not yet
  checked on a real PC.
- **Lens Magic keeps your last answer.** Open it again up to ten minutes after an answer finishes: the
  answer, its steps and Undo are still there. A routine carries on while it's closed, and Open in
  Command brings the answer along.
- **Connected apps show what they do.** Every change a connected app makes now shows the "is
  controlling Lens" banner and stops when you press Stop, with an Undo where Lens can put it back.
- **Every Lens shortcut is on one list.** The Launcher (Alt+A) and Overview (Alt+`) are in Settings ›
  Windows & Keys too. Change them or turn them off, and see when another app is using the keys.
- **Clipboard history pastes the whole thing.** A copied picture comes back as a picture, up to 24 MB,
  and copied files come back as files.
- **Lens Browser finishes your downloads.** Close the tab or the window: the page stays out of sight
  until the file is saved.
- **Web apps get their shortcuts first.** Ctrl+K searches in Slack and adds a link in Docs. Lens takes it
  only when the page has no use for it.
- **Feeds and Matrix refresh on their own.** While Feeds is open, it refreshes as often
  as you set under Refresh every. X waits for the Refresh button, because each post costs you money
  there.
- **Calm holds every wallpaper still**, videos and HTML too, with a switch in Settings › Appearance ›
  Wallpaper. HTML wallpapers also keep to the wallpaper frame rate, 30 or 60 fps.

### Fixed
- **Quick settings no longer opens by itself as Lens starts.** It stays shut when the Top Bar appears under a
  still pointer, or after you've moved away, and its first open doesn't flash. Not yet checked on a real PC.
- **Menus wake as you point at them.** Quick settings, Settings and Search start waking as your pointer
  reaches their button. Wi-Fi, Bluetooth, sound and brightness show their last known values at once.
  Not yet checked on a real PC.
- **A link to a part of Settings lands on it.** On a page that was still filling in, it could stop short.
- **Lens Browser's menus follow your hand.** The right-click menu, the Magic menu and Lens's buttons on
  a page respond to your press or key. Paste works while Lens Browser is in front. Not yet checked on a real PC.
- **Save link and Save image work where you're signed in.** The saved file is also marked as coming
  from the internet, so Windows and Office check it before it opens. The file gets its final name only when
  all of it has arrived. Disc images and Office files with macros are saved with .download on the end; take
  it off to open them. Not yet checked on a real PC.
- **"Lock my PC" can be allowed.** The card that asks first said that Lens never lets an AI do it, had no
  Allow key and promised an Undo.
- **Show me points at the setting itself.** It opens the section or tab the setting is in, scrolls to it
  and draws one ring round it. Most of the time it had only ringed the page's name in the sidebar, and
  it could draw two rings, or none the first time.
- **Show me in Lens Command goes to the setting it changed.** It only opened the page, and after a
  switch of workspace the wrong one.
- **Auto-hide shows what is picked.** On a new PC, Settings showed nothing under Auto-hide.
- **"Switch to Spotify" leaves Spotify open.** Asked for when it was already in front, it was minimised.
- **"Close this window" works from Lens search.** It closes the app you were in. It used to say that
  nothing was open.
- **"Do Not Disturb for 20 minutes" can be set again.** The first 20 minutes used to end the second.
- **"Hey Lens" listens with the desktop in front.** The desktop counted as something full screen.
- **Say the next thing right away.** A command that was still finishing could cut off the one you were
  saying. None of these five has been checked on a real PC yet.
- **A question asked by voice opens the conversation panel.** It never showed, and the microphone
  stayed open. It answers, listens for your next question and ends by itself after a short silence.
  Over a game Lens only answers aloud. Settings › Hands-free › Voice has it as a panel, full screen or
  off.
- **"Lens, help" shows what you can say.** The list stays until you close it. Before, nothing opened.
- **Lens Voice does what it says.** "Open the Shelf", "add this to the Shelf", "clear the Shelf",
  "summarise this" and "read that back" were answered with "done" and did nothing.
- **Lens Voice says why it isn't listening.** "Voice is muted" and which key turns it back on never
  showed.
- **"No" closes the question in the Dock.** It stayed up until the next command.
- **"Hey Lens" waits for the whole sentence.** Said on its own, it stopped listening for you after 6
  seconds, also while you were talking. None of these six has been checked on a real PC yet.
- **Lens names the page a setting is really on.** About 70 messages, tips and answers still sent you to pages
  that have moved or changed their name.
- **Search, Help and Lens Magic no longer lead to what isn't in Lens yet.** Lens Forum and Shell Mode came up,
  with nothing behind them.
- **Sums by voice.** "What's twelve times seven" wasn't understood.
- **Lens's window buttons on Windows 10.** Turning off "Also on apps with their own title bar" took the buttons
  off every app. Not yet checked on a real PC.
- **Window buttons change at once.** "Hold the green button for sizes" and "Also on apps with their own title
  bar" waited for the next start. So did the window buttons, tiling and shortcuts from a restored backup.
- **Undo after you pick a theme in Settings.** It did nothing. Now your look is back as it was.
- **The first automatic backup has your setup in it.** It used to be made before you had chosen anything, so
  going back to it on your first day undid your setup.
- **The Dock and Top Bar no longer cover What's new.** Bars that hide now slide away from it, as from any
  window, and it makes room for ones that stay. On a second screen with its own scaling, setup could also come
  out too big or too small. Not yet checked on a real PC with two screens.
- **Tiled windows keep clear of the Dock you see.** With a bigger icon size picked for one Dock style, or app
  names under the icons, a Dock set to never hide lay over them. A full-width Dock left a gap.
- **Start with Windows on a new Windows account.** The switch could be on with nothing starting Lens, because
  Windows had no list of sign-in programs there yet.
- **A theme and an accent colour together, in Lens Studio.** Your colour stays. The theme's own used to win.
- **Troubleshoot no longer calls normal memory a problem.** Its self-test held Lens to 250 MB. It now counts as
  Task Manager does, and compares with what your performance setting aims for. Lens also writes its memory to the
  log every hour.
- **The Tester Hub shows this version's list.** Everyone saw an example from November.
- **Links to a setting go to the setting.** The first time, Settings opened at the top of the page, and on
  a busy PC on Quick settings.
- **Timers and alarms show during Do Not Disturb.** Lens Timer's were held back.
- **Lens Voice with no speakers.** A talk could wait up to ten minutes for a voice nobody heard. Lens now
  shows the words and listens again. Marks like ’ ° é are no longer misread.
- **Backdrop Lab saves whole video loops on a slow PC.** A loop could come out empty.
- **Backdrop Lab keeps your living wallpaper options.** It opened with all of them off, so the next look
  you set turned off Follow the time of day and the others. Not yet checked on a real PC.
- **Lessons in the Guide tick themselves off.** Four steps never did: opening search, running a command
  in it, and telling or asking Lens Voice something.
- **Show me on the Dock and the Top Bar.** The words beside the ring no longer cover what it points at.
- **Contrast themes in Windows.** Switches show their knob, sliders show how far they are, and keys have
  an edge. The step you are on shows in a tour with a light theme too.
- **Scroll bars belong to the window.** Settings, Lens Command, Lens Magic, Lens Apps, Backdrop Lab and
  others drew a white bar with arrows in a dark window. With a contrast theme the bar is there again.
- **Settings with a screen reader.** A switch is read out with the line beside it, and a dial says its
  name and value once. The arrow keys take the focus along in a row of choices.
- **Afternoon Wall and Blue Hour Wall.** The stem of the leaf shadow no longer ends in a hard edge when the
  light is soft.
- **Lens Browser checks for unsafe sites and downloads.** Microsoft SmartScreen now checks the pages and
  downloads you open. Turn it off in Lens Browser's Settings › Privacy.
- **Long recordings survive.** Lens Snip writes the video in finished parts, so it plays even if Lens
  or your PC stops halfway. If a recording ends early, the bar says why and how much was saved. Not
  yet checked on a real PC.
- **A damaged file no longer costs you your tabs or settings.** Lens opens the last good copy of your
  tabs, bookmarks, page notes, feeds, window rules, clipboard history, Shelf and timers, and tells you
  once.
- **Lens waits for a busy settings file.** When another program holds one as Lens starts, Lens tries
  again for a moment and never saves over what it couldn't read.
- **Voice questions always end.** Yes, no or silence gives you the Dock back, and the Yes and No
  buttons above it take your click.
- **One message about a missing microphone.** Lens says it once instead of every few seconds, and
  tries again when you press the key.
- **Uninstall Lens completely leaves nothing behind.** It used to leave a small settings file and a
  registry key.
- **Lens Live closes only Lens.** Starting it no longer ends the Claude app's Lens tools or another
  program.
- **A frozen program no longer holds up Lens.** Tiling, window layouts, desktop icons and the wallpaper
  skip a window that has stopped answering, and Quit and sign-out put everything else back on time.
- **Lens holds up better when memory runs low.** It frees what it can, waits to show a large wallpaper
  until there's room, and stays open if Windows can't start one of its jobs.
- **Stop works at once.** Stop now works before the answer starts, and a long answer is no longer cut
  off after a few minutes.
- **Undo works while Pause agents is on.** So does Apply in Lens Studio.
- **Undo after a voice command no longer freezes the Dock.**
- **A busy page stays in view.** Lens Browser used to cover a page that was only busy or was asking you
  something. Now a small bar tells you, and Reload also works after the browser engine crashes.
- **Night light covers every screen.** It comes back after sleep, keeps your warmth on its schedule, and
  goes off when Lens closes, also after a crash.
- **Lens Chat keeps your message and the reply.** New skills and routine steps also stay while you type.
- **Do Not Disturb ends when you said.** An older timer no longer ends a newer one, and a focus round puts
  it back as it was even if Lens restarted in between.
- **Sign-in and payment windows open.** So do links that pass through an ad network. The tab you just left
  stays awake, and ~ and \ no longer zoom the page on a German or Swedish keyboard.
- **Windows go where you mean.** Switching to a window never minimises it, Snap and Tile use the screen
  you're on, and Show desktop brings windows back at their old size. A game opens on the screen you clicked it on,
  whatever you open meanwhile.
- **Window buttons act on a real click.** Slide off before letting go and nothing happens. Apps running
  as administrator keep their own buttons.
- **Dock icons keep their place** when you switch windows, and an app you unpin stays off the Dock.
- **Undo works after a theme.** Also after a theme made from your wallpaper, and after changing desktop
  groups.
- **Drag files in.** The Shelf and Lens Command take files you drop on them.
- **Alt+Tab in Overview goes to the right window**, however quick you are. In search lists, a mouse that
  isn't moving no longer changes what Enter opens.
- **Esc closes one thing at a time in Settings**, and a reminder can't be set for a time that has passed.
- **Music controls follow what's playing.** Scrolling starts from the volume you have now, and the bars
  keep moving after you switch to headphones.
- **Your wallpaper library keeps its favourites and tags** while it makes thumbnails. Picking a picture
  replaces a live scene, and Backdrop Lab stays sharp on lighter PCs.
- **Lens Mobile comes back by itself** when Wi-Fi is slow at start-up or your PC's address changes.
- **More AI apps at once.** Up to 32 can be connected, and any app after that is told Lens is full.
- **Lens asks less of your PC at rest.** Window buttons, window tracking, the desktop row and Lens's own
  checks wake your PC less often, also while a Lens app is open or a game covers the screen. A failed
  update check tries again within minutes.
- **Lens Browser does less while you read.** The orb rests behind your page, and a page that keeps
  changing its title no longer wakes the rest of Lens.

## [0.7.6] - 2026-12-23

Lens gets itself back after a crash, a freeze or low memory. Pause agents and Undo put you in charge of
what AI does, five looks redraw a whole desktop era, and Lens Mobile adds Claude mode.

### Added
- **Pause agents.** One switch stops Lens Magic and every connected app from using Lens until you
  resume. It's in the orb's right-click menu, on the "is controlling Lens" banner and on your phone,
  and it stays on after a restart. Whatever you do yourself still works.
- **Undo for what Lens Magic did.** Each step Lens can put back has its own Undo, and a finished run
  has Undo all. It covers the look, sound, brightness, windows and workspaces. Anything you changed
  since stays as you left it.
- **Restart Lens from the tray icon.** Right-click the Lens icon by the clock and choose Restart
  Lens. It works even when the Dock and Top Bar are gone: Lens puts Windows back, then starts fresh.
- **Skin kits.** Five looks now redraw a whole desktop era, not just its colours. Bevel 95 gives
  the taskbar a grey raised bar, a bevelled Start button and pressed-in app buttons. Meadow Blue
  gives it a blue bar and a green start pill. Sky Glass gives it smoked glass, a round orb and a
  show-desktop strip. Gel Candy turns the Dock into a glass shelf with a pinstripe Top Bar. Quiet
  Hills brings a black Top Bar and a flat dark Dock. The Launcher opens as each era's Start menu.
  A kit only draws: your settings and layout stay yours, and high contrast turns it off.
- **Lens Mobile does more from your phone.** A full gear with Simple and Advanced settings, a Light
  look, Lens Music on the Media tab (shuffle, repeat, lyrics, sleep timer, what you played, which
  player), and your PC's look changed from the phone with Undo. Pairing has its own short setup with
  the QR code, and the old Lens Remote is now part of Lens Mobile.
- **Claude mode on Lens Mobile.** When the Claude app is in front on your PC, the phone shows it as
  an app of its own: read the chat, send, stop, and answer Claude's questions and permission cards.
  It needs the Everything level.

### Changed
- **`Ctrl+Alt+Pause` now pauses agents, and resumes them when you press it again.** It used to stop
  them for ten seconds. `Esc` still stops whatever is running.
- **A frozen page no longer takes the Dock with it.** The Dock, Top Bar and desktop tab now have an
  engine of their own, apart from Backdrop, Settings and the rest. If a page there freezes or
  crashes, your Dock keeps working. It uses more memory than one engine for everything.
- **Approve with one press.** When Lens Magic, Lens Browser or a connected app needs your OK, one press is
  enough, payments included. A press in the card's first moment is ignored, so a card that appears under your pointer can't be
  approved by accident.
- **"Needs your OK" waits in the corner.** It slides in at the bottom right of the display you are
  on and leaves your keyboard where it was.
- **Lens Snip's side panel reads top to bottom.** Text comes first, with one Copy all, then Lens Magic,
  Private details and Frame. Panel buttons now look like buttons, and Select words on the image is
  one press.

### Fixed
- **Apps like Steam keep their own window buttons.** Lens's buttons sat over Steam's own ones and
  its account menu, sometimes in the wrong colour. Lens now leaves an app's buttons alone when it
  can't tell where they are or can't match the title bar, and its own are never wider than the
  app's. Apps that are slow to open still get Lens's buttons once they answer. Not yet checked on a
  real PC.
- **No window buttons over full-screen videos.** Lens's buttons go the moment a window goes full
  screen, on any display. Not yet checked on a real PC.
- **Videos in Lens Browser fill the whole screen.** A video's full-screen button used to fill only
  the tab. Press Esc to come back. Not yet checked on a real PC.
- **No grey marks around the Dock's search panel.** Its shadow was cut off, which drew a pale box
  around it on light windows.
- **Stop reaches an app that has gone quiet.** A connected app that was thinking when you pressed Stop
  could carry on afterwards. Now its next step is refused, and Stop everything on your phone reaches
  connected apps too.
- **Games open on the clicked screen.** Open a game, or Steam or Epic, from the Dock on one screen
  and the game's window goes there. Click a minimised game on another screen's Dock and it comes back
  on that screen. A game already running in full screen (not Borderless) stays where it is. The
  resolution is still the game's own setting: pick Borderless in its video settings to stop it
  changing your screen's resolution. Not yet tried with a real game.
- **A crash no longer leaves a dead page over your screen.** When memory or CPU spikes take Lens's
  pages down, each dead window steps out of the way at once and comes back when its page does,
  including the Docks on your other screens, which used to sit there showing an error page.
- **Lens recovers from a frozen engine by itself.** If the engine behind the Dock and Top Bar
  freezes instead of crashing, its windows get out of your way within seconds. Lens ends a frozen
  engine and loads its pages fresh, instead of reloading into it for hours. If the Dock and Top Bar
  still don't come back, Lens restarts itself after a couple of minutes, at most once in half an
  hour.
- **Lens waits for memory after a crash.** With under 1 GB left, it waits up to 3 minutes before
  opening again, instead of crashing again at once.
- Notifications no longer show a faint box behind them, and the empty space around them lets your
  clicks through.
- Notifications glide up to make room for a new one instead of jumping, and pointing at one keeps
  them all on screen.
- **Clicking the green button no longer closes your app.** While an app like VS Code or Chrome
  repainted its title bar, a click on green or yellow could land on the app's own buttons
  underneath, including Close. Now that click does what Lens's button does.
- A panel opened over VS Code's title bar no longer leaves a line across Lens's window buttons.
- **The selection bar is readable, stays put and only shows when you select.** Over a dark page its
  words were near-black on near-black; they now stand out with every Dock material. It no longer comes
  back for text you selected earlier, or pops up after you have started typing. It opens where you
  let go, fades in and out, and shows a tick when Copy worked. The grey box around it is gone.
- **Lens waits for you on a new PC.** Window styling and Lens's shortcuts start only once you finish
  or skip the setup, and the Windows taskbar stays until then. Lens only hides it while its
  guardian, the part that brings it back if Lens crashes, is running.
- **Quitting Lens always brings the taskbar back.** Quitting in the first seconds, while Lens was still
  starting, could leave the Windows taskbar hidden.
- **The source download is safer to open.** On a PC without developer tools, `Launch-Lens-UI.bat`
  installs the ready-made release instead of trying to build. It never runs as administrator, and
  it only closes a Lens started from its own folder.
- **Force quit leaves Windows alone.** Lens won't end Explorer, Windows' own processes or
  Windows Security, and a double-click on a power option no longer confirms it.
- **Backdrop can't take your desktop down.** When a Backdrop page fails, your Windows wallpaper
  shows straight away and Backdrop comes back by itself a little later, instead of reloading into
  the same crash and taking the Dock and Top Bar with it. If it keeps failing, it rests until the
  next start and says so. When your PC runs low on memory, Backdrop rests and gives its memory back
  until there is room again.
- **Lens starts again after a crash.** Once Windows is put back, Lens opens again by itself, but
  never after you or a script ended it on purpose. If it crashes twice in ten minutes, it stays
  closed so it can't loop.
- **No more dead strip across the bottom of your screens.** When Windows' desktop compositor
  crashes and restarts (it can when the PC runs out of memory), Lens's Dock could stop drawing and
  taking clicks until you ended Lens in Task Manager. Lens now notices the restart and starts fresh
  by itself within a few seconds.
- **A full disk no longer crashes Lens.** When there is no room left to write Lens's log, those
  lines are skipped and Lens keeps running. The log picks up again, and notes what it missed, once
  there is space.
- **Lens no longer freezes while it checks Spotify.** Checking your Spotify sign-in and loading
  what you played ran where every Lens window waits its turn, and on a busy PC held them all for
  up to 10 seconds.
- **Hold-to-talk keeps working.** On a PC short of memory, one press could switch hold-to-talk off
  until Lens restarted, and a missed key release could leave it listening.
- **Every Windows change keeps its way back.** Before Lens changes the accent colour, Print
  Screen, taskbar auto-hide, a folder's look or a system setting, it saves the full undo first.
  If it can't, it leaves Windows as it was. Window rules, clipboard exclusions, plugin data,
  templates and what you played are saved in full too.
- **The Dock and Top Bar come up on a slow start.** If Lens couldn't read your settings straight
  away, they stayed blank until you restarted Lens. Now they keep trying.
- **Clicks on the desktop no longer crash Explorer.** They used to read Explorer's icon list through
  a buffer that Lens freed while Explorer might still be writing to it. Lens now keeps one small
  buffer for as long as Explorer runs.
- **Lens restarts itself only when it should.** When Windows restarts its display engine
  (dwm.exe), Lens starts fresh only after seeing it twice in a row, never because a check failed.
  Lens isn't started again after a clean Quit, or while Windows is shutting down or signing out,
  and a Lens Browser tab that crashes no longer restarts Lens.
- **Your settings survive a busy disk.** When the settings file can't be read for a moment, Lens
  tries again, and if it still can't, it runs on the defaults without saving them over your
  settings. Settings backups and the equaliser's file are written whole, so a crash halfway can't
  leave them cut short.
- **Apps' title bars keep their light or dark look.** When Lens stops styling a window, it puts
  back the title bar colour the window had before, instead of switching it to Lens's.
- **A part of Lens that keeps crashing stops.** A page that crashed half a minute after every load
  reloaded for ever; now the third crash in ten minutes switches it off until Lens restarts, and a
  window Lens can't bring back is hidden instead of left over the desktop.
- **A Dock on another screen comes back.** If a screen's Dock couldn't be built, Lens tries again,
  waiting a little longer each time.
- **One Do Not Disturb.** The bell, the Calendar pane, Settings and Lens now share one switch.
  Opening the bell no longer turns Do Not Disturb back off after you set it elsewhere.
- **Next and previous tiling layout are Ctrl+Alt+Page Down and Ctrl+Alt+Page Up.** The old keys
  were the same ones that swap tiles.
- **/transcribe in Lens Command works again**, and the Dock's music visualizer rests while the Dock
  is hidden.
- **Your pointer stays smooth when the PC is short of memory.** Lens's mouse watcher now answers
  first under load, and if Windows still finds it too slow three times in ten minutes, Lens leaves
  the mouse to Windows for five minutes instead of slowing every move again. When the watcher
  misses events, a drag in progress ends, so a window no longer follows the pointer after a missed
  release. The keyboard gets the same care: a key watcher Windows keeps dropping rests too, and a
  missed Alt release no longer opens Lens's Alt+Tab on a plain Tab. Keys that always reach Windows,
  like Ctrl+Shift+Esc, also pass when you let go of them.
- **Moving wallpapers stay put on every screen.** With more than one screen, the Lens wallpaper
  could shift off its screen, vanish behind the Windows wallpaper, or flash white on a side screen
  after a game changed resolution or a screen woke at another size. Lens now checks each screen's
  wallpaper once a second and puts it back if Windows moved it, never parents it into one of the
  hidden desktop layers Windows 11 keeps around, and shows a new screen's wallpaper only once it
  has drawn. Wallpapers on other screens also rest straight away when a window already covers
  them, the PC is locked or idle, and the main wallpaper pauses for its own screen rather than the
  primary one. Changing a wallpaper setting no longer redraws every screen.
- **A game in full screen keeps its screen to itself.** The Dock and Top Bar on the screen a game
  fills stay hidden and don't come out at the edge, so a stray click on them can't knock the game
  out of full screen (Rocket League minimised and came back on another screen). The Docks and bars
  on your other screens work as usual.
- **Accessibility and Privacy are in the Simple sidebar.** New users start in Simple, and these two
  pages no longer fold away under More.
- **One switch fewer in Windows & Keys.** "Create rarely used windows on demand" sits with
  Performance now, and only shows for Balanced and Full, since Light already does it.
- **A layout tiles minimised windows.** With every window minimised, 50/50 and the other layouts
  bring them back and arrange them instead of saying there is nothing to tile.
- **The address bar stays open on a new tab.** Pressing + on the Lens Browser start page left the
  address bar closed a moment after it opened.

## [0.7.4] - 2026-12-14

A quick fix-up of 0.7.3.

### Added
- **Lens Snip can record.** Record an area, a window or the whole screen for talk-over
  walkthroughs, with your voice on by default and a ripple where you click. Lens gets ffmpeg for
  you in one tap. When you stop, you can open the video, show it in its folder or trim it.

### Fixed
- **Settings opens the first time you ask, on the page you asked for.** Pressing the gear (or the
  tray's Lens Control Center) while Settings was still loading could open and close it again, leave
  it on screen but see-through, or need about three presses. Every press now waits for Settings to
  be ready and only the last one counts. A link to a page of Settings (Lens Music, search, updates)
  that arrived while Settings was loading now opens that page instead of Quick settings. Same with
  "Create rarely used windows on demand" on or off, and on Light, Balanced and Full.
- **Full-screen games stay put.** A game in exclusive full screen that changes your screen's
  resolution (Rocket League at 1920x1080 on a 2560x1600 screen) no longer makes Lens rebuild its
  Docks and re-place its bars while the game runs. A Dock shown then took the front, so the game
  minimised and came back on another screen. Lens now waits until the game leaves the front and
  the screens hold still, never shows its bars over a game, and never moves a game's first window.
- **Alt+drag is smoother.** Dragging a window onto a screen with other scaling keeps it under the
  pointer. Restoring a maximised window by dragging no longer stalls, which could switch Alt+drag
  off for a minute and let the click through. Letting go of Alt before the mouse button no longer
  opens the app's menu, and holding still mid-drag no longer drops the window after 8 seconds.
- **Lens Browser and Quick settings open cleanly.** Lens Browser no longer flashes white when it
  opens: it starts in the colour it last showed, with a placeholder until the page is ready. Quick
  settings opens straight on the tab you asked for, instead of showing the last one first.

## [0.7.3] - 2026-12-12

Faster and lighter: on a test PC with three screens, Lens's memory at rest went from about 880 MB to
about 450 MB (Balanced) or 360 MB (Light). The installer is code-signed, so Windows' "Windows
protected your PC" screen names the publisher; while Lens is new it may still show it the first
time: choose **More info**, then **Run anyway**.

### Added
- **Uninstall Lens completely.** One click in the Start menu (Lens folder), beside lens-ui.exe in
  the install folder, or in Settings › Back up & restore. Lens closes, Windows gets its taskbar,
  desktop icons and wallpaper back, and Lens is removed with everything it saved, including
  Lens Browser data and logs. It asks first and can keep a backup of your settings in Documents.

### Changed
- **Lens has one headline: the everything open-source desktop.** The installer's welcome panel,
  setup's welcome, About Lens, the credits reel, the winget listing and the app's metadata say it
  the same way, and About Lens and the app's homepage link to lensdesktop.com.
- **More ways to set up the Top Bar** (Settings › Dock & Bar › Top Bar, and a Top Bar card in
  Simple): take any part off the bar (Launcher, All windows, Desktops, Notifications, Keyboard,
  Battery, Wi-Fi, Volume, Clock; Quick settings stays, and "Show all" brings everything back); the
  clock as date and time or time only, in 12 or 24 hours, at the right or in the middle; the
  see-through ring around the pointer in any size from 24 to 96 px, as clear as you like, with or
  without its light edge; how close to the top edge the pointer must come to bring the bar back
  (1 to 24 px), and how far below it you can go before it starts to hide; and a rim of its own.
  Its keys grow with a taller bar.
- **The Top Bar's search pill is off at first, for a cleaner bar.** Turn it on in Settings › Dock &
  Bar › Top Bar › Search. Alt+Space and the Dock's search key always search.
- **Lens Music: a live cover and a new Home.** Now playing in the right column is a big cover that
  drifts slowly, with bars and a glow that move with your speakers' volume level (one number; no
  sound is recorded). It holds still when paused, with reduced motion or on Light; turn it off in
  Settings › Music › Live cover. Home greets you and opens with quick tiles (Liked songs, pins,
  playlists, recent albums), one album picked for you and a Rediscover row. Shuffle, Repeat and the
  window buttons sit higher, near the top edge.
- **Lens uses less memory: its pages share one engine.** Lens's own windows (Dock, Top Bar,
  Settings and the rest) now share one WebView2 renderer instead of one each. Turn it off in
  Settings › Windows & Keys › "Lens pages share one engine"; Safe Mode turns it off too.
- **Performance: Auto, Light, Balanced or Full** (Settings › Windows & Keys). Auto picks Light on
  PCs with 8 GB of memory or less, 4 processor threads or fewer, or no graphics driver (a virtual
  machine, or Windows' basic display adapter). Light opens rarely used windows
  the first time you use them, closes hidden ones after 10 minutes, and runs a moving wallpaper at
  15 frames a second at most.
- **Moving wallpapers rest when nobody can see them:** when windows cover the screen together (not
  only one maximised window), while the screen is locked, and after a while without keyboard or
  mouse use (2 minutes on Light, 10 on Balanced, never on Full). A game controller left plugged in
  no longer keeps it moving. Idle mode's own scene keeps playing.
- **The Dock and Top Bar watcher wakes less** while the pointer rests away from the screen edges.
- **Lens's window buttons listen only for what they use.** They used to wake for every menu, click,
  scroll and focus change in every app; now only for windows opening, closing, moving and
  changing focus.
- **The music player moves where it counts.** On Balanced its bars move on the main screen's Dock
  only (other screens' bars hold still), and a long song title scrolls through once, then rests.
  Light holds the bars still; Full moves everything on every screen, as before.

### Fixed
- **Tidy desktop no longer turns the desktop black.** On Windows 11 24H2 the wallpaper is drawn
  through the same part of Windows that holds the desktop icons, and Lens hid all of it. Lens now
  hides only the icons, as Windows' own "Show desktop icons" does. Tuck away had the same bug.
- **Lens Apps has window buttons, and Esc closes it.** After setup it opened over the Top Bar and
  the Dock with no way to close it. It now opens in the middle of the screen, clear of both, and so
  do Lens Cleaner and Lens Studio when they don't fit where they were.
- **Lens Browser opens in the middle of the screen**, as big as the space between the Top Bar and
  the Dock allows, instead of small in the top-left corner under the Top Bar.
- **Setup's Lens Browser page is ready when you get to it.** On a slower PC it stood blank for
  about 5 seconds; it now starts loading on the page before.
- **Lens Browser shows in your window lists.** The Top Bar's window view and Quick Settings showed
  no windows while it was open, and the Monitor's window list and the Dock's search left it out.
  They now list it, and Lens's other app windows, like any app's window. The Dock still shows it
  on its own pin.
- **A PC with no Wi-Fi shows a network key.** On a wired desktop the Top Bar showed a Wi-Fi icon
  and Settings said Wi-Fi was "On"; it now says "No adapter".
- **One Windows desktop isn't reported as an error.** A fresh PC has never made a second desktop,
  and the Desktop page said Windows' desktops "could not be read". It now says how to add one.
- **Alt+Space opens a search you can type in.** With the Top Bar's search off, it showed the
  results panel with no box to type in; it now opens the Dock's search, and a second press closes
  it. Lens Magic's Search button goes to the same place.
- **Lens Command works with Lens Magic off.** Typing went to the Ask box, which needs Lens Magic;
  it now starts in Do, so sums, "open spotify", "timer 5 minutes" and / commands work. A click
  away or one Esc closes it. A sum like 12*7 answers at once instead of staying on "Thinking…".
- **Closing Lens Studio stops it.** Backdrop Lab kept drawing after its window closed, up to 80% of
  a PC with no graphics driver, until Lens restarted. Closing it now closes the window, and it
  opens again in about a second. Closing during "Try 10 s" puts your wallpaper back.
- **Search finds Lens's own apps and Settings pages.** "music" and "snip" found nothing of Lens's;
  Lens Music, Lens Snip, Lens Browser and the Settings pages now show up.
- **New windows open below the Top Bar.** On a fresh PC, Notepad and other apps opened with their
  title bar under the bar, out of reach. Lens moves a new window just below it.
- **Tuck away leaves no picture of your icons behind.** Hiding the desktop icons now repaints the
  desktop, so a still image of them no longer stays until something else redraws it.
- **A power cut can't empty Lens's start record.** The file Lens uses to notice failed starts is
  written whole or not at all.
- **Setup says what it will change.** "Changes Windows" no longer says everything there is off
  (Hide the Windows taskbar arrives ticked), and Search says where it is now: Alt+Space, or the
  Dock's search key.
- **Lens Music follows your theme's accent.** It read every theme's accent as white, so its
  switches, chips and highlights never took the theme's colour; a theme or accent change now
  shows at once, without reopening Lens Music.
- **The Dock's music player no longer covers your apps.** On a narrow Dock (a small screen, big
  icons or many apps) the player sat on top of the app icons. The Dock now measures itself and makes
  room: the player moves to the bar's empty side, then shortens to the cover, play and next, then
  folds into one key.
- **Lens Music looks right on light themes.** Its lines, chips and highlights were white, so they
  vanished on a light theme, and the cover's colours soaked the header until dark text was hard to
  read. They now follow the theme, and the cover only tints the header.
- **Settings no longer flashes and closes itself the first time you open it.** Settings is built
  the first time you use it; a second press while it was being built showed it half-ready, then
  the first press closed it again, and the Dock's gear went out and on again. Presses while it
  builds now join the first one, and the gear stays lit until Settings arrives.
- **The Dock, Top Bar and Settings no longer vanish and come back during short freezes.** Lens
  stepped its windows aside after 3 seconds without an answer from its main thread; most freezes
  on a real PC were 2.5 to 5.6 seconds while Lens was starting, so the Dock flashed every time. It
  now waits 6 seconds (12 while starting).
- **A Dock no longer slides away under the pointer right after it appears** (another screen's
  Dock lost track of where it was for a moment after each reveal), and **a Dock menu no longer
  closes while the pointer is on it** when Windows hands the front to a different window.
- **The Lens Music player no longer runs under the system pill** in the Split Dock on smaller
  screens or with big icons, and **no longer runs over the Desktops strip** in the Top Bar on
  screens 1280 px wide or less.
- **New check: nothing in the Dock or Top Bar is clipped, squashed, cut off or overlapping**, in
  every Dock style at every edge, at common screen sizes, with music playing or not, light and
  dark (171 renders, tools/robust/fidelity.mjs). It fails the build on the kind of crush the
  Dock's music player had in 0.7.1.
- **A game controller left plugged in no longer makes Lens re-install its keyboard hook every
  6 seconds.** Some controllers report many times a second even lying still; Lens took that for a
  keyboard hook Windows had dropped. It now refreshes the hook once and waits for real typing.
- **Report a problem: Send works.** Reports went to an address that never resolved, so Send
  failed with "Couldn't reach the report service"; they now go to the live relay.
- **Selection bar shows in maximised apps again.** Lens counted any maximised window (a browser,
  an editor) as a full-screen game and never offered the bar there; only true full-screen apps
  (games, video) are skipped now. It no longer fades on its own while the pointer stays still or
  rests by it; it fades after you move on (or right away if you move far off, click, type or scroll).
- **Selection bar is ticked in first-run setup** (Recommended), so new installs have it on;
  untick it there or turn it off in Settings › Lens Magic › Selection bar.
- **Layout Undo works again.** Undo after picking a desktop layout puts the one before back.
- **New users' Settings open in Simple**, as setup promises, not in Advanced.
- **First-run setup fills the whole screen, taskbar included.** It sits above the Windows taskbar
  until you finish, so its Back and Next stay in view and nothing of Windows shows round it.
- **Hide the Windows taskbar is a choice in first-run setup.** It shows on the Choose page, ticked;
  untick it to keep the taskbar. Change it later in Settings › Dock & Bar.
- **The Windows-style Dock's music player no longer covers the apps** beside it.
- **Lens Browser's tab count matches the list** in the side panel.
- **Uninstalling asks Lens to quit first.** The uninstaller used to end Lens by force; now Lens
  quits by itself and is only ended if it doesn't.
- **Installing a second Lens leaves the running one alone.** Installing to another folder while
  Lens runs no longer brings the Windows taskbar back under it, and uninstalling that copy no
  longer ends the running Lens or undoes its changes.
- **Starting a second Lens says so.** Opening a Lens from another folder while one runs used to
  do nothing visible; it now asks to close the running Lens and start the new one.
- **"Delete the application data" leaves nothing behind.** It now also removes Lens's helper
  folder in Local AppData, its temporary files, the tools it downloaded and its registry key.
- **Removing the .msi install gives Windows back.** It used to leave the taskbar, Start with
  Windows and the right-click entries as Lens had them.

## [0.7.2] - 2026-12-11

The first beta for people outside the team. Windows may show **"Windows protected your PC"**
(SmartScreen) the first time you run the installer, because the installer is new and not yet
widely downloaded: choose **More info**, then **Run anyway**.

### Known gaps
- **Lens Browser doesn't do these yet:** a private window, browser extensions, or a second
  browser window.
- **Updating closes Lens by force.** The installer ends a running Lens without asking it to quit
  first, so anything unsaved in a Lens window is lost. Quit Lens before updating to be safe.

### Changed
- **Website: Backdrop Lab, a Features page and install help.** The home page runs the real
  Backdrop Lab, every feature has its own place on features.html, and the download page shows
  the SmartScreen steps and the installer's SHA-256.
- **Website: Forum and Chat are off the site for now.** They are gone from the header and their pages
  are no longer published. The code stays: building the site with `LENS_SITE_COMMUNITY=1` brings both back.

### Added
- **Your settings are backed up by themselves.** Once a day, and whenever Lens starts as a new
  version, Lens saves a backup of your settings to `%APPDATA%\LensUI\backups\auto`. The newest
  seven are kept. In Settings, Backup and restore has **Use the newest** to go back to one.
- **Give Windows back.** A Start menu link (and `lens-ui.exe --give-windows-back`) that closes
  Lens and puts back your taskbar, desktop icons and wallpaper. **Lens in Safe Mode** sits beside
  it. Remove all Lens changes takes both away.
- **`lens-ui.exe --quit`** asks a running Lens to quit cleanly, for scripts.
- **Why Lens ended.** Every exit is recorded in `%APPDATA%\LensUI\crashes\exits.log`, and a
  frozen Lens you choose to close leaves a crash dump there first.
- **docs/SAFETY_PROTOCOL.md**: the six safety segments, the start and quit order, and what
  happens however Lens ends.

### Fixed
- **Lens Browser: closing a tab goes to the tab beside it, never a pinned tab.** Open pinned
  tabs have a ×, you choose where pinned tabs and a new bookmarks bar show, and the Pinned side
  now saves.
- **The Top Bar calendar fits and its reminders fire.** It opens at the top under the Top Bar,
  reminders and the Focus timer pop up even when the calendar is closed, and the bell turns
  Do Not Disturb on for real.
- **Lens Snip has no grip on the picture.** Drag the snip into another app with the Select tool.
- **A clean start at sign-in.** While "Start Lens?" is on screen nothing else of Lens runs: no
  hooks, keys, tray icon, wallpaper or services, only the Dock and Top Bar loading out of sight.
  Not now leaves Windows exactly as it was. The wallpaper and the desktop row now change in the
  same moment as the Dock appears, never seconds before.
- **Start with Windows off means off.** A sign-in entry left by an older or another copy of Lens is
  removed and that start stops before anything shows. Older entries get the sign-in flag, so they
  wait for the desktop and ask first.
- **A fresh Lens opens its setup first, full screen.** The Dock, Top Bar and wallpaper come on
  screen once, after Finish, in the colours and layout just picked. Setup now mentions that Lens
  asks before starting with Windows, and that Lens Browser brings your sign-ins along.
- **No second ask after an update.** Restart to update at a sign-in start brings the new Lens
  straight up.
- **Windows Mesh uses Windows-style window buttons** (minimise, maximise, close on the right),
  not the coloured Mac circles.
- **Lens's own buttons inside web pages can't carry a script link.** Links built by Lens refuse
  `javascript:` and similar addresses, and SVG animation that could set one.
- **Your taskbar comes back out of auto-hide after a crash.** When Lens died and started again,
  the new Lens could take Lens's own auto-hide for yours and keep the taskbar hidden for good.
  Lens now marks the auto-hide it turns on, every way back turns it off, and a PC already caught
  by this is healed once.
- **The guardian survives Lens Live restarts.** Under `tauri dev` the guardian shared the job that
  ends Lens on every rebuild, so nothing put Windows back until the next Lens started. Explorer
  now starts it when that job won't let it go.
- **The guardian never gives up.** If the process that puts Windows back ends while Lens runs,
  Lens starts another after 2, 5, 15 and then every 60 s, and logs why it ended.
- **The sign-in repair stays in place.** While Lens has changed anything outside itself, the entry
  that puts Windows back at the next sign-in is checked every 15 s and written again if removed.
- **A frozen Lens steps out of the way.** After 3 s without an answer, every Lens window is hidden
  from view until Lens answers again.
- **Helper programs end with Lens.** whisper, ffmpeg, yt-dlp and the other programs Lens starts
  for its work end when Lens ends, however it ends. Apps you open from Lens keep running.
- **No click or stuck headset when Lens quits.** Lens's sounds close their audio output shortly
  after they play and fade out first on Quit; Voice stops before the windows go, and the
  microphone never opens before Lens is on screen.
- **Lens comes back if WebView2's browser process dies.** Every Lens page went with it and the
  taskbar stayed hidden, so the desktop had no Dock and no taskbar. Lens now switches to a fresh
  Lens, or quits so Windows comes back.
- **Scripts ask Lens to quit before forcing it.** The launch, build and live scripts, and the
  test suites, no longer end the Lens you are using by force.
- Docks on other displays no longer repeat theme switches, Magic jobs or file opens.
- Files you drop open only from the Dock they land on, and running apps that aren't pinned can be reordered again.
- A snip closes when a display changes, and each snip opens a fresh editor.
- Clipboard history loads without slowing start, and links that run script paste as plain text.
- Lens Magic checks with you before sending to the cloud when privacy is set to ask each time, and checks the pages it reads.
- The word-learning card shows on YouTube and Gmail.
- Page notes keep what you type.
- The desktop tab sits in the right place after you close the drawer mid-switch, and an organiser undo that couldn't finish can be tried again.
- Esc closes Overview and the desktop row's menu, and Do not disturb no longer hides a timer you set.
- Quick settings shows window pictures every time it opens, and Settings reads CPU numbers only on the Tasks page.
- Lens Mobile turns back on after a Wi-Fi change, and a phone you removed stays removed.
- Voice uses a new model or language straight away, and the mic test closes the microphone on its own.
- Backdrop Lab frees memory after an export, and pointer effects run lighter.
- The cleaner checks where a file really is before removing it, and never removes a folder that holds a protected one.
- Leftover folders after an uninstall are never a shared Windows folder.
- Lens's website stops its Magic Mouse demo while it's off screen, and an older saved look can no longer stop the page header.

### Removed
- **Lens Arcade is hidden for now.** Settings › Lens Mobile, Lens Apps' Games, the setup, the
  Guide, Lens Magic and the phone's Play tab no longer show it. Its games are kept and come back
  with it.

## [0.7.1] - 2026-12-10

### Added
- **Website: Forum and Chat.** Two new tabs on the site.
  The Forum page is the same forum as in the app: once the Lens server is live and the site is built
  with its address, people read and post there, signed in with a Lens ID kept in their browser. Until
  then it is a preview on sample topics that calls no server. Chat shows the real Lens Chat with
  sample character chats and its looks.
- **Richer Lens Music album pages and lists.** Album pages show the genre, how long ago it came out
  and the length, with Play on Spotify (when connected) or Open in the app it plays in, and Add to
  put the whole album in a playlist. Lists get find and sort, a "…" menu on every song, the moving
  bars on the song playing now, and featured artists under a track's title. Pins show their cover,
  the side column can show the lyrics beside any page, and Alt+Left/Right or the mouse's side
  keys go back and forward.
- **The now-playing box in Lens Music is clickable.** The box takes you to the playing song; the
  album and artist names under the title open their pages.
- **Build Lens with your own AI.** A guide (docs/BUILD_WITH_AI.md and the site's Build page) for
  adding to Lens with the AI you already use: fork, make the change, run `bun run contrib:check`,
  and open a pull request. Contributors are credited in CONTRIBUTORS.md, and shared looks, desks
  and plugins can carry who made them. A check on every pull request runs the same steps.
- **Pair tabs in Lens Browser.** Drop a tab on another tab in the side pane to show the two side
  by side.
- **Lens in YouTube's player.** A Lens button in YouTube's player controls opens the video's
  transcript, downloads and more.

### Changed
- **Dock styles in Appearance.** Settings › Appearance now shows the eight Dock styles (Floating,
  Slim, Taskbar, Studio, Minimal, Split, Islands, Unified) right above the Dock materials, in
  Simple and Advanced, as one "Dock style and material" card. Each style is a small Dock on a
  wallpaper with a line saying what it is; materials and rims sit six to a row. Dock & Bar shows
  the same style cards. Not yet checked on a real PC.
- **Top Bar: no tray arrow.** The small ^ that opened the Windows tray is off by default. Turn it
  back on in Settings › Dock & Bar › Top Bar › Tray key. With the Windows taskbar hidden, Quick
  Settings shows System tray › Show, so the tray stays one click away.
- **Lens Mobile looks like the rest of Lens.** Matte raised keys, recessed fields, fill-bar sliders,
  the real Lens mark and Lens's own motion on every phone screen, and it reconnects by itself after
  the phone sleeps. The website phone and the README picture show the same.
- **Right-click menus end with Lens.** The Dock, launcher, desktop row and Shelf menus end with
  the Lens section.
- **Tours and tips match your Dock.** They wear your Dock's material and raised keys.

### Fixed
- **Forum: the first topic.** Boards read before signing in said nobody could post, so New topic
  offered no board to someone who had not posted yet. Lens now asks again as you when you press it.
- **Selection bar in maximised apps.** With the Windows taskbar hidden, a maximised window was
  taken for a fullscreen app and Lens paused its input hooks there, so the selection bar never
  showed. Only true fullscreen pauses them now.
- **Lens Music in the installed app now looks like it was designed.** The app loaded Music's layout
  fixes before its base styles, so the player bar overlapped the heart, the corners didn't match
  Windows' rounding and the window buttons sat off. Fixed for good, plus: no swatches behind
  Shuffle and Repeat, window buttons 16 px from the edge, the Lens orb tucked into the corner, hover
  on every left-pane row, and pages, lists and side columns that glide in.
- **Lens Browser's right-click menu always shows.** On selected text, and on sites like YouTube
  and Google, a right-click could open no menu at all. Now a menu always opens, and it no longer
  closes by itself as it appears.
- Quick settings says when it can't read your screens' brightness instead of "Reading your screens…" forever, and its volume bars use your accent colour.
- Overview puts apps with one window side by side, so every window fits on screen.
- Snip's messages sit over the picture, not the side panel, and a save names the file instead of its whole path.
- Settings summary tiles show full names like "Animation effects" on narrow windows.
- Setup says widgets are an early preview that appears after you turn on Tester mode, instead of pointing at a page you couldn't see.
- Lens Browser's Most used tiles read "stripe" or "ycombinator", not "dashboard.…", and Gmail, Docs and sites on GitHub Pages each keep their own name.
- Plainer labels: Task Manager, Your PC, How your PC is doing.

### Removed
- **No play counts in Lens Music's library.** Songs, Home's most played, an artist's top songs and
  album track lists no longer show "N plays" or when you last played a song. Recent still says
  where and when.

## [0.7.0] - 2026-12-09

The first Lens for testers who didn't build it. There was no 0.6.0 release, so 0.7.0 carries
everything made since 0.5.1. The installer isn't code-signed yet: if Windows says "Windows
protected your PC", choose More info › Run anyway. Install from the `.exe` on the release page.

### Added
- **Lens Chat looks.** A chat can wear its own theme: 25 to pick from (Paper, Midnight, Terminal,
  Bevel 95 and more), or match your desktop. Make it yours with your bubble colour, bubble shape,
  spacing, text size and backdrop; more options are one press away. A look can be for every chat or
  just one, saved as your own, and copied to send to someone. Text stays readable on any colours.
  More options covers 27 things: gradient bubbles, corner size, shadows, nine backdrops, the
  message box, your one-press reaction and more. Lens Studio edits the same look.
  Press the palette key at the top of a chat. Not yet checked on a real PC.
- **Lens Forum** (hidden until the Lens server is live). Boards, topics, answers, polls and
  reports inside Lens, signed in with your Lens ID: no email, no password. Built with its server
  (`tools/lens-server`) and the mailbox Lens Chat will use between people. Nothing is online yet.
- **Lens ID setup and pictures.** One sheet says what a Lens ID is, takes your name and a picture
  (a colour or a small photo), and makes it. Your picture travels in your ID, so the forum shows
  it beside your posts with no upload. Shown in Lens Forum for now. Not yet checked on a real PC.
- **Lyric cards.** In Lens Music's lyrics, press Lyric card or right-click a line to copy a square
  picture of it over the song's cover, ready to paste anywhere. Made on your PC.
- **Choose how Lens Music looks.** Settings › Music › Appearance: take the accent from the cover or
  your theme, a background from the cover, your theme or plain, and the size of everything. Under
  Tweaks: the type, cover corners, song row spacing, and which panes it opens with.
- **Search suggestions in Lens Music.** As you type, the left pane's search suggests artists,
  albums, playlists and songs you've played on this PC. Before you type, it shows your recent searches
  and what played lately. Nothing leaves your PC.
- **Playlists and folders in Lens Music.** Press + in the left pane to make a playlist. It opens
  ready for a name, a picture and songs: search what you've played and press Add, drag any song onto
  it, or add the song that's playing. Group playlists in folders. With Spotify connected, Play on
  Spotify plays the whole list in order. Without it, each song opens where it played.
- **Hands-free, a new Settings page.** Camera gestures and Voice now sit together, the two ways to
  use the PC without touching it. Lens Mobile keeps the phone remote and the Arcade, and Lens Magic
  points to the new page. Old links and searches still find both.
- **Setup covers all of Lens.** A new How Lens works page shows where things are: the orb,
  Settings, the Guide, Search, Help & Feedback. One Choose page holds the rest of Lens in four
  groups: Recommended (ticked for you), Optional, Changes Windows, and features with a setup of
  their own (camera gestures, voice, AI, Lens Mobile, window styling), which open one at a time
  after Finish. Music, Magic Mouse and AI can be turned on right beside their demos, and Make your
  desktop starts with a layout. Every page can still be skipped. Not yet checked on a real PC.
- **Liquid glass.** A new Dock material, Liquid: clear glass that shows your wallpaper softly frosted,
  with light along its edges. The Top Bar, Quick settings, the Launcher, search, menus and Settings
  wear it too. It tints itself for your wallpaper so text stays readable, and turns to a frosted
  solid when Windows' transparency effects are off. No live blur, so it costs nothing at rest.
  Pick Glass in Settings › Dock & Bar. Frost became Liquid. Not yet checked on a real PC.
- **Desktop layouts.** Settings › Dock & Bar now opens with six layouts: Lens, Mac-style,
  Windows-style, Classic Windows, Linux-style and Linux panel. One click moves the Dock, the Top Bar,
  the clock and the window buttons; your theme, apps and wallpaper stay as they are, and Undo is
  under the row. Looks offer the layout they were drawn for. Not yet checked on a real PC.
- **Windows-style window buttons.** The Windows looks and Bevel 95 use square minimise, maximise and
  close buttons, each drawn for its look: grey raised boxes, blue gel, a glass strip. Other apps keep
  the buttons Windows gives them.
- **A setup for camera gestures.** Turn camera gestures on and a short full-screen setup walks
  you through it: check your camera, then try each move (wake, swipes, pinch, point and fist) and
  watch it tick. Pick when the camera may be on, and Finish turns gestures on. Not yet checked on a
  real PC.
- **A setup for voice.** The same full-screen setup for voice: get the speech engine, check your
  microphone, pick how to start a command, then try real commands and see what you can say.
- **Carry the Desktop tab anywhere.** Drag it onto any screen. It lights the side it will stick
  to before you let go, or hold Shift to drop it exactly where it is. Arrow keys move it, Home puts it
  back, and so does "Put the tab back" in its drawer. The drawer now unfolds out of the tab and folds
  back into it, and the tab's arrow points the way it opens.
- **Report a problem needs no account.** One box and a Send button in Settings › Help & Feedback.
  It goes privately to Campton when you press Send, and "See exactly what's sent" shows every word
  first. Open on GitHub, Copy and Save are still there.
- **Anything you hide has a way back.** The music pill folds to a small note you can press. Hidden
  tips, Dashboard cards and widgets each have a way to show them again, in the same spot and in
  Settings.
- **Site studio in Lens Browser.** Design a one-page site on this PC and save it as HTML or a zip
  to Downloads. Nothing is uploaded.
- **Lens Music fits any window size.** Drag its edges and corners to resize it. The player bar
  makes room as the window narrows: the volume folds into its icon and the less used keys move into
  More, so nothing overlaps. Every icon button says what it does when you point at it. The left pane
  reads Home, Liked and Recent, with your library below, and the Lens orb at the bottom left opens
  Music's settings. Lyrics and the side column now sit on the player bar. Right-click the stage for
  the sidebar, full screen and the mini player. The corners are round with no light edge showing.
- **A feedback page on the website.** Pick Bug or Idea, write a sentence, send it. Lens
  reads it within a minute, sorts it and replies on the issue. Below the box,
  see what's being fixed lately, live from GitHub. Nothing is sent until you press Send. In Lens, the
  bug button at the top right of Settings opens Report a problem from any page.
- **Feedback in Mission Control** (dev build). Every report Lens said yes or no to, with its
  reason. Agree or overrule: a yes puts a bug on the fix round or an idea on the plan.
- **The Lens orb sits at the top left and opens Lens Browser.** Click it and Lens Browser flies out
  of the orb; click again and it goes back in. Your widgets, apps and Ask Lens live on Lens
  Browser's new tab, and the old Dashboard window is gone (Home is one setting away).
  Right-click the orb for the Lens menu: About Lens, Settings, Lens Store, Ask Lens, Force quit,
  Sleep, Restart, Shut down, Lock and Sign out. Restart, Shut down and Sign out ask for a second
  click.
- **Lens Browser is the hub.** One left pane with your tabs, chats in the middle and real site
  icons. Pick any layout (six presets, or set every control yourself), put the tab row above or
  under, size the pane by dragging, and arrange a new tab with stars, a clock, a note and
  widgets. Your colours and looks can be shared as `.lenstheme` files. Pinned tabs sit as icons in
  the tab row, split view holds up to four tabs, and the tab menu folds out.
- **Chat with your tabs.** In Lens Browser's chat, @ a tab, a file or your history, start a skill
  with /, keep Notes for Lens, queue asks, tidy tabs with /organise and save a chat with /export.
  The + key opens Lens docs and asks with your own AI subscription.
- **Lens Browser does what Chrome does.** One right-click menu that fits what you clicked,
  Chrome's shortcuts, a command palette, find, tab tools, bookmark tiles, drag to reorder, and
  your passwords brought over during setup. Learn words in another language while you browse, or
  translate a page in place.
- **Lens Browser is lighter.** Pages load reliably, tabs you aren't looking at freeze, the ad and
  tracker filter is cheaper, and picture in picture appears only while something plays.
- **Lens Magic has a place to work.** Asks run in the Workroom, with living notes. Lens
  offers "Keep this in mind?" when something is worth remembering, and you choose.
- **Lens Chat.** Chats with named characters, each with its own AI, in Lens's matte style, plus
  projects, files, coding and setup slides.
- **Your desktop as one row.** Folders, apps, pictures and documents line up at the top left; pin
  anything to it.
- **Lens Snip, calmer.** A quieter editor, one key to snip, and an option to use it instead of
  Snipping Tool.
- **Camera gestures (preview).** Pinch to change the volume, add your own actions, and see hints.
  Off until you turn it on. A card above the Dock shows what Lens sees and names each move it ran.
  Lens draws your hand as a stick figure, never your picture, uses your USB webcam by default and
  lets you pick the camera. Only your hand counts: someone walking past does nothing, "Where you
  sit" teaches Lens your spot, and "Always looking" skips the wake palm.
- **The Guide keeps up by itself.** Every feature is in the Guide and Lens Magic knows them all.
  Spotlight tours show you around, and a one-minute desktop tour is offered at the end of setup.
- **"Start Lens?" at sign-in.** A card in the Dock's finish asks before Lens takes over; Lens loads
  quietly behind it.
- **Lens Music, redrawn.** A rail with search, Lyrics, Played before, Liked and every app that is
  playing; a stage tinted from the artwork; a floating control bar; and a Now playing column. Drag
  the window, close it, and see each thing once.
- **Lens Chat does what it says.** It shows ready only when your AI really is, page tasks bring
  the page forward with their OK cards on top, and it can act on this PC through Lens Magic. Pick
  a model in one click.
- **Lens ID (first part).** An identity made on your PC, with no email, password or server: keys
  sealed by Windows, a signed profile and a card you can share. More comes in later releases.
- **Plugins in Lens Apps.** Lens Apps now has a left rail with seven sections: Overview, Apps,
  Plugins, Games, Wallpapers, Themes and Library. Plugins are small additions to Lens for the Top
  Bar, the Dock and the Widget Drawer. Eight made by Campton are ready to add: Clock, CPU & Memory,
  Pomodoro, Now Playing, Quick Note, World Clock, Countdown and Day Progress. Each row says where it
  shows and what it can reach before you press Add, and the same switch turns it off. The Overview
  leads with ThumbDesk, made by Campton, and a short list of Picks; Games opens Lens Arcade, Themes
  shows the twelve looks in their own colours, and Wallpapers lists the living wallpapers and
  Backdrop Lab presets. ArtCraft's apps are credited to storytold. Text across the store is full
  strength. Not yet checked on a real PC.
- **Lens Browser's chat answers in full.** Replies are plain text under your message, with copy,
  retry, read aloud, Shelf and Markdown. Tasks on a page start only when you ask Lens to act, and
  what a task may do lives in Lens Browser's Settings › AI › Tasks on pages. Answers run longer, so
  code isn't cut off, and Claude Code can be the engine.
- **Check a site you're building in Lens Browser.** Claude Code and other agents on this PC can
  reload a tab, read its console and open it side by side, over MCP or `lens browse`.
- **Lens apps open as tabs in Lens Browser.** Notes, Timer, Calculator, Color, Clipboard, Feeds
  and Monitor open in a tab, the Store as a Lens Store tab. Drag tabs in the pane to reorder them,
  and pin sites at the start or the end of the row.
- **Lens Browser's orb comes alive** like the website's logo, and the new-tab search sits in the
  page.
- **Settings › Lens Magic in three groups:** Start here, Everyday, and the sections for AI apps and
  experts under one row.
- **Lens Mobile runs your whole PC.** Your phone now shows your desktop live: tap to click, drag
  windows, pinch to zoom, and turn the phone sideways for the whole screen. Chat sends messages to
  Lens, which can act on the PC for you, and Agents lists what Lens, Claude, TribeCode and other
  connected apps want to do, with Allow, Don't and Stop. The trackpad, keys, music and game
  controller moved under Remote. Desk, Chat and Agents need the Everything level.
- **Windows always comes back.** A small guardian process now watches Lens. If Lens is killed,
  crashes or freezes, the guardian brings back the Windows taskbar and desktop icons and puts every
  window Lens changed back to normal (see-through, recoloured, pinned on top, minimised for a
  workspace), plus the wallpaper and tray icons, within about a second of Lens ending. A frozen
  Lens gets the taskbar back after about 6 seconds and an offer to close it after about 20. If the
  PC lost power with the taskbar hidden, it is brought back at the next sign-in. It never gets in
  the way of updates. Details in docs/FAILSAFE.md §11.
- **Mini player in Lens Browser.** Switch to another tab while a video is playing and it keeps
  going in a small floating window over everything. Go back to its tab and it slips back into the
  page. Muted background loops and autoplay previews stay put. The picture-in-picture button in the
  address bar now works on pages that used to refuse it. Turn it off in Settings › Browser.
- **Sleep, Restart and Shut down from the Dock's gear.** Settings' Quick page has the same quiet
  power row as Quick Settings and Search. Restart and Shut down ask for a second click first.

- **Autocorrect, like Word's.** Lens fixes typos (teh becomes the), capitals at the start of a sentence, TWo INitial CApitals, days of the week and an accidental Caps Lock as you type, and turns straight quotes curly, two hyphens into a long dash and 1/2 into ½. It works in every text box in Lens and on web pages in Lens Browser (code editors, passwords, search boxes and sites that correct on their own are left alone). Ctrl+Z or Backspace right after puts back what you typed; undo the same fix twice and Lens stops making it. Settings › Time & Language › Typing has a switch for each rule, your own replacements and the built-in list.
- **Lens speaks 11 more languages.** Español, Français, Deutsch, Português (Brasil), Italiano, Nederlands, Polski, Türkçe, 日本語, 한국어 and 简体中文 join English in Settings › Accessibility › Language. Only Settings is translated so far. A native speaker hasn't checked these yet.

- **Help & Feedback** (the Settings page that was About & Testing). Report a problem, share an idea or send feedback from one sheet: pick which, write a few words, and see exactly what will be shared before you open it as a GitHub issue, copy it or save it. Lens never sends anything by itself. `/feedback` in Command opens it on Share an idea.
- **Troubleshoot › Export logs** saves a zip of Lens's logs, versions, latest crash reports and which features are on to your Downloads folder, with your name, e-mail addresses and keys taken out. There is also a button for the logs folder, and the self-test moved here.
- **About Lens** shows the version and a line from Campton, who makes Lens, with a link to campton.live. The website's home page now ends with the same line and link, and every page's footer has Report a bug and Suggest an idea links.

### Fixed
- **Selection bar on web pages.** The bar never appeared after selecting text on a web page (Lens
  Browser, Chrome, Edge and apps built like them). Lens asked the wrong part of the page for the
  selection. Not yet checked on a real PC.
- **The Dock's "Finish" is now called "Material".** Same setting, clearer name: it is what the Dock
  is made of, and it no longer reads like the Finish button that closes setup. The setting path stays
  `dock.finish`.
- **A new Dock starts compact and calm.** The default Floating Dock now has 34 px icons and hides
  when a window covers it (Smart); magnification stays off and opening an app gives a quick lift.
  The website's live Dock starts the same way. Docks you have already set keep their own choices.
- **Lens Music fills in artist and album pages.** Turn on "Fill in artist and album pages" (one
  click on any artist page, or Settings › Music) and the songs Spotify or any other player shows in
  Windows' media controls lead to full pages: the artist's photo with its credit, a short bio from
  Wikipedia, every album and EP with its year and cover, and each album's full track list with the
  songs you played marked. It comes from MusicBrainz, Wikipedia and the Cover Art Archive. Lens sends
  only artist and album names, keeps the answers on this PC, and looks up the song that's playing in
  the background so its pages open at once. Lens never reads Spotify's sign-in or files.
- **Lens Music: a library and Immersive looks.** Home, Songs, Albums and Artists, plus pages for
  each artist and album and Pins in the sidebar, all from what you played on this PC. Immersive
  gains Full picture, Lyrics only and Cover only (press M to switch).
- **Lens Music, refined.** Bigger text and wider side columns, room between the keys, a
  reading font for lists (titles keep the rounded face), covers on every song, quiet scroll bars, a
  roomier seek line, and a rounded window. Played before now lists music only: browser videos and
  clips are left out.
- **The installer stops on Windows 7 and 8.1** with a clear message instead of a broken install.
- **Updates show a real "What's new"** taken from this file, and each release says how it was built.
- **New installs update from releases only.** A fresh install checks once a day for published
  releases. Copies already following every update to main stay there, and the main-build
  installer still starts on main. Switch any time in Settings › Help & Feedback › Updates.
- **Lens is lighter at rest.** Slow work no longer holds Lens up, feature windows are built only
  when you open them, idle pages sleep, wallpaper sync runs in the background, and Quit leaves at
  once and cleanly.
- **The Lens pin matches Chrome's size**, and the start-up bar never blinks: every Dock appears
  together.
- **Dock pop-outs open like a shelf.** Settings from the Dock gear and the Dock's search now rise
  straight up out of the Dock, centred on it, and fold back down into it when they close. Settings
  no longer flies in at an angle from the gear, and opening search no longer widens the Dock or
  moves its icons: the search box sits at the top of the panel and the Dock stays exactly as it was.
- **Lens Browser's first-run setup is full screen and much calmer.** A short welcome, then one choice per screen. Tabs and theme are now separate steps.
- **See how tabs will really look.** The tabs step shows a full-size preview of the browser in each style, with the left sidebar marked as recommended (it stays the default).
- **Themes apply as you pick them** during setup: the whole setup takes the theme's colours and backdrop at once.
- **The privacy step is clearer.** Blocking ads and trackers is one switch.
- **Lens Browser has one tidy header.** Lens's window buttons sit top-right, in your Window Buttons style, and that row moves the window. Make it yours › Window › Windows title bar brings the old frame back.
- Lens Browser's icon is now the same silver lens as the website's hero logo, without the dark tile.
- **The website's live Dock looks like Lens.** Pointing at an icon no longer draws a white glow round
  it, and the Islands and Minimal Docks no longer show stray white lines. Both came from the site's
  demo styling, not from Lens.
- No more old-style Windows frame, title bar strip or coloured outline around the Dock, the Top Bar or any Lens window. One guard now covers every Lens window, on every screen and scaling, instead of a fix for each window. Not yet checked on a real PC.
- **App names on the taskbar in Meadow Blue and Gel Candy.** With names turned on they were white on
  the look's light tiles. They take the tile's dark ink now.
- **Camera gestures keep up and close the camera properly.** The hidden camera window no longer
  slows to a crawl after a few minutes, the camera can't be opened twice or left on after it should
  stop, it closes while the PC is locked, and Practice stops when Settings is hidden. Practice's
  volume text pointed the wrong way.
- **Chrome's keys work everywhere in Lens Browser,** even inside frames such as a YouTube embed
  or a sign-in box: Ctrl+T, Ctrl+W, Ctrl+L, F6, a hard reload with Ctrl+F5, plus Ctrl+N,
  Ctrl+Shift+W, Alt+Home and Ctrl+Shift+O.
- **No stray title bars on Lens's desktop windows.** Windows no longer paints its own caption
  across a Dock when you click it.
- **The selection bar shows on your first selection.** Right after you turn it on, Lens now waits
  for a slow first read instead of showing nothing.
- **One Lens per sign-in.** A second copy no longer starts and pushes the Dock out of sight.
- **Close always works.** Window buttons step aside when Lens is busy, and never draw a stale
  frame.
- **No empty Windows frames** around Docks on other displays or scaled screens, even after a
  restart.
- **Light themes show all their text.** Words drawn with colours Lens never defined now use the
  theme's own, and the widget drawer's meters and action icons show with a monochrome accent.
- **The Top Bar opens when you rest on it.** Volume and Quick settings open on hover, with a short
  grace period.
- **Right-click menus in Lens's own windows**, with the same rows as Lens Browser.
- Lens Browser no longer leaves an empty window when its page fails to start, and wallpapers on other screens never show an old-style frame.
- The desktop row stays smooth on a big desktop and lets go of pinned files you've deleted.
- Broken plugins added from a file show in the store, so you can remove them.
- Going to a page or switching tabs leaves Lens Browser's Settings; the new-tab search follows "Suggestions as you type"; video saves use your chosen Downloads folder.
- Setup's "Make your desktop" step shows its heading again.
- Notes, Cleaner and the Shelf show plain words instead of raw errors, and approval cards say "Do not disturb: Yes", not "dnd true".
- **Your wallpaper and settings survive updates.** A wallpaper picked in a newer or test build no
  longer leaves an empty desktop in another one. Lens shows your last wallpaper instead. Going back
  to an older Lens keeps every setting a newer one saved. One damaged setting resets only itself, a
  crash mid-save keeps your last good settings, and Magic's gesture settings and routines no longer
  erase each other.
- **Docks on your other displays take clicks when they should.** A Dock on a side screen checks on every pass whether it should take clicks or let them through, like the main Dock, so it can't stay stuck after it reappears. Every Dock now follows one copy of the hide and reveal rules.
- **The Dock and Top Bar hide behind Lens Browser.** Set to hide when covered, they now slide away for a maximised or full-screen Lens Browser like any other app, and come back when you send it to the orb.
- **Settings you click stick.** A slider or picker that saves a moment after you let go no longer
  undoes a switch you clicked in that moment, and closing Settings on the Dock (or changing page)
  straight after a change still saves it.
- **Dock settings reach every display.** Changing the Dock's edge or size now updates the Docks on
  your other displays too, with nothing left behind on the old edge.
- **Tip cards close.** The × on a first-time tip (Settings, Command, Lens Magic) now closes it for
  good, **Hide all tips** hides every tip and stays that way after a restart, and **Ask the Guide**
  opens the Guide even before it has been turned on. Saves from several Lens windows no longer undo
  each other.
- Clicking the gear on the Dock no longer changes the look. Settings now wears the Dock's finish and rim, and the Dock keeps its own finish and rim while Settings sits on it, so the two read as one piece.
- Lens Browser's Dock icon no longer shows a notification count for Lens's own notifications.
- **Docks on your other displays hide again.** With a Dock on every display, the ones on the side
  screens could stay out over maximised windows and ignore "When windows overlap". They only knew
  where their icons were from a report their page sent once; if that report got lost, or came from
  the window size Windows briefly gave the Dock on its way to a screen with different scaling, they
  never saw a window cover them. They now use an estimate until a report that fits their window
  arrives, the page repeats its report every 2 seconds, an app asking for attention brings them out
  like the main Dock, and lens.log records each of their show/hide decisions. A new real-Windows
  test checks every hide setting on a second display.
- **Update checks can't get stuck.** A connection that stalled during a check used to stop every later check until Lens restarted. A check now gives up after 30 seconds and tries again at the next one.
- **The Dock and Top Bar stay smooth.** Reading or saving a selection, opening the Cleaner overview and changing folder icons no longer make them pause.

- **Every phone button in Lens Mobile works.** Lens Browser, Lens Apps and Lens's pins open from
  the phone, Overview and Desktop answer at once, and Lens's own windows are in the phone's lists.
- **Lens Arcade no longer freezes.** It asked for the phone list thousands of times a second. Search,
  the palette, the Top Bar and Quick settings now say when an app fails to open.
- **Lens Browser's settings save only what you changed,** so an older window can't undo a newer
  change. One gear sits at the bottom left.
- **Lens Browser's tabs never vanish** with the tab row off, the pane's address is roomier, the
  Library closes with Escape, and the white corner arc is gone.
- **Settings' Report, Guide and Close** are one row of round buttons.

### Changed
- **Selection bar: a simpler bar that stands out.** The bar that appears after you select text
  now has words on its buttons: Copy, Search, Ask Lens, Translate, Explain and More. Paste joins
  where there is something to paste into. Every AI button is answered by Lens, with the AI you set
  up in Lens. The bar is light over a dark page and dark over a light one. Settings › Lens Magic ›
  Selection bar shows the bar as you change it: colours, what the buttons show, size, which
  buttons and their order. Cut and Add to Shelf moved off the bar; Cut is a switch under More
  options and Save to Shelf is under ⋯, where it replaces Micro-save (both saved to the Shelf).
  "Load into context" reads Send to the AI there. If you had changed the bar's look, yours is kept.
  Not yet checked on a real PC.

### Removed

- **Desktop pets are hidden for now.** They come back once they are finished and tested. A pet
  you already adopted is kept and returns with them.
- The small round × that appeared on a running app's Dock icon when you hovered it. It was too easy to hit by accident. Close apps from the icon's right-click menu (Close window / Close all windows) or from the hover card.

## [0.5.1] - 2026-12-02

Lens moved to github.com/CamptonsWorld/LensUI. This update points the app, its updates and its website there.

### Added
- **Every flyout wears the Dock's style.** The Dock's finish and rim now dress every menu and
  flyout on the desktop: Quick settings, the launcher, search, widgets, the desktop drawer,
  Overview, notifications, Lens Mini, the edge shelf, Magic, Magic Search, the selection bar, Lens
  Magic, Magic Start and the window size flyout. Pick Saddle and the desktop is stitched leather;
  pick Paper and every flyout is paper, with text and switches fitted to it in a dark or a light
  theme. Classic keeps your theme's own look. Changes show at once, with no restart.
- **Lens Browser is one click away after install.** It is pinned first on the Dock (new installs,
  and once on existing Docks; unpin it like any app and it stays gone), and the installer adds a
  "Lens Browser" shortcut to the Start menu and, on a fresh install, the desktop. The Dock pin shows
  the running mark while the browser is open. `lens-ui.exe --open-browser` opens it from anywhere.
- **Simple and Advanced desktop cleanup.** Organise your desktop now opens in Simple mode: one
  tidy-up that puts loose files into a folder for each type on your Desktop, shown as folder tiles
  with a before and after count. Tap a folder to leave it out, then Tidy. Advanced keeps every
  choice, now in plain steps (Sort by, Put them in, Leave where they are), with full file names and
  long folders folded. Nothing moves until you press the button, and Undo puts everything back.
- **Desktop icons can stay clear of the Dock and Top Bar.** With the Windows taskbar hidden,
  Windows lays desktop icons out under the Dock and the Top Bar. Turn on **Keep icons clear of the
  Dock** in the Desktop drawer and Lens moves only the icons a bar really covers to the nearest free
  spot on the same display, and puts each one back where you had it when the bar moves, when you
  turn it off, or when Lens closes. It is off by default, so your own icon layout is never touched
  unless you ask. Icons you move yourself are left alone, and nothing is ever stacked or sent to
  another display.
- **Connect AI to Lens Magic in one pop-out.** Picking Claude (Settings › Lens Magic, Simple or
  Advanced, or the engine name in the Magic flyout) opens a pop-out that shows each way to reach
  Claude, who pays and exactly how it connects: the **Claude app on your Claude plan** (one press
  adds Lens's connector; every Magic ask then opens Claude with the question typed), **Claude Code
  on your Claude plan**, or **inside Lens with an API key**. Lens never handles your Claude sign-in,
  as Anthropic's terms require. An **Other AI apps** tab gives copy-ready setup for Codex CLI, VS
  Code and any MCP app. Choosing Claude without a way to reach it no longer leaves every ask failing.
- **Theme looks: sixteen complete desktops.** Every look in the website's "Looks people build"
  gallery is now a built-in theme (Settings › Appearance › Browse all › **Looks**): Neon Tiles, Ember
  Terminal, Frost Glass, Quiet Hills, Sky Glass, Meadow Blue, Silk Bloom, Gel Candy, Dune Studio,
  Phosphor, Bevel 95, Vapor Sunset, Pixel Quest, Ink Wave, Riso Bloom and Night Signal. A look goes
  beyond colours: its own fonts (including an original pixel face), scanlines, grain, paper and
  halftone textures, phosphor and neon glows, raised bevels, hard print shadows, gradient and gel
  title bars, and a styled Top Bar and Dock plate. Each comes with a matching Backdrop Lab wallpaper
  and Dock style, offered as one-click buttons on the Current theme card (never applied for you).
  Looks travel in `.lenstheme` files and every field is validated on import; there is still no
  custom CSS. See docs/THEME_LOOKS.md.
- **Six new Backdrop Lab looks:** Layered hills, Print wave, Sunset grid, Night skyline, Silk ribbon
  and Phosphor screen, plus a Looks preset group.
- **Restart to update in Settings.** When a Lens update is available, coming in or ready, Settings
  shows it in a row pinned under the page header on every page, with Get the update or Restart to
  update. It no longer depends on the Top Bar, so people who turn the Top Bar off still see it.
  Works for installed copies and for Lens run from the source folder.
- **Real Windows icons in Lens file lists.** The Desktop drawer, Organise, Dock search, the Launcher
  and the Palette now show the icons File Explorer shows: proper folders, app and file-type icons,
  and previews of pictures and videos. Settings › Appearance › Dock and app icons › **File and folder
  icons** switches back to Lens's minimal line icons. Icons load in the background and are cached,
  so lists never wait on them.
- **Lens Mobile.** Use your phone as a trackpad, keyboard and remote (Settings > Lens Mobile, off
  by default). Scan a QR code and the page opens in the phone's browser, with no app to install
  and no account. It has a trackpad with two- and three-finger gestures, a keyboard that types into
  any app, music and slide remotes, your apps and windows, Lens actions, and hold-to-talk voice.
  It works on your home network only, and every message is encrypted with a key from the QR code.
  Each paired phone gets a fresh key of its own, and a Remote only level blocks the pointer and
  typing. See docs/MOBILE.md.
- **Camera gestures (preview).** Wake Lens with an open palm, then swipe to change desktop, swipe
  up for the Overview, pinch to play or pause, or point to start voice. A fist stops watching for
  10 minutes. Off by default, and by default the camera is only on while media plays. Hands are
  recognised on your PC with the bundled MediaPipe model, and video is never saved or sent. Practice
  shows what Lens sees. See docs/GESTURES.md.
- **Lens Arcade.** Three party games, Star Catcher, Paddle Duel and Lens Says. Play them with phones,
  your hand or the keyboard.
- **A new lesson, Phone & gestures,** walks through pairing, the trackpad, gestures and the Arcade.
- **Lens Magic is Lens's AI, everywhere.** *A little magic across your desktop. Any model. Your PC.
  No telemetry, ever.* One name for the AI across the orb, Lens Command, the Magic menu, Magic snip,
  Magic Search and the dock, and Settings › AI & Command is now **Settings › Lens Magic**, opening on
  **Meet Lens Magic** (the four promises and where Magic lives, each with "How we know").
- **Any model you choose.** Beside Claude and local models, Lens Magic can use OpenAI, Google Gemini,
  OpenRouter, Groq or Mistral with your own key (one encrypted key per service, any model name).
  They count as cloud, so Local only refuses them and Ask each time asks first.
- **Make it yours: routines and skills.** Routines are a name and a few plain steps ("do not
  disturb for 60 minutes", "volume 20"), checked as you type and run from the orb, by typing the
  name in Lens Command, or from Settings; steps that need your OK still ask. Skills are
  instructions Lens Magic follows while they're on, and import and export as SKILL.md files. Both
  live in one file on your PC, and Reset deletes it. Lens Magic doesn't learn from you on its own.
- **Organise your desktop.** The Desktop drawer has an Organise view: sort by file type, by date,
  or with folders Lens Magic suggests from item names (any AI you pick, off until you turn it on,
  names only, never contents). Choose Lens groups (nothing moves), folders on the Desktop, or your
  Windows folders (Pictures, Documents, Videos, Music, Downloads). Every move is shown first; untick
  or retarget any item, rename or add folders, then approve. Nothing is ever overwritten or deleted,
  and every run can be undone from the drawer or Recent changes, even after a restart.
- **A clearer Desktop drawer.** Tucking the desktop icons away is now a labelled card at the top,
  with Groups, Types and List views, sorting by name, date, size or kind, search with Enter to open,
  Show in File Explorer and Copy path on right-click, and a full group editor (rename, colour, what
  it collects, order, remove). Items on a OneDrive Desktop now show up.
- **Lens Magic.** The "?" on the Top Bar is now the Lens orb. It opens a flyout with help and
  actions for what's on screen: commands that fit the app you're in (summarise a page, explain an
  error, review code), window actions (snap, maximise, next display, keep on top, snip it), an Ask
  box with voice, quick actions, the Guide's answers with "Show me", tips and your shortcuts.
  Asking goes through Lens Command, so it uses your chosen AI, the safety check and approvals.
- **Make your desktop, in setup.** One setup page builds your Dock and desktop on a live preview:
  Dock style, finish and edge, which side and which displays, a living wallpaper, the Top Bar and
  widgets. It replaces the separate Dock, Wallpaper and Widgets pages.
- **Help along the way.** Short first-time hints in Lens Magic, Command and Settings that show once
  and can all be turned off with one switch, styled tooltips, and empty screens that say how they
  fill up.
- **Dock finishes, with flat Matte as the new default.** A new Finish setting (Settings > Dock)
  changes what the Dock is made of, with any Dock style: 24 original finishes in four even families
  of six, each clearly different at a glance. Everyday (Matte, Classic, Paper, Slate, Navy,
  Plum), Glass & light (Frost, Smoked Glass, Bare, Hairline, Sky, Prism), Bold (Neon, Pods, Bezel,
  Soft Clay, Tint, Gel) and Materials (Brushed, Carbon, Oak, Saddle leather, Porcelain with gold
  inlay, Enamel pins). New installs start on Matte, a flat plate in the theme's colours (Make your
  desktop still offers every finish on first run); anyone already on Classic, the original glossy
  look, keeps it. The picker shows one family at a time over a colourful stand-in wallpaper, so
  glass and plate-less finishes show what they do. App icons always stay in full colour.
- **Dock finishes everywhere.** The finish picker sits near the top of Appearance, under Current
  theme, and in Simple mode (Appearance and Dock & Bar), as well as in Dock & Bar.
- **Dock & Bar, tidied for new users.** Four quick looks (Lens, Glass, Taskbar, Minimal) with live
  previews come first, then Look (style, finish and rim) is open, and Layout and Behaviour fold
  away behind a one-line summary, with Advanced last. Every setting is still there.
- **Dock icon spacing and running-app marks.** Dock & Bar › Layout adds Icon spacing (compact, normal,
  roomy) and Behaviour adds Running app marks (a line, a dot, or none; an app asking for attention still shows its
  mark). Lens Magic and Command can change both.
- **Dock rims.** Five rim treatments (Chamfer, Pillow, Trench, Groove, Razor) that layer over any
  finish.
- **Dock finishes reach the Dock's flyouts.** Tooltips, the app menu, window and music previews,
  notices, the find chip, the AI drop menu, the voice Dock's cards, the joined search panel and
  Quick Settings opened from the Dock now wear the Dock's finish, edge and text colours, always on a
  solid base so they stay readable over any wallpaper.
- **A claims register.** docs/claims.md lists every "never", "nothing" and "always" in the README, the privacy policy and the website with the test or code that makes it true, and a test fails when one is added without a row. Five claims that had drifted were corrected: speech-model downloads are now checksum-pinned, paying in Lens Browser can be allowed for one task, low-risk AI steps run without a card, and the update check is on by default (hourly on the main channel) and is named in the privacy policy.
- **A privacy policy and a list of every network address.** PRIVACY.md says what stays on your
  PC and every way Lens uses the internet; docs/network.md lists every host in Lens's code with
  what uses it and when, and a test fails the build when code adds a host that isn't listed.
- **Search quick wins.** Every search box understands filter chips (`Files: budget`,
  `Images:`, `Settings:` to browse them all), Tab to complete in the Launcher and Dock, about 40
  everyday phrases that lead to the right Windows setting ("make text bigger"), and new instant
  answers: days until or since a date, time in a city or between cities, and percentages. The
  Launcher's home view offers the chips as buttons under **Search only**. See docs/SEARCH.md.
- **Turn on voice.** Settings › Voice finds whisper.cpp on this PC or downloads checked copies
  (about 150 MB), tests the microphone, asks how you want to start a command and suggests three
  to try. No file picking needed.
- **Connect Claude in one click.** Settings › AI & Command › Connect Claude has one button each
  for Claude Desktop and Claude Code. It turns on Connections from AI apps, adds Lens to Claude
  Desktop's config (the same backed-up edit as before) or runs `claude mcp add` for Claude Code,
  and then shows whether Claude is connected and when it last used Lens. **What Claude may do**
  offers three presets: Look only, Ask before changes (the default) and Trusted with undo.
- **Hold to size (preview, off by default).** Turn on Settings › Windows › Hold the green button
  for sizes. Then press and hold (or right-click) a window's green button to get halves, thirds,
  two thirds, quarters, centred, almost maximised, exact sizes (720p, 900p, 1080p or your own),
  moving it to another monitor, Restore, and Windows' snap layouts. A plain click still maximises.

- **winget manifests with every release.** The release build writes the three winget manifests
  for the installer and attaches them to the release, ready to submit (docs/RELEASING.md).
- **A notice when WebView2 is too old.** Every Lens window is a WebView2 page; if this PC's
  runtime is older than 120, Lens still starts and one notice says so, with where to get the
  current one.
- **The failsafe suite covers a first start.** A new scenario starts Lens with setup pending and
  the real first-run windows (setup, then the Lens Browser welcome), saves settings while they are
  open and checks Lens stays up. The earlier failure there was a main-thread stack overflow on a
  settings save, fixed by the 8 MB stack Windows builds already link.

### Changed
- **No Lens Magic button on the Dock.** Lens Magic lives in the Top Bar orb, its keyboard shortcut
  and Lens Browser; the Dock's sparkle (and dropping files on it) is gone, also from existing Docks.
  Ask in the Dock's search field (Tab) still works.
- **Lens Magic wears the Lens orb.** "Let Lens Magic suggest folders" in the Desktop drawer, its
  method tile, the Magic Search pop-out header, the Ask panel header and the "Lens Magic is on" card
  now show Lens's own orb instead of a generic purple bubble with a white sparkle. The Organise
  "Done" mark is a matte disc with an emerald check. DESIGN.md §2.4; a test keeps gradient icon
  bubbles out of the app.
- **A calmer Desktop drawer.** The big icons card is now one button in the header ("Tuck away" or
  "Show icons"), and the view, sort and group options sit in a single View menu beside search, so
  your desktop starts right under the header. Groups are plain sections instead of boxes, four
  items to a row, with names shown the way File Explorer shows them (no ".exe" or ".lnk"). "Keep
  icons clear of the Dock" is one quiet line, and Organise desktop is a plain button.
- **Smoother animations everywhere.** Pop-outs, flyouts, the Desktop drawer, menus, toasts, Magic,
  Snip, Settings page changes and the Dock and Top Bar sliding back in now open on a gentle spring
  and close softly, instead of snapping open and shut. They still feel quick: everything is readable
  in about a tenth of a second. Reduced motion still turns them off.
- **Every display now means a Dock on every monitor.** Instead of one Dock that flies to whichever
  screen the pointer is on, each display has its own Dock that works there by itself: it auto-hides
  against the windows on that display, and its apps, hover cards, menus and live previews open on
  that screen. Plugging in, unplugging or rescaling a display adds, closes or moves its Dock within
  a couple of seconds, without touching the others. The Top Bars on other displays also stop
  reacting to each other's auto-hide. Settings and Search opened from another display's Dock still
  open on the main display for now.
- **Living themes and Playground leave Settings.** The nine living packs are no longer listed in the theme gallery (old settings and files that name one still load it), the Living desktop section is gone from Settings › Desktop, and the wallpaper library lists Backdrop Lab looks only. The Sky featured look is now Midnight. Lens Command and voice play Backdrop Lab looks by name ("play the lagoon backdrop", "night drive"); old scene names such as "show the aurora scene" play the look that replaced them. The Guide's living desktop lesson now covers Backdrop Lab. The Animated backdrop (Theme glow) switch is gone from Appearance and from setup's extras, and the simple Settings view offers a moving Backdrop Lab wallpaper instead of a living one.
- **Customise reads at a glance.** Settings › Appearance › Customise is now three groups (Lens itself, Your desktop, Your theme). Each row says what it changes under its title and sums up the current choice in plain words, such as "Classic buttons: minimise, maximise, close · thin border" instead of "Hairline · Classic · Y-G-R". Accessibility moved to its own strip above Customise. Theme glow and the Living themes block are gone, now that moving wallpapers live in Backdrop Lab. Search still finds each row by its old name.
- **Backdrop Lab is the one animated desktop.** On the first start of 0.6, a Playground scene,
  Theme glow or living wallpaper becomes the closest Backdrop Lab look (Aurora becomes Polar Curtain,
  Rain becomes Moon Sea, and so on), a living theme becomes the closest regular theme, and the
  cursor-reactive extras go off. One notification says what changed; Settings › Appearance ›
  Wallpaper has **Pick another** and **Undo for now**, which puts the old settings back until the
  next update. Setup's wallpaper step now offers Backdrop Lab looks. Old names ("aurora wallpaper")
  still work and pick the matching look.
- **Dock finish in Customise.** Settings › Appearance › Customise has a Dock finish row under
  Lens itself, with the Everyday finishes and every rim, and a summary such as "Grove · chamfer
  rim". The full list stays in Dock & Bar.
- **Lens Browser and Lens Magic ask with the shared approval card.** The browser agent's "Needs
  your OK" and Magic's assistant steps and "Close this window?" now use the same card as Command,
  voice and the Dock: payments show the amount big with only the card's last four digits and need
  a hold, messages show who they go to and the exact text, and a click shows a drawing of the
  button from the page's own label and colours.

### Security
- **Voice goes through the shared safety check.** Every step a spoken command would run is now
  asked of the same check that MCP clients and the assistant use. Anything it refuses is refused
  out loud, and anything it wants confirmed becomes a "say yes or no" with the reason.
- **`lens://` links from web pages always wait for you.** Any page can open a `lens://` link, so
  a question that arrives that way is scanned like page text (instructions aimed at the AI are set
  aside) and never runs without a click in Lens, even with a local model.
- **Magic Search scans web results.** The snippets it cites now go through the safety check
  before the model reads them.

### Fixed
- The window size flyout (hold the green button) now follows your theme; it was always dark.
- **Links from other apps open in a running Lens Browser.** With Lens Browser picked as the Windows
  default browser and Lens already running, a link was refused instead of opening in a new tab.
- **Search finds apps first.** Typing an app's name in the search bubble (or the Dock search) now
  lists the app, open windows, Windows Settings pages and Lens actions above every file and folder,
  however recent the files are or how often you opened them. Microsoft Store apps with no Start-menu
  shortcut, such as Claude, WhatsApp and Calculator, are now found too, with their real icons. The
  app list is kept ready in the background, so apps show the moment you type and files follow below.
- **Snip leaves full-screen games alone.** With a full-screen game in front, Snip no longer puts
  its overlay over it (that knocked the game out of focus). It snips that screen straight to the
  clipboard and says so beside the Dock. If Windows won't let apps read the game, the note says
  so instead. The Snip editor also makes sure it has the keyboard when it opens, so Esc closes it
  straight away.
- **Snip no longer freezes the desktop; it now works like Snipping Tool.** Snip used to put a web
  page over the whole screen, and on multi-display PCs with mixed scaling that locked up Lens,
  stopped every Lens window and the mouse. The selection is now a native overlay, one window per
  display on its own thread: the screen freezes and dims at once, pick Rectangle, Window, Full
  screen or Freeform (plus Scrolling and Record) from the toolbar, and Esc, right-click or ✕ always
  gets out. The snip goes straight to the clipboard and opens in the editor, now an ordinary window
  you can move, with blur, markup, send and a new **Magic** section (copy text, summarise,
  translate, explain code, open links, copy tables as CSV). If the overlay can't open, Windows'
  Snipping Tool opens instead.
- **Opening Lens no longer freezes every Lens window for seconds.** Checking which catalogue
  apps are installed ran winget on Lens's main thread at start-up (5.6 s on Campton's PC); it and
  the installed-app icon lookups now run in the background.
- **Starting Lens is one quiet step.** Windows stays as it was while Lens starts, with only a small
  centred loading bar on screen; every Lens window loads hidden. When the Dock, Top Bar and desktop
  tab are all ready they appear together and the taskbar goes in the same moment, with no pop-in.
  Settings no longer opens by itself on every start, and first-run setup waits for the switch. Each
  update to the main channel now also waits for the full Windows feature run on that commit.
- **Restart to update no longer shakes the desktop.** The new Lens loads hidden while the old one
  stays as it was, then takes its place in one step. Other apps' windows stop jumping: Lens only
  touches the taskbar when it isn't already as asked (each change made Windows re-lay-out every
  maximised window, also on every settings save), and windows keep their styling across the
  switch instead of being restyled twice. A Windows test runs the switch (`restart_lens_cmd`) and
  fails on any moved window, pop-in or gap.
- **Lens no longer gives up on the Dock and Top Bar while the PC is busy.** While a source folder
  rebuilt itself for an update, Lens's main thread stalled, the Dock, Top Bar and desktop tab could
  not answer, and the load guard gave up on them, brought the Windows taskbar back and asked for a
  restart (which failed the same way until the build ended). A stuck main thread no longer counts
  against a page's start-up time, pages get three times as long while Lens is compiling, and after
  giving up the guard keeps retrying quietly and puts the Dock back by itself.
- **Lens starts faster.** The Dock and Top Bar load first; the dozen other start-up windows are
  built once both are ready, instead of all competing at once.
- **A build that doesn't start never reaches anyone.** A Windows start-up smoke (three starts and
  one with every core busy, each within its time budget, no load guard retries) runs on every PR,
  and on the exact exe before the main channel or a release publishes it. Restart to update in a
  source folder only goes as far as the last commit that passed it. DESIGN.md §9 sets out the
  quality gate for every merge and update.
- **Settings stays open while you use it.** Settings opened from the Dock often doesn't take the
  keyboard focus (the app you were in keeps it), and the Dock auto-hid 1.5 s after the pointer left
  it, taking Settings along, even with the pointer on Settings. The Dock now stays while Settings
  sits on it or the pointer is over it, on every display; Settings closes on its own pop-out delay
  as before. Settings dragged off the Dock no longer closes when the Dock hides.
- **The Lens Magic orb in the Top Bar is crisp and colourful.** At 16 px the orb shrank its big
  look, a nebula floating in a dark lens with three sparkles, into a muddy dark smudge. Orbs of 24 px
  and under now take a small pose of their own: colour fills the disc, with no blur, a single glint
  and a thin rim. The orb sheet visual test now also covers 200 % scaling.
- **Things open on the display you opened them from.** Clicking Settings on another display's Dock
  opened it on the main display. Settings, Quick settings, Search, the Widget drawer, the Launcher,
  Overview, Lens Command, Lens setup, the Arcade and the other Lens windows now open on the display
  you clicked or pressed from, and pop-outs join that display's own Dock (which keeps itself shown
  while they are open). DESIGN.md is reworked around ten principles, with a new section on many
  displays.
- **Settings stays open with a Dock on every display.** The Dock on another monitor, while hidden,
  closed Settings a moment after it opened (often just as you moved the pointer over it). Only the
  Dock Settings was opened from, as it hides, closes Settings now.
- **The Dock keeps seeing new windows while a Lens flyout is busy.** Refreshing the window list
  read the titles of Lens's own windows, which waits on Lens's main thread; while Settings or Search
  was busy (for example while you hovered it), the list stopped updating and windows opened from
  there never showed up. Lens's own windows are now skipped before any title is read, and restyling
  other apps' windows moved off the tracking thread, so a slow app can't stall it either.
- **A change in Settings no longer gets undone by another Lens window.** Each window used to save
  its whole copy of the settings, so the Dock, Top Bar or a flyout holding an older copy could put
  back a switch you had just flipped. Windows now save only what they changed.
- **One busy moment no longer reloads the Dock, Top Bar and desktop tab.** When Lens's main thread
  was held up (after a snip, for example), the load guard took every page for dead and reloaded
  them, losing their state. It now waits the stall out, and Lens's log names what held the main
  thread. Stopping a recording, trimming it and listing microphones no longer freeze every Lens
  window while ffmpeg runs.
- **No more stray lines behind the window buttons.** Lens's coloured dots on other apps' title
  bars could sit on light lines or a darker band when Lens read the title bar's colour while the
  window was still animating (after a maximise or snap). Lens now checks that read against the title
  bar beside the buttons and only paints colours that match it.
- **No dark flash on the theme you pick.** Clicking a theme card no longer briefly darkens the
  card as it springs back.
- **Updating a dev build no longer stops at 5%.** Moving the folder to main made `tauri dev` kill
  Lens and recompile while every window reloaded. The new version is now checked out and built
  beside the dev build while it keeps running, then Update ready switches to it in a second.
- **An update cut short leaves a Lens that starts.** If the PC signed out or slept during an update
  build, the source folder was left with no `lens-ui.exe`. A copy of the running Lens now stays in
  place until the new one replaces it, and the build no longer stops when Lens goes away.
- **Updating looks steady from start to finish.** The Top Bar update pill keeps the same width
  while the percentage climbs, fades in instead of popping up, and stays at full strength while
  Lens switches over. If an update can't finish, the pill says "Update didn't finish" and opens
  Updates instead of showing a long error. The Updates page counts up in step with the Top Bar
  ring, and the ring's time estimate is now remembered after the first update.
- **Lens Magic and Lens Mini open in the right place on every display.** On a display set with
  mixed scaling, the Lens Magic flyout on another display's Top Bar (and Lens Mini from another
  display's Dock) worked out the button's position wrongly and opened at the display's edge.
- **Lyrics on the desktop work.** The lyrics line window wasn't allowed to call Lens, so it never
  got the song or its lyrics. A test now checks that every Lens window is allowed.
- **Snip no longer freezes a multi-display PC.** The snip overlay used to open as one window over
  every display, and its page asked for the frozen picture on Lens's main thread, so on a big
  display set Lens stalled under an always-on-top window that took every click. Snip now opens on
  the display under the pointer (All screens still captures every display), the heavy work runs
  off the main thread, Esc always closes it, and the overlay takes itself down if its page doesn't
  answer within a few seconds.
- **Window buttons on other apps no longer pick up a wrong-coloured box or glitch.** The coloured
  dots read their background from a strip of title bar beside them, and where an app put a button,
  pill, search box, account picture or tab there, the whole box took that element's colour (an
  olive box on a dark title bar). The overlay now reads the title bar under itself while hidden
  (new windows, after every maximise, snap or resize), learns which strips beside it are plain
  title bar row by row, and only follows those; content appearing in a strip later is ignored.
  Native buttons wider than Windows' standard three are fully covered (no sliver beside the dots),
  the dots keep the window's scale, child-window event storms no longer make the dots trail, and
  the dots hide the moment a window is hidden, closed or moved to another virtual desktop.
  The dots no longer flicker: a coalesced update is posted rather than timed (timers starved under a
  steady stream of window events), and a late or spurious hide event no longer blinks them off.
- **Settings › Appearance no longer jumps when you change theme.** A longer icon name in a light theme wrapped the Current theme facts onto a second line, and "Also use this accent in Windows" appeared and disappeared with the accent type. The facts stay on one line and the option stays put (greyed out with Windows' own accent). Found by the theme-switch check, which failed on main too.
- **The theme-switch perf check failed on slower CI runners** (main too): its baseline came from a fast runner (0 long tasks per switch, 51 ms). It is re-baselined from the slower runner's numbers (2 long tasks, 77 ms per switch at 4x CPU throttle), as the budget file's rule says.
- **Four Command and voice actions said they were done but changed nothing:** switching the Dock style ("make the dock slim"), showing all windows, playing a wallpaper look and calm mode. Each now does what it says, and a test fails if an action is added without a handler.
- **Errors you can see.** Buttons that failed without a word (open a folder, switch to a window,
  approve a step in Command, pack and wallpaper actions, and others) now say what went wrong.
  Windows without their own message area (Top Bar, Command) send the error to Lens notifications.
  A new check stops silent error handlers from being added.

## [0.5.0] - 2026-11-28

### Security
- **Shell Mode removed.** It wrote the per-user Winlogon `Shell` value that Windows reads while it
  signs you in; a Lens that was slow, killed or crashing at that moment could leave you with no
  desktop. Lens can no longer turn it on, and every start (including a sign-in that still launches
  Lens as the shell) removes a leftover override and hands the session to Explorer.
- **Folder icons only inside your user folder.** Lens refuses to write a desktop.ini or set the
  read-only bit on your profile folder itself, anything in AppData, drive roots or system folders.
- **Check-Windows-Sign-In.bat.** Reports a temporary profile, a `.bak` profile-list entry, a missing
  NTUSER.DAT, non-default HKLM Shell/Userinit, low disk space and recent User Profile Service errors,
  and removes a Lens shell override. It never writes HKLM or the profile list.

### Fixed
- **Updating a source folder is quiet and shows its progress.** It used to close Lens, open a
  PowerShell window and run `git pull`, which failed (with git's reason hidden) whenever the folder
  had a local edit, a file the build rewrites, or was on another branch. Now the Top Bar says
  **Update available**; one click gets and builds it in the background while you keep working, with
  a small ring and the percentage in the pill (no console window), then **Update ready**: clicking
  that restarts Lens into the new build in a few seconds. Lens sorts the folder out itself without
  losing anything (edits go to `git stash`, files in the way to `.dev\update-backup`, commits that
  would be left behind to a `lens-backup/...` branch). If something fails, Lens stays as it was and
  says why. "Get it ready" mode starts the build by itself. Signed updates show their download
  percentage the same way. The build runs at low priority with fewer parallel jobs so the desktop
  stays smooth, the ring glides instead of jumping, and clicking Update ready swaps in place: the
  old Dock stays on screen until the new one is ready (no empty desktop, no taskbar flash). If
  Lens closes while it builds, the new Lens starts by itself when the build is done.
- **Dock window previews you can actually reach.** Hovering an app with several windows showed
  their previews, but the card faded the moment the pointer reached a live picture and a click on it
  did nothing: the picture is a native window and it was taking the mouse. Previews are now
  click-through, the card waits a moment before closing and bridges the gap to its icon on every
  Dock edge, so you can hover, pick and click a window.
- **Switching between an app's windows.** Clicking the icon of an app whose window is in front now
  goes to its next window (as Alt+number did) instead of minimizing only that one.
- **Clicking outside Search, Quick Settings or Settings on the Dock closes it.** Lens now counts
  every click while one is open, so a quick click is never missed, and a click on an empty part of
  the Top Bar (which goes to the app behind) counts as outside.
- **The Top Bar's click-through halo is easier to see:** a soft ring around the see-through circle.
- **Dock previews stay put on the way up.** Moving from an icon up to its open preview card no
  longer swaps the card for the neighbouring app's when the pointer crosses that icon; sliding
  along the Dock still switches.
- **Setup fills the screen again.** The step list, Back and Next were unstyled on a real PC (the setup
  window never loaded its shared styles), so the slides sat in the top half of the screen. They now
  load with it; the footer stays at the bottom, type and demos grow on 1080p and larger screens, and
  What's new gets a big rainbow banner and cards with moving art that fill the screen.
- **Setup's controls sit where you expect.** Back and Next sit at the bottom corners with the steps as
  slim tabs between them (the current one a white line; click one to jump there), Skip setup is a
  quiet button top right, and the doubled Lens badge at the top is gone. The buttons are frosted
  glass, the What's new title is embossed and lifts under the mouse, and the Magic Mouse pad is a
  little Notes window to grab from, with a first hint and a finish.
- **Dock hover cards stay open when you move onto them.** Lens closed Dock menus whenever another
  app was in front, and the app you're using always is while a hover card is open, so the card
  vanished as the pointer reached it. Only an app taking the front after the card opened closes it.
- **A revealed Dock no longer slides away while you reach for it.** It stays while the pointer is
  anywhere in a band along its edge, not only over the Dock itself.
- **Extra Top Bars on other monitors hide and reveal on their own monitor,** instead of all appearing
  when you touch the top of one screen, and a hidden one no longer takes clicks.

### Changed
- **Every window you can see in the preview card is live.** The windows peeking in beside the
  current one are live pictures too, cut to what shows and dimmed. They are drawn by Windows itself:
  nothing is captured or polled.
- **Apps asking for attention glow, like on the Windows taskbar.** A soft glow in the attention
  colour pulses a few times and then stays until you open the app, and an auto-hidden Dock comes out
  for a few seconds so you see it.
- Power actions (Launcher, Search, Quick Settings, Account card) now call Windows directly
  (`LockWorkStation`, `SetSuspendState`, `ExitWindowsEx`) instead of starting `shutdown.exe` or
  `rundll32`. Restart and Shut down are never forced, so apps with unsaved work can still ask
  first, and Sleep no longer turns into hibernate on PCs where hibernation is on.
- **Setup wears Lens's space look.** The real Lens icon, drifting stars that lean a little toward your
  mouse, and a rainbow nebula, all still under reduced motion.
- **Recent files show real files and folders.** The Dock, launcher and palette recent lists no
  longer show Windows protocol shortcuts (`ms-screenclip---source=PrintScreen (428)`,
  `ms-gamingoverlay--…`), system, app-data or temp paths, download leftovers or shortcuts whose
  target is gone. Recent shortcuts are resolved to what they point at, repeats merge, a burst of
  screenshots folds into one Screenshots row, and rows rank by recency plus how often you went
  there, favouring files and named or project folders. Read only: Recent items are never changed.
- **Cleaner window titles.** Recent window rows drop browser and profile suffixes, notification
  counters and raw links, and cut long titles at a word with a closing quote; long file names keep
  their extension visible.
- **Themes: three dark and three light recommended,** including the new Lilac Dawn. Appearance
  (and Simple mode) opens on a Current theme card, Dock style previews show the real music card and
  glows, and light themes no longer lose the Quick settings icon.
- **The Desktop tab no longer hides your desktop icons when Lens starts.** Icons are tucked away only
  when you ask. Drag the tab anywhere (it snaps to edges and remembers its place), hold Alt to click
  through it to an icon underneath, and watch items fly out of the tab when the drawer opens.
- **"Every display" is the new name for "Follow the pointer", and the default.** Push the pointer into
  the bottom (or top) edge of any display and the Dock and Top Bar come there. Existing setups switch
  to it once unless you picked a specific display; Main display is still in Settings.

### Added
- **Lens Music says when it's off, and can cover Spotify.** Now Playing with Music off says so and
  offers Turn on Lens Music instead of "Nothing is playing". The Dock music card's glow pulses with
  the music at any volume, and the first time Spotify opens Lens asks once whether to cover it with
  Lens Music (Settings › Music has the switch).
- **Setup is now full-screen slides.** It opens by itself on the first launch in its own window,
  with big animated slides: Welcome, Dock, Colours, Lens Apps, Widgets, Your apps, Extras and
  Done. The Lens Apps slide puts a Lens Apps button on your Dock and says where else to find it;
  the Widgets slide puts widgets on your desktop; the last slide shows where everything lives,
  with Open buttons for Lens Apps and Lens Browser.
- **Lens Apps opens after your first setup.** The free tools are the first thing you see once setup
  closes; turn that off on the Apps page.
- **An optional Lens Apps icon on your desktop.** Off until you turn it on, in setup or in Settings ›
  Lens Apps (which also gains an Open window button). It opens Lens Apps, starting Lens first if it
  isn't running, and Remove all Lens changes and uninstalling take it away. `lens://apps` links
  open Lens Apps too.
- **Installed Lens updates on every push to main.** A new update channel, **Every update to main**
  (the default during the beta), checks hourly for a signed build of the latest main and shows
  Restart to update; **Releases only** keeps to published releases. Settings › About & Testing ›
  Updates. Starts once the project's updater signing key is set up (docs/RELEASING.md).
- **Restart to update for Lens run from the source folder.** A build made from a clone of the
  repository checks `origin/main` every 30 minutes; when main has new commits the Top Bar pill and
  Settings › Updates say **Restart to update**, which pulls, rebuilds and starts Lens again.
- **Lens Browser welcomes you.** After your first Lens setup (and the Lens Apps window it opens),
  Lens Browser opens on a new welcome: make it your default browser, take a five-slide tour, bring
  bookmarks and tabs from another browser, and see what's new (the AI beside the page, magic
  right-click, context, your own agents, colour).
- **Lens Browser can be your default browser.** Make it your default registers it with Windows
  (your account only) and opens Default apps on it; links from other apps then open in Lens
  Browser. Remove all Lens changes and the uninstaller take the registration out again.
- **12 stock themes, new-tab backdrops and tab colours** in Lens Browser's Make it yours, and a
  theme pick in setup. The new tab shows the Lens orb.
- **Sleep, Restart and Shut down in Search and Quick Settings.** A quiet row of power buttons now
  sits in the top bar Search panel, the Dock's search panel and the Quick Settings flyout.
  Restart and Shut down ask for a second click within 4 seconds, so a stray click can't end
  your session.
- **A first-run tour you can try.** Setup now sweeps through everything Lens does, with working copies
  on the slides: a Dock that magnifies and bounces, a Top Bar with Search (it does sums), Quick
  Settings and power, the calendar and the Desktop tab, a Magic Mouse practice pad, Lens Browser
  tabs, a Lens Music player with lyrics, and Command with the optional AI. None of them change your PC.
  "Quick setup" on the first slide keeps only the choices.
- **Live wallpapers in setup.** Pick Aurora, Starfield, Constellation, Flow, Ink, Rain, Sky clock or
  Theme glow from previews that run for real; the ones that follow the mouse react to yours. Your
  Windows wallpaper is never changed.
- **A What's new you'll notice.** After an update, setup opens on a screen-wide rainbow banner with
  big cards for what was added, each with a line or two on what it does and a small × to put it away,
  and everything else folded underneath.
- **Like Spotify songs from the Dock.** The music pop-out shows a + beside the song when Spotify is
  playing; it turns into a check once the song is in Liked Songs. Now Playing's heart shows whether
  a song is already liked.
- **Magic snip in Lens Browser: hold right-click, drag over anything.** Hold the right mouse button
  on a page and the pointer turns into the Magic pointer; drag over an area (or let go to use the
  thing under the pointer). Lens reads what's there and offers what fits in one flyout: text gets
  Copy, Summarise, Explain and Translate (moved up for another language); code gets Copy code,
  Explain and Check for bugs; a table copies as CSV or Markdown; a picture gets Copy, Save, Ask and
  Find similar; a video gets Record this clip, Grab this frame and Transcript; links open, preview
  or copy. Screenshot, record, pin and Shelf use Snip on that exact area. A quick right-click is
  unchanged. Every choice goes through the shared safety check, AI choices use your chosen AI
  helper, and a password field in the area is left out. Settings › Lens Browser › Hold right-click
  for Magic (on by default; the hold time is Magic Mouse's).

## [0.4.0] - 2026-11-27

### Installing
- **Download and install, no building needed.** The installer is on GitHub Releases: a per-user
  install with no admin prompt, a new dark Lens look on its pages, and WebView2 fetched when missing.
- **Uninstall puts Windows back.** Uninstalling from Settings › Apps first undoes every change Lens
  made (taskbar, desktop icons, start-with-Windows, shell mode, folder icons and the rest of Remove
  all Lens changes) and logs it to `%TEMP%\LensUI-uninstall.log`; "Delete the application data"
  also removes `%APPDATA%\LensUI`. Installing over a running Lens gives the taskbar back.
- **Building from source is faster and explains itself.** The final `lens-ui` step (530/532) no
  longer optimises and links Lens three times. `Build-Lens-UI.bat` checks every prerequisite and
  names the fix, prints progress during the long compile, keeps a full log in `build-logs\` and
  explains common failures (missing linker or SDK, out of memory, locked exe, disk, network).

### Added
- **Lens Apps updates: manual by default, automatic if you want it.** An app with a newer version
  shows "Update available" with a one-click Update. A new **Update apps automatically** switch in
  Settings › Apps (off by default) lets each check also update the apps Lens installed; apps you
  installed yourself always wait for you (B-122).
- **Website: icons on the tour tabs**, drawn like Lens's own app icons (a bold white glyph on a plain
  dark tile; Lens Browser keeps the Lens logo).
- **Link rules in Lens Browser.** Send links to a space by site ("github.com goes to Code"), by the
  app they came from ("links from Slack go to Work") or by words in the address. Arc's Air Traffic
  Control rules come over with an Arc import and leave with its undo.
- **`lens` on the command line, for your own Claude Code or Codex.** `lens-ui.exe --cli browse read`,
  `browse click 12`, `computer windows`… talk to the running Lens (MCP on), one client per terminal,
  through Lens's grants, approval card and page checks; sign-ins stay in Lens. Page outlines are
  compact (about the size of the page's plain text, with every control numbered). Setup for Claude
  Code and Codex and the measured token costs: docs/AGENT_CLI.md. Lens's MCP browser tools now reach
  the real Lens Browser.
- **Published Lens Browser benchmarks** (cold open, memory with 1 and 10 tabs, tab switch), measured
  on every pull request on CI's Windows runner, with the method and caveats: docs/BENCHMARKS.md.
- **What Lens Browser sends, spelled out**: filter lists, site icons and the update check, nothing
  else; Settings › Lens Browser › Privacy shows this session's requests.
- **Your accent, where it counts.** Pick an accent colour and Lens now shows it on the things that
  are on or selected: switches, the mark under a running app (the focused one in full), keyboard
  focus rings, sliders and meters, selected chips and tabs, the main button of a card or a setup
  step, and a soft wash on the selected row in Settings and Search. A new **Accent strength** choice
  in Settings › Appearance (Subtle, Balanced, Vivid; Balanced by default) shows a small sample of
  each before you choose. Lens keeps the accent's hue and adjusts its shade for the theme you're
  on, so it always reads (at least 3:1 as a control, 4.5:1 for text on it), checked for every
  theme and for any colour on the wheel. A white, black or grey accent shows no colour, so the
  default look is unchanged; High contrast keeps its plain chrome. Colours inside Lens only:
  nothing in Windows changes.
- **Your accent in Lens's own apps too.** Lens Browser, Lens Music, Cleaner, Lens Apps (and the
  apps it opens: Notes, Timer, Calculator…) and Snip now show your accent the same way Settings
  does: on switches, selected chips and tabs, the main button, focus rings, progress and meters,
  and the selected row, at your Accent strength, adjusted so it always reads (a navy accent on a
  dark theme, or a pale yellow on a light one, no longer disappears). Lens Music's artwork colours
  go through the same check, and "Theme follows music" now recolours these controls as well.
  Selected text uses your accent with readable text on it instead of a fixed blue. A white, black
  or grey accent shows no colour; High contrast is unchanged.
- **Lens Browser presses like the rest of Lens.** Every button, tab and row in Lens Browser uses the
  shared weighted press (light for rows and tabs, heavier for the main actions); Cleaner, Lens Apps
  and the Dock's music card no longer sink twice on a click.
- **The Dock presses like the rest of Lens.** Dock icons, the system area and the Dock's menu use
  the same weighted press as Settings; Settings and Quick settings grow out of the Dock button that
  opened them; the highlight in the Dock's search filters slides to the option you pick.
- **Lens Browser tab styles.** Make it yours › Tab position: Vertical (the sidebar) or Horizontal,
  with five styles drawn by Lens: Curved, Joined, Compact (one row, icon tabs), Dynamic (address
  bar, then tabs; the previous horizontal look) and Merged (the open tab is the address bar). Spaces,
  pinned tabs, folders (a dropdown chip), split view, the AI panel and the keyboard work in each.
- **A short Lens Browser setup on first open.** Bring your bookmarks and tabs (with a count first),
  pick how tabs look, choose ad blocking and a search engine (listed alphabetically, none
  recommended), and turn the AI panel on or off. Nothing changes until Done; Skip leaves
  everything as it was. Run it again from Settings › Lens Browser.
- **Lens Browser blocks ads and trackers inside pages.** Scripts, images and frames from ad and
  tracker hosts are filtered with EasyList and EasyPrivacy (downloaded weekly from easylist.to,
  credited in THIRD_PARTY_NOTICES) on top of Lens's own short list. A shield in the address bar
  shows how many requests were blocked on the page; click it to allow ads on that site. On by
  default; it only changes what Lens Browser's own tabs load. Not yet run on a real PC.
- **Split view in Lens Browser.** Drag a tab onto the page to open it beside the current one, or
  press Ctrl+Shift+S; Ctrl+Shift+X swaps sides; drag the divider (or use the arrow keys on it) to
  resize. Click into either page to work there. Not yet run on a real PC.
- **Real site icons in Lens Browser.** Lens fetches each site's icon once, from that site, and keeps
  it on this PC; the frame only ever sees a checked image. Letter icons when there is none, or
  with Settings › Lens Browser › Site icons off.
- **A fuller import from Arc and Zen.** Arc spaces keep their colour and emoji, nested folders, split
  views and the favourites row; Air Traffic Control rules are found and counted. Zen workspaces,
  essentials, folders and splits come over too. Still undoable in one step. (Ideas learned from
  Ardia; no code used.)
- **Immersive: Now Playing full screen (learned from Cider).** Big artwork, its colours drifting
  slowly behind it as soft gradients, and big synced lyrics with the line being sung bright. Open
  it from Now Playing (or F11 there), the Dock music card, or by typing "immersive" in Lens
  Command; Esc leaves. The cursor and controls hide after a few seconds without the mouse moving.
  It opens on the monitor you're using and never over a full-screen game or film, stays still
  when motion is reduced, and stops drawing while it's hidden. An optional sound glow is in
  Settings › Music › Tweaks.
- **Now Playing takes its colours from the artwork**, and only where they read: every accent is
  checked at 4.5:1 against the background it sits on, otherwise your theme accent is used. The
  window is matte now (no blurred copy of the cover, no glass panels).
- **Lyric timing per song.** −0.5 s / +0.5 s (or `[` / `]`) when a song's lyrics run early or
  late; Lens remembers it for that song.
- **Lyric translation (opt-in).** Settings › Music › Synced lyrics › Offer translations. Lens AI
  translates the lyric lines: your local model when one is running, otherwise the AI you chose,
  under its privacy mode ("Ask each time" asks first). It says who translated, keeps the result on
  this PC, and you can show the original, the translation or both.
- **Show what you're listening to on Discord (opt-in).** Through the Discord app on this PC only;
  Lens itself sends nothing over the internet. Needs your own Discord application ID; Private
  listening hides it.
- **Equalizer, the honest way.** Lens has no audio engine of its own, so Settings › Music ›
  Equalizer works with Equalizer APO (free, by Jonas Thedering): pick Flat, More bass, Clear
  voices, More treble or Late night and Lens switches its preset with one marked line; Off and
  Remove all Lens changes take it out again. Not installed? Get it from Lens Apps. Spatial sound
  opens Windows' Sound settings, because apps can't switch it.
- **Lens Remote (Tester mode preview).** Control the music from your phone on the same home
  network after scanning a one-time code. Off by default, home network only, stops by itself after
  10 minutes without use, with a "Remote on" pill in the Top Bar. It's plain HTTP on your network
  (no certificate is possible there), which is why it's a preview; Settings explains the limits.
- **Music setup and Tweaks.** A short three-step setup at the top of Settings › Music (skip it any
  time) and a Tweaks section that groups the advanced options.
- **Controls you can feel.** Buttons, tiles, chips, switches and rows in Settings, setup, Quick
  settings and Search now press like a well-made key: they sink the moment you press (mouse, touch
  or Space/Enter), stay visibly pressed for at least 90 ms even on the fastest click, and spring
  back with a small, damped settle. Three weights: rows and tabs only darken a step, buttons sink a
  little, primary and destructive actions sink deeper. A button that starts work stays pressed
  until it's done and shows a small spinner after 300 ms, without changing size. Switch knobs
  squash slightly as you press and travel with the spring; segmented choices slide their
  highlight to the new option; sliders grow a pixel while you hold them. With reduced motion,
  presses show only the colour step.
- **Things come from somewhere.** Quick settings and Search grow out of the Top Bar button that
  opened them and shrink back into it when they close; Settings pages and setup steps slide in the
  direction you're going. The windows themselves never move or resize during the motion.
- **Magic selection bar and Magic Search (off by default).** Turn it on in Settings › AI &
  Command › Selection bar. Select text anywhere and a small matte bar appears just below it:
  Cut, Copy and Paste (only when they'd work, sent to the app you're in, which keeps the focus),
  Magic Search, and up to nine of your own actions from the right-click catalogue, each with an
  optional hotkey (none by default, checked against Windows, Lens and app keys). It recognises
  links, e-mail addresses, sums, units, colours, paths and code and shows a one-line preview,
  worked out on this PC. **Magic Search** opens a pop-out by the selection with a short cited
  answer (your local model first; a cloud AI only as your AI settings allow, and it says which
  answered), web results from your Lens Browser search engine and Wikipedia, and matches from your
  Shelf, clipboard history, notes and recent files (found on this PC, never sent). Follow-ups,
  copy with or without sources, save to the Shelf or as a note, and replace the selection (asks
  first). Also from Command ("magic search …") and the Magic window. It works everywhere except
  terminals, consoles, remote-desktop and VM windows, password managers, password fields,
  elevated apps and games, and you can change the list. It replaces the selection bubble; if the
  bubble was on, the bar is on. Not yet confirmed on a real PC.
- **Lens Apps has a Library.** A second view next to Discover lists everything from the catalogue
  that's on this PC, with the installed version, what an update would bring ("4.5.1 → 4.5.3"), who
  made each app and its licence. **Update all** asks once, on the same approval card as everything
  else, and shows every app, its version change and its source; updates then run one at a time and
  any that hasn't started can be cancelled. Nothing updates by itself. If winget can't be asked,
  the Library says so instead of showing an empty list.
- **Credits and licences in plain words.** Every app page now has a "Credits and licence" section:
  who made it, where the source is, and what the licence means for you in one or two sentences
  (permissive, copyleft, network copyleft, weak copyleft, or free but not open source). When Lens
  hasn't read the licence in the project's own repository yet, it says that too. Cards and Library
  rows carry the same licence chip, and each page ends with "Names belong to each project. Lens
  isn't affiliated with them."
- **A real screenshot gallery on app pages.** Previous / next, dots and the arrow keys, with a line
  saying which project each image comes from. It moves on by itself only until you take over, never
  while the window is hidden, and not at all with reduced motion.
- **Remind me, on any to-do in Lens Notes.** A small bell at the end of an unticked to-do offers
  "In an hour", "This evening" and "Tomorrow morning" and sets a Lens Timer reminder named after the
  to-do. It rings whether or not Notes or Timer is open.
- **"Make stickies clickable" is a button in Lens Notes**, not only Ctrl+Shift+U, so a click-through
  sticky always has a visible way back.
- **Live text in Lens Snip.** In the studio, press L (or the new Select text tool) and the words
  Windows OCR found become selectable on the image: drag across them, double-click a line, or use
  the arrow keys with Shift. Copy just those words, highlight them, or hide them, each snapped to
  the text. Links, email addresses, phone numbers and sign-in codes in the snip get a one-press
  copy. Everything is read on this PC and nothing is sent. Not yet confirmed on a real PC (OCR word
  boxes come from Windows).
- **Undo when you remove a snip from history or an item from the Shelf.** A snip is really deleted
  five seconds after Remove; a Shelf item can be put back for six.
- **The Menu key and Shift+F10 open a Shelf item's menu** with "Lens ›" focused, and focus returns
  to the item when the menu closes.
- **Dock keys: the Dock works from the keyboard.** With a Dock icon focused (Tab from search, or
  after a click) the arrow keys along the Dock move between icons, Home and End jump to the ends,
  and typing finds an app by name: the others step back and a small chip shows what you typed
  (the same letter again steps through apps that start with it). The arrow that points into the
  screen opens the app's window list and moves into it: Up and Down between windows, Enter to
  switch, Delete to close one, Esc back to the icon. The titles list now shows every window (it
  stopped at seven). No setting and nothing changed in Windows. Not yet confirmed on a real PC.
- **The Dock says when something didn't work.** Opening an app, switching or closing a window, or
  opening Settings from the Dock used to fail without a word; a short line now appears beside the
  Dock ("Couldn't open Spotify.") and goes by itself.
- **Small touches on the Dock:** a newly pinned app drops into place and settles; badge counts roll
  when they change; the search panel's rows arrive in order. All still with reduced motion.
- **Desktop widgets (preview, off by default).** Widgets pinned on the desktop in a snapping grid,
  above the wallpaper and below every app window: an analog clock and a world clock, today's list
  from the Lens calendar (tick items off in place), your latest Lens Notes, Now playing with
  play/pause and skip, this PC's battery, and the Dashboard widgets you already approved (weather, a
  feed…). Right-click a widget for Small, Medium or Large, Edit and Remove; Edit Widgets… dims the
  desktop and opens a gallery with search, kinds and size previews to click or drag onto the
  desktop. Neighbours glide out of the way (transform only; still with reduced motion). The widgets
  never take the focus, stay out of Alt+Tab and the taskbar, let clicks through between them, hide
  for fullscreen apps and anti-cheat games, and stop their one shared clock while hidden or covered.
  Turn it on in Settings › About & Testing › Magic (preview) or the Dashboard's Widgets lane; Command
  "edit widgets" opens the gallery. Uses only data on this PC; layouts are kept per monitor in
  `%APPDATA%\LensUI\desktop-widgets.json`.
- **The Dock's music pop-out, redone (hover Spotify in the Dock).** Bigger artwork with the title,
  artist and a small live level meter; elapsed time, a seek bar you can click, drag or move with
  the arrow keys, and the length; Up next, previous, play/pause, next and a Search button that
  opens Spotify's search. A soft "sound glow" in the artwork's colours (or your accent, with no
  artwork) rises from the Dock edge and breathes with the music. It stays matte and opaque (no
  blur), is still when motion is reduced, and keeps text at 4.5:1 or moves below the controls.
  Both are on by default and can be turned off in Settings › Music › Dock music pop-out; they read
  the speakers' level (one number, no sound) only while the pop-out is open and music plays.
  "Media controls in the Top Bar" moved from the pop-out to the same page.

### Fixed
- "Theme follows music" no longer leaves white in place of your accent when the music stops; it
  puts your own accent back (B-140).
- Alt+drag, Magic and App hotkeys: the options under each switch can be clicked while the feature
  is off (they were dimmed and ignored the mouse, but still took keyboard focus) (B-58).
- Text on an accent-coloured button or pill is always readable, the Night light switch keeps its
  knob on light themes, and focus rings no longer vanish with a dark accent on a dark theme
  (B-111 to B-113).
- Settings buttons no longer sink twice on a press (B-114).
- **The Top Bar no longer stays up after Lens was briefly busy.** If Lens's window watcher was held up
  for a couple of seconds (most often right after start-up), an auto-hidden Top Bar could stay on
  screen until the pointer touched the top edge; it now hides as soon as the watcher runs again.
- **A click outside the Launcher closes it even when Windows didn't give it the focus.** It used to
  stay open behind your apps until you opened and closed it again.
- **Alarms keep their time when the clocks change.** A Lens Timer alarm set for 07:00 rang at 06:00
  or 08:00 after daylight saving started or ended, or after a move to another time zone. Alarms now
  follow the PC's local time. A timer or alarm that comes due while the PC is asleep says it is
  late when it rings. Not yet confirmed on a real PC.
- **An alarm that is only waiting no longer wakes Lens every second.** The timer thread used to
  tick and notify every Lens window once a second for as long as any alarm was switched on.
- **Apps Lens keeps itself can be removed from Lens Apps.** ThumbDesk and other portable releases
  had no Remove in the ⋯ menu. Failed removals, "Undo Lens setup", Open and Show in folder now say
  when they didn't work, and Retry on a failed update retries the update.
- **Two Lens Apps settings that did nothing are gone.** "Update apps Lens installed automatically"
  and "Check for updates" were saved but never read. The card now says how updates really work.
- **Lens Apps keeps the keyboard.** Opening an app's page moves focus to it, Esc goes back from
  anywhere on the page, and focus returns to the card you came from.
- **Failures in the Lens apps no longer pass silently.** Core apps (Monitor, Startup & Uninstall,
  Timer, Calculator, Color, Notes, Power, Network, Clipboard), Lens Cleaner, Feeds, Messages and
  their Settings cards now say when something you asked for didn't happen. A Stop that didn't reach
  a scan says the scan is still running; a reply that couldn't be sent stays on screen until you
  close it.
- **Text you cropped out of a snip no longer goes with it.** Copy text, Shelf, Paste to Claude, Ask
  and Translate now use only the words still inside the crop (and inside a freeform outline).
- **Cropping in the Snip studio no longer stretches the picture or misplaces new marks.** The crop
  is an outline while you edit and is applied when you copy, save or share.
- **Enter on a focused Snip studio button no longer also runs Copy**, and typing in the language
  list no longer triggers shortcuts.
- **Snip history shows the newest search** when answers arrive out of order, and says so when
  Keep, Remove or opening a snip fails.
- **Voice conversation no longer leaves a listener behind when interrupted**, and its hidden
  window no longer redraws every second.
- **Failures in Snip, voice, Magic Start and the Shelf no longer pass silently.** They are said
  where you are, or written to the log with what was being done.
- **Magic Start keeps the selected row in view and announces it** to screen readers.
- **"Snip this window" and "Open in Lens Browser" now appear in the Magic window** (Snip while
  Lens Snip is on; Lens Browser for browser windows). Snip opens in window mode with that window
  under the pointer, so one click takes it.
- **Windows on the wrong Dock icon.** A window Lens couldn't name (an app running as
  administrator) could sit on any pinned app with "app" in its name, such as WhatsApp, and one
  window could show on two pins (Notepad on both Notepad and Notepad++). A window now sits on one
  pin: the one that is exactly its program, and only otherwise the closest name.
- **The Dock's right-click menu could open partly off the screen** on a Dock at the left or right
  edge, and under the Top Bar. It is placed from its real size now.
- **Icon sizes in the Dock's right-click menu did nothing on some styles** (Slim, Taskbar, Studio,
  Islands, Unified, or any style given its own size) and marked the wrong size. They change the
  size you see, on every style.
- **Top Bar buttons could stay click-through after a refused report.** The bar tells Lens where
  its buttons are; a report Lens refused was remembered as sent and never tried again.
- **The Launcher closed before it could say an app didn't open.** It now closes once the app has
  been asked to open, and stays with the reason when that fails.
- **The Top Bar redrew itself every second** to show a clock that changes once a minute. It and the
  Dock's clock now wake on the minute, and not while hidden.
- **Plainer names on the Dock.** Menu rows are in sentence case and say what they do ("Run as
  administrator", "Open file location", "Add divider after", "Close all 3 windows"), the menu is a
  real menu for screen readers, and its icons follow the theme.
- **The hot-corner picker couldn't be clicked while Hot corners was off.** It's dimmed now, not
  dead, so you can set corners up first; only "Try it" needs the feature on.
- **Some Settings switches vanished or stopped responding after one click** (Animated backdrop,
  startup apps, Animation effects). They now stay put, keep keyboard focus, and say why when
  Windows refuses.
- **Failures in Settings no longer pass silently.** A refused save, a page action or a Windows
  setting that didn't change now says so in the toast or next to the control.
- **Contrast in every theme pack.** All 87 packs now keep body text at 4.5:1 and hints, icons and
  the accent at 3:1 on surfaces and cards. Lighter dark packs (Catppuccin, One Dark, Monokai and
  others) get brighter secondary text, and two light packs' accents are a shade darker. The full
  table is in docs/THEMES_AUDIT.md.
- **The Dock could fail to show on another monitor.** Moving a window onto a monitor with other
  scaling makes Windows resize it on the way, so the Dock (and the extra Top Bars) could end up the
  wrong size, with the Dock pushed off the screen. Every placement is now checked and done again
  when it didn't land, and an idle Dock goes back to its place about every two seconds, also while
  it is auto-hidden.
- **Pop-outs from a Dock on the left or right edge** now open on the Dock's own monitor with
  "Follow the pointer", never over the Dock, and use the top of the screen when there is no Top Bar.
- **Settings and Search could cover the Dock on small, highly scaled screens** (1280×720 at 150 %).
- **After Explorer restarts, apps asking for attention still show on the Dock.**
- **A refused window call no longer leaves the Dock or a pop-out stuck.** Closing a pop-out, the
  Dock's click-through and its "menu closed" report are tried again, and what failed is logged.
- **Lens's window buttons could be drawn over anti-cheat games.** The engine that draws them kept
  its own list of four names; the shared list has 42. It now uses the shared list, as do tiling,
  Alt+drag, the keyboard hook and pointer effects, and a test fails the build if any of them names
  a process itself again. Fullscreen windows are skipped even when they keep a title-bar style.
- **Apps on the window-button exclusion list still got buttons.** The list is now honoured, and
  has a home: Settings › Windows & Keys › Window styling › Apps and window buttons, where
  protected apps show a locked "Protected" badge.
- **Window button styles did nothing outside Lens's own windows.** Soft, Small dots and Pills are
  now drawn over other apps too.

### Changed
- **Lens Apps licences checked.** 49 of 53 catalogue licences are now read from each project's own
  repository (the ArtCraft apps are MIT OR Apache-2.0; Blender and Kdenlive GPL-3.0; OBS, VLC
  GPL-2.0-or-later; Zed GPL-3.0-or-later; Joplin AGPL-3.0-or-later; 7-Zip LGPL-2.1-or-later), so
  their "not checked" caveat is gone.
- **Lens's own app icons are simpler and bolder.** Monitor, Timer, Notes, Calculator, Color, Power,
  Network, Clipboard, Startup, Feeds and Messages (in the Dock, Search, Command and their title
  bars), and Lens's apps on the website, now share one set: a thick white glyph on a plain dark
  tile, with no colours, gradients or glow, so they stay readable at small sizes. Lens Browser keeps
  the Lens logo, redrawn flat so it is crisp in the Dock. Other apps' icons are unchanged.
- **Lens Apps, the core apps, Cleaner, Feeds and Messages feel like the rest of Lens.** Every button
  declares a press weight for the new press system, small controls have 32 px targets, Lens Cleaner
  uses the shared motion timings, and Lens Apps draws only with theme colours (the danger button's
  white text and two fixed ambers are gone).
- **Sentence case** for the Top Bar's button names ("Previous desktop", "Wi-Fi and network") and
  the remaining Title Case labels in Settings; Settings controls also got consistent hover,
  pressed and disabled states.
- **Top Bar buttons are named in sentence case** for screen readers ("Previous track", "Volume and
  audio mixer"). Lens Command's results and Magic's "what to act on" changes are announced.
- **Snip's shortcut is Ctrl+Alt+X** (was Ctrl+Shift+S, which is Save As in most apps). If you never
  changed it, it moves once; a shortcut you chose is kept. Snip's settings warn when a shortcut
  would break a common app shortcut, and the shortcuts sheet shows the one Snip really has.
- **The Updates card says so when updates can't run.** A build without an update key (releases
  aren't signed yet, or a development build) shows why and a button to the Releases page instead
  of a "Check now" that could never find anything.
- **Lens no longer changes Windows' accent colour on its own.** Picking a Lens accent used to
  write it into Windows' accent (title bars, Start, the taskbar) as well. That's now a separate
  "Also use this accent in Windows" option under Appearance, off by default; turning it off puts
  Windows' own accent back.

### Added
- **Magic Mouse (M3, off by default):** turning it on (Settings asks first) gives you the Lens
  Magic pointer, the Lens cloud in a ring, at every Windows pointer size, with a high-contrast
  variant. Hold the left button, then drag, to grab part of the screen and copy it, copy its
  text, save it, put it on the Shelf or ask Claude about it (Claude asks before anything leaves
  your PC). Hold and let go to open Magic. A quick click is still a click. Your own pointers come
  back when it's off, on exit, after a crash, with Remove all, and while a game or fullscreen app
  is in front. See docs/CURSORS.md.
- **Unified Dock style.** One floating pill: the Launcher first, your apps, then the tray, a
  notification bell with a count and a two-line clock (the time, and "Thu 26 Nov" below it). Pick
  it in Settings › Dock & Bar or in the setup wizard. Settings and Search open above it at the same
  width as on Floating.
- **Window carousel.** Pointing at an app with two or more windows shows them as a carousel: the
  current window large in the middle with its title and a close button, its neighbours peeking in,
  and dots below. Scroll, use ‹ ›, the arrow keys or the dots to move; click to switch to it.
- **Window-count marks on every Dock style.** A short dash under an app with one window, three
  small dots under one with several.
- **The Dock reflows smoothly** when apps are pinned, unpinned, reordered, opened or closed
  (instant with reduced motion).
- **Pin glyphs in the Launcher.** Apps pinned to the Dock show a small pin; right-click to pin or
  unpin.
- **Pointer halo switch** (Settings › Dock & Bar › Top Bar). The see-through ring that shows where
  clicks pass through the Top Bar can be turned off, and it is never drawn while Windows'
  transparency effects are off.
- **How long pop-outs wait before closing** (Settings › Dock & Bar › Advanced › Close after): Short,
  Normal (the old 1.5 s / 1.8 s) or Long, for Quick Settings and Settings on the Dock.
- **Safety card** (Settings › About & Testing › Safety net): what Lens changes on this PC, from
  the same list Remove all walks; what it never touches; the keys that always reach Windows; Safe
  Mode; holding Shift at sign-in to skip Lens; and buttons to Report a problem and Remove all.
- **Window buttons on the left** (Apps and window buttons › Buttons on the): used where a window's
  title bar is free on the left; apps with tabs or tools there keep their buttons on the right.
- **Command teaches where settings live.** After Command changes a setting, the card says where to
  find it ("Settings › Dock & Bar › Dock style") with a "Show me" link.
- **Magic Start and Shelf to Notes (M4, off by default):** with the Magic button on, a Windows-key
  tap opens Lens Magic Start (search, pinned apps, Magic actions, recent files and Shelf items, Lock
  and Windows Start). Ctrl+Esc always opens Windows Start, Win+key shortcuts are untouched, and if
  Lens doesn't answer within 300 ms Windows Start opens instead. With Shelf to Notes on, "Make a
  note" in the Shelf saves a note to Lens Notes, exports it as Markdown, text or PDF, or sends it to
  a Matrix room after you approve the exact text. See docs/MAGIC.md and docs/SHELF.md.
- **Dashboard widgets and X (M2, off by default):** with Magic Dashboard and Widgets on, the
  Dashboard's Widgets lane takes widgets from a small gallery (weather, a news feed, a GitHub
  release, crypto prices, world clocks, this PC). Each one shows the sites it will fetch from and
  asks before it's added; Sources lists every approved site with Remove and a switch that stops all
  widget fetching. Lens does the fetching (https only, never this PC or the local network). The X
  lane shows X's own timeline embed with your OK, plus an Open X button. Every card has "Ask about
  this", which puts only that card's words into Ask. Empty Inbox, Feeds and Today lanes open the
  place that fills them. See docs/DASHBOARD.md.
- **Magic Dashboard (M1, off by default):** with Magic Dashboard on, "dashboard" in Command or the
  Top Bar button opens a slim panel with Inbox, Feeds, Today, Shelf and Now playing lanes filled
  from Lens's own data, in Glance, Focus or Board. Nothing is fetched from the network. Learned
  ordering stays off unless you turn it on, and can be forgotten. See docs/DASHBOARD.md.
- **Magic previews (off by default):** the groundwork for the Magic Dashboard, Magic Mouse, the
  Magic button, Shelf to Notes and Lens Studio v2. Nothing changes unless you turn one on in
  Settings › About & Testing › Magic (preview), which only appears in Tester mode. See
  docs/plans/MAGIC_WAVES.md.
- **ThumbDesk in Lens:** the controller companion from the makers of Lens (use the whole PC from an
  Xbox or PlayStation controller) is in Lens Apps under "From the makers of Lens", with a "Use a
  controller" card in Settings › Gaming and Accessibility, `/thumbdesk` in Command, and a small
  "Voice"/"Paused" badge on its Dock icon. Lens keeps it as a verified portable program in its own
  apps folder and only reads its status.
- Lens Apps supports portable apps (`"portable": true`): kept in Lens's apps folder, removed by
  deleting that folder.
### Changed
- **Themes change colours only.** Applying a theme or featured look no longer changes the Dock's
  style, size, motion or position; the look's font and shape style come along only when "Also use
  the look's font and shape" is ticked. Theme descriptions no longer promise a Dock layout.
- **Settings and the Dock search keep their own size** on every Dock style (Slim and Minimal no
  longer squeeze them, Taskbar no longer stretches them across the screen). With the Taskbar
  style they open like the Windows 11 Start menu and Search: above the bar with Windows' gap,
  centred or at the start side, not fused to the bar.
- Picking Dock styles quickly restyles the Dock once, when the clicks stop.

- **Lens Browser sidebar, simpler:** open tabs come first in quiet Today / Earlier sections (or by
  site, or one list); pinned tabs and favourite bookmarks are icon tiles; folders sit at the bottom,
  one line each; chats fold away; sleep, audio and pin show on hover. Find a tab with Ctrl+Shift+A.
- **Make it yours › Sidebar:** full or icons only, left or right, width, grouping, and whether
  chats, now playing and spaces show.
- **Lens row in the sidebar:** Tidy (also Ctrl+Shift+K), Close duplicates and Group by site now
  show what they will change and wait for Apply; Summarise asks about your open tabs.
### Added
- **Lens setup on the first launch and after every new version:** pick a Dock (floating is the
  default), colours and optional extras, or read what's new after an update. Nothing changes
  until Finish, and Skip keeps everything as it is. Run it again from Settings › About & Testing
  or by typing "setup" in Command (docs/SETUP.md).
- **Launch-Lens-UI.bat** says "Lens", installs dependencies only when `bun.lock` changed, offers
  the dev build or your last built Lens, and opens the setup once after the folder was updated.
- **Lens › in right-click menus.** Dock app and Shelf item menus end with a "Lens ›" row with the
  Lens logo. Hover it, click it or press → to pan the menu into the Magic actions for that item;
  ← or Esc pans back. Picking one runs it in the Magic window. Alt+right-click still opens the
  Magic window directly.
- Shelf items have a right-click menu: Use as context, Copy, Pin, Remove, and Lens ›.
- The File Explorer "Lens ›" menu (off until you add it in Settings › Connections) now also
  appears inside folders and on drives. Existing installs see **Update…** to add the new places.
- **Restart to update:** when a Lens update is available or downloaded, the Top Bar shows a pill
  and you get one notification. "Get it ready" mode downloads (and verifies) in the background;
  nothing installs until you choose Restart to update, which puts the desktop back, installs and
  starts Lens again. What's new is shown in Settings › About & Testing › Updates. Also `/update`
  in Command and "Check for updates…" in the tray menu.
- **Report a problem:** Settings › About & Testing, the tray menu, `/report` in Command and the
  card a crashed window shows. Choose what to attach (versions, recent log, latest crash report,
  self-test, which features are on), see exactly what will be shared with user names, e-mail
  addresses and keys removed, then open a prefilled GitHub issue, copy it, or save it. Lens
  uploads nothing itself.

### Developer
- **Lens Mission Control** (dev builds only, docs/MISSION_CONTROL.md): the maintainer's admin
  window for running the project. Pulse (main CI, Pages, PRs, release, dev folder, bugs, research
  top 3, trends), a PR board with READY / WAIT / BLOCKED and known-flake detection, one bugs
  inbox, ranked suggestions from research, the combinator and Fable notes, real-PC checklists,
  roadmap, quality (tests, flaky-test leaderboard, perf budgets, goldens), releases, dev folder,
  the local Lens, schedules and agents with "Copy brief", and the project brain. Read-only by
  default; every write is shown exactly and confirmed, and goes to a local audit log. The GitHub
  token stays in Windows Credential Manager. It is compiled only with the `admin` feature that
  Launch-Lens-UI.bat's dev build turns on; release builds can't include it, and CI checks that.

## [0.3.0] - 2026-11-24

First release built by the release workflow. It includes everything listed under 0.2.0-beta,
which was never released on its own. Parts that need a real Windows PC to confirm are listed at
the end.

### Added
- **Lens Browser, rebuilt:** one box for tabs, bookmarks, history and search; a new tab page;
  item-by-item import from your old browser that you can undo; tabs that come back after a
  restart; Lens on every page, with every step shown; video transcripts you can search.
- **Site permissions in Lens Browser:** a bar under the address bar for camera, microphone,
  location, notifications, clipboard and multiple downloads (Block / Allow once / Allow on this
  site), remembered per site and removable from the site button or Settings. No answer means no.
- **Failsafe:** a window that crashes says so and reloads itself, and gives up politely after three
  failures in a row; a dead browser engine process is detected and its window reloaded; a Lens
  that crashes twice at start offers Safe Mode; damaged settings lose only the damaged values.
- **Agent safety wired everywhere:** Command plans, voice, MCP tools, the browser agent, Snip and
  the AI runner all pass through one check for risky links, hidden instructions and data leaks.
- **Themes:** 12 featured looks and the Wallpaper Switcher in the customizer.
- **Backdrop Lab, Living Skies, Lens Cleaner, core apps** (Monitor, Timer, Notes and more), and
  **Lens Feeds and Lens Messages**, now reachable from Command, the Launcher and the dock.
- **Settings Simple / Advanced** with grouped Quick settings.
- **Magic right-click menu** from dock apps (Alt+right-click or "Magic menu"), Shelf items and
  notifications.
- **In-page Lens buttons** next to videos, posts and media in the browser extension.

### Changed
- The product and its AI are now called **Lens** everywhere you see a name. The install folder,
  `%APPDATA%\LensUI` and the app ID are unchanged, so settings carry over.
- Window buttons default to Yellow · Green · Red.
- The Taskbar dock matches Windows 11: 48 px bar, 24 px icons, flat hover and focus plates, and
  pinned apps in the same order as the Windows taskbar.
- Smoother motion: windows, flyouts, meters and bars move on the compositor instead of resizing;
  Settings switches tabs with fewer stalls.
- One clipboard history and one place that writes your settings (safely, refusing settings Lens
  could not load back).
- Command takes keyboard focus as soon as it opens, so the first Enter runs.
- **Start with Windows is now off for new installs** (existing settings are kept).
- The Windhawk window-styling mod is only installed when you click "Install in Windhawk", and it
  now skips every game on Lens's anti-cheat list (42 names, kept in sync by a test).
- "Remove all Lens changes" with "delete data" keeps the Lens data folder when any undo step
  failed, so the backups needed to retry aren't lost.

### Fixed
- Docks that forgot to hide; clicking outside an open dock area now closes it.
- Themes that froze the desktop; buttons that stayed lit after a press.
- A development build that could start at sign-in and cover the desktop.
- "Remove all Lens changes" now also removes the presence pause hotkey (Ctrl+Alt+Pause), the Claude
  Desktop entry and the Spicetify theme, and never deletes folder contents it cannot restore.
- Accessibility: named switches and icon buttons, keyboard focus in the dock menu.

### Not yet confirmed on a real PC
- Site permission prompts in Lens Browser, the Magic menu over dock items, and keyboard focus in
  the dock menu were tested in CI's Windows runner and headless harness, not by hand.
- A first keypress in Command right after it opens may still be lost in rare cases (B-12c).
- One-click transcription setup stays off until its download checksums are pinned (B-07).
- Installers are not Authenticode-signed, so SmartScreen warns on first run.

## [0.2.0-beta] - Not released

Never published on its own; everything below ships in 0.3.0.

The version number in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json` is
`0.2.0`; this entry is labelled beta because parts of it have not yet been run on a real Windows
machine (see the last section).

### Added
- Full Windows icon set: `icon.ico` with 16, 20, 24, 32, 40, 48, 64, 96, 128 and 256 px frames (the
  three smallest are drawn separately so they stay sharp), the PNG sizes Tauri bundles, and the
  Microsoft Store tile logos.
- Content Security Policy for every Lens window (previously `null`). Scripts load only from the app
  bundle; plugins, wallpapers and the messaging/AI panes are allowed by name. See
  `docs/RELEASING.md` → "Content Security Policy".
- Plugin grant integrity: approved plugin permissions in `plugins.json` are now signed with a
  per-user key protected by Windows DPAPI. A grant whose signature is missing or wrong is ignored,
  so a plugin cannot give itself permissions by editing the file.
- Plugins now load from their own file (`%APPDATA%\LensUI\plugin-frames\<id>.html`) through the asset
  protocol, so each plugin keeps its own sandbox policy under the stricter app CSP.
- Local crash reports in `%APPDATA%\LensUI\crashes` (newest 10): version, Windows build, panic
  message and backtrace, the last 200 log lines and which features were on. User names and profile
  paths are replaced with placeholders; window titles, clipboard text and notification text are
  left out. Nothing is uploaded. New Control Center card: list, "Copy report", "Open Folder".
- Opt-in updates from GitHub Releases, checked against a signing key before installing. Modes: Off,
  Tell me (default) and Install. New Control Center card with "Check now".
- Release workflow (`.github/workflows/release.yml`): a `v*` tag builds NSIS and MSI installers,
  signs updater artifacts, writes `latest.json` and `SHA256SUMS.txt`, and opens a draft release.
- `docs/RELEASING.md`: secrets, release steps, rollback, Authenticode, winget and Microsoft Store.

### Changed
- Version bumped from 0.1.0 to 0.2.0.
- Installer targets limited to NSIS and MSI.

### Security
- Grants from a `plugins.json` written before this version are trusted once, on the first run that
  creates the signing key, and signed then. After that, unsigned grants are dropped and the plugin
  asks again.
- If the signing key cannot be read (for example the profile was copied to another PC), all plugin
  grants are dropped rather than trusted.

### Experimental / not yet verified at runtime
These parts are compile-checked and unit-tested where possible, but have not been exercised in a running
Lens build on Windows yet:
- Crash reporting, the updater and the plugin-frame command were wired into `lib.rs` before
  0.3.0.
- The CSP was proven in a headless Chromium harness with mocked Tauri APIs (0 violations across all
  11 surfaces and the 4 example plugins), not inside WebView2.
- Grant signing and verification are unit-tested (HMAC test vectors, tamper cases); creating and
  reading the DPAPI-protected key on a real profile has no automated test.
- v0.3.0 is the first tag the release workflow runs against.
- Installers are not Authenticode-signed, so SmartScreen will warn on first run.

## [0.1.0]

- Initial import of Lens UI.

[Unreleased]: https://github.com/CamptonsWorld/LensUI/compare/v0.7.6...HEAD
[0.7.6]: https://github.com/CamptonsWorld/LensUI/compare/v0.7.4...v0.7.6
[0.7.4]: https://github.com/CamptonsWorld/LensUI/compare/v0.7.3...v0.7.4
[0.7.3]: https://github.com/CamptonsWorld/LensUI/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/CamptonsWorld/LensUI/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/CamptonsWorld/LensUI/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/CamptonsWorld/LensUI/compare/v0.5.1...v0.7.0
[0.5.1]: https://github.com/CamptonsWorld/LensUI/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/CamptonsWorld/LensUI/releases/tag/v0.5.0
[0.4.0]: https://github.com/CamptonsWorld/LensUI/releases/tag/v0.4.0
[0.3.0]: https://github.com/CamptonsWorld/LensUI/releases/tag/v0.3.0
[0.1.0]: https://github.com/CamptonsWorld/LensUI/commit/ad52a44
