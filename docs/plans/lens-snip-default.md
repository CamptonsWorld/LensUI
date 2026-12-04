# Lens Snip: design pass, one-key snip, and Lens Snip instead of Snipping Tool

Status: in progress (thread "Polish Lens Snip and offer it at install", branch `claude/project-thread-r518k9`).

## Campton's ask (2026-12-04, verbatim)

> When installing Lens, let's offer the user the ability to change their snipping tool to Lens Snip
> with all of its features. Let's do a design iteration for Lens Snip. So give me a current image
> when you can, and then I'll comment on it so that we can make it professional. There was an issue
> when resizing it where the color swatches would have an error. So let's take a look at it, make
> sure it has functionality, make sure it has a single click key command. Currently mine is on the
> home button for snipping tool. You can use that for the same for Lens Snip and all that it has.

Round 1 comments on the editor screenshot:

1. "too many buttons, overwhelming, make all icons thicker and whiter easier to see"
2. "its not obvious what shelf is so make it clipboard, reduce obvious here its overwhelming"
3. "keep send to, remove share"
4. "reduce whitespace, control window size with size of screenshot"

## What was wrong

- **Swatches on resize (B-170).** The toolbar was one non-wrapping flex row. Below about 1000 px the
  seven `.snip-color` buttons (flex-shrink 1, no min width) were squeezed into slivers, and the right
  end of the toolbar (size, New, close) was pushed out of the window. The 280 px panel never
  narrowed, and the actions bar scrolled off the edge with no hint.
- **Image fit** used fixed guesses for the bar heights, so a resized window could crop the image.
- **Window size** had a 760 × 520 floor and 24 px margins, so small snips sat in a sea of
  checkerboard.

## Design (round 1)

- Toolbar: Select, Arrow, Box, Text, Highlight, Pen, Blur, Crop, then ••• (Select text, Numbered
  step, Pixelate, Spotlight, Clear all marks). A tool picked from ••• shows its own icon there.
  One colour button opens the seven colours and four line widths. Undo, Redo, New, Close.
  Letter keys reach every tool.
- Actions bar: Copy (white primary key), Save, Pin, Send to…, More (Copy text, Clipboard, Paste to
  Claude, Ask Lens, Translate). Number keys 1–9 reach every action. Share is gone from the editor.
- "Shelf" is now "Clipboard": it copies the snip and keeps it on the Shelf (Lens's clipboard, as
  LENS_FOR_AGENTS.md describes it) to paste again later.
- Icons 18 px, stroke 2.5, `--lens-fg`; secondary text in the editor is 84 % of `--lens-fg`, no faded
  greys. Chips are raised matte keys (1 px border, 2 px bottom edge, luminance step, no shadow).
- Resizing: swatches are `flex: none` with a fixed aspect ratio; both bars wrap instead of
  overflowing; the panel is 232 px under 960 px; the image fits the stage as measured by a
  ResizeObserver.
- Window hugs the snip: `geom::studio_placement` uses 12 px margins, the real bar heights (48 + 52),
  the narrow panel for small snips, and the editor's own 640 × 420 minimum.

## One-key snip

- New setting `oneKey` ("" off; Home, End, Insert, Pause, Scroll Lock, F13–F24). Registered as a
  global hotkey only while Lens Snip is on, next to the main shortcut and Print Screen.
- Settings › Snip says plainly that the key does nothing else in other apps while Snip is on.
- **PowerToys.** Many people (Campton included, probably) give Home to Snipping Tool with PowerToys
  Keyboard Manager (Home → Win+Shift+S). Its low-level hook sees the key before RegisterHotKey, so
  Lens would never get it. Lens reads the active Keyboard Manager profile (read only) and says which
  remap to remove. Editing PowerToys' file for the person is not done: open question to Campton.

## Lens Snip instead of Snipping Tool (setup)

- New setup extra "Use Lens Snip for screenshots" (since 0.6.0, so updates offer it once), with an
  optional one-key choice (None, Home, End, Insert, Pause).
- Finish turns Lens Snip on with Print Screen and the chosen key through `snip_set_settings`
  (Snip keeps its own settings file).
- Reversible and profile-safe: the only Windows change is the existing Print Screen takeover, one
  HKCU DWORD (`PrintScreenKeyForSnippingEnabled`) with an exact one-time backup, restored when Snip
  or the option is turned off, when Lens closes, and by "Remove all Lens changes". Snipping Tool is
  not removed or changed. Win+Shift+S stays Snipping Tool's (taking it needs Explorer's
  DisabledHotkeys and a restart, which is not worth the risk).
- Not offered again once Lens Snip already owns Print Screen.
- The NSIS installer itself is unchanged: setup opens right after install, which is where Lens asks
  every other question.

## Proof

- Screenshots: `/mnt/project-files/lens-snip/round-0` (before) and `round-1` (after), rendered by
  the Snip parity harness (`tools/parity/snip`, scene `editor`) at 1064 × 604 and 640 × 420.
- Tests: `onekey.rs` (keys, PowerToys parsing, profile name), `geom.rs` (window size),
  `snip.test.ts` (keys 1–9), `setupFlow.test.ts` (offer + Done line).

## Open

- Campton's answer on PowerToys: should Lens switch the Home remap off itself (backed up, restored
  when Snip is turned off)?
- Further design rounds on the side panel.
