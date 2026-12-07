import { describe, expect, test } from "bun:test";
import { menuHeight, menuItems, menuSpot, NEW_FOLDER } from "../browser/TabMenu";

const tab = (o: object = {}) => ({ id: "t1", url: "https://a.example/", title: "A", pinned: false, muted: false, life: "live", ...o }) as never;
const ids = (t: object) => menuItems(t as never).filter(Boolean).map((i) => i!.id);

describe("tab and folder menus", () => {
  test("a background tab offers sleep and close others; the open one doesn't sleep", () => {
    expect(ids({ kind: "tab", tab: tab(), active: false, others: 3 })).toEqual(["rename", "reload", "new-below", "duplicate", "pin", "mute", "volume", "sleep", "reload-every", "to-folder", "bookmark", "copy", "reopen", "close-others", "close"]);
    expect(ids({ kind: "tab", tab: tab({ pinned: true, muted: true }), active: true, others: 0 })).toEqual(["rename", "reload", "new-below", "duplicate", "unpin", "unmute", "volume", "reload-every", "to-folder", "bookmark", "copy", "reopen", "close"]);
  });
  test("the fuller menu: spaces, partners, read aloud, save all and close below only when they apply", () => {
    const full = ids({
      kind: "tab", tab: tab(), active: true, others: 4, below: 2, canRead: true, spaceTabs: 5, saveName: "Saved tabs",
      spaces: [{ id: "s2", name: "Home" }], folders: [{ id: "f1", name: "Errands" }], partners: [{ id: "t2", name: "B" }],
    });
    expect(full).toEqual(["rename", "reload", "new-below", "duplicate", "pin", "mute", "volume", "reload-every", "read-aloud", "to-space", "to-folder", "split-with", "bookmark", "copy", "save-space", "reopen", "close-below", "close-others", "close"]);
  });
  test("▸ rows carry their choices: Reload every ticks the one that's on, Add to folder ends with New folder", () => {
    const items = menuItems({ kind: "tab", tab: tab({ folderId: "f1" }), active: false, others: 0, reloadEvery: 15, folders: [{ id: "f1", name: "Errands" }, { id: "f2", name: "Daily" }] } as never);
    const every = items.find((i) => i?.id === "reload-every")!;
    expect(every.sub!.map((s) => [s.label, !!s.checked])).toEqual([["5 min", false], ["15 min", true], ["1 h", false], ["Off", false]]);
    const folder = items.find((i) => i?.id === "to-folder")!;
    expect(folder.sub!.map((s) => s.value)).toEqual(["f2", NEW_FOLDER]);
  });
  test("rename opens a field with the custom name, and says how to get the page's title back", () => {
    const r = menuItems({ kind: "tab", tab: tab({ customTitle: "Taxes" }), active: false, others: 0 } as never).find((i) => i?.id === "rename")!;
    expect(r.field!.value).toBe("Taxes");
    expect(r.field!.placeholder).toBe("A");
    expect(r.field!.hint).toContain("page's title");
  });
  test("the volume row is a slider at the tab's volume", () => {
    const v = menuItems({ kind: "tab", tab: tab({ volume: 150 }), active: false, others: 0 } as never).find((i) => i?.id === "volume")!;
    expect(v.slider).toEqual({ value: 150, min: 0, max: 300, step: 10 });
  });
  test("several picked tabs: one menu for all of them, side by side for two to four", () => {
    const two = { kind: "tabs", tabs: [tab(), tab({ id: "t2", pinned: true })], active: "t1", spaces: [{ id: "s2", name: "Home" }] };
    expect(ids(two)).toEqual(["heading", "pin", "mute", "sleep", "bookmark", "to-space", "to-folder", "split-with", "save-folder", "close"]);
    const items = menuItems(two as never);
    expect(items[0]!.label).toBe("2 tabs selected");
    expect(items.find((i) => i?.id === "close")!.label).toBe("Close 2 tabs");
    const three = { kind: "tabs", tabs: [tab({ pinned: true, muted: true }), tab({ id: "t2", pinned: true, muted: true }), tab({ id: "t3", pinned: true, muted: true, life: "sleeping" })], active: "t1" };
    expect(ids(three)).toEqual(["heading", "unpin", "unmute", "sleep", "bookmark", "to-folder", "split-with", "save-folder", "close"]);
  });
  test("a folder can be removed and keeps its tabs; a saved one offers its tabs back", () => {
    const [it] = menuItems({ kind: "folder", id: "f", name: "Errands" });
    expect(it!.id).toBe("ungroup");
    expect(it!.label).toContain("keeps its tabs");
    expect(ids({ kind: "folder", id: "f", name: "Research", saved: 6 })).toEqual(["reopen-folder", "ungroup"]);
  });
  test("menu words are sentence case, with no exclamation marks or em dashes", () => {
    const all = menuItems({ kind: "tab", tab: tab(), active: true, others: 4, below: 2, canRead: true, spaceTabs: 5, spaces: [{ id: "s2", name: "Home" }], partners: [{ id: "t2", name: "B" }] } as never)
      .concat(menuItems({ kind: "tabs", tabs: [tab(), tab({ id: "t2" })] } as never))
      .filter(Boolean)
      .flatMap((i) => [i!.label, ...(i!.sub ?? []).map((s) => s.label), i!.field?.hint ?? ""]);
    for (const l of all) {
      expect(l).not.toMatch(/[!—]/);
      if (l) expect(l[0]).toBe(l[0].toUpperCase());
    }
  });
  test("the menu flips and stays inside the window", () => {
    expect(menuSpot(100, 100, 300, { w: 1440, h: 860 })).toEqual({ x: 100, y: 100 });
    expect(menuSpot(1400, 800, 300, { w: 1440, h: 860 })).toEqual({ x: 1152, y: 552 });
    expect(menuHeight([{ id: "pin", label: "Pin" }, null, { id: "volume", label: "Volume", slider: { value: 100, min: 0, max: 300, step: 10 } }])).toBe(12 + 34 + 9 + 44);
  });
});

describe("pinned tabs stay (2026-12-06)", () => {
  const close = (o: object) => menuItems({ kind: "tab", tab: tab(o), active: false, others: 0 } as never).find((i) => i?.id === "close")!;
  test("a pinned tab's Close says it stays pinned and isn't a danger row; an unpinned one closes", () => {
    expect(close({ pinned: true }).label).toBe("Close (stays pinned)");
    expect(close({ pinned: true }).danger).toBeFalsy();
    expect(close({}).label).toBe("Close tab");
    expect(close({}).danger).toBe(true);
  });
  test("the pane draws a pinned tab that isn't loaded as just its icon, and its menu opens on right-click", () => {
    const { readFileSync } = require("node:fs");
    const side = readFileSync("src/browser/Sidebar.tsx", "utf8");
    expect(side).toContain('asleep={t.life === "sleeping" && t.id !== s.activeTab}');
    expect(side).toContain("data-tab-id={tabId}");
    expect(readFileSync("src/browser/bolder.css", "utf8")).toContain(".lb-root .lb-side .lb-htile.is-asleep { background: transparent; box-shadow: none; }");
  });
  test("the menu folds out from the pointer's corner and folds away on close, over a still of the page", () => {
    const { readFileSync } = require("node:fs");
    const surface = readFileSync("src/browser/BrowserSurface.tsx", "utf8");
    expect(surface).toContain("const ctxP = useLingering(ctx, { animateEnter: false, exit: { scaleY: 0.94, opacity: 0 } });");
    expect(surface).toContain("ctxP.mounted && ctxP.value?.cover && ctxStill ?");
    expect(readFileSync("src/browser/TabMenu.tsx", "utf8")).toContain("transformOrigin:");
    expect(readFileSync("src/browser/bolder.css", "utf8")).toContain("animation: lb-ctx-fold-in var(--lens-dur-pop, 260ms) var(--lens-ease-open, ease-out);");
  });
});

test("an icon-only pin grows to a full tile on hover and glides its neighbours along (FLIP, no layout animation)", () => {
  const { readFileSync } = require("node:fs");
  const side = readFileSync("src/browser/Sidebar.tsx", "utf8");
  expect(side).toContain("flip.current = captureFlip(btn.current?.parentElement?.children);");
  expect(side).toContain('${asleep && wide ? " is-open" : ""}');
  expect(readFileSync("src/browser/bolder.css", "utf8")).toContain(".lb-root .lb-side .lb-htiles > .lb-htile.is-asleep.is-open {");
});

test("Add to split view shows only when the open split has room; Side by side takes 2 to 4 picked tabs", () => {
  expect(ids({ kind: "tab", tab: tab(), active: false, others: 1, canJoinSplit: true })).toContain("split-add");
  expect(ids({ kind: "tab", tab: tab(), active: false, others: 1 })).not.toContain("split-add");
  const picked = (n: number) => ids({ kind: "tabs", tabs: Array.from({ length: n }, (_, i) => tab({ id: `t${i}` })) });
  expect(picked(2)).toContain("split-with");
  expect(picked(4)).toContain("split-with");
  expect(picked(5)).not.toContain("split-with");
});

test("pinned tabs sit in the tab row as icons and open out to their name on hover", () => {
  const { readFileSync } = require("node:fs");
  const strip = readFileSync("src/browser/TabStrip.tsx", "utf8");
  expect(strip).toContain("const compactIcon = (iconOnly || t.pinned) && !active && !(t.pinned && peekId === t.id);");
  expect(strip).toContain("peekFlip.current = captureFlip(rowRef.current?.children);");
  expect(readFileSync("src/browser/Sidebar.tsx", "utf8")).toContain("!props.pinsInRow");
  expect(readFileSync("src/browser/bolder.css", "utf8")).toContain("container-type: normal; }");
});

test("dragging a tab along the row: the others slide aside, pinned stay with pinned (2026-12-07, Campton)", () => {
  const { dragSlot, dragShift } = require("../browser/TabStrip");
  // Five 100px tabs (centres 50..450), holding the second (d = 1).
  const centers = [50, 150, 250, 350, 450];
  expect(dragSlot(centers, 1, 100, 160, 0, 4)).toBe(1); // still over its own place
  expect(dragSlot(centers, 1, 100, 310, 0, 4)).toBe(3); // past the next two
  expect(dragSlot(centers, 1, 100, 10, 0, 4)).toBe(0);
  expect(dragSlot(centers, 1, 100, 10, 2, 4)).toBe(2); // can't pass the pinned ones
  // Held over slot 3: tabs 2 and 3 slide left by its width; 0 and 4 stay.
  expect([0, 2, 3, 4].map((j) => dragShift(j, 1, 3, 100))).toEqual([0, -100, -100, 0]);
  // Held over slot 0 from the end: everything before slides right.
  expect([0, 1, 2, 3].map((j) => dragShift(j, 4, 0, 100))).toEqual([100, 100, 100, 100]);
});
