import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import type { LensConfig } from "../types/lens";
import { applyPackWith, packById } from "../themes/packs";

interface Props {
  config: LensConfig | null;
  updateConfig: (next: LensConfig) => Promise<void> | void;
}

/**
 * Invisible helper mounted once (in the Dock, which is always running). Applies theme packs that an
 * AI app or Lens Studio asked for (`apply_theme_pack`, `lens_set`), because theme packs live in the
 * frontend. `with` is what was asked for in the same step. Unknown pack ids are ignored.
 */
export function McpBridge({ config, updateConfig }: Props) {
  const cfgRef = useRef(config);
  cfgRef.current = config;
  const updRef = useRef(updateConfig);
  updRef.current = updateConfig;

  useEffect(() => {
    const un = listen<{ id: string; with?: Record<string, unknown> }>("lens://mcp-apply-pack", (e) => {
      const cfg = cfgRef.current;
      const { id, with: asked } = e.payload;
      if (!cfg || !packById(id)) return;
      updRef.current(applyPackWith(cfg, id, asked ?? {}));
    });
    return () => {
      un.then((f) => f());
    };
  }, []);

  return null;
}
