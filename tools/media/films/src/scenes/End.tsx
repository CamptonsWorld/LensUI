import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { COPY } from "../storyboard";
import { C, prog } from "../theme";
import { LensLogo } from "../LensLogo";
import { Rise, Scene } from "../ui";

// The lockup from the open, then the site.
export const End: React.FC = () => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const p = prog(f, 0, 18);
  return (
    <Scene fadeOut={0}>
      <div style={{ position: "absolute", left: 0, right: 0, top: H / 2 - 170, display: "flex", justifyContent: "center", alignItems: "center", gap: 36, transform: `translateY(${(1 - p) * 20}px)`, opacity: Math.min(1, f / 8) }}>
        <div style={{ position: "relative", width: 200, height: 200 }}>
          <LensLogo size={200} start={20} style={{ left: 0, top: 0 }} />
        </div>
        <div style={{ fontSize: 190, fontWeight: 800, letterSpacing: -5 }}>Lens</div>
      </div>
      <div style={{ position: "absolute", top: H / 2 + 70, width: W, display: "flex", justifyContent: "center" }}>
        <Rise at={16}>
          <div style={{ fontSize: 56, fontWeight: 700, color: C.fg, padding: "16px 34px", borderRadius: 20, border: `1px solid ${C.hairlineStrong}`, background: C.elevated }}>{COPY.end.site}</div>
        </Rise>
      </div>
      <div style={{ position: "absolute", top: H / 2 + 200, width: W, display: "flex", justifyContent: "center" }}>
        <Rise at={28}>
          <div style={{ fontSize: 30, color: C.muted, fontWeight: 600 }}>{COPY.end.line}</div>
        </Rise>
      </div>
    </Scene>
  );
};
