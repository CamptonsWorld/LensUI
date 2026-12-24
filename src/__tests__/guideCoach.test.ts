// "Show me" (src/guide/coach.ts): what the ring goes around, and what is opened to get there.
import { afterEach, describe, expect, test } from "bun:test";
import { findControl, findTarget, onScreen, openInner, openMore, openSection, pageDrawn, unfold } from "../guide/coach";
import type { GuideTarget } from "../guide/types";
import { setLocale, tx } from "../i18n";
import { El, h } from "./miniDom";

const g = globalThis as { CSS?: unknown; Node?: unknown; window?: unknown };
g.CSS ??= { escape: (s: string) => s };
g.Node ??= { TEXT_NODE: 3, DOCUMENT_POSITION_FOLLOWING: 4 };

const as = <T>(el: El) => el as unknown as T;
const page = (...on: El[]) => h("main.cc-content", ...on);
const control = (root: El, target: Partial<GuideTarget>) => as<El | null>(findControl(as(root), { surface: "settings", tab: "dock", ...target }) as unknown as El);
const ring = (root: El, target: Partial<GuideTarget>) => as<El | null>(findTarget(as(root), { surface: "settings", tab: "dock", ...target }) as unknown as El);
/** A row of Settings, as most of its pages draw one. */
const row = (label: string, ...rest: El[]) => h("div.cc-row", h("div.cc-label", label), ...rest);

describe("the ring goes around the control", () => {
  test("around the part people see, where the anchor is a whole window's edge", () => {
    const seen = h("div", { "data-guide-frame": "" });
    const dock = h("div", { "data-guide-id": "dock" }, seen);
    expect(control(h("body", dock), { surface: "dock", anchor: "dock" })).toBe(seen);
    const plain = h("div", { "data-guide-id": "dock" });
    expect(control(h("body", plain), { surface: "dock", anchor: "dock" })).toBe(plain);
  });

  test("around its whole row, found by its exact name", () => {
    const size = row(" Icon  size ");
    const root = page(row("Icon size on hover"), size);
    expect(control(root, { label: "Icon size" })).toBe(size);
    // Only Settings has names to look for: another window needs its own anchor.
    expect(control(root, { surface: "dock", label: "Icon size" })).toBeNull();
  });

  test("a name with something set beside it is still that name", () => {
    const tint = h("div.tux-field", h("div.tux-field-label", "Accent tint", h("span", " on surfaces")));
    expect(control(page(tint), { label: "Accent tint" })).toBe(tint);
  });

  test("of two with one name, the one in the section that was asked for", () => {
    const dock = row("Auto-hide");
    const bar = row("Auto-hide");
    const behaviour = h("section.tux-section", h("button", { "data-cc-section": "behaviour" }, "Behaviour"), dock);
    // The Top Bar's section is only the heading it starts with.
    const root = page(behaviour, h("div#sec-topbar", h("div.cc-section-title", "Top Bar")), bar);
    expect(control(root, { label: "Auto-hide", section: "topbar" })).toBe(bar);
    expect(control(root, { label: "Auto-hide", section: "behaviour" })).toBe(dock);
    expect(control(root, { label: "Auto-hide" })).toBe(dock);
  });

  test("what is folding away is not it", () => {
    const old = row("Icon size");
    expect(control(page(h("div", { inert: "" }, old)), { label: "Icon size" })).toBeNull();
    const now = row("Icon size");
    expect(control(page(h("div", { inert: "" }, old), now), { label: "Icon size" })).toBe(now);
  });

  test("a switch or a dial that only says its name to a screen reader is found by that", () => {
    const dial = h("div.lens-dial", h("div", { role: "slider", "aria-label": "Roundness" }));
    expect(control(page(dial), { label: "Roundness" })).toBe(dial);
  });

  test("the pages about the PC: a tile, a slider, a link and the part of a card", () => {
    const wifi = h("div.sh-hero-tile", h("span.sh-hero-label", "Wi-Fi"), h("button", { "aria-label": "Wi-Fi" }));
    const warmth = h("div.sh-fill", h("div.sh-fill-bar", { "aria-label": "Warmth" }, h("span.sh-fill-label", "Warmth")));
    const night = h("div.sh-mix-block", h("div.sh-mix-head", h("span", "Night light")), warmth);
    const rate = h("button.sh-winlink", { "aria-label": "Refresh rate (opens Windows Settings)" }, h("span", "Refresh rate"));
    const root = page(wifi, h("div.cc-card", night), h("section.tux-section", rate));
    expect(control(root, { label: "Wi-Fi" })).toBe(wifi);
    expect(control(root, { label: "Night light" })).toBe(night);
    expect(control(root, { label: "Warmth" })).toBe(warmth);
    expect(control(root, { label: "Refresh rate" })).toBe(rate);
  });

  test("of a card taller than the window, the part of it that fits", () => {
    const head = h("div", h("div.cc-label", "Hot corners"));
    const card = h("div.cc-card", head, h("div", "Everything else"));
    expect(control(page(card), { label: "Hot corners" })).toBe(card);
    card.offsetHeight = 1200;
    expect(control(page(card), { label: "Hot corners" })).toBe(head);
  });
});

describe("in another language", () => {
  afterEach(() => void setLocale("en"));

  test("the control is found under its translated name too", async () => {
    setLocale("fr");
    // Its words are loaded when they are first needed.
    for (let i = 0; i < 100 && tx("Accent colour") === "Accent colour"; i++) await new Promise((r) => setTimeout(r, 10));
    const accent = row("Couleur d'accentuation");
    expect(control(page(accent), { label: "Accent colour" })).toBe(accent);
    // Some cards are only in English.
    const plain = row("Accent colour");
    expect(control(page(plain), { label: "Accent colour" })).toBe(plain);
  });
});

describe("when the control isn't there", () => {
  test("the nearest name, then its section, then the page's name on the left", () => {
    const near = row("Icon size for this style");
    const section = h("section.tux-section#sec-layout", h("button", { "data-cc-section": "layout" }, "Layout"));
    const nav = h("button.cc-nav-btn", { "data-guide-id": "settings.nav.dock" }, "Dock & Bar");
    const target = { label: "Icon size", section: "layout" };
    expect(control(page(near, section, nav), target)).toBeNull();
    expect(ring(page(near, section, nav), target)).toBe(near);
    expect(ring(page(section, nav), target)).toBe(section);
    expect(ring(page(nav), target)).toBe(nav);
    expect(ring(page(), target)).toBeNull();
  });
});

describe("getting there", () => {
  const press = (attrs: Record<string, string>) => h("button", attrs);

  test("a closed section is opened once, and an open one is left alone", () => {
    const closed = press({ "data-cc-section": "size", "aria-expanded": "false" });
    const open = press({ "data-cc-section": "size", "aria-expanded": "true" });
    expect(openSection(as(page(closed)), "size")).toBe(true);
    expect(closed.clicks).toBe(1);
    expect(openSection(as(page(open)), "size")).toBe(false);
    expect(open.clicks).toBe(0);
    expect(openSection(as(page(closed)), undefined)).toBe(false);
  });

  test("More options is opened where Simple keeps the rest, and the card's own tab is chosen", () => {
    const more = press({ "aria-controls": "ss-more-body", "aria-expanded": "false" });
    const effects = press({ "data-cc-tab": "effects", "aria-selected": "false" });
    const look = press({ "data-cc-tab": "look", "aria-selected": "true" });
    const root = page(more, look, effects);
    expect(openMore(as(root))).toBe(true);
    expect(more.clicks).toBe(1);
    expect(openInner(as(root), "effects")).toBe(true);
    expect(openInner(as(root), "look")).toBe(false);
    expect(openInner(as(root), undefined)).toBe(false);
    expect([effects.clicks, look.clicks]).toEqual([1, 0]);
    // Advanced settings have no More options.
    expect(openMore(as(page()))).toBe(false);
  });

  test("every fold around it is opened", () => {
    const inner = row("Border");
    const near = h("details", inner);
    const far = h("details", h("div", near));
    page(far);
    unfold(as(inner));
    expect([near.open, far.open]).toEqual([true, true]);
  });

  test("a page still being drawn is waited for", () => {
    expect(pageDrawn(as(h("body", page(row("Icon size")))))).toBe(true);
    expect(pageDrawn(as(h("body", page(h("div.sh-page-loading")))))).toBe(false);
    expect(pageDrawn(as(h("body", h("main.cc-content", { "aria-busy": "true" }))))).toBe(false);
  });

  test("on screen is all of it, or the top of what is taller than the window", () => {
    const before = g.window;
    g.window = { innerHeight: 760 };
    const at = (top: number, bottom: number) => onScreen(as(Object.assign(h("div"), { box: { top, bottom } })));
    expect([at(100, 200), at(-20, 100), at(700, 800), at(100, 1200), at(500, 1600)]).toEqual([true, false, false, true, false]);
    g.window = before;
  });
});
