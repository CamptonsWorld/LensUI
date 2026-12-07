// Lens pages as tabs (lensTabModel.ts): a chat with Lens, or a Lens doc, drawn in the tab row and the
// left pane with the same row as a page tab, a Lens mark for its icon and an × to close it.
import React from "react";
import { FileText, X } from "lucide-react";
import { LensLogo } from "./LensLogo";
import type { LensTabKind } from "./lensTabModel";
import { coreApp, iconUrl } from "../coreapps/registry";

export interface LensTabRow {
  id: string;
  kind: LensTabKind;
  title: string;
  /** The Lens app's id, for an app tab's icon. */
  ref?: string;
  active: boolean;
  /** A task in this chat waits for your OK. */
  awaiting?: boolean;
}

interface Props {
  rows: LensTabRow[];
  onFocus(id: string): void;
  onClose(id: string): void;
}

function AppMark({ id, size }: { id?: string; size: number }) {
  const a = id ? coreApp(id) : undefined;
  return a ? <img className="lb-lt-mark lb-lt-app" src={iconUrl(a)} width={size} height={size} alt="" aria-hidden draggable={false} /> : <span className="lb-lt-mark" aria-hidden><LensLogo size={size} /></span>;
}

const Mark = ({ kind, size, refId }: { kind: LensTabKind; size: number; refId?: string }) =>
  kind === "app" ? <AppMark id={refId} size={size} /> : kind === "doc" ? <FileText size={size} className="lb-lt-mark" aria-hidden /> : <span className="lb-lt-mark" aria-hidden><LensLogo size={size} /></span>;

const label = (r: LensTabRow) => `${r.title}, ${r.kind === "doc" ? "Lens doc" : r.kind === "app" ? "Lens app" : r.kind === "start" ? "start page" : "chat with Lens"}${r.awaiting ? ", waiting for your OK" : ""}`;

/** In the left pane, among the open tabs. */
export function LensPaneTabs({ rows, onFocus, onClose, stack }: Props & { stack?: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="lb-section lb-lt-section" role="presentation">
      {rows.map((r) => (
        <div
          key={r.id}
          role="tab"
          tabIndex={0}
          aria-selected={r.active}
          aria-label={label(r)}
          data-weight="light"
          data-lens-tab={r.id}
          className={`lb-tab lb-lt${r.active ? " is-active" : ""}${r.awaiting ? " is-approve" : ""}`}
          onClick={() => onFocus(r.id)}
          onAuxClick={(e) => e.button === 1 && onClose(r.id)}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFocus(r.id); }
            if (e.key === "Delete") onClose(r.id);
          }}
        >
          {r.active && !stack ? <span className="lb-tab-mark" aria-hidden /> : null}
          <Mark kind={r.kind} size={16} refId={r.ref} />
          {stack ? null : (
            <>
              <span className="lb-tab-title">{r.title}</span>
              {r.awaiting ? <span className="lb-pill">approve</span> : null}
              <button data-weight="medium" className="lb-icon-btn sm lb-tab-x" aria-label={`Close ${r.title}`} onClick={(e) => { e.stopPropagation(); onClose(r.id); }}><X size={12} /></button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/** In the tab row along the top, after the page tabs. */
export function LensStripTabs({ rows, onFocus, onClose }: Props) {
  return (
    <>
      {rows.map((r) => (
        <div
          key={r.id}
          role="tab"
          tabIndex={r.active ? 0 : -1}
          aria-selected={r.active}
          aria-label={label(r)}
          data-weight="light"
          data-lens-tab={r.id}
          className={`lb-stab lb-lt${r.active ? " is-active" : ""}`}
          onClick={() => onFocus(r.id)}
          onAuxClick={(e) => e.button === 1 && onClose(r.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFocus(r.id); }
            if (e.key === "Delete") onClose(r.id);
          }}
        >
          <Mark kind={r.kind} size={14} refId={r.ref} />
          <span className="lb-tab-title">{r.title}</span>
          {r.awaiting ? <span className="lb-pill">approve</span> : null}
          <button className="lb-icon-btn sm lb-tab-x" data-weight="medium" tabIndex={-1} aria-label={`Close ${r.title}`} onClick={(e) => { e.stopPropagation(); onClose(r.id); }}><X size={11} /></button>
        </div>
      ))}
    </>
  );
}
