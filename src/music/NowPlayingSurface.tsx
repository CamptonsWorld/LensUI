import React from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { NowPlayingView } from "./NowPlaying";
import { useLensState } from "../hooks/useLensState";
import { oops } from "../ui/oops";

/** The `nowplaying` window (docs/MUSIC.md §2). */
export const NowPlayingSurface: React.FC = () => {
  // Theme tokens (data-scheme, pack colours) and live updates, like every other surface.
  const { config } = useLensState();
  const win = getCurrentWindow();

  // The visual rig opens Immersive straight away (?immersive=1); the app does it by event.
  const immersive = new URLSearchParams(location.search).get("immersive") === "1" ? { from: "command" as const } : undefined;
  return (
    <NowPlayingView
      immersive={immersive}
      onClose={() => void win.hide()}
      onMinimize={() => void win.minimize().catch(oops("minimise the window"))}
      onMaximize={() => void win.toggleMaximize().catch(oops("resize the window"))}
      windowControls={config?.windowControls}
      onMode={(m) => void win.setFullscreen(m === "fullscreen").catch(oops("change full screen"))}
    />
  );
};

export default NowPlayingSurface;
