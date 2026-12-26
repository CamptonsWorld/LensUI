// The notification windows (docs/plans/notifications.md): leaks and edges found so far stay fixed.
// tools/parity/notices/check.mjs checks the same windows in a browser.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { areaOf } from "../surfaces/noticeWindow";
import { NOTICE_MS, noticeOf, noticeTitle, withNew } from "../surfaces/NotificationOverlaySurface";

const root = join(import.meta.dir, "..", "..");
const src = readFileSync(join(root, "src", "surfaces", "NotificationOverlaySurface.tsx"), "utf8");
const show = src.slice(src.indexOf("const show = "), src.indexOf("const dismiss = "));

describe("notification toasts", () => {
  test("a toast that goes takes its clock with it", () => {
    expect(show).toContain("window.clearTimeout(c.timer)");
    expect(show).toContain("clocks.current.delete(id)");
  });

  test("the last toast going lets go of the hover", () => {
    // No mouseleave fires for a node that is removed: without this the next toast never leaves.
    expect(show).toContain("held.current = false");
  });

  test("the window is only hidden while no toast is showing", () => {
    // A toast that arrives during the last one's exit must not be hidden with it.
    const hide = show.slice(show.indexOf("window.setTimeout("));
    expect(hide).toContain('if (!keepWindowFor(shownRef.current.length)) void hideSurface("notifications")');
    expect(show).toContain("shownRef.current = next");
  });
});

describe("a minute's notice", () => {
  const stop = { id: "told.stop:7", label: "Stop" };
  test("it is known by its Stop key, and stays until it is done or stopped", () => {
    expect(noticeOf({ actions: [stop] })).toBe(7);
    expect(noticeOf({ actions: [{ id: "told.undo:u1", label: "Undo" }] })).toBeNull();
    expect(noticeOf({})).toBeNull();
    expect(src).toContain("noticeOf(n) !== null ? NOTICE_MS");
    // Stopped by voice or in Lens Timer: it isn't on the list any more.
    expect(src).toContain('listen<Waiting[]>("lens://tellme"');
  });
  test("nothing puts it away but Stop", () => {
    const plain = (id: string) => ({ id });
    const notice = { id: "n", actions: [stop] };
    const ids = (all: { id: string }[]) => all.map((x) => x.id).join(" ");
    // Newer ones push the oldest plain one out, and never the notice: it is lowest, and they come in above it.
    expect(ids(withNew([notice, plain("a"), plain("b"), plain("c")], plain("d")))).toBe("b c d n");
    expect(ids(withNew([plain("a"), notice, plain("b"), plain("c")], plain("d")))).toBe("b c d n");
    expect(ids(withNew([plain("a"), plain("b"), plain("c"), plain("d")], plain("e")))).toBe("b c d e");
    expect(ids(withNew([plain("a"), notice], plain("b")))).toBe("a b n");
    // The same one again takes its own place.
    expect(ids(withNew([plain("a"), notice, plain("b"), plain("c")], notice))).toBe("a b c n");
    // No X on it, and a press beside Stop leaves it up.
    expect(src).toMatch(/noticeOf\(n\) === null && \(\s*<button\s+type="button"\s+className="nt-close"/);
    expect(src).toContain("if (noticeOf(n) === null) dismiss(n.id);");
  });
  test("its title says how long is left", () => {
    const at = (left: number) => noticeTitle("Shutting down in a minute", left);
    expect(at(NOTICE_MS)).toBe("Shutting down in a minute");
    expect(at(44_100)).toBe("Shutting down in 45 seconds");
    expect(at(900)).toBe("Shutting down in 1 second");
    expect(at(-500)).toBe("Shutting down now");
    expect(noticeTitle("Closing In a minute in a minute", 9_000)).toBe("Closing In a minute in 9 seconds");
  });
  test("a press on the words does what Show it does, and nothing else a button would do", () => {
    expect(src).toContain('n.actions?.[0].label === "Show it"');
  });
});

describe("the windows behind them", () => {
  const conf = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
  const win = (label: string) => conf.app.windows.find((w: { label: string }) => w.label === label);

  test("Windows draws no frame or shadow round them, and they never take the focus", () => {
    for (const label of ["notifications", "approval"]) expect(win(label)).toMatchObject({ transparent: true, decorations: false, shadow: false, focus: false });
  });

  test("the page reports the box around its cards, and nothing when it is empty", () => {
    expect(areaOf([])).toBeNull();
    expect(areaOf([{ left: 5, top: 5, right: 5, bottom: 5 }])).toBeNull();
    expect(areaOf([{ left: 24, top: 100.4, right: 380, bottom: 200 }, { left: 24, top: 210, right: 380, bottom: 300.2 }])).toEqual([24, 100, 356, 201]);
  });
});
