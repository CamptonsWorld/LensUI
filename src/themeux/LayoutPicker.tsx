import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { LensConfig } from "../types/lens";
import { DESKTOP_LAYOUTS, activeLayout, applyLayout, layoutById, type DesktopLayout } from "../themes/layouts";
import { undoEdit } from "../hooks/configPatch";

/**
 * Desktop layout (docs/DESKTOP_LAYOUTS.md): where the Dock, the Top Bar, the clock and the window
 * buttons go, in one click, with a live miniature of each and Undo. The top of Settings › Dock & Bar.
 * Nothing about colour or material changes: that is the theme's job.
 */
export const LayoutPicker: React.FC<{ config: LensConfig; accent: string; updateConfig: (next: LensConfig) => void }> = ({ config, accent, updateConfig }) => {
  const active = activeLayout(config);
  const [undo, setUndo] = useState<{ prev: LensConfig; next: LensConfig; label: string } | null>(null);
  const pick = (l: DesktopLayout) => {
    if (active === l.id) return;
    const next = applyLayout(config, l.id);
    setUndo({ prev: config, next, label: l.label });
    updateConfig(next);
  };
  return (
    <div className="cc-card" data-dock-section="layouts">
      <div className="tux-row-text">
        <div className="cc-label">Desktop layout</div>
        <div className="cc-desc">Where the Dock, the bar, the clock and window buttons go. Your theme and apps stay as they are.</div>
      </div>
      <div className="tux-layouts" role="radiogroup" aria-label="Desktop layout">
        {DESKTOP_LAYOUTS.map((l) => (
          <button
            data-weight="light"
            key={l.id}
            type="button"
            role="radio"
            aria-checked={active === l.id}
            data-layout={l.id}
            aria-label={`${l.label}. ${l.description}`}
            className={`tux-layout ${active === l.id ? "active" : ""}`}
            onClick={() => pick(l)}
          >
            <LayoutMini layout={l} accent={accent} />
            <span className="tux-dock-preset-name">{l.label}</span>
            <span className="tux-dock-preset-line">{l.line}</span>
          </button>
        ))}
      </div>
      {undo && (
        <div className="tux-help" role="status">
          Layout set to {undo.label}.{" "}
          <button
            data-weight="medium"
            type="button"
            className="cc-btn-ghost tux-small-btn"
            onClick={() => {
              updateConfig(undoEdit(config, undo.prev, undo.next));
              setUndo(null);
            }}
          >
            <RotateCcw size={12} /> Undo
          </button>
        </div>
      )}
      {!active && !undo && <div className="tux-help">Arranged by hand. Pick a layout to start again from one.</div>}
    </div>
  );
};

/** A miniature desk drawn from the layout's own values: bar, Dock, window and its buttons. */
export const LayoutMini: React.FC<{ layout: DesktopLayout | string; accent: string; width?: number }> = ({ layout, accent, width = 132 }) => {
  const l = typeof layout === "string" ? layoutById(layout) : layout;
  if (!l) return null;
  const W = 132, H = 78;
  const d = l.dock;
  const full = d.style === "taskbar" || d.style === "studio";
  const dockH = full ? 9 : 8;
  const dockW = full ? W : 62;
  const dockX = full ? 0 : (W - dockW) / 2;
  const dockY = full ? H - dockH : H - dockH - 3;
  const icons = 5;
  const iconStep = 8;
  const iconsW = icons * iconStep;
  const iconsX = full && d.alignment === "left" ? 14 : dockX + (dockW - iconsW) / 2 + (full ? 0 : 0);
  const winX = 22, winY = l.topBar ? 16 : 10, winW = 70, winH = 38;
  const left = l.buttons.position === "top-left";
  const btnColors = l.buttons.order === "red-yellow-green" ? ["#ff5f57", "#febc2e", "#28c840"] : ["#a1a1aa", "#a1a1aa", "#e5484d"];
  return (
    <svg className="tux-layout-mini" width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <rect width={W} height={H} rx="6" fill="rgb(var(--lens-ink) / 0.06)" />
      {l.topBar && (
        <g>
          <rect width={W} height="7" rx="0" fill="rgb(var(--lens-ink) / 0.2)" />
          <rect x={W - 22} y="2.5" width="18" height="2" rx="1" fill="rgb(var(--lens-ink) / 0.55)" />
        </g>
      )}
      <rect x={winX} y={winY} width={winW} height={winH} rx="3" fill="rgb(var(--lens-ink) / 0.14)" stroke="rgb(var(--lens-ink) / 0.22)" strokeWidth="0.6" />
      {btnColors.map((c, i) => (
        <rect key={i} x={left ? winX + 3 + i * 5 : winX + winW - 16 + i * 5} y={winY + 2.5} width="3" height="3" rx={left ? 1.5 : 0.4} fill={c} />
      ))}
      <rect x={dockX} y={dockY} width={dockW} height={dockH} rx={full ? 0 : 3} fill="rgb(var(--lens-ink) / 0.24)" style={d.autoHide === "smart" ? { opacity: 0.55 } : undefined} />
      {Array.from({ length: icons }, (_, i) => (
        <rect key={i} x={iconsX + i * iconStep + (d.showLabels ? i * 4 : 0)} y={dockY + 2} width={d.showLabels ? 9 : 5} height={dockH - 4} rx="1" fill={i === 0 ? accent : "rgb(var(--lens-ink) / 0.5)"} />
      ))}
      {d.systemArea === "dock" && <rect x={W - 20} y={dockY + 3} width="16" height="2.5" rx="1" fill="rgb(var(--lens-ink) / 0.55)" />}
    </svg>
  );
};
