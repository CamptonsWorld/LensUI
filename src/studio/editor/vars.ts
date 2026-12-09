// Runtime colours and sizes reach Studio's CSS as custom properties only (the inline-style ratchet,
// tools/polish): a class in editor.css paints with them.
import type React from "react";

export function vars(values: Record<string, string | number | undefined>): React.CSSProperties {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) if (v !== undefined) out[k] = String(v);
  return out as React.CSSProperties;
}
