import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT, KEY, WELL, easeClose, prog } from "./theme";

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
  <div style={{ fontSize: 24, letterSpacing: 3, textTransform: "uppercase", color: C.muted, fontWeight: 700 }}>{children}</div>
);

export const Title: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 92 }) => (
  <div style={{ fontSize: size, fontWeight: 700, letterSpacing: -1.2, lineHeight: 1.06 }}>{children}</div>
);

export const Line: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 32, color: C.muted, fontWeight: 400, lineHeight: 1.4, maxWidth: 720 }}>{children}</div>
);

/** A Lens pane key (DESIGN.md §4.2, .lens-key): solid face one step up, hairline, faint top
 *  highlight, 1px lip. "on" is pressed in (sunk), the way an on toggle stays down. */
export const Key: React.FC<{ children: React.ReactNode; on?: boolean; style?: React.CSSProperties }> = ({ children, on, style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      padding: "14px 26px",
      borderRadius: 12,
      background: on ? KEY.faceOn : KEY.face,
      boxShadow: on ? KEY.sunk : KEY.shadow,
      color: on === false ? C.muted : C.fg,
      fontSize: 28,
      fontWeight: 700,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);

/** A well sunk into the surface, holding a real Lens surface (still or clip). Nothing floats. */
export const Frame: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; radius?: number }> = ({ children, style, radius = 22 }) => (
  <div style={{ position: "absolute", borderRadius: radius, padding: 10, background: WELL.bg, boxShadow: WELL.shadow, boxSizing: "border-box", ...style }}>
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: radius - 8, overflow: "hidden" }}>{children}</div>
  </div>
);

/** A recessed pill, like a Lens address bar or search field (.lens-pill-input). */
export const Pill: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ display: "inline-flex", alignItems: "center", padding: "16px 36px", borderRadius: 999, background: "rgba(0,0,0,0.42)", boxShadow: "inset 0 1px 2px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.10)", ...style }}>{children}</div>
);

export const Still: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => (
  <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...style }} />
);
