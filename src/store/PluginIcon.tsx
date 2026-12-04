// A plugin's icon on the Lens app tile (DESIGN.md §3.7). Decorative: the row or page names it.
import { useMemo } from "react";
import { pluginIconSvg } from "./glyphs";

export function PluginIcon({ icon, size = 34 }: { icon: string; size?: 18 | 28 | 34 | 72 }) {
  const svg = useMemo(() => pluginIconSvg(icon), [icon]);
  return <span className="la-plugin-icon" data-size={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
