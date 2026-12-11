// A Lens app drawn inside Lens Browser as a tab (2026-12-09, Campton: the Lens apps grid opens
// tabs), not in a window of its own. Inside a tab the app leaves the window alone: no title bar
// drag, no minimise or close keys, no show or hide, and Ctrl+W closes the tab instead.
import { createContext, useContext } from "react";

export interface CoreAppEmbed {
  /** Closes the app's tab. */
  close(): void;
}

export const CoreAppEmbedContext = createContext<CoreAppEmbed | null>(null);

/** The tab this app is drawn in, or null in its own window. */
export const useCoreAppEmbed = () => useContext(CoreAppEmbedContext);
