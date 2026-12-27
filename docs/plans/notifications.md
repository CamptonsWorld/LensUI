# Notifications and "Needs your OK"

Status: wave 1 built (this PR), for 0.7.6. Not yet tried on a real PC.

## The ask (Campton, 2026-12-22)

> lens notifications still have a hidden window beneath them, arent smooth etc, remove hold to
> accept and improve the experience

## What was wrong

| What you saw | Why |
|---|---|
| A faint box behind the toasts | The toast's shadow was 34 px soft, in a window with 4 px to spare, so it was cut off in straight lines |
| A framed box round the approval card | Its window never turned off the shadow and frame Windows draws round a window |
| Clicks near a toast did nothing | The window was larger than its toasts, on top of everything, and took every click |
| Older toasts jumped | Only a toast that left was animated; one that arrived pushed the rest up in one frame |
| A new toast sometimes never showed | Closing the window and showing the next toast could cross |
| An approval took over the PC | It opened in the middle, took the keyboard, and a second pop-up announced it at the same time |

## What it does now

- **Nothing behind the cards.** Shadows fit inside the window (`--lens-shadow-notice`), and Windows
  draws nothing of its own.
- **Only the cards take clicks.** Everything around them goes to the app underneath.
- **One place.** Both sit at the bottom right of your main display (or the display picked for Lens),
  wherever the pointer is. Toasts sit above the approval card when both are up. Before 0.7.7 the
  approval card opened on the display with the pointer; Campton asked for the main screen on
  2026-12-27.
- **Smooth.** Cards slide in and out, and the rest glide to their new place (DESIGN.md §5).
- **Pointing at a toast keeps them all**, with a moment more after you leave. Four show at most.
- **One press approves**, payments and permanent deletes included.
- **Your keyboard stays where it was.** The approval hotkey opens the card with the keyboard,
  and answering hands it straight back to the app you were in, before the card has slid away.

## Keeping one press safe

Approvals stay, with the same rules in `agentsafe` and `browser/gating.rs`. In place of the hold:

- the card ignores presses in its first 0.4 seconds (`ARM_MS`), and the same again when the next
  request takes its place;
- a payment, a permanent step or another risky one needs its own button. Enter elsewhere on the card
  does nothing (`needsButton`). Sends and deletes that can be undone take Enter, as before;
- deleting for good still needs the typed code first.

## How it works

- `src-tauri/src/app/notices.rs` places both windows and never resizes them while they are up (a
  see-through window tears for a frame when it is resized).
- The page reports the box its cards fill (`src/surfaces/noticeWindow.ts`, `notice_area_cmd`).
  While a notice is up, a 40 ms loop lets clicks outside that box through. It stops with the last
  notice.
- `PresenceList` (`src/ui/motion/Presence.tsx`) glides the items already there when one arrives.

## Proof

- `node tools/parity/notices/check.mjs`: nothing drawn reaches the window's edge in any finish, no
  jump when a toast arrives, one press answers, in dark and light.
- Unit tests in `notices.rs`, `approval.test.ts`, `safety-gate.test.ts`, `notificationOverlay.test.ts`.
- To try on a PC: clicks beside a toast, two displays at different sizes, a full-screen app, an
  approval while typing.

## Not in this wave

Holds outside approval cards are unchanged: posting from Feeds, sending a note from the shelf, and
the "Hold to allow" switch for payments in Lens Browser.
