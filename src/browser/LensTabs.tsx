// Lens pages as tabs (lensTabModel.ts): a chat with Lens, a Lens doc or Site studio, drawn in the tab row and the
// left pane with the same row as a page tab, a Lens mark for its icon and an × to close it.
import React from "react";
import { Download, FileText, LayoutTemplate, Store, X } from "lucide-react";
import { LensLogo } from "./LensLogo";
import type { LensTabKind } from "./lensTabModel";

export interface LensTabRow {
  id: string;
  kind: LensTabKind;
  title: string;
  active: boolean;
  /** A task in this chat waits for your OK. */
  awaiting?: boolean;
  /** A Lens app's own icon (an app tab); the Store draws its glyph. */
  icon?: string;
}

interface Props {
  rows: LensTabRow[];
  onFocus(id: string): void;
  onClose(id: string): void;
}

/** A Lens tab's mark: the doc page, Site studio's layout, a Lens app's icon (the Store's shop), or the Lens logo for a chat. Also in the address bar. */
export const LensTabMark = ({ kind, size, icon }: { kind: LensTabKind; size: number; icon?: string }) =>
  kind === "doc" ? <FileText size={size} className="lb-lt-mark" aria-hidden />
  : kind === "studio" ? <LayoutTemplate size={size} className="lb-lt-mark" aria-hidden />
  : kind === "downloads" ? <Download size={size} className="lb-lt-mark" aria-hidden />
  : kind === "app" ? (icon ? <img className="lb-lt-mark" src={icon} width={size} height={size} alt="" aria-hidden draggable={false} /> : <Store size={size} className="lb-lt-mark" aria-hidden />)
  : <span className="lb-lt-mark" aria-hidden><LensLogo size={size} /></span>;

const KIND: Record<LensTabKind, string> = { doc: "Lens doc", chat: "chat with Lens", app: "Lens app", studio: "Site studio", downloads: "Downloads" };
const label = (r: LensTabRow) => (r.kind === "studio" || r.kind === "downloads" ? r.title : `${r.title}, ${KIND[r.kind]}${r.awaiting ? ", waiting for your OK" : ""}`);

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
          <LensTabMark kind={r.kind} size={16} icon={r.icon} />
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
          <LensTabMark kind={r.kind} size={14} icon={r.icon} />
          <span className="lb-tab-title">{r.title}</span>
          {r.awaiting ? <span className="lb-pill">approve</span> : null}
          <button className="lb-icon-btn sm lb-tab-x" data-weight="medium" tabIndex={-1} aria-label={`Close ${r.title}`} onClick={(e) => { e.stopPropagation(); onClose(r.id); }}><X size={11} /></button>
        </div>
      ))}
    </>
  );
}
