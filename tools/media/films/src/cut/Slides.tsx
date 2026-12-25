import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LensLogo } from "../LensLogo";
import { Living } from "../Living";
import { FONT, easeClose } from "../theme";
import { RAINBOW, TONE } from "./palette";
import { TALL_PICTURE, type Region, type Slide } from "./types";

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Text that slides up out of a mask line: quick, exact, no float or bounce. */
export const Reveal: React.FC<{ at?: number; len?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at = 0, len = 7, children, style }) => {
  const f = useCurrentFrame();
  const p = easeClose(clamp01((f - at) / len));
  return (
    <div style={{ overflow: "hidden", ...style }}>
      <div style={{ transform: `translateY(${(1 - p) * 105}%)` }}>{children}</div>
    </div>
  );
};

/** The Lens rainbow as a flat stripe of the six accent swatches (the end card's stripe). */
export const Rainbow: React.FC<{ height?: number; style?: React.CSSProperties }> = ({ height = 6, style }) => (
  <div style={{ display: "flex", height, ...style }}>
    {RAINBOW.map((c) => (
      <div key={c} style={{ flex: 1, background: c }} />
    ))}
  </div>
);

/** The cosmic touch: the logo's own nebula texture as a soft glow on Obsidian. */
export const Nebula: React.FC<{ size: number; x: number; y: number; opacity?: number }> = ({ size, x, y, opacity = 0.6 }) => {
  const f = useCurrentFrame();
  return (
    <Img
      src={staticFile("media/brand/nebula.webp")}
      style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, opacity, transform: `rotate(${f * 0.25}deg)`, filter: `hue-rotate(${f * 0.8}deg)` }}
    />
  );
};

/** The caption: a full-width solid colour bar, flush with the frame's edge and always the same
 * height, so it never reads as a tag stuck on the picture. In a 9:16 cut it is the whole bottom block. */
export const Caption: React.FC<{ label: string; sub?: string; tone: string; count?: string; edge?: "top" | "bottom" }> = ({ label, sub, tone, count, edge = "bottom" }) => {
  const { width: W, height: H } = useVideoConfig();
  const tall = W < 1200;
  const ink = TONE.paper;
  if (tall) {
    const bh = H * (1 - TALL_PICTURE);
    return (
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: bh, background: TONE.ink, color: ink, padding: "76px 70px 0", fontFamily: FONT, overflow: "hidden" }}>
        <Nebula size={560} x={W - 60} y={bh - 40} opacity={0.45} />
        <Rainbow style={{ position: "absolute", left: 0, right: 0, top: 0 }} />
        {count && (
          <Reveal len={5}>
            <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 2, color: tone }}>{count}</div>
          </Reveal>
        )}
        <Reveal len={5}>
          <div style={{ fontSize: 104, fontWeight: 700, letterSpacing: -3, lineHeight: 1.02 }}>{label}</div>
        </Reveal>
        {sub && (
          <Reveal len={5} style={{ marginTop: 18 }}>
            <div style={{ fontSize: 44, fontWeight: 400, lineHeight: 1.25, color: "#a1a1aa" }}>{sub}</div>
          </Reveal>
        )}
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: 0, right: 0, [edge]: 0, height: 150, background: TONE.ink, color: ink, padding: "0 64px", display: "flex", alignItems: "center", gap: 34, fontFamily: FONT }}>
      <Rainbow style={{ position: "absolute", left: 0, right: 0, [edge === "bottom" ? "top" : "bottom"]: 0 }} />
      <Reveal len={5}>
        <div style={{ fontSize: 66, fontWeight: 700, letterSpacing: -1.8, lineHeight: 1.1, whiteSpace: "nowrap" }}>{label}</div>
      </Reveal>
      {sub && (
        <Reveal len={5}>
          <div style={{ fontSize: 34, fontWeight: 400, lineHeight: 1.3, whiteSpace: "nowrap", color: "#a1a1aa" }}>{sub}</div>
        </Reveal>
      )}
      {count && (
        <Reveal len={5} style={{ marginLeft: "auto" }}>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 2, color: tone }}>{count}</div>
        </Reveal>
      )}
    </div>
  );
};

/** The picture area: the whole frame, or the top 65% in a 9:16 cut. */
const Picture: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { width: W, height: H } = useVideoConfig();
  const tall = W < 1200;
  return <div style={{ position: "absolute", left: 0, top: 0, width: W, height: tall ? H * TALL_PICTURE : H, overflow: "hidden", background: TONE.ink }}>{children}</div>;
};

/** A full-frame image moving smoothly from one region to another (a slow push-in, never a wobble). */
export const Pan: React.FC<{ src: string; size: [number, number]; from?: Region; to?: Region; tall?: Region; frames: number }> = ({ src, size, from, to, tall, frames }) => {
  const f = useCurrentFrame();
  const { width: W, height: FH } = useVideoConfig();
  const isTall = W < 1200;
  const H = isTall ? FH * TALL_PICTURE : FH;
  const [iw, ih] = size;
  const cover = (): Region => {
    // The largest region with the frame's shape, centred.
    const rw = Math.min(iw, (ih * W) / H);
    return [(iw - rw) / 2, (ih - (rw * H) / W) / 2, rw];
  };
  // Keep a region inside the image at the frame's shape (vertical cuts reuse wide regions).
  const fit = (r: Region): Region => {
    let [x, y, w] = r;
    const cx = x + w / 2, cy = y + (w * H) / W / 2;
    if ((w * H) / W > ih) w = (ih * W) / H;
    if (w > iw) w = iw;
    const h = (w * H) / W;
    x = Math.max(0, Math.min(iw - w, cx - w / 2));
    y = Math.max(0, Math.min(ih - h, cy - h / 2));
    return [x, y, w];
  };
  // A 9:16 cut holds its own region still. A wide cut opens most of the way in, then drifts the
  // rest of the way slowly across the whole slide: deliberate, never a jump.
  const end = fit(isTall && tall ? tall : to ?? from ?? cover());
  const start = fit(isTall && tall ? tall : from ?? cover());
  const a: Region = [start[0] + (end[0] - start[0]) * 0.75, start[1] + (end[1] - start[1]) * 0.75, start[2] + (end[2] - start[2]) * 0.75];
  const b = end;
  const t = clamp01(f / Math.max(1, frames - 1));
  const rx = a[0] + (b[0] - a[0]) * t;
  const ry = a[1] + (b[1] - a[1]) * t;
  const rw = a[2] + (b[2] - a[2]) * t;
  const s = W / rw;
  return (
    <Picture>
      <Img src={staticFile(src)} style={{ position: "absolute", left: -rx * s, top: -ry * s, width: iw * s, height: ih * s, maxWidth: "none" }} />
    </Picture>
  );
};

const Dock: React.FC<{ s: Extract<Slide, { kind: "dock" }> }> = ({ s }) => {
  const f = useCurrentFrame();
  const { width: W } = useVideoConfig();
  const tall = W < 1200;
  const n = s.styles.length;
  const i = Math.min(n - 1, Math.floor(f / s.each));
  const local = f - i * s.each;
  const cur = s.styles[i];
  const prev = i > 0 ? s.styles[i - 1] : null;
  // One locked shot: the galaxy never moves, only the Dock changes, dissolving in place.
  const o = prev ? easeClose(clamp01(local / 8)) : 1;
  const shot = (id: string) => <Pan src={`shots/dock-cosmic-${id}.webp`} size={[3840, 2160]} from={DOCK_SHOT} tall={DOCK_TALL} frames={1} />;
  return (
    <AbsoluteFill>
      {prev && <AbsoluteFill>{shot(prev.id)}</AbsoluteFill>}
      <AbsoluteFill style={{ opacity: o }}>{shot(cur.id)}</AbsoluteFill>
      {/* The style's name, plain on the sky: no bar. */}
      <div key={cur.id} style={{ position: "absolute", left: tall ? 70 : 90, top: tall ? 90 : 80, fontFamily: FONT, color: TONE.paper }}>
        <Sequence from={f - local} layout="none">
          <Reveal len={6}>
            <div style={{ fontSize: tall ? 30 : 28, fontWeight: 700, letterSpacing: 3, color: "#a1a1aa" }}>{`THE DOCK  ${i + 1}/${n}`}</div>
          </Reveal>
          <Reveal len={6} style={{ marginTop: 6 }}>
            <div style={{ fontSize: tall ? 96 : 88, fontWeight: 700, letterSpacing: -2.5 }}>{cur.label}</div>
          </Reveal>
          {i === n - 1 && s.finishes && (
            <Reveal at={10} len={8} style={{ marginTop: 12 }}>
              <div style={{ fontSize: tall ? 40 : 36, fontWeight: 400, color: "#d4d4d8" }}>{s.finishes}</div>
            </Reveal>
          )}
        </Sequence>
      </div>
    </AbsoluteFill>
  );
};

/** The one frame every Dock style is shown in (3840x2160 shots), and its 9:16 crop. */
const DOCK_SHOT: Region = [480, 540, 2880];
const DOCK_TALL: Region = [1112, 293, 1615];

/** Themes in one held shot: the same corner of the desk recolours in place, and a swatch corner follows. */
const Looks: React.FC<{ s: Extract<Slide, { kind: "looks" }> }> = ({ s }) => {
  const f = useCurrentFrame();
  const { width: W } = useVideoConfig();
  const tall = W < 1200;
  const n = s.looks.length;
  const i = Math.min(n - 1, Math.floor(f / s.each));
  const local = f - i * s.each;
  const fade = 9;
  const cur = s.looks[i];
  const prev = i > 0 ? s.looks[i - 1] : null;
  const o = prev ? easeClose(clamp01(local / fade)) : 1;
  const shot = (id: string) => <Pan src={`shots/desk-${id}.webp`} size={[1920, 1080]} from={s.r} to={s.r} tall={s.tall} frames={1} />;
  const sw = tall ? 64 : 56;
  return (
    <AbsoluteFill>
      {prev && <AbsoluteFill>{shot(prev.id)}</AbsoluteFill>}
      <AbsoluteFill style={{ opacity: o }}>{shot(cur.id)}</AbsoluteFill>
      {/* The swatch corner: flush to the top-right edge, Obsidian with the rainbow under it. */}
      <div style={{ position: "absolute", right: 0, top: 0, background: TONE.ink, color: TONE.paper, fontFamily: FONT, padding: tall ? "40px 48px 44px" : "34px 44px 38px", minWidth: tall ? 560 : 520 }}>
        <div style={{ fontSize: tall ? 30 : 26, fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: "#a1a1aa" }}>{`${i + 1}/${n}`}</div>
        <div style={{ fontSize: tall ? 60 : 52, fontWeight: 700, letterSpacing: -1.5, marginTop: 6, whiteSpace: "nowrap" }}>{cur.label}</div>
        <div style={{ display: "flex", marginTop: 20 }}>
          {cur.swatches.map((c, k) => {
            const pc = prev ? prev.swatches[k] : c;
            return (
              <div key={k} style={{ position: "relative", width: sw, height: sw, background: pc }}>
                <div style={{ position: "absolute", inset: 0, background: c, opacity: o }} />
              </div>
            );
          })}
        </div>
        <Rainbow style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} />
      </div>
      <Caption label={s.label} sub={s.sub} tone={TONE.paper} />
    </AbsoluteFill>
  );
};

/** Runs a caption's reveal from a local start frame (for slides that change inside themselves). */
const CaptionAt: React.FC<{ local: number; children: React.ReactNode }> = ({ local, children }) => {
  const f = useCurrentFrame();
  return <FrameShift by={f - local}>{children}</FrameShift>;
};
const FrameShift: React.FC<{ by: number; children: React.ReactNode }> = ({ by, children }) => (
  <Sequence from={by} layout="none">
    {children}
  </Sequence>
);

export const SlideView: React.FC<{ s: Slide }> = ({ s }) => {
  const { width: W, height: H } = useVideoConfig();
  const tall = W < 1200;
  const base: React.CSSProperties = { fontFamily: FONT, color: TONE.paper };
  switch (s.kind) {
    case "title": {
      // Obsidian with the logo's nebula glowing off to one side and the rainbow along the foot.
      // The slide's colour only tints its kicker.
      return (
        <AbsoluteFill style={{ ...base, background: TONE.ink, justifyContent: "center", padding: tall ? "0 70px" : "0 140px", overflow: "hidden" }}>
          <Nebula size={tall ? 1100 : 1200} x={tall ? W * 0.8 : W * 0.86} y={tall ? H * 0.2 : H * 0.5} />
          <Rainbow height={10} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} />
          {s.kicker && (
            <Reveal at={0} len={6} style={{ position: "relative" }}>
              <div style={{ fontSize: tall ? 34 : 30, fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: s.bg }}>{s.kicker}</div>
            </Reveal>
          )}
          <Reveal at={2} len={8} style={{ marginTop: 14, position: "relative" }}>
            <div style={{ fontSize: tall ? 128 : 168, fontWeight: 700, letterSpacing: tall ? -4 : -6, lineHeight: 0.98 }}>{s.text}</div>
          </Reveal>
          {s.sub && (
            <Reveal at={8} len={8} style={{ marginTop: 28, position: "relative" }}>
              <div style={{ fontSize: 44, fontWeight: 400, lineHeight: 1.25, maxWidth: 1300, color: "#d4d4d8" }}>{s.sub}</div>
            </Reveal>
          )}
        </AbsoluteFill>
      );
    }
    case "shot":
      return (
        <AbsoluteFill style={base}>
          <Pan src={s.src} size={s.size} from={s.from} to={s.to} tall={s.tall} frames={s.frames} />
          <Caption label={s.label} sub={s.sub} tone={s.tone} />
        </AbsoluteFill>
      );
    case "dock":
      return (
        <AbsoluteFill style={base}>
          <Dock s={s} />
        </AbsoluteFill>
      );
    case "looks":
      return (
        <AbsoluteFill style={base}>
          <Looks s={s} />
        </AbsoluteFill>
      );
    case "galaxy":
      return (
        <AbsoluteFill style={base}>
          <Picture>
            <OffthreadVideo src={staticFile("lens/galaxy.mp4")} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </Picture>
          <Caption label={s.label} sub="Lens Studio" tone={s.tone} />
        </AbsoluteFill>
      );
    case "living":
      return (
        <AbsoluteFill style={base}>
          <Picture>
            <div style={{ position: "absolute", height: "100%", width: tall ? (H * TALL_PICTURE * 16) / 9 : "100%", left: tall ? -((H * TALL_PICTURE * 16) / 9 - W) / 2 : 0 }}>
              {s.video ? (
                // The photoreal City Night (photoCity.ts, PR 216), one frame per 3 minutes of a London midsummer dusk.
                <OffthreadVideo src={staticFile(s.video)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <Living painter={s.painter} fromIso={s.fromIso} toIso={s.toIso} frames={s.frames} />
              )}
            </div>
          </Picture>
          <Caption label={s.label} sub="Lens Studio" tone={s.tone} />
        </AbsoluteFill>
      );
    case "magic": {
      // The real Magic flyout fills one side, flush to the frame; the words take the other.
      const shotW = tall ? W : W * 0.4;
      const shotH = tall ? H * 0.5 : H;
      return (
        <AbsoluteFill style={{ ...base, background: "#050507" }}>
          {s.shot && (
            <div style={{ position: "absolute", right: 0, top: 0, width: shotW, height: shotH, overflow: "hidden" }}>
              <Img src={staticFile(s.shot)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
            </div>
          )}
          <div style={{ position: "absolute", left: 0, top: tall ? shotH : 0, width: tall ? W : W - shotW, height: tall ? H - shotH : H, display: "flex", flexDirection: "column", justifyContent: "center", padding: tall ? "0 70px" : "0 120px" }}>
            <div style={{ width: 150, height: 150, borderRadius: "50%", overflow: "hidden", marginBottom: 40 }}>
              <OffthreadVideo src={staticFile("lens/orb-billow.webm")} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <Reveal len={5}>
              <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: "#a1a1aa" }}>Lens Magic</div>
            </Reveal>
            <Reveal at={2} len={7} style={{ marginTop: 12 }}>
              <div style={{ fontSize: tall ? 88 : 104, fontWeight: 700, letterSpacing: -3.5, lineHeight: 1 }}>{s.tagline}</div>
            </Reveal>
            <Reveal at={8} len={7} style={{ marginTop: 26 }}>
              <div style={{ fontSize: tall ? 40 : 44, fontWeight: 400, color: "#d4d4d8", lineHeight: 1.3 }}>{s.subline}</div>
            </Reveal>
          </div>
        </AbsoluteFill>
      );
    }
    case "logo":
      return <LogoSlide line={s.line} />;
    case "end":
      return <EndSlide site={s.site} line={s.line} />;
  }
};

const LogoSlide: React.FC<{ line?: string }> = ({ line }) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const tall = W < 1200;
  const size = tall ? 260 : 300;
  // The logo arrives centred, then slides left as the word is revealed beside it.
  const slide = easeClose(clamp01((f - 10) / 12));
  const word = tall ? 0 : 1;
  const gap = 40;
  const wordW = tall ? 0 : 520;
  const groupW = size + gap + wordW;
  const x0 = (W - size) / 2;
  const x1 = (W - groupW) / 2;
  const x = tall ? x0 : x0 + (x1 - x0) * slide;
  const y = tall ? H / 2 - size / 2 - 120 : H / 2 - size / 2 - 40;
  return (
    <AbsoluteFill style={{ background: TONE.ink, fontFamily: FONT, color: TONE.paper }}>
      <LensLogo size={size} style={{ left: x, top: y }} />
      <div style={{ position: "absolute", left: tall ? 0 : x1 + size + gap, width: tall ? W : undefined, top: tall ? y + size + 30 : y + size / 2 - 115, textAlign: tall ? "center" : "left" }}>
        <Reveal at={word ? 16 : 10} len={8}>
          <div style={{ fontSize: 230, fontWeight: 700, letterSpacing: -8, lineHeight: 1 }}>Lens</div>
        </Reveal>
      </div>
      {line && (
        <div style={{ position: "absolute", left: 0, right: 0, top: tall ? y + size + 300 : y + size + 70, textAlign: "center" }}>
          <Reveal at={26} len={8}>
            <div style={{ fontSize: 48, fontWeight: 400, color: "#d4d4d8" }}>{line}</div>
          </Reveal>
        </div>
      )}
    </AbsoluteFill>
  );
};

const EndSlide: React.FC<{ site: string; line: string }> = ({ site, line }) => {
  const { width: W } = useVideoConfig();
  const tall = W < 1200;
  return (
    <AbsoluteFill style={{ background: TONE.ink, fontFamily: FONT, color: TONE.paper, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ position: "relative", width: 220, height: 220, marginBottom: 36 }}>
        <LensLogo size={220} start={20} style={{ left: 0, top: 0 }} />
      </div>
      <Reveal at={4} len={8}>
        <div style={{ fontSize: tall ? 92 : 120, fontWeight: 700, letterSpacing: -4 }}>{site}</div>
      </Reveal>
      <Reveal at={12} len={8} style={{ marginTop: 18 }}>
        <div style={{ fontSize: 40, fontWeight: 400, color: "#a1a1aa" }}>{line}</div>
      </Reveal>
      <Rainbow height={18} style={{ position: "absolute", bottom: 0, left: 0, right: 0 }} />
    </AbsoluteFill>
  );
};
