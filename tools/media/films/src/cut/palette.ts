// Lens's own accent swatches (Settings › Appearance). Screens stay Obsidian (ink); a swatch only
// tints a kicker or count, and the six together make the rainbow stripe.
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

export const RAINBOW = [TONE.blue, TONE.violet, TONE.pink, TONE.orange, TONE.yellow, TONE.green];

/** Text colour that reads on a block. */
export function inkOn(bg: string): string {
  const light = ["#fafafa", "#facc15", "#22c55e", "#14b8a6", "#f97316"];
  return light.includes(bg.toLowerCase()) ? "#09090b" : "#fafafa";
}
