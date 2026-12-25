// Lens Browser's right-click menu, Lens's side (docs/plans/context-menu.md). The page draws the
// menu (src-tauri/src/browser/page_menu.js + page_agent.js) and runs what a page can run itself;
// the rows here need Lens: new tabs, Search the web, Save link / image into Downloads, Copy image,
// Paste, the Shelf rows for a link or an image, Open link in split view and the QR code for this
// page (docs/plans/find-and-share.md). The AI rows keep their old route (QUICK in
// BrowserSurface). Back, Forward, Reload and Find arrive as "key" events, Peek at link as "glance".
import { invoke } from "@tauri-apps/api/core";
import type { ShelfItemInput } from "../shelf/contract";
import type { MenuEvent } from "./api";

/** The menu's own fields on a page event (page_agent.js runRow). */
export type PageMenuEvent = MenuEvent & { linkText?: string; imageAlt?: string };

export const PAGE_MENU_ACTIONS = [
  "paste",
  "search_web",
  "open_link_tab",
  "open_image_tab",
  "save_link",
  "save_image",
  "copy_image",
  "shelf_link",
  "shelf_image",
  "open_link_split",
  "qr_code",
  "copied_highlight",
] as const;
export type PageMenuAction = (typeof PAGE_MENU_ACTIONS)[number];

export const isPageMenuEvent = (ev: MenuEvent): ev is PageMenuEvent => (PAGE_MENU_ACTIONS as readonly string[]).includes(ev.action);

export interface PageMenuDeps {
  /** Opens an address in a new tab and shows it. */
  openTab: (url: string) => void;
  flash: (msg: string) => void;
  shelfAdd: (item: ShelfItemInput) => Promise<unknown>;
  /** The search engine, `{q}` for the words. */
  searchUrl?: string;
  /** Opens a web address in a new tab beside the open page (split view). */
  openSplit?: (url: string) => void;
  /** Shows the QR code for a page (QrPopover). */
  showQr?: (url: string, title: string) => void;
}

const web = (u: string) => /^https?:\/\//i.test(u);

/** Where "Search the web for …" goes. */
export function searchAddress(text: string, searchUrl?: string): string | null {
  const q = text.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!q) return null;
  return (searchUrl && searchUrl.includes("{q}") ? searchUrl : "https://duckduckgo.com/?q={q}").replace("{q}", encodeURIComponent(q));
}

const saveUrl = (url: string, page: string) => invoke<number>("browser_save_url", { url, page });
const copyImage = (url: string, page: string) => invoke<null>("browser_copy_image", { url, page });
const paste = () => invoke<boolean>("browser_paste");

/** Runs one of the menu's Lens rows. Returns false for an event that isn't one of them. */
export async function runPageMenu(ev: MenuEvent, deps: PageMenuDeps): Promise<boolean> {
  if (!isPageMenuEvent(ev)) return false;
  const fail = (what: string) => (e: unknown) => deps.flash(String(e).replace(/^Error:\s*/, "") || `Couldn't ${what}. Try again.`);
  switch (ev.action as PageMenuAction) {
    case "paste":
      // The page has something over the menu, or moved it: Windows' own paste works all the same.
      if (ev.seen !== true) deps.flash("Something on this page covers the menu. Press Ctrl+V to paste.");
      else await paste().catch(fail("paste"));
      return true;
    case "search_web": {
      const to = searchAddress(ev.selection || "", deps.searchUrl);
      if (to) deps.openTab(to);
      return true;
    }
    case "open_link_tab":
      if (web(ev.linkUrl)) deps.openTab(ev.linkUrl);
      return true;
    case "open_image_tab":
      if (web(ev.imageUrl)) deps.openTab(ev.imageUrl);
      return true;
    case "save_link":
      await saveUrl(ev.linkUrl, ev.url).then(() => deps.flash("Saving to Downloads."), fail("save that link"));
      return true;
    case "save_image":
      await saveUrl(ev.imageUrl, ev.url).then(() => deps.flash("Saving to Downloads."), fail("save that image"));
      return true;
    case "copy_image":
      await copyImage(ev.imageUrl, ev.url).then(() => deps.flash("Image copied."), fail("copy that image"));
      return true;
    case "shelf_link":
      await deps
        .shelfAdd({ kind: "text", title: (ev.linkText || ev.linkUrl).slice(0, 80), text: ev.linkUrl, url: ev.linkUrl, source_app: "Lens Browser" })
        .then(() => deps.flash("Link added to Shelf."), fail("add that link"));
      return true;
    case "open_link_split":
      if (web(ev.linkUrl)) (deps.openSplit ?? deps.openTab)(ev.linkUrl);
      return true;
    case "qr_code":
      if (web(ev.url)) deps.showQr?.(ev.url, ev.title);
      return true;
    case "copied_highlight":
      // The page already put the link on the clipboard, inside the click.
      deps.flash("Link to highlight copied.");
      return true;
    case "shelf_image":
      await deps
        .shelfAdd({ kind: "image", title: (ev.imageAlt || ev.title || "Image").slice(0, 80), text: ev.imageAlt || "", url: ev.imageUrl, source_app: "Lens Browser" })
        .then(() => deps.flash("Image added to Shelf."), fail("add that image"));
      return true;
  }
  return false;
}
