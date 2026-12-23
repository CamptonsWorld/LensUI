// The Dock, Top Bar and desktop tab run in an engine of their own (docs/plans/engine-split.md):
// their pages carry a header that Lens Core adds in an installed Lens. Lens Live loads its pages
// from this dev server instead, where Lens Core can't add it, so the server does. The value and
// the pages match src-tauri/src/app/page_share.rs (src/__tests__/desktopEngineDev.test.ts).
import type { Plugin } from "vite";

export const ISOLATION_HEADER = "document-isolation-policy";
export const ISOLATION_VALUE = "isolate-and-credentialless";

/** Whether a request is for the page of a Dock, a Top Bar or the desktop tab. */
export function isDesktopPage(url: string): boolean {
  const surface = new URL(url, "http://localhost").searchParams.get("surface") ?? "";
  return /^(dock|topbar)(-|$)/.test(surface) || surface === "desktopfolder";
}

export function desktopEngine(): Plugin {
  return {
    name: "lens-desktop-engine",
    apply: "serve",
    configureServer(server) {
      if (process.env.LENS_ONE_ENGINE === "1") return;
      server.middlewares.use((req, res, next) => {
        if (isDesktopPage(req.url ?? "/")) res.setHeader(ISOLATION_HEADER, ISOLATION_VALUE);
        next();
      });
    },
  };
}
