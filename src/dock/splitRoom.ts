// Split style: the system pill sits apart at the right of the Dock's edge (DockSurface.css,
// .dock-split-pill), and the main pill is centred. A wide main pill (Lens Music playing, big
// icons, a small screen) ran under the system pill: the player's Play and Next keys sat beneath
// the tray and clock (caught by tools/robust/fidelity.mjs, dock-split-icons54-music, 2026-12-12).
// The main pill now steps left just enough to clear it, never past the screen's left margin.

export type Span = { left: number; right: number };

/**
 * How far (px) the main pill moves left to clear the system pill, and whether it still collides
 * after the largest move the left margin allows (`tight`: the player then gives up width).
 */
export function splitShift(main: Span, sys: Span, gap = 12, margin = 10): { shift: number; tight: boolean } {
  const need = Math.max(0, Math.ceil(main.right + gap - sys.left));
  if (need === 0) return { shift: 0, tight: false };
  const room = Math.max(0, Math.floor(main.left - margin));
  return { shift: Math.min(need, room), tight: need > room };
}
