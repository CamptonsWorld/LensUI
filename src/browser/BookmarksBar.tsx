// The bookmarks bar: a row of your bookmarks under the address bar, like Chrome's and Edge's
// (Layout › Bookmarks bar: Always, On the new tab page, Off; off by default). 2026-12-11, ORION:
// "make sure people have where pinned tabs are / bookmarks etc or off". A click opens the bookmark
// (or goes to its tab if it's already open), Ctrl+click or a middle click opens it behind, and
// All bookmarks at the end opens the Library. Nothing here changes a bookmark.
import React from "react";
import { BookMarked } from "lucide-react";
import type { Bookmark } from "./api";
import { barBookmarks, hostOf } from "./model";
import { Avatar } from "./Sidebar";

export function BookmarksBar({ bookmarks, onOpen, onAll }: { bookmarks: Bookmark[]; onOpen(url: string, behind: boolean): void; onAll(): void }) {
  const row = barBookmarks(bookmarks);
  return (
    <nav className="lb-bmbar" aria-label="Bookmarks bar">
      <div className="lb-bmbar-row">
        {row.length ? row.map((b) => (
          <button
            key={b.id}
            type="button"
            data-weight="light"
            className="lb-bmbar-item"
            aria-description={b.url}
            onClick={(e) => onOpen(b.url, e.ctrlKey || e.metaKey)}
            onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onOpen(b.url, true); } }}
          >
            <Avatar url={b.url} title={b.title} size={14} />
            <span>{b.title || hostOf(b.url)}</span>
          </button>
        )) : <span className="lb-bmbar-empty">Your bookmarks show here. Press Ctrl D on a page to add one.</span>}
      </div>
      <button type="button" data-weight="light" className="lb-bmbar-item lb-bmbar-all" onClick={onAll}>
        <BookMarked size={13} aria-hidden />
        <span>All bookmarks</span>
      </button>
    </nav>
  );
}
