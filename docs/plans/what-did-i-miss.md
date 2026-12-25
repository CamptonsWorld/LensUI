# What did I miss, and what's my day like

> Two questions people ask the moment they sit down. Lens answers both from what is on this PC, with no AI, in search,
> by voice, in Lens Magic and through Lens Buddy. Asked for by Campton on 2026-12-23 ("build everything you suggest
> and plenty more"); it is part of the thirteenth ask in [lens-buddy.md](lens-buddy.md). Started 2026-12-24.

## What you say, what you hear

| Say | Lens |
| --- | --- |
| what did I miss, tell me what I missed, what happened while I was away | You were away for 25 minutes. Blender has closed. 4 notifications: 3 from Slack and 1 from Outlook. The newest, from Slack: Dana, Are you coming? |
| what's my day like, what do I have today | It's Thursday, December 24. It's 8° and raining in Bergen. On your calendar: Dentist at 2:00 PM. An alarm at 5:00 PM: take my pills. At 8:00 PM Lens will turn on dark mode. |
| what's on tomorrow | Tomorrow is Friday, December 25. Nothing on your Lens calendar, and no alarms. |

- **Since when.** Since you last left the PC for 5 minutes or more, if you came back in the last hour. Otherwise the
  last 24 hours. A game or a film isn't being away.
- **Yours first.** What you asked to be told, timers, alarms and reminders come in their own words. Other apps' are
  counted, and only the newest is read.
- **It says what it can't see.** Windows lets Lens read other apps' notifications only with your yes. Without it, the
  answer says so and where to give it.
- **The weather only if it is there already:** from the Weather widget on your Dashboard, its place and its site. No
  widget, no weather, and no word about it.
- **Nothing is kept and nothing is sent.** The one thing Lens remembers is when the PC was last left alone and when
  you came back, in memory. Other people's words are shown and said, never given to an AI. An AI can't ask for this
  either: it runs from the person's own sentence, like the rest of the everyday commands
  ([fast-pc-control.md](fast-pc-control.md)).

## How

- `src/utils/catchUp.ts` writes the words, from plain facts, so every one of them is tested. `src/utils/catchUpFacts.ts`
  collects them: the calendar's reminders are only in Lens's pages, so a page has to.
- Lens Core asks the notification window, which always runs (`src-tauri/src/catch_up.rs`, `lens://catch-up`), and waits
  up to 6 seconds for its line. Lens Buddy uses the same two files itself.
- Being away is looked at once a minute, on a round that wakes anyway.
- The answer isn't a notification you missed, so it is shown but not put behind the bell.
- Asked by voice with **Read answers aloud** on, it is read out as well. `Esc` stops it, and "read that back" says it
  again. The notification holds all of it: the Dock has room for a few words. In a talk it stays in the talk's own window (`voice/mod.rs`, `answers`).

## Checked

- [x] Every line, with nothing, one and many of each, and with no leave to read other apps' notifications
- [x] The sentences for it, and those that look like it ("what did I miss in the meeting")
- [x] Away: a game, a film, a PC that slept, back for a minute and gone again
- [x] A long answer in its notification, all of it there to read, light and dark (`tools/parity/notices/check.mjs`)
- [x] On GitHub's Windows PC: asked in Buddy's studio and in search (2026-12-24, `tests/e2e/buddy.mjs`)
- [x] Asked aloud: it counts as an answer, not as something Lens did (`voice/mod.rs`, `upkeep_tests`)
- [ ] On a real PC: Slack and Outlook notifications after a break
