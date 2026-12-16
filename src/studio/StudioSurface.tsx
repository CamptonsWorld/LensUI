// Lens Studio window (`?surface=studio`): the everything editor opens first; Backdrop Lab and the
// Wallpaper Switcher's picker share the window as its tools.
// Window config: tauri.conf.json "studio" (built on first open). Docs: docs/plans/lens-studio.md,
// docs/BACKDROP_LAB.md, docs/WALLPAPER_SWITCHER.md.
import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { Images, LayoutGrid, Minus, Square, X } from "lucide-react";
import { BackdropLab } from "./backdrop/ui/BackdropLab";
import { WallpaperPicker } from "../wallpapers/WallpaperPicker";
import { StudioEditor } from "./editor/StudioEditor";
import { STUDIO_VIEW_EVENT, takePendingStudioView, type StudioView } from "../wallpapers/open";
import { oops } from "../ui/oops";
import { closeStudio } from "./closing";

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
      <button type="button" className="bd-icon-btn close" aria-label="Close Lens Studio" onClick={() => closeStudio().catch(oops("close Lens Studio"))}>
        <X size={14} aria-hidden />
      </button>
    </div>
  );
};

/** `?view=wallpapers|backdrop` (or a note left by /wallpaper, Settings or voice) opens on that tool;
 *  otherwise the window opens on the editor. */
function firstView(): StudioView {
  const fromUrl = typeof location !== "undefined" ? new URLSearchParams(location.search).get("view") : null;
  if (fromUrl === "wallpapers" || fromUrl === "backdrop" || fromUrl === "editor") return fromUrl;
  return takePendingStudioView() ?? "editor";
}

const BackToStudio: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" className="bd-chip" onClick={onClick}>
    <LayoutGrid size={13} aria-hidden /> Lens Studio
  </button>
);

export function StudioSurface() {
  const [view, setView] = useState<StudioView>(firstView);
  useEffect(() => {
    const un = listen<StudioView>(STUDIO_VIEW_EVENT, (e) => {
      takePendingStudioView();
      if (e.payload === "wallpapers" || e.payload === "backdrop" || e.payload === "editor") setView(e.payload);
    });
    return () => {
      un.then((f) => f());
    };
  }, []);
  return (
    <div className="lens-glass bd-studio" data-studio-view={view}>
      {view === "editor" ? (
        <StudioEditor windowControls={<WindowButtons />} onOpenTool={setView} />
      ) : view === "wallpapers" ? (
        <WallpaperPicker
          windowControls={
            <>
              <BackToStudio onClick={() => setView("editor")} />
              <WindowButtons />
            </>
          }
          onOpenLab={() => setView("backdrop")}
        />
      ) : (
        <BackdropLab
          windowControls={
            <>
              <BackToStudio onClick={() => setView("editor")} />
              <button type="button" className="bd-chip" onClick={() => setView("wallpapers")}>
                <Images size={13} aria-hidden /> Wallpapers
              </button>
              <WindowButtons />
            </>
          }
        />
      )}
    </div>
  );
}
