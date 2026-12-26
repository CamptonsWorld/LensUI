# Lens roadmap

_Last updated: 2026-12-25_

Lens is a desktop for Windows 10 and 11 that runs on top of Explorer: it draws its own Dock, Top
Bar, Launcher, Settings and pop-ups, and leaves Windows' own sign-in and shell alone.

## Now: 0.7 "first strangers"

The first release meant for people who didn't build it: a small group of outside testers. It
carries everything planned for 0.6 (0.6 was never released on its own) plus the Lens Browser hub,
Lens Chat and the performance work. New installs update from releases only. From
0.7.2 the installers are code-signed; Lens is new, so Windows may still show a warning: choose **More info › Run anyway**.
0.7.6 helps Lens recover from crashes and freezes, keeps it running through a full disk or low
memory, and adds Pause agents and Undo.

**Being finished now: 0.7.7.** You ask for things in your own words, and Lens does them, now or when
something else has happened. It also makes fuller backups and keeps locked Lens Browser spaces
private. Since 25 December, everything new waits until 0.7.7 is out: Lens Buddy, Lens Worlds, Lens
Pets, Lens Forum and Lens using other apps stay hidden. The finish line is
[docs/plans/release-0.7.7.md](./plans/release-0.7.7.md).

The plan for 0.7 is [docs/plans/release-0.7.md](./plans/release-0.7.md); what landed is in
[CHANGELOG.md](../CHANGELOG.md).

## Next: 0.8 feature freeze, 0.9 release candidate, 1.0

- **0.8:** features freeze; the testers' top bugs closed; a pass
  on more real PCs (Windows 10 22H2, laptops at 125 to 150 percent scaling).
- **0.9:** release candidate, fixes only.
- **1.0:** public launch, with a winget listing.

## Longer term

[MASTERPLAN.md](./MASTERPLAN.md) keeps the long view: the goals for 1.0, and Linux and macOS later.

The earlier versions of this page (November 2026 waves) are in the git history.
