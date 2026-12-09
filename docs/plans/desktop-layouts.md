# Desktop layouts and true looks: study plan

Asked for by ORION on 2026-12-08: themes that are true to what they stand for ("such as the old
Windows look"), and a default Mac layout and Linux layout. Shipped spec:
[docs/DESKTOP_LAYOUTS.md](../DESKTOP_LAYOUTS.md).

## The finding

The looks were faithful in colour, type, bevels and wallpaper, and wrong in arrangement: Bevel 95
sat under a Mac-style Top Bar with a centred Dock and traffic lights. The rule that a theme never
moves the Dock is right (people lose their place when a colour choice rearranges the desk), so the
answer is a second choice next to the theme, not a theme that moves things.

## Decisions

- Six layouts, each a short list of existing settings. No new saved setting, nothing to migrate.
- Looks offer their layout with Undo; they never apply it.
- Windows-style caption buttons are a button style, so any theme can use them. Over other apps
  Lens leaves Windows' own buttons, which already are the real thing.
- Names say "-style". No other system's artwork, logos or fonts.

## Next, in order of worth

1. Real-PC check of each layout, and of Mac-style's left buttons on common apps.
2. A layout step in the Setup Wizard ("What are you used to?") so a new person starts at home.
3. A Windows 7-style taskbar variant (from the left, icons only) for Sky Glass.
4. A vertical layout (Dock on the left, in the style of Ubuntu) once left and right Docks are checked.
5. Save and name your own layout.
