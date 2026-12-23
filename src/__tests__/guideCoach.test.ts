// "Show me" (src/guide/coach.ts): what the ring goes around.
import { describe, expect, test } from "bun:test";
import { findTarget, openSection } from "../guide/coach";

(globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s };

/** Just enough of an element for the finder: what each selector finds in it, and what it sits in. */
interface Fake {
  name: string;
  textContent?: string;
  finds?: Record<string, Fake>;
  row?: Fake;
  attrs?: Record<string, string>;
  clicks?: number;
}
const el = (f: Fake): HTMLElement =>
  ({
    name: f.name,
    textContent: f.textContent ?? "",
    querySelector: (s: string) => (f.finds?.[s] ? el(f.finds[s]) : null),
    querySelectorAll: () => Object.entries(f.finds ?? {}).filter(([s]) => s.startsWith("label")).map(([, one]) => el(one)),
    matches: (s: string) => s === f.name,
    closest: () => (f.row ? el(f.row) : null),
    getAttribute: (a: string) => f.attrs?.[a] ?? null,
    click: () => (f.clicks = (f.clicks ?? 0) + 1),
  }) as unknown as HTMLElement;
const found = (root: Fake, target: Parameters<typeof findTarget>[1]) => (findTarget(el(root), target) as unknown as { name: string } | null)?.name ?? null;

describe("the ring", () => {
  test("goes around the part people see, where the anchor is a whole window's edge", () => {
    const dock: Fake = { name: "window root", finds: { "[data-guide-frame]": { name: "the Dock itself" } } };
    expect(found({ name: "page", finds: { '[data-guide-id="dock"]': dock } }, { surface: "dock", anchor: "dock" })).toBe("the Dock itself");
    expect(found({ name: "page", finds: { '[data-guide-id="dock"]': { name: "a plain control" } } }, { surface: "dock", anchor: "dock" })).toBe("a plain control");
  });

  test("goes around a setting's whole row, found by its name", () => {
    const row: Fake = { name: "row" };
    const page: Fake = { name: "page", finds: { "label 1": { name: "a", textContent: "Icon size on hover", row: { name: "other row" } }, "label 2": { name: "b", textContent: " Icon  size ", row } } };
    expect(found(page, { surface: "settings", tab: "dock", label: "Icon size" })).toBe("row");
    // Only Settings has names to look for: another window needs its own anchor.
    expect(found(page, { surface: "dock", label: "Icon size" })).toBeNull();
  });

  test("falls back to the page's name in the list on the left", () => {
    const page: Fake = { name: "page", finds: { '[data-guide-id="settings.nav.dock"]': { name: "nav" } } };
    expect(found(page, { surface: "settings", tab: "dock", label: "Not there" })).toBe("nav");
  });
});

test("a closed section is opened once, and an open one is left alone", () => {
  const closed: Fake = { name: "head", attrs: { "aria-expanded": "false" } };
  const open: Fake = { name: "head", attrs: { "aria-expanded": "true" } };
  const page = (head: Fake) => el({ name: "page", finds: { '[data-cc-section="size"]': head } });
  expect(openSection(page(closed), "size")).toBe(true);
  expect(closed.clicks).toBe(1);
  expect(openSection(page(open), "size")).toBe(false);
  expect(open.clicks).toBeUndefined();
  expect(openSection(page(open), undefined)).toBe(false);
});
