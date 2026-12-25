// A commercial is a list of slides. Each slide fills the frame and shows one thing; cuts between
// slides are hard (no dissolves), text arrives with a short masked reveal. See docs/plans/commercials.md.

/** A region of a source image, in its own pixels: left, top, width (height follows the frame's shape). */
export type Region = [number, number, number];

/** In a 9:16 cut the picture fills the top 65% and the caption block the bottom 35%. */
export const TALL_PICTURE = 0.65;

export type Slide =
  | { kind: "logo"; frames: number; line?: string }
  | { kind: "title"; frames: number; bg: string; fg?: string; kicker?: string; text: string; sub?: string }
  | { kind: "shot"; frames: number; src: string; size: [number, number]; from?: Region; to?: Region; tall?: Region; label: string; sub?: string; tone: string }
  | { kind: "dock"; frames: number; each: number; styles: { id: string; label: string; r: Region; tall: Region }[]; tone: string; finishes?: string }
  | { kind: "looks"; frames: number; each: number; looks: { id: string; label: string; swatches: string[] }[]; r: Region; tall: Region; label: string; sub: string }
  | { kind: "galaxy"; frames: number; label: string; tone: string }
  | { kind: "living"; frames: number; label: string; tone: string; painter: string; fromIso: string; toIso: string; video?: string }
  | { kind: "magic"; frames: number; tagline: string; subline: string; shot?: string }
  | { kind: "end"; frames: number; site: string; line: string };

export interface Cut {
  id: string;
  title: string;
  /** What this cut is for, in one line (README and the review sheet). */
  about: string;
  width: number;
  height: number;
  slides: Slide[];
}
