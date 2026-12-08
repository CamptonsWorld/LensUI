import React from "react";
import { useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, prog } from "../theme";
import { Frame, Kicker, Rise, Scene, Still, Title } from "../ui";

export const Store: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.store;
  const cw = 440;
  const ch = (cw * 400) / 640;
  return (
    <Scene>
      <div style={{ position: "absolute", left: 230, top: 90 }}>
        <Rise at={2}>
          <Kicker>{c.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 14 }}>
          <Title size={80}>{c.title}</Title>
        </Rise>
      </div>
      {c.apps.map((a, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const at = 12 + i * 5;
        const p = prog(f, at, 16);
        const x = 230 + col * (cw + 70);
        const y = 300 + row * (ch + 90);
        return (
          <div key={a.name} style={{ position: "absolute", left: x, top: y, width: cw, opacity: Math.min(1, Math.max(0, (f - at) / 6)), transform: `translateY(${(1 - p) * 24}px)` }}>
            <Frame style={{ position: "relative", width: cw, height: ch }} radius={16}>
              <Still src={a.img} />
            </Frame>
            <div style={{ marginTop: 14, display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontSize: 32, fontWeight: 700 }}>{a.name}</span>
              <span style={{ fontSize: 24, color: C.muted, fontWeight: 600 }}>{a.by}</span>
            </div>
          </div>
        );
      })}
    </Scene>
  );
};
