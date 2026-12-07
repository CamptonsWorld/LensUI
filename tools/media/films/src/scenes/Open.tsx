import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { COPY } from "../storyboard";
import { C, easeClose, easeDrawer, prog } from "../theme";
import { LensLogo } from "../LensLogo";
import { Rise, Scene } from "../ui";

// The Lens word, with its orb sliding out of the middle and travelling round the word
// (right, under, left) to settle beside it as the lockup.
export const Open: React.FC = () => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const wordX = W / 2 + 110;
  const cy = H / 2 - 30;
  const rx = 360;
  const ry = 150;

  // 0-16: the orb arrives in the middle. 16-64: it slides round the word.
  const arrive = prog(f, 0, 16);
  const s = easeDrawer((f - 16) / 48);
  const theta = s * Math.PI; // 0 = right of the word, PI/2 = under it, PI = left of it
  const out = Math.min(1, s * 4); // how far it has left the middle
  const ex = wordX + rx * Math.cos(theta);
  const ey = cy + ry * Math.sin(theta);
  const ox = wordX + (ex - wordX) * out;
  const oy = cy + (ey - cy) * out;
  const size = 280 - 70 * s;

  // The word shows once the orb has moved off it.
  const word = prog(f, 22, 18);
  const trail = Math.max(0, Math.min(1, s * 1.2)) * (1 - easeClose((f - 58) / 20));

  // Hairline arc the orb leaves behind (fades after it lands).
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * theta;
    pts.push(`${wordX + rx * Math.cos(t)},${cy + ry * Math.sin(t)}`);
  }

  return (
    <Scene fadeIn={0}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, opacity: trail * 0.6 }}>
        <polyline points={pts.join(" ")} fill="none" stroke={C.hairlineStrong} strokeWidth={2} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: wordX,
          top: cy,
          transform: `translate(-50%, -50%) translateY(${(1 - word) * 16}px)`,
          opacity: Math.min(1, Math.max(0, (f - 22) / 8)),
          fontSize: 230,
          fontWeight: 800,
          letterSpacing: -6,
        }}
      >
        {COPY.open.word}
      </div>
      <LensLogo
        size={size}
        style={{
          left: ox - size / 2,
          top: oy - size / 2,
          opacity: Math.min(1, f / 8),
          transform: `scale(${0.94 + 0.06 * arrive})`,
        }}
      />
      <div style={{ position: "absolute", top: cy + 190, width: "100%", display: "flex", justifyContent: "center" }}>
        <Rise at={62}>
          <div style={{ fontSize: 44, color: C.muted, fontWeight: 600 }}>{COPY.open.line}</div>
        </Rise>
      </div>
    </Scene>
  );
};
