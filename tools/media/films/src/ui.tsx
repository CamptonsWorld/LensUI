import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT, easeClose, prog } from "./theme";

/** Scene shell: Obsidian base, fades in over the overlap and out at the end (soft close curve). */
export const Scene: React.FC<{ children: React.ReactNode; bg?: string; fadeIn?: number; fadeOut?: number }> = ({
  children,
  bg = C.bg,
  fadeIn = 8,
  fadeOut = 8,
}) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const a = Math.min(fadeIn ? easeClose(f / fadeIn) : 1, fadeOut ? easeClose((durationInFrames - f) / fadeOut) : 1);
  return <AbsoluteFill style={{ background: bg, opacity: a, fontFamily: FONT, color: C.fg }}>{children}</AbsoluteFill>;
};

/** A line that rises a few pixels into place on the open spring (never from scale 0). */
export const Rise: React.FC<{ at: number; children: React.ReactNode; dist?: number; len?: number; style?: React.CSSProperties }> = ({
  at,
  children,
  dist = 18,
  len = 14,
  style,
}) => {
  const f = useCurrentFrame();
  const p = prog(f, at, len);
  const o = Math.min(1, Math.max(0, (f - at) / (len * 0.45)));
  return <div style={{ transform: `translateY(${(1 - p) * dist}px)`, opacity: o, ...style }}>{children}</div>;
};

export const Kicker: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 26, letterSpacing: 3, textTransform: "uppercase", color: C.muted, fontWeight: 700 }}>{children}</div>
);

export const Title: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 92 }) => (
  <div style={{ fontSize: size, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1.04 }}>{children}</div>
);

export const Line: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 34, color: C.muted, fontWeight: 600, lineHeight: 1.35, maxWidth: 720 }}>{children}</div>
);

/** A raised matte key (DESIGN.md §4.2): solid fill, 1px hairline, a lighter top edge. No glow. */
export const Key: React.FC<{ children: React.ReactNode; on?: boolean; style?: React.CSSProperties }> = ({ children, on, style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      padding: "14px 26px",
      borderRadius: 16,
      background: on ? C.fg : C.raised,
      color: on ? C.bg : C.fg,
      border: `1px solid ${on ? C.fg : C.hairlineStrong}`,
      borderBottomWidth: 3,
      borderBottomColor: on ? "#d4d4d8" : "#0b0b0d",
      fontSize: 30,
      fontWeight: 700,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);

/** A hairline frame around a real Lens surface (still or clip). */
export const Frame: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; radius?: number }> = ({ children, style, radius = 22 }) => (
  <div
    style={{
      position: "absolute",
      borderRadius: radius,
      overflow: "hidden",
      border: `1px solid ${C.hairlineStrong}`,
      background: C.base,
      ...style,
    }}
  >
    {children}
  </div>
);

export const Still: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => (
  <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...style }} />
);

export const Orb: React.FC<{ size: number; style?: React.CSSProperties }> = ({ size, style }) => (
  <Img src={staticFile("lens/orb.png")} style={{ width: size, height: size, position: "absolute", ...style }} />
);
