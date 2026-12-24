// Lens Buddy: the light along its outline, the same whether the graphics card draws it (shaders.ts) or
// the processor (paper.ts). It goes by how far a place is from the outline and not by how the surface
// faces: a chest turns away slowly and a finger at once, so light that goes by the facing alone is wide
// on the one and gone on the other, and wider the bigger the Buddy is. Drawn in silver as well, that
// read as a white outline.

/** How far in from the outline it reaches, in block units, and never further than so many canvas pixels. It is down to half within a fifth of that. */
export const RIM = { wide: 0.02, most: 4 } as const;
/** How much of it is the body's own colour, made a little lighter, and how strong it is next to what the look asks for (looks.ts rimStrength). */
export const RIM_OWN = 0.55;
export const RIM_LIGHTER = 0.22;
export const RIM_KEPT = 0.75;

/** The shadow an arm throws on what it is in front of: how far out from the arm it reaches, in block units (it is down to a third there), and how dark it is. */
export const THROWN = { far: 0.03, dark: 0.34 } as const;

/** How bright the edge is there, 0 to 1, for a place `inside` block units in from the outline of a figure with a block unit `unit` pixels wide. */
export const rimAt = (inside: number, unit: number): number => {
  const out = 1 - Math.min(1, Math.max(0, inside * Math.max(1 / RIM.wide, unit / RIM.most)));
  return out * out * out;
};
