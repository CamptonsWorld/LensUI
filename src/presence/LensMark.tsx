import React from "react";
import { HERO_URL } from "../browser/heroLogo";

/**
 * The Lens mark at website-hero quality, at any size (DESIGN.md P11): the master art
 * (docs/brand/lens-logo.svg: silver bezel, rainbow nebula, stars) as vector, so it stays crisp at
 * every scale. Use it wherever Lens shows its own logo as a mark (a brand row, a window's corner).
 */
export function LensMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return <img className={`lens-mark${className ? ` ${className}` : ""}`} src={HERO_URL} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
}
