// Lens Live's dev server keeps the Dock's engine apart, as an installed Lens does.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ISOLATION_HEADER, ISOLATION_VALUE, isDesktopPage } from "../../tools/dev/desktop-engine";

const ROOT = join(import.meta.dir, "..", "..");

describe("the desktop engine in Lens Live", () => {
  test("only the Dock, Top Bar and desktop tab are set apart", () => {
    for (const s of ["dock", "dock-2", "topbar", "topbar-1", "desktopfolder"]) expect(isDesktopPage(`/index.html?surface=${s}`)).toBe(true);
    for (const s of ["wallpaper", "settings", "docker", ""]) expect(isDesktopPage(`/index.html?surface=${s}`)).toBe(false);
    expect(isDesktopPage("/src/main.tsx?t=1")).toBe(false);
  });
  test("it sends what Lens Core sends, and the dev server uses it", () => {
    const rs = readFileSync(join(ROOT, "src-tauri/src/app/page_share.rs"), "utf8");
    expect(rs).toContain(`ISOLATION_HEADER: &str = "${ISOLATION_HEADER}"`);
    expect(rs).toContain(`ISOLATION_VALUE: &str = "${ISOLATION_VALUE}"`);
    expect(readFileSync(join(ROOT, "vite.config.ts"), "utf8")).toContain("desktopEngine()");
  });
});
