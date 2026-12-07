// Where a Lens app is drawn: its own window (the default), or inside Lens Browser as a Lens tab
// (Campton, 2026-12-07: "lens apps from tab should open IN lens browser, cause the browser is a main
// feature of lens"). Inside the browser the app leaves the window alone: no title, no show, hide,
// minimise or close; the tab row's × closes it.
import { createContext, useContext } from "react";

export interface CoreAppHost {
  /** Drawn inside Lens Browser, not in a window of its own. */
  embedded: boolean;
}

export const CoreAppHostContext = createContext<CoreAppHost>({ embedded: false });

export const useCoreAppHost = () => useContext(CoreAppHostContext);
