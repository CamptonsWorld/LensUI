# "Start Lens?" at sign-in

Status: wave 1 built (this PR). Not yet tried on a real PC.

## The ask (Campton, 2026-12-06)

> Lens UI on startup is kind of clunky. It needs to pop up with an ask button. Should we start Lens?
> On startup, and then have that be in the window and button style of the finish chosen for the
> Dock. And we have just a flat matte look.

## What it does

When Lens starts with Windows (`--autostart`), it shows one small card in the middle of the main
display before anything else of Lens appears:

- **Start Lens?** with the Lens logo, one line ("Your Dock, Top Bar and desktop are ready when you
  are. Not now keeps Windows as it is."), a quiet checkbox "Start without asking next time", and two raised
  keys: **Not now** and **Start Lens** (primary, focused).
- Enter starts, Esc is Not now.
- The card wears the Dock's finish and rim, like every desktop menu (`flyoutFinish`, DESIGN.md
  §3.9). With the default Matte that is the flat matte card; with Classic or Bare it is the theme's
  own panel.

## How it works

- `app/start_ask.rs::begin` runs first in setup, in place of the loading bar. It asks only when:
  the launch is a sign-in launch, setup has been finished (`onboardingCompleted`), it is not an
  update switch, Lens is not the shell, and `func.askOnStartup` is on (default on).
- The card is a lazy window declared in `tauri.conf.json` (`startask`, `create: false`). Its page
  (`src/startask/StartAskSurface.tsx`) calls `start_ask_ready` once the config (and so the finish)
  is applied, and only then does the window come on screen and take focus. No blank or unstyled
  flash.
- The load guard's reveal (`loadguard::reveal_when_ready`) waits on `start_ask::wait()`. The Dock,
  Top Bar and desktop tab keep loading hidden behind the card, so Start is usually instant. If
  they aren't ready yet, the usual loading bar takes the card's place until they are.
- **Not now** quits through `quit_lens` (the same clean exit as Quit): nothing was shown, the
  taskbar never went, other apps' windows were never restyled.
- **Never traps Lens:** if the card can't be built, Lens starts without asking; if its page doesn't
  come up within 12 s, Lens starts anyway.
- Settings: Settings › Start with Windows has "Ask before starting Lens" under the main switch (both
  the simple view and the full page).

## Known limits

- Background services that setup starts (global hotkeys like Alt+Space, the window tracker) are
  running while the card waits. Nothing visible changes, and Not now stops them all, but a hotkey
  pressed while the card is up would act. Wave 2 could hold those behind the reveal too.
- Holding Shift at sign-in still skips Lens entirely (`signin_gate`), before the card.

## Next waves

1. Real-PC check on CAMPTOP: cold sign-in, Start, Not now, checkbox, every finish family.
2. Hold global hotkeys and the window tracker until the reveal.
3. Optional: a "Start in 10 s" countdown setting for people who want a hands-off start with a
   chance to stop it.
