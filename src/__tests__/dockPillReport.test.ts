// Docks on other displays hide by the pill their page reports (src-tauri/src/app/extra_docks.rs).
// A report lost on the way (a reload, a refused call, a window Windows rescaled on its way to a
// display with other scaling) left them showing over maximised windows, so a shown Dock says
// where its pill is again every few seconds, but only once the pill has come to rest.
import { describe, expect, test } from "bun:test";
import { PILL_REPORT_EVERY_MS, pillAtRest } from "../dock/hooks/usePillReport";

describe("Dock pill report", () => {
  test("is said again often enough to repair a lost report within a few seconds", () => {
    expect(PILL_REPORT_EVERY_MS).toBeGreaterThanOrEqual(1000);
    expect(PILL_REPORT_EVERY_MS).toBeLessThanOrEqual(3000);
  });

  test("is only said while the pill is at rest and the page is shown", () => {
    expect(pillAtRest({ getAnimations: () => [] }, false)).toBe(true);
    expect(pillAtRest({}, false)).toBe(true);
    expect(pillAtRest({ getAnimations: () => [{}] }, false)).toBe(false);
    expect(pillAtRest({ getAnimations: () => [] }, true)).toBe(false);
  });
});
