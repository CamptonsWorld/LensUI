import React from "react";
import type { LensConfig } from "../types/lens";
import { DockScenePreview } from "./DockScenePreview";
import { DOCK_STYLES, dockAlignmentOf } from "./styles";
import { useStylePick } from "./useStylePick";
import "./DockFinishPreview.css";
import "./DockFinishPicker.css";

/**
 * The Dock style cards: every shape the Dock can take, each drawn as a real mini Dock on a small
 * screen, with one line under the grid saying what the picked one is. Same card, grid and
 * selection mark as the material and rim cards (DockFinishPicker), so the three read as one set.
 * Used by Settings > Appearance and Settings > Dock & Bar. Applies once clicks settle (useStylePick).
 */
export const DockStylePicker: React.FC<{
  config: LensConfig;
  updateConfig: (next: LensConfig) => void;
  /** Accent for the first icon of each mini Dock. */
  accent?: string;
  /** A small "Style" label over the grid, for when it shares a card with Material and Rim. */
  heading?: boolean;
}> = ({ config, updateConfig, accent, heading = false }) => {
  const [style, pickStyle] = useStylePick(config, updateConfig);
  const alignment = dockAlignmentOf(config);
  const picked = DOCK_STYLES.find((d) => d.id === style) ?? DOCK_STYLES[0];
  return (
    <div className="dfk dfk-styles" data-guide-id="dock.style">
      <div className="dfk-family">
        {heading && <div className="dfk-family-label">Style</div>}
        <div className="dfk-grid dfk-grid-styles ss-docks" role="radiogroup" aria-label="Dock style">
          {DOCK_STYLES.map((d) => (
            <button
              data-weight="medium"
              key={d.id}
              type="button"
              role="radio"
              aria-checked={style === d.id}
              aria-label={`${d.label}. ${d.description}`}
              data-dock-style-card={d.id}
              className={`dfk-card dfk-style ss-dock ${style === d.id ? "active on" : ""}`}
              onClick={() => pickStyle(d.id)}
            >
              <DockScenePreview styleId={d.id} accent={accent} alignment={alignment} height={42} showWindow={false} features={false} wallpaper />
              <span className="dfk-name ss-dock-name">{d.label}</span>
            </button>
          ))}
        </div>
        <p className="dfk-note" data-dock-style-note>
          <strong>{picked.label}.</strong> {picked.description}
        </p>
      </div>
    </div>
  );
};
