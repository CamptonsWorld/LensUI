# Setup that covers everything: study plan

Status: building wave 1   ·   Owner thread: "Make Lens setup cover everything" (project Lens Desktop)

## The ask

ORION, 8 December 2026:

> Make sure our initial install for Lens setup includes everything that Lens has to offer in the
> most clever, efficient, understanding setup possible. The skips for everything, optional things,
> recommended things, and more. And then use that design philosophy that we have in there for other
> things, and make sure they know about how Lens works and information, where they can find
> information, etc.

(The same message asks about Lens Chat; that is another thread's.)

## What it's for

Someone has just installed Lens. In a few minutes they should know where things are, have the parts
they want switched on, know which parts change Windows, and have every bigger feature (camera,
voice, AI, phone) either set up next or one click away, without reading a manual. Anyone who
wants none of it leaves with one click and nothing changed.

## Research: what setup covered before (main @ 94c8f12)

Checked against the 49 features in `guide/features.json`.

| Covered | Features |
|---|---|
| A choice | Themes, accent, Dock style, finish, position, wallpaper, Top Bar, desktop row, widgets, Lens Apps, core apps on the Dock; extras: Start with Windows, hide the taskbar, Lens Snip, Tester mode |
| Shown, no choice | Top Bar and Quick settings, Lens Browser, Magic Mouse, Lens Music, AI (each said "off until you turn it on in Settings") |
| A where line | Window styling, voice transcription; the Done page's map (Lens Apps, Browser, widgets, Settings and Command); an opt-in 1-minute desktop tour |
| Missing | The orb and Dashboard, Lens menu, the Guide, Help & Feedback, Palette, Launcher, Lens Command, Shelf, Selection bar, Magic Start, Voice (a choice), Camera gestures, Lens Mobile, Lens Arcade, Lens Chat, Feeds, Lens Cleaner, Backdrop Lab, pointers, hot corners, notifications, updates; desktop layouts ("layout step in Setup" was a known gap in docs/plans/desktop-layouts.md) |

Also: the demo pages showed a feature and then sent people to Settings to turn it on; there was no
idea of "recommended"; and nothing explained how Lens itself is organised.

## Gaps filled

- **One place for the rest of Lens.** The Optional extras page became Choose what Lens does: four
  groups, each choice tagged (Recommended, Optional, Changes Windows, Its own setup).
- **Recommended means something.** Only features that stay inside Lens, use no network, camera or
  microphone, take no Windows key and are one switch to undo. Ticked on a first setup only.
- **Bigger features aren't half-switched on.** Camera gestures, voice, AI, Lens Mobile and window
  styling are queued and open their own setup after Finish, one at a time.
- **How Lens works**, in Quick setup too: six places and three promises.
- **Try, then turn on.** Lens Music, Magic Mouse and AI pages carry the switch beside the demo.
- **Layouts** are the first step of Make your desktop.
- **Everything else is named**: "Also in Lens, nothing to set up" on the Done page.
- **It stays complete.** A test fails when a feature in `guide/features.json` has no place.
- **Pets stay hidden** (behind `LENS_PETS`); a test checks no setup lists them.

## Design

The standard is [docs/SETUP_PATTERN.md](../SETUP_PATTERN.md). Pages and details: [docs/SETUP.md](../SETUP.md).
Screenshots of every page, dark and light: `bun run parity:setup`.

## Waves

1. **Lens setup** (this patch): How Lens works, layout step, Choose page, switches on the demo
   pages, the queue of setups after Finish, Done page receipt and "Also in Lens", the pattern doc,
   catalogue test. Done when tests, `lint:voice` and `parity:setup` pass and it is checked on a PC.
2. **Lens Magic AI setup window**: pick an engine (on this PC, or your own key), test it, try an
   ask. Replaces the Settings stop in the queue.
3. **Lens Mobile setup window**: turn on, scan the QR code, try the trackpad, done.
4. **Lens Chat setup**, once the chat thread settles what Lens IDs are.

## Decisions

- 2026-12-08: Extras and the new features share one page (fewer pages, one mental model).
- 2026-12-08: Lens Music and Lens Command are the Recommended pair. Magic Start is Changes Windows
  (it takes a tap of the Windows key). Hot corner is Optional (top-left shows all windows).
- 2026-12-08: At most one Settings page opens after Finish; the Done page says where the rest are.
- **Open:** whether Recommended choices should also start ticked after "Run setup again".

## Proof

- `bun test src/__tests__/setupCatalogue.test.ts src/__tests__/setupFlow.test.ts`, `tsc`,
  `bun run lint:voice`, `bun run parity:setup` (13 first-run pages, 3 update pages, dark and light).
- **Not yet checked on a real PC:** the queue opening gestures then voice then Settings one after
  another, Lens Music turning on from setup, and the layout cards at 125 % and 150 % scaling.
- Built on top of the held gestures/voice setup and liquid glass/layouts patches. On rebase onto the
  CAMPTOP gestures branch, camera gestures and voice move to Settings › Hands-free: update their
  `where` lines in `src/setup/catalogue.ts`.
