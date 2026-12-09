// A named group of sections on a long Settings page (DESIGN.md §4.3: simplify by moving, never by
// deleting). A plain group is a small heading over its sections. A `fold` group is one row that
// expands in place, in the same look as a page's "More options" row: closed in Simple mode, open in
// Advanced, and always open when a search result or link points at a section inside it.
import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { tx, useLocale } from "../../i18n";
import "../simple/simple.css";

/** Whether a fold group starts open: Advanced shows everything; a link into the group opens it. */
export function groupStartsOpen(simple: boolean, ids: readonly string[], section?: string | null): boolean {
  return !simple || (!!section && ids.includes(section));
}

export const SectionGroup: React.FC<{
  id: string;
  title: string;
  /** One line under a fold group's title: what is inside. */
  summary?: string;
  /** Folds the group under one Show / Hide row. */
  fold?: boolean;
  /** Simple mode: a fold group starts closed. */
  simple?: boolean;
  /** The section ids inside, so a link to one of them opens the group. */
  ids?: readonly string[];
  /** The section the page was asked to show (a search result or a `lens://settings/…#section` link). */
  section?: string | null;
  children: React.ReactNode;
}> = ({ id, title, summary, fold = false, simple = false, ids = [], section, children }) => {
  useLocale();
  const wanted = !!section && ids.includes(section);
  const [open, setOpen] = useState(() => groupStartsOpen(simple, ids, section));
  useEffect(() => {
    if (wanted) setOpen(true);
  }, [wanted]);
  if (!fold) {
    return (
      <div className="sh-group" data-group={id}>
        <div className="sh-group-title" role="heading" aria-level={3}>{tx(title)}</div>
        {children}
      </div>
    );
  }
  return (
    <div className="sh-group" data-group={id}>
      <div className={`ss-more sh-group-fold ${open ? "open" : ""}`}>
        <div className="ss-more-text">
          <div className="ss-more-title" role="heading" aria-level={3}>{tx(title)}</div>
          {summary && <div className="ss-more-sub">{tx(summary)}</div>}
        </div>
        <button data-weight="medium" type="button" className="ss-more-btn" aria-expanded={open} aria-controls={`sh-group-${id}`} onClick={() => setOpen((o) => !o)}>
          {open ? tx("Hide") : tx("Show")} <ChevronDown size={14} aria-hidden className="ss-more-chev" />
        </button>
      </div>
      {open && <div id={`sh-group-${id}`}>{children}</div>}
    </div>
  );
};
