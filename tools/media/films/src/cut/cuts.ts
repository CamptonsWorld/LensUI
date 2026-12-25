// The five commercial cuts. Each is an order of slides from library.ts; add, drop or reorder here.
import { S } from "./library";
import { TONE } from "./palette";
import type { Cut, Slide } from "./types";

const t = (bg: string, text: string, kicker?: string, frames = 36): Slide => ({ kind: "title", frames, bg, text, kicker });

export const CUTS: Cut[] = [
  {
    id: "tour",
    title: "1. The full tour (site walkthrough)",
    about: "Everything, complete: every Dock style, every look, each browser tool, Lens docs, the apps, Magic and the wallpapers. For the site, not ads. About 75 s.",
    width: 1920,
    height: 1080,
    slides: [
      S.logoLine, S.dock,
      S.tBrowser, S.newtab, S.paneTop, S.paneFolders, S.paneChats, S.layoutSide, S.layoutTop, S.layoutRail, S.split, S.palette, S.find, S.qr, S.readAloud, S.transcript, S.calc, S.languages,
      S.tDocs, S.docs, S.docsList, S.looks,
      S.tApps, S.photocraft, S.wordcraft, S.deckcraft, S.gridcraft, S.filmcraft, S.concat,
      S.magic, S.tStudio, S.galaxy, S.living, S.end,
    ],
  },
  {
    id: "blocks",
    title: "2. Colour blocks",
    about: "Bold one-line statements on solid colour, each answered by hero shots. The lead commercial, about 45 s.",
    width: 1920,
    height: 1080,
    slides: [
      S.logo, S.dockFast,
      t(TONE.blue, "Your browser."), S.newtab, S.paneTop, S.paneFolders, S.paneChats, S.palette,
      S.looks,
      t(TONE.yellow, "Your docs."), S.docs,
      t(TONE.orange, "Your apps."), S.photocraft, S.concat,
      t(TONE.pink, "Your wallpaper."), S.galaxy, S.living,
      S.magic, S.end,
    ],
  },
  {
    id: "dock-themes",
    title: "3. Dock and themes",
    about: "Just the desktop look: all 8 Dock styles in one shot, then the looks recolouring one corner. About 23 s.",
    width: 1920,
    height: 1080,
    slides: [S.logo, S.dock, S.looks, S.end],
  },
  {
    id: "browser",
    title: "4. Lens Browser",
    about: "Close-ups of every built-in browser tool and Lens docs. About 35 s.",
    width: 1920,
    height: 1080,
    slides: [S.logo, S.tBrowser, S.newtab, S.paneTop, S.paneFolders, S.paneChats, S.layoutSide, S.layoutTop, S.layoutRail, S.split, S.palette, S.find, S.qr, S.readAloud, S.transcript, S.calc, S.languages, S.tDocs, S.docs, S.docsList, S.end],
  },
  {
    id: "vertical",
    title: "5. Vertical for shorts",
    about: "9:16 for Shorts, Reels and TikTok: picture on top, caption block below. About 42 s.",
    width: 1080,
    height: 1920,
    slides: [S.logo, S.dockFast, S.tBrowser, S.newtab, S.paneTop, S.paneChats, S.palette, S.qr, S.looks, S.tDocs, S.docs, S.tApps, S.photocraft, S.magic, S.galaxy, S.living, S.end],
  },
];

export const cutFrames = (c: Cut) => c.slides.reduce((n, s) => n + s.frames, 0);
