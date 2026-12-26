# The Lens setup pattern

How every setup in Lens works: Lens setup after install, the feature setups (camera gestures,
voice, Lens Mobile) and any setup added later. Follow it for anything that needs more than one switch to start.
Lens setup itself is described in [SETUP.md](SETUP.md); the code that names everything Lens offers
is `src/setup/catalogue.ts`.

## The ten rules

1. **One frame.** Full-screen slides in their own window. Skip setup is a quiet button top right,
   Back and Next sit in the bottom corners, one slim tab per page sits between them, and Esc leaves.
   Alt+← and Alt+→ change page. Slides swap in the direction of travel. Feature setups share the
   frame through `src/setup/feature/SetupSlides.tsx`; don't build another.
2. **Nothing changes until Finish.** Every choice is a draft; previews draw from it. Finish writes
   only what was picked. Skip setup writes the "seen" marker, and on a first setup it keeps Lens
   off other apps' windows, so Windows looks the same as before. The one exception is a
   device check (camera, microphone) that is on only while its own page is open, to show it works.
   A sign-in made during a setup is kept as a draft that is switched off, and is removed again if
   the person skips the setup.
3. **Every page can be skipped.** Skip this step forgets that page's picks and moves on. A page you
   only look at (a tutorial or a tour) changes nothing, so skipping it is free.
4. **Every choice wears one tag.** The tag decides how it starts:

   | Tag | Starts | Earns it when |
   |---|---|---|
   | **Recommended** | Ticked, on a first setup only | It stays inside Lens, touches no network, camera or microphone, takes no key from Windows, and is one switch to undo. Same bar as Simple in [SETTINGS_SIMPLE.md](SETTINGS_SIMPLE.md): changed in week one, showable, safe, self-explanatory. |
   | **Optional** | Off | Anything else that is one switch. |
   | **Changes Windows** | Off | It changes something outside Lens (startup apps, the taskbar, Print Screen, the Windows key). The row says what it changes and how it comes back. |
   | **Its own setup** | Off; ticking it queues its setup | It needs a device, a download, a key or a phone. Nothing turns on in Lens setup: its own setup opens after Finish, one at a time (`src/setup/queue.ts`). |

   One exception: a Lens default that changes Windows (Hide the Windows taskbar) is shown on a
   first setup ticked, as it stands, so the change is seen before Finish and can be turned off
   there (`ON_BY_DEFAULT` in `src/setup/flow.ts`).

   The Recommended tag carries the accent; the others stay quiet, so the recommended path is the
   one the eye follows. After an update, nothing starts ticked.
5. **Show, then ask.** Where a feature can be shown, the page lets you try it first (a practice
   pad, a player, a camera check), and the switch to turn it on sits next to the demo.
6. **Every choice says where it lives later.** One path, as people see it: "Settings › Music".
7. **Teach the map once.** Lens setup's How Lens works page names the few places that lead to
   everything else (the orb, Settings, the Guide, Search and Palette, Help & Feedback, this setup)
   and the three promises (nothing changes until you say so, Windows stays underneath, private by
   default).
8. **The Done page is the receipt.** One line per change Finish will make, in plain words, and
   nothing it won't make. Queued setups are listed as such ("Voice: its setup opens next").
9. **Name everything, offer only what's new.** A first setup offers every feature; an update offers
   only what was added since the last setup (`since`), and never what is already on.
10. **Hidden stays hidden.** A feature behind a build flag (Desktop Pets, `LENS_PETS`) never appears
    in any setup, list or count. The catalogue test checks it.

## Length and words

- One path, about 3 minutes, every page skippable. One idea per page.
- Headlines six words or fewer. One line of help per step. Voice rules: [VOICE_AND_STYLE.md](VOICE_AND_STYLE.md).
- Say what a setup will need before asking for it ("about 150 MB", "your camera").

## Run it again

Every setup can be run again: Lens setup from Settings › Help & Feedback › Setup or by typing
setup in Command; each feature setup from its own Settings page. A feature turned on for the first
time from Settings opens its setup instead of switching on half-ready.

## Adding a feature to setup

1. Add it to `guide/features.json` (the Guide's list of everything Lens offers).
2. Give it a place in `src/setup/catalogue.ts`: a row in `FEATURES` with its tag, a line in
   `FIND_LATER` if it needs no choice, or a line in `COVERED_ELSEWHERE` naming the page that covers
   it. `src/__tests__/setupCatalogue.test.ts` fails until you do.
3. A switch: handle it in `featureIsOn` and `applyFeatures`. Its own setup: add a `later` step, a
   flow in `src/setup/feature/` (and in `FLOWS` in `src-tauri/src/commands/feature_setup.rs`), or a
   Settings target such as `ai#engine` until it has one.
4. Set `since` to the version it first ships in, so people who update see it once.
5. Shoot the pages: `bun run parity:setup` (Lens setup) and `node tools/parity/featuresetup/shoot.mjs`.

## Where the pattern applies

| Setup | State |
|---|---|
| Lens setup (after install, after each update) | Follows the pattern (0.7) |
| Camera gestures | Own setup window, follows the pattern |
| Voice | Own setup window, follows the pattern |
| Feeds & Messages | Own setup window, follows the pattern. Sign-ins are held as drafts until Finish ([plans/social-feed-inbox.md](plans/social-feed-inbox.md)) |
| Lens Magic AI engine | Queued from Lens setup; opens Settings › Lens Magic › AI engine. A setup window of its own is next |
| Lens Mobile pairing | Queued from Lens setup; opens Settings › Lens Mobile. A setup window of its own is next |
| Window styling (Windhawk) | Queued from Lens setup; opens Settings › Windows & Keys › Window styling |
| Lens Chat | Listed under "Also in Lens"; its own setup waits for the chat work |
