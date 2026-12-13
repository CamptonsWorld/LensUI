// Closing Lens Studio closes its window, so Backdrop Lab stops drawing (0.7.3 clean-PC check:
// hidden, it kept 70-80% of a no-GPU PC busy until Lens restarted).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (...p: string[]) => readFileSync(join(import.meta.dir, "..", ...p), "utf8").replace(/\r\n/g, "\n");

describe("closing Lens Studio", () => {
  test("the close button and the picker's Esc close the window instead of hiding it", () => {
    const surface = read("studio", "StudioSurface.tsx");
    expect(surface).toContain('aria-label="Close Lens Studio" onClick={() => closeStudio().catch(oops("close Lens Studio"))}');
    expect(surface).not.toContain("w().hide()");
    const picker = read("wallpapers", "WallpaperPicker.tsx");
    expect(picker).toContain('else if (getCurrentWindow().label === "studio") closeStudio().catch(oops("close Lens Studio"));');
  });

  test("hooks run before the window closes, and a running try puts the old wallpaper back", () => {
    const closing = read("studio", "closing.ts");
    expect(closing.indexOf("await w.hide()")).toBeLessThan(closing.indexOf("Promise.allSettled"));
    expect(closing.indexOf("Promise.allSettled")).toBeLessThan(closing.indexOf("await w.close()"));
    expect(read("studio", "backdrop", "ui", "BackdropLab.tsx")).toContain("useEffect(() => onStudioClose(() => trial.current?.cancel()), []);");
  });

  test("the next open is built like one after the reaper closed it", () => {
    const lib = readFileSync(join(import.meta.dir, "..", "..", "src-tauri", "src", "lib.rs"), "utf8");
    expect(lib).toContain("crate::app::setup::page_closed(w.label());");
  });
});
