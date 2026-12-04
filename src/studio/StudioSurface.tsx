// Lens Studio window (`?surface=studio`): Backdrop Lab, 3D scenes (Zen scenes) and the Wallpaper
// Switcher's picker share it.
// Window config: tauri.conf.json "studio" (built on first open). Docs: docs/BACKDROP_LAB.md,
// docs/WALLPAPER_SWITCHER.md.
import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { Images, Minus, Square, X } from "lucide-react";
import { BackdropLab } from "./backdrop/ui/BackdropLab";
import { ZenLab } from "./zen/ui/ZenLab";
import { Segmented } from "./backdrop/ui/controls";
import { WallpaperPicker } from "../wallpapers/WallpaperPicker";
import { STUDIO_VIEW_EVENT, isStudioView, takePendingStudioView, type StudioView } from "../wallpapers/open";
import { oops } from "../ui/oops";

const WindowButtons: React.FC = () => {
  const w = () => getCurrentWindow();
  return (
    <div className="bd-winbtns">
      <button type="button" className="bd-icon-btn" aria-label="Minimise" onClick={() => w().minimize().catch(oops("minimise the window"))}>
        <Minus size={13} aria-hidden />
      </button>
      <button type="button" className="bd-icon-btn" aria-label="Maximise" onClick={() => w().toggleMaximize().catch(oops("maximise the window"))}>
        <Square size={11} aria-hidden />
      </button>
      <button type="button" className="bd-icon-btn close" aria-label="Close Lens Studio" onClick={() => w().hide().catch(oops("close Lens Studio"))}>
        <X size={14} aria-hidden />
      </button>
    </div>
  );
};

/** `?view=wallpapers` (or a note left by /wallpaper, Settings or voice) opens on the picker. */
function firstView(): StudioView {
  const fromUrl = typeof location !== "undefined" ? new URLSearchParams(location.search).get("view") : null;
  if (fromUrl === "wallpapers" || fromUrl === "zen") return fromUrl;
  return takePendingStudioView() ?? "backdrop";
}

export function StudioSurface() {
  const [view, setView] = useState<StudioView>(firstView);
  useEffect(() => {
    const un = listen<StudioView>(STUDIO_VIEW_EVENT, (e) => {
      takePendingStudioView();
      if (isStudioView(e.payload)) setView(e.payload);
    });
    return () => {
      un.then((f) => f());
    };
  }, []);
  // Two kinds of moving wallpaper, one place to make them (docs/plans/zen-creator.md).
  const labControls = (
    <>
      <Segmented
        label="Kind of backdrop"
        small
        value={view === "zen" ? "zen" : "backdrop"}
        options={[
          { id: "backdrop", label: "Gradients" },
          { id: "zen", label: "3D scenes" },
        ]}
        onChange={(v) => setView(v)}
      />
      <button type="button" className="bd-chip" onClick={() => setView("wallpapers")}>
        <Images size={13} aria-hidden /> Wallpapers
      </button>
      <WindowButtons />
    </>
  );
  return (
    <div className="lens-glass bd-studio" data-studio-view={view}>
      {view === "wallpapers" ? (
        <WallpaperPicker windowControls={<WindowButtons />} onOpenLab={() => setView("backdrop")} />
      ) : view === "zen" ? (
        <ZenLab windowControls={labControls} />
      ) : (
        <BackdropLab windowControls={labControls} />
      )}
    </div>
  );
}
