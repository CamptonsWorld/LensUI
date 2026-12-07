import React from "react";
import { OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, prog } from "../theme";
import { Frame, Key, Kicker, Rise, Scene, Title } from "../ui";

export const Docks: React.FC = () => {
  const f = useCurrentFrame();
  const d = COPY.docks;
  const lift = prog(f, 0, 18);
  return (
    <Scene>
      <div style={{ position: "absolute", left: 140, top: 120 }}>
        <Rise at={2}>
          <Kicker>{d.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 14 }}>
          <Title>{d.title}</Title>
        </Rise>
      </div>
      <Frame style={{ left: 140, right: 140, top: 340, height: 1640 * (240 / 1100), transform: `translateY(${(1 - lift) * 30}px)`, opacity: Math.min(1, f / 8) }}>
        <OffthreadVideo src={staticFile("media/dock-styles.mp4")} muted playbackRate={1.5} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </Frame>
      <div style={{ position: "absolute", left: 140, right: 140, top: 740, display: "flex", flexWrap: "wrap", gap: 16 }}>
        {d.styles.map((s, i) => (
          <Rise key={s} at={18 + i * 4} dist={14}>
            <Key>{s}</Key>
          </Rise>
        ))}
      </div>
      <div style={{ position: "absolute", left: 140, top: 900 }}>
        <Rise at={70}>
          <div style={{ fontSize: 48, fontWeight: 800, color: C.fg }}>{d.finishes}</div>
        </Rise>
      </div>
    </Scene>
  );
};
