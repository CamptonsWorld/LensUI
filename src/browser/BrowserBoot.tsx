import React from "react";
import { bootPaintFrom } from "./boot";
import "./browserBoot.css";

/**
 * The first thing Lens Browser shows, while its code loads and its tabs are read: the frame's
 * shape in the window's own colour, and a thin bar along the top once it takes longer than a
 * blink. No white, no empty window (docs/plans/smooth-first-open.md).
 */
export const BrowserBoot: React.FC = () => {
  const paint = bootPaintFrom(window.location.search);
  const style = paint ? ({ "--lbb-page": paint.page } as React.CSSProperties) : undefined;
  return (
    <div className="lbb-root" data-tone={paint?.tone ?? "dark"} style={style} data-tauri-drag-region>
      <div className="lbb-bar" role="progressbar" aria-label="Opening Lens Browser" />
      <div className="lbb-top" data-tauri-drag-region>
        <span className="lbb-address" aria-hidden="true" />
      </div>
      <div className="lbb-body" aria-hidden="true">
        <div className="lbb-side">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="lbb-page" />
      </div>
    </div>
  );
};
