import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, easeClose, prog } from "../theme";
import { Key, Kicker, Rise, Scene, Title } from "../ui";

// Today's default desk: the Dune Dusk wallpaper with the Matte Dock, switching through all 8 styles.
// The key for the style on screen lights up, so the words always match the picture.
const IDS = ["floating", "slim", "taskbar", "studio", "minimal", "split", "islands", "unified"];
const START = 24;
const EACH = 13;

export const Docks: React.FC = () => {
  const f = useCurrentFrame();
  const d = COPY.docks;
  const idx = Math.max(0, Math.min(IDS.length - 1, Math.floor((f - START) / EACH)));
  const zoom = 1.06 - 0.06 * prog(f, 0, 40, easeClose);
  return (
    <Scene>
      <Img src={staticFile("shots/wall-dune-dusk.webp")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})` }} />
      <div style={{ position: "absolute", left: 100, top: 90, padding: "34px 40px", borderRadius: 26, background: "rgba(9,9,11,0.86)", border: `1px solid ${C.hairlineStrong}` }}>
        <Rise at={2}>
          <Kicker>{d.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 14 }}>
          <Title>{d.title}</Title>
        </Rise>
        <div style={{ marginTop: 34, display: "flex", flexWrap: "wrap", gap: 14, maxWidth: 1500 }}>
          {d.styles.map((s, i) => (
            <Rise key={s} at={12 + i * 2} dist={12}>
              <Key on={f >= START && i === idx} style={{ fontSize: 26, padding: "10px 20px" }}>
                {s}
              </Key>
            </Rise>
          ))}
        </div>
      </div>
      {IDS.map((id, i) => {
        const at = START + i * EACH;
        const show = i === 0 ? f < START + EACH : f >= at && f < at + EACH;
        if (i !== IDS.length - 1 && !show) return null;
        if (i === IDS.length - 1 && f < at) return null;
        const o = i === 0 ? Math.min(1, f / 10) : Math.min(1, (f - at) / 4);
        return <Img key={id} src={staticFile(`shots/dock-${id}.webp`)} style={{ position: "absolute", left: 0, bottom: 0, width: 1920, height: 400, opacity: o }} />;
      })}
      <div style={{ position: "absolute", left: 100, top: 470 }}>
        <Rise at={START + EACH * 8}>
          <div style={{ fontSize: 40, fontWeight: 800, padding: "16px 28px", borderRadius: 18, background: "rgba(9,9,11,0.86)", border: `1px solid ${C.hairlineStrong}` }}>{d.finishes}</div>
        </Rise>
      </div>
    </Scene>
  );
};
