import React from "react";
import { OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { Living, clockAt } from "../Living";
import { COPY } from "../storyboard";
import { C, easeClose, easeDrawer } from "../theme";
import { Kicker, Rise, Scene, Title } from "../ui";

// Full-bleed: the particle galaxy, then a wipe to a Living Theme racing from afternoon to night.
const LIVE_FROM = "2026-06-21T15:00:00Z";
const LIVE_TO = "2026-06-21T22:40:00Z";

// The caption: a solid matte bar flush with the bottom edge (like the site's exhibit bar), never a
// card floating over the picture.
const Label: React.FC<{ at: number; children: React.ReactNode; right?: React.ReactNode }> = ({ at, children, right }) => {
  const f = useCurrentFrame();
  const p = Math.min(1, Math.max(0, (f - at) / 10));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 104, background: C.bg, borderTop: `1px solid ${C.hairlineStrong}`, display: "flex", alignItems: "center", gap: 22, padding: "0 100px", opacity: p }}>
      <span style={{ fontSize: 34, fontWeight: 700 }}>{children}</span>
      {right}
    </div>
  );
};

export const Wallpapers: React.FC = () => {
  const f = useCurrentFrame();
  const c = COPY.wallpapers;
  const wipeAt = 100;
  const wipe = easeDrawer((f - wipeAt) / 20);
  const liveFrames = 110;
  return (
    <Scene>
      <div style={{ position: "absolute", inset: 0, transform: `scale(${1.04 - 0.04 * Math.min(1, f / 100)})` }}>
        <OffthreadVideo src={staticFile("lens/galaxy.mp4")} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
      <div style={{ position: "absolute", left: 100, top: 90, opacity: 1 - easeClose((f - 70) / 14) }}>
        <Rise at={4}>
          <Kicker>{c.kicker}</Kicker>
        </Rise>
        <Rise at={8} style={{ marginTop: 14 }}>
          <Title>{c.title}</Title>
        </Rise>
      </div>
      <div style={{ opacity: 1 - easeClose((f - wipeAt + 6) / 8) }}>
        <Label at={24}>{c.galaxy}</Label>
      </div>
      {f >= wipeAt - 1 && (
        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 0 0 ${(1 - wipe) * 100}%)` }}>
          <Living painter={c.livingPainter} fromIso={LIVE_FROM} toIso={LIVE_TO} frames={liveFrames} offset={wipeAt} />
          <Label
            at={wipeAt + 16}
            right={<span style={{ fontSize: 32, fontWeight: 700, color: C.muted, fontVariantNumeric: "tabular-nums" }}>{clockAt(LIVE_FROM, LIVE_TO, liveFrames, f - wipeAt, 1)}</span>}
          >
            {c.living}
          </Label>
        </div>
      )}
    </Scene>
  );
};
