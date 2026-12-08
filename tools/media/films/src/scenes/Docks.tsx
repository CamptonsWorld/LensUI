import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, easeClose, prog } from "../theme";
import { Frame, Key, Kicker, Rise, Scene, Title } from "../ui";

// Today's default desk (Dune Dusk wallpaper, Matte Dock) in a well, switching through all 8 styles.
// The key for the style on screen is pressed in, so the words always match the picture.
const IDS = ["floating", "slim", "taskbar", "studio", "minimal", "split", "islands", "unified"];
const START = 24;
const EACH = 13;
const WX = 640, WY = 110, WW = 1180, WH = 860;

export const Docks: React.FC = () => {
  const f = useCurrentFrame();
  const d = COPY.docks;
  const idx = Math.max(0, Math.min(IDS.length - 1, Math.floor((f - START) / EACH)));
  const zoom = 1.05 - 0.05 * prog(f, 0, 40, easeClose);
  const inner = WW - 20;
  const dockH = (inner * 400) / 1920;
  return (
    <Scene>
      <div style={{ position: "absolute", left: 110, top: 110, width: 460 }}>
        <Rise at={2}>
          <Kicker>{d.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 14 }}>
          <Title size={80}>{d.title}</Title>
        </Rise>
        <div style={{ marginTop: 34, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          {d.styles.map((s, i) => (
            <Rise key={s} at={12 + i * 2} dist={10}>
              <Key on={f < START ? undefined : i === idx} style={{ fontSize: 26, padding: "14px 20px", width: "100%", boxSizing: "border-box" }}>
                {s}
              </Key>
            </Rise>
          ))}
        </div>
        <Rise at={START + EACH * 8} style={{ marginTop: 40 }}>
          <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.25 }}>{d.finishes}</div>
        </Rise>
      </div>
      <Frame style={{ left: WX, top: WY, width: WW, height: WH, opacity: Math.min(1, f / 8) }}>
        <Img src={staticFile("shots/wall-dune-dusk.webp")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})` }} />
        {IDS.map((id, i) => {
          const at = START + i * EACH;
          const last = i === IDS.length - 1;
          const show = i === 0 ? f < START + EACH : last ? f >= at : f >= at && f < at + EACH;
          if (!show) return null;
          const o = i === 0 ? 1 : Math.min(1, (f - at) / 4);
          return <Img key={id} src={staticFile(`shots/dock-${id}.webp`)} style={{ position: "absolute", left: 0, bottom: 0, width: inner, height: dockH, opacity: o }} />;
        })}
      </Frame>
    </Scene>
  );
};
