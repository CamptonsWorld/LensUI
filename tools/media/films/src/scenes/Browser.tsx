import React from "react";
import { Sequence, useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, easeClose, prog } from "../theme";
import { Frame, Key, Kicker, Line, Rise, Scene, Still, Title } from "../ui";

const SHOTS = [
  "media/showcase/browser-newtab-glow.webp",
  "media/showcase/browser-layout-sidebar.webp",
  "media/showcase/browser-split.webp",
  "media/showcase/browser-palette.webp",
  "media/showcase/browser-customise.webp",
];
const EACH = 30; // frames per shot

export const Browser: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.browser;
  const enter = prog(f, 0, 20);
  const W = 1180;
  const H = (W * 764) / 1280;
  // Second half: tools as keys over the browser.
  const toolsAt = 130;
  const dim = easeClose((f - toolsAt) / 14);
  return (
    <Scene>
      <div style={{ position: "absolute", left: 120, top: 300, width: 560, opacity: 1 - dim }}>
        <Rise at={2}>
          <Kicker>{c.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 14 }}>
          <Title size={84}>{c.title}</Title>
        </Rise>
        <Rise at={14} style={{ marginTop: 28 }}>
          <Line>{c.line}</Line>
        </Rise>
      </div>
      <Frame
        style={{
          left: 640 - 380 * dim,
          top: (1080 - H) / 2,
          width: W,
          height: H,
          transform: `translateX(${(1 - enter) * 80}px)`,
          opacity: Math.min(1, f / 8) * (1 - 0.82 * dim),
        }}
      >
        {SHOTS.map((src, i) => {
          const at = i * EACH;
          const o = i === 0 ? 1 : Math.min(1, Math.max(0, (f - at) / 6));
          return f >= at - 1 ? <Still key={src} src={src} style={{ position: "absolute", inset: 0, opacity: o }} /> : null;
        })}
      </Frame>
      <Sequence from={toolsAt} layout="none">
        <div style={{ position: "absolute", left: 0, right: 0, top: 300, textAlign: "center" }}>
          <Rise at={2}>
            <Title size={80}>{c.toolsTitle}</Title>
          </Rise>
        </div>
        <div style={{ position: "absolute", left: 220, right: 220, top: 480, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18 }}>
          {c.tools.map((t, i) => (
            <Rise key={t} at={8 + i * 3} dist={14}>
              <Key style={{ background: C.elevated }}>{t}</Key>
            </Rise>
          ))}
        </div>
      </Sequence>
    </Scene>
  );
};
