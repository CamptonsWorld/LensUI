// The traffic lights of a frameless Lens Browser (windowFrame.ts). Close, minimise and zoom act
// on the frame window; double-clicking the top row maximises (Tauri's drag region), and Windows'
// own moves (Aero Snap, Win+arrows, Win+Z) keep working because the window keeps its resize frame.
import React from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { TrafficLights } from "../components/TrafficLights";
import { quiet } from "./oops";
import { buttonOrder } from "./windowFrame";

const win = () => {
  try {
    return getCurrentWindow();
  } catch {
    return null; // the parity harness has no Tauri
  }
};

export function WindowButtons({ styleVariant, order }: { styleVariant?: string; order?: string }) {
  return (
    <div className="lb-winbtns" role="group" aria-label="Window buttons">
      <TrafficLights
        styleVariant={styleVariant || "traffic-classic"}
        order={buttonOrder(order)}
        onClose={() => void win()?.close().catch(quiet)}
        onMinimize={() => void win()?.minimize().catch(quiet)}
        onMaximize={() => void win()?.toggleMaximize().catch(quiet)}
      />
    </div>
  );
}
