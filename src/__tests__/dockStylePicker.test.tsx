// The Dock style cards shown in Settings > Appearance and Settings > Dock & Bar.
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DockStylePicker } from "../dock/DockStylePicker";
import { DOCK_STYLES } from "../dock/styles";
import type { LensConfig } from "../types/lens";

const config = (style: string) => ({ dock: { style, iconSize: 34 } }) as unknown as LensConfig;
const render = (style: string, heading = false) =>
  renderToStaticMarkup(<DockStylePicker config={config(style)} updateConfig={() => {}} heading={heading} />);

describe("DockStylePicker", () => {
  test("shows every Dock style as a card, with the one in use picked", () => {
    const html = render("islands");
    for (const d of DOCK_STYLES) expect(html).toContain(`data-dock-style-card="${d.id}"`);
    expect(html.match(/aria-checked="true"/g)?.length).toBe(1);
    expect(html).toMatch(/aria-checked="true"[^>]*data-dock-style-card="islands"/);
  });

  test("says what the picked style is", () => {
    const islands = DOCK_STYLES.find((d) => d.id === "islands")!;
    expect(render("islands")).toContain(`<strong>Islands.</strong> ${islands.description}`);
  });

  test("an unknown style shows Floating as picked", () => {
    expect(render("nope")).toMatch(/aria-checked="true"[^>]*data-dock-style-card="floating"/);
  });

  test("the Style label only shows when asked for", () => {
    expect(render("floating")).not.toContain("dfk-family-label");
    expect(render("floating", true)).toContain('<div class="dfk-family-label">Style</div>');
  });

  test("keeps the hooks the real-Windows settings test clicks", () => {
    expect(render("floating")).toMatch(/class="[^"]*ss-docks[^"]*"/);
    expect(render("floating")).toMatch(/class="[^"]*\bss-dock\b[^"]*"/);
  });
});
