// The colour blocks: Lens's own accent swatches (Settings › Appearance), used as solid fills.
// Colour stays flat: no gradients, glows or shadows.
export const TONE = {
  ink: "#09090b",
  paper: "#fafafa",
  blue: "#3b82f6",
  violet: "#8b5cf6",
  pink: "#ec4899",
  orange: "#f97316",
  yellow: "#facc15",
  green: "#22c55e",
  teal: "#14b8a6",
} as const;

/** Text colour that reads on a block. */
export function inkOn(bg: string): string {
  const light = ["#fafafa", "#facc15", "#22c55e", "#14b8a6", "#f97316"];
  return light.includes(bg.toLowerCase()) ? "#09090b" : "#fafafa";
}
