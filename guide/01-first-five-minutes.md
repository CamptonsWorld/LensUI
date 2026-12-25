---
id: first-five-minutes
title: First 5 minutes with Lens
summary: Find your way around: Settings, the Dock, search and how to get normal Windows back.
minutes: 5
order: 1
---

## Open Settings
show: settings:quick
check: ui.surface == settings

Every option of Lens is in one place: Settings. Open it from the gear on the Dock or the Top Bar. The pages are on the left, grouped by area.

## Look around the pages
show: settings:theme
check: ui.tab == theme
success: This is Appearance: themes at the top, your own changes below.

Pick Appearance. Every page works the same way: the main choice first, then the options below it.

## Find the Dock
anchor: dock
show: dock

The Dock sits at the bottom of the screen. Click an app to open it, right-click it for more, and drag apps to reorder them.

## Try the search
show: palette
check: event:palette-opened

Press Alt+Space to open search. Type an app, a file or a command like "dark mode".

## Know your way back
show: settings:about:Remove all Lens changes

Everything Lens changes in Windows can be undone. Remove all Lens changes is in Settings › Help & Feedback, under Back up & restore. If Lens won't start, open the Start menu and type "Give Windows back": it closes Lens and brings back your taskbar, desktop icons and wallpaper.
