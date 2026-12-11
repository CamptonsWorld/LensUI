// The Lens section at the end of Lens's own right-click menus (docs/plans/context-menu.md §5b): a
// hairline, the Lens mark and "Lens", then the item's top Lens rows in place. They are the Magic
// window's rows for the same item (lensPanModel.panelRows), so order, hidden actions and the AI
// setting match; picking one opens the Magic window for that item and runs it there. The section
// draws nothing when no row fits (Lens's AI off and nothing else to offer).
import React, { useEffect, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { ActionIcon } from "../context/ActionIcon";
import { DEFAULT_PREFS, type MenuPrefs, type UsageCounts } from "../context/actions";
import { contextMenuGet } from "../context/contract";
import { LensMark } from "../presence/LensMark";
import { logFail, quiet } from "../failsafe/calls";
import { DEFAULT_MAGIC, magicGetConfig, magicOpen, type MagicConfig } from "./contract";
import { inputFor, panelRows, type LensItem } from "./lensPanModel";
import "./lens-pan.css";

interface Settings {
  cfg: MagicConfig;
  prefs: MenuPrefs;
  usage: UsageCounts;
}

// Kept between menus so a menu draws its rows at once; read again on every open (cheap, local), so a
// change in Settings shows the next time.
let cached: Settings | null = null;

/** Reads Magic's settings and the right-click order. Call early so the first menu doesn't change size. */
export function primeLensSection(): Promise<Settings> {
  return Promise.all([magicGetConfig().catch(quiet), contextMenuGet().catch(quiet)]).then(([c, s]) => {
    cached = { cfg: c ?? DEFAULT_MAGIC, prefs: { ...DEFAULT_PREFS, ...(s?.prefs ?? {}) }, usage: s?.usage ?? {} };
    return cached;
  });
}

export function LensSection({
  item,
  rowClass = "lens-pan-item",
  sepClass = "lens-pan-sep",
  onClose,
}: {
  item: LensItem;
  /** The host menu's row and hairline classes, so the section looks and navigates like the rest. */
  rowClass?: string;
  sepClass?: string;
  onClose: () => void;
}) {
  const [s, setS] = useState<Settings | null>(cached);
  useEffect(() => {
    let live = true;
    void primeLensSection().then((v) => live && setS(v));
    return () => {
      live = false;
    };
  }, []);
  if (!s) return null;

  const { rows, more } = panelRows(item, s.cfg, s.prefs, s.usage);
  if (!rows.length) return null;
  const open = (run: string | null) => {
    void magicOpen(inputFor(item, run)).catch(logFail("Magic", "open the Magic window"));
    onClose();
  };
  return (
    <>
      <div className={sepClass} role="separator" />
      <div className="lens-menu-head" role="presentation">
        <LensMark size={18} />
        <span>Lens</span>
      </div>
      {rows.map((r) => (
        <button key={r.id} type="button" role="menuitem" data-weight="light" data-lens-row={r.id} className={rowClass} onClick={() => open(r.id)}>
          <ActionIcon name={r.icon} size={14} />
          <span className="lens-pan-label">{r.label}</span>
          {r.hint ? <span className="lens-pan-hint">{r.hint}</span> : null}
        </button>
      ))}
      {more > 0 ? (
        <button type="button" role="menuitem" data-weight="light" data-lens-row="more" className={rowClass} onClick={() => open(null)}>
          <MoreHorizontal size={14} strokeWidth={2.4} aria-hidden />
          <span className="lens-pan-label">More in Lens…</span>
        </button>
      ) : null}
    </>
  );
}
