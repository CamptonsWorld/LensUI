import React from "react";
import { useCurrentFrame } from "remotion";
import { COPY } from "../storyboard";
import { C, prog } from "../theme";
import { Frame, Kicker, Rise, Scene, Still, Title } from "../ui";

// Whole Lens desks wearing the retro looks, then the Linux Suite packs: real renders, not drawings.
const Tile: React.FC<{ src: string; name: string; note: string; at: number; x: number; y: number; w: number; h: number; zoom?: number }> = ({ src, name, note, at, x, y, w, h, zoom = 1 }) => {
  const f = useCurrentFrame();
  const p = prog(f, at, 16);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, opacity: Math.min(1, Math.max(0, (f - at) / 6)), transform: `translateY(${(1 - p) * 26}px)` }}>
      <Frame style={{ position: "relative", width: w, height: h }} radius={16}>
        <Still src={src} style={{ transform: `scale(${zoom})`, transformOrigin: "50% 38%" }} />
      </Frame>
      <div style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "baseline" }}>
        <span style={{ fontSize: 30, fontWeight: 800 }}>{name}</span>
        <span style={{ fontSize: 22, color: C.muted, fontWeight: 600 }}>{note}</span>
      </div>
    </div>
  );
};

export const Themes: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.themes;
  const swap = 78; // retro looks, then Linux packs
  const retro = f < swap + 10;
  const w = 620;
  const h = (w * 768) / 1366;
  const lw = 620;
  const lh = h;
  const L = 310;
  return (
    <Scene>
      <div style={{ position: "absolute", left: 310, top: 60 }}>
        <Rise at={2}>
          <Kicker>{c.kicker}</Kicker>
        </Rise>
        <Rise at={6} style={{ marginTop: 12 }}>
          <Title size={72}>{retro ? c.retroTitle : c.linuxTitle}</Title>
        </Rise>
      </div>
      <div style={{ opacity: f < swap ? 1 : Math.max(0, 1 - (f - swap) / 8) }}>
        {c.retro.map((t, i) => (
          <Tile key={t.id} src={`shots/${t.id}.webp`} name={t.name} note={t.note} at={10 + i * 6} x={L + (i % 2) * (w + 60)} y={210 + Math.floor(i / 2) * (h + 64)} w={w} h={h} />
        ))}
      </div>
      {f >= swap && (
        <div>
          {c.linux.map((t, i) => (
            <Tile key={t.id} src={`shots/pack-${t.id}.webp`} name={t.name} note="" at={swap + 4 + i * 5} x={L + (i % 2) * (lw + 60)} y={210 + Math.floor(i / 2) * (lh + 64)} w={lw} h={lh} zoom={1.7} />
          ))}
        </div>
      )}
    </Scene>
  );
};
