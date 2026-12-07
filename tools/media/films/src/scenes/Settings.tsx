import React from "react";
import { useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { Frame, Kicker, Line, Rise, Scene, Still, Title } from "../ui";

// Settings › Dock & Bar, then Appearance, in one well (a quick crossfade, nothing stacked or floating).
export const Settings: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.settings;
  const swap = Math.min(1, Math.max(0, (f - 55) / 8));
  return (
    <Scene>
      <div style={{ position: "absolute", left: 110, top: 330, width: 560 }}>
        <Rise at={2}>
          <Kicker>{c.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 14 }}>
          <Title size={76}>{c.title}</Title>
        </Rise>
        <Rise at={14} style={{ marginTop: 28 }}>
          <Line>{c.line}</Line>
        </Rise>
      </div>
      <Frame style={{ left: 720, top: 160, width: 1100, height: 1100 * (680 / 1000) + 20, opacity: Math.min(1, f / 8) }}>
        <Still src="media/showcase/settings-dock.webp" />
        <Still src="media/showcase/settings-appearance.webp" style={{ position: "absolute", inset: 0, opacity: swap }} />
      </Frame>
    </Scene>
  );
};
