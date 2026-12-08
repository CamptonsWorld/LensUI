import React from "react";
import { OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, prog } from "../theme";
import { Frame, Kicker, Rise, Scene, Still } from "../ui";

// The orb billowing (it never spins), the brand line word by word, and the real Magic flyout.
export const Magic: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.magic;
  const words = c.subline.split(" ");
  const flyIn = prog(f, 40, 22);
  return (
    <Scene bg="#050507">
      <div style={{ position: "absolute", left: 140, top: 250, width: 300, height: 300, borderRadius: "50%", overflow: "hidden" }}>
        <OffthreadVideo src={staticFile("lens/orb-billow.webm")} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
      <div style={{ position: "absolute", left: 140, top: 600, width: 900 }}>
        <Rise at={4}>
          <Kicker>{c.kicker}</Kicker>
        </Rise>
        <Rise at={10} style={{ marginTop: 16 }}>
          <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -1.2, lineHeight: 1.05 }}>{c.tagline}</div>
        </Rise>
        <div style={{ marginTop: 26, display: "flex", gap: 14, flexWrap: "wrap" }}>
          {words.map((w, i) => (
            <Rise key={i} at={34 + i * 5} dist={12}>
              <span style={{ fontSize: 44, fontWeight: 700, color: C.muted }}>{w}</span>
            </Rise>
          ))}
        </div>
      </div>
      <Frame style={{ left: 1260, top: 90, width: 520, height: 520 * (1400 / 840), transform: `translateY(${(1 - flyIn) * 60}px)`, opacity: Math.min(1, Math.max(0, (f - 40) / 8)) }}>
        <Still src="lens/magic-flyout.jpg" />
      </Frame>
    </Scene>
  );
};
