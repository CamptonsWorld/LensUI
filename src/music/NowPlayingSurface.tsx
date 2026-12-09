import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { NowPlayingView } from "./NowPlaying";
import { ResizeEdges } from "./ResizeEdges";
import { useLensState } from "../hooks/useLensState";
import { oops, quiet } from "../ui/oops";
import "../ui/ui.css";
import "./musicAlign.css";

/** The `nowplaying` window (docs/MUSIC.md §2). */
export const NowPlayingSurface: React.FC = () => {
  // Theme tokens (data-scheme, pack colours) and live updates, like every other surface.
  const { config } = useLensState();
  const win = getCurrentWindow();
  // Rounded like every Lens window, square when it fills the screen (maximised or full screen).
  const [square, setSquare] = useState(false);
  useEffect(() => {
    const check = () => void Promise.all([win.isMaximized(), win.isFullscreen()]).then(([m, f]) => setSquare(m || f)).catch(quiet); // stays rounded; the next resize asks again
    check();
    const un = win.onResized(check);
    return () => void un.then((f) => f()).catch(quiet); // the window is closing anyway
  }, []);

  // The visual rig opens Immersive straight away (?immersive=1); the app does it by event.
  const immersive = new URLSearchParams(location.search).get("immersive") === "1" ? { from: "command" as const } : undefined;
  return (
    <div className="lm-window" data-square={square ? "" : undefined}>
    <NowPlayingView
      immersive={immersive}
      onClose={() => void win.hide()}
      onMinimize={() => void win.minimize().catch(oops("minimise the window"))}
      onMaximize={() => void win.toggleMaximize().catch(oops("resize the window"))}
      windowControls={config?.windowControls}
      onMode={(m) => void win.setFullscreen(m === "fullscreen").catch(oops("change full screen"))}
    />
    <ResizeEdges off={square} />
    </div>
  );
};

export default NowPlayingSurface;
