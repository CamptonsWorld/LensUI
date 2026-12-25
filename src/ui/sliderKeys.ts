/** A slider's range, and the smallest change it makes. */
export interface SliderRange {
  min: number;
  max: number;
  step: number;
}

/**
 * Where a key takes a slider: an arrow one step, Page Up and Page Down a tenth of the way, Home and
 * End to the ends. The slider keeps it in its range. Null for a key that isn't one of these.
 */
export function sliderKey(key: string, value: number, { min, max, step }: SliderRange): number | null {
  const leap = Math.max(step, Math.round((max - min) / 10 / step) * step);
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return value + step;
    case "ArrowLeft":
    case "ArrowDown":
      return value - step;
    case "PageUp":
      return value + leap;
    case "PageDown":
      return value - leap;
    case "Home":
      return min;
    case "End":
      return max;
    default:
      return null;
  }
}
