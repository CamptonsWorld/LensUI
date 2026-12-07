import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { easeClose, prog } from "../theme";
import { Frame, Kicker, Line, Rise, Scene, Still, Title } from "../ui";

// Settings › Dock & Bar, then Appearance, sliding up behind it like a second sheet.
export const Settings: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.settings;
  const a = prog(f, 0, 20);
  const b = prog(f, 50, 22);
  const pan = interpolate(f, [0, 120], [0, -40]);
  return (
    <Scene>
      <div style={{ position: "absolute", left: 140, top: 300, width: 600 }}>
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
      <Frame style={{ left: 820, top: 150 + pan, width: 1000, height: 680, transform: `translateY(${(1 - a) * 60}px) scale(${1 - 0.04 * easeClose((f - 50) / 22)})`, opacity: Math.min(1, f / 8) }}>
        <Still src="media/showcase/settings-dock.webp" />
      </Frame>
      <Frame style={{ left: 900, top: 260 + pan, width: 1000, height: 680, transform: `translateY(${(1 - b) * 700}px)` }}>
        <Still src="media/showcase/settings-appearance.webp" />
      </Frame>
    </Scene>
  );
};
