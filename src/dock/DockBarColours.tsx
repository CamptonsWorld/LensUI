// Settings › Dock & Bar: the Dock's and the Top Bar's own colours (src/dock/barColour.ts), the
// same controls as Build your Dock, plus the Top Bar's own material. "From the material" / "Same as
// the Dock" is the way back.
import React from "react";
import type { LensConfig } from "../types/lens";
import { BarColourPicker } from "../setup/BarColourPicker";

export const DockBarColours: React.FC<{ config: LensConfig; updateConfig: (next: LensConfig) => void }> = ({ config, updateConfig }) => (
  <div className="dbc">
    <BarColourPicker
      label="Dock colour"
      followLabel="From the material"
      color={config.dock.plateColor ?? ""}
      opacity={config.dock.plateOpacity ?? 100}
      onChange={({ color, opacity }) => updateConfig({ ...config, dock: { ...config.dock, ...(color !== undefined && { plateColor: color }), ...(opacity !== undefined && { plateOpacity: opacity }) } })}
    />
    <BarColourPicker
      label="Top Bar colour"
      followLabel="Same as the Dock"
      color={config.topBar.barColor ?? ""}
      opacity={config.topBar.barOpacity ?? 100}
      onChange={({ color, opacity }) => updateConfig({ ...config, topBar: { ...config.topBar, ...(color !== undefined && { barColor: color }), ...(opacity !== undefined && { barOpacity: opacity }) } })}
      material={{ value: config.topBar.finish ?? "", onChange: (finish) => updateConfig({ ...config, topBar: { ...config.topBar, finish } }) }}
    />
  </div>
);
