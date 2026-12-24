// "Show me" after a sentence changed something (src/guide/settingPlaces.ts): every setting a sentence
// can change points at the Guide's entry for it, on the page Lens Command names.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const calls: string[] = [];
const sent: { name: string; payload: unknown }[] = [];
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string) => (calls.push(cmd), cmd === "is_surface_visible_cmd" ? true : null),
  transformCallback: () => 0,
  convertFileSrc: (p: string) => p,
  isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({
  listen: async () => () => undefined,
  emit: async (name: string, payload: unknown) => void sent.push({ name, payload }),
  emitTo: async () => undefined,
}));

import { whereItLives } from "../command/teach";
import { GUIDE_EVENTS } from "../guide/coach";
import { GUIDE_INDEX } from "../guide/indexData";
import { COMMAND_PLACES, SETTING_PLACES, placeOf } from "../guide/settingPlaces";
import { showSetting } from "../guide/showSetting";
import { resolveTarget } from "../settings/registry";

const rust = (file: string) => readFileSync(join(import.meta.dir, "../../src-tauri/src/ai", file), "utf8");
const entry = (id: string | undefined) => GUIDE_INDEX.entries.find((e) => e.id === id);
/** What has no one place to show: it is set from the desktop or the Notification Center, or all over Settings. */
const NO_PLACE = ["func.desktopRow", "func.keepIconsClear", "dndSchedule.enabled", "dndSchedule.autoFullscreen", "settingsMode"];

const g = globalThis as Record<string, unknown>;
const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
beforeAll(() => {
  g.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
});
afterAll(() => {
  if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore);
  else delete g.window;
});
afterEach(() => {
  calls.length = 0;
  sent.length = 0;
});

describe("where a changed setting is", () => {
  test("every place is one of the Guide's, in Settings, with the control's own name", () => {
    for (const [what, id] of Object.entries({ ...SETTING_PLACES, ...COMMAND_PLACES })) {
      const target = entry(id)?.target;
      expect(target?.surface, `${what}: ${id}`).toBe("settings");
      expect(target?.label, what).toBeTruthy();
    }
  });

  test("every setting a sentence can change has one, or is known to have none", () => {
    const said = rust("said.rs");
    const table = said.slice(said.indexOf("const SAID:"), said.indexOf("\n    ];", said.indexOf("const SAID:")));
    const settings = [...new Set([...table.matchAll(/^\s+\("[^"]*", "([a-zA-Z.]+)"/gm)].map((m) => m[1]))];
    expect(settings.length).toBeGreaterThan(50);
    expect(settings.filter((s) => !SETTING_PLACES[s]).sort()).toEqual([...NO_PLACE].sort());
    expect(Object.keys(SETTING_PLACES).filter((s) => !settings.includes(s))).toEqual([]);
    const intent = rust("intent.rs");
    const actions = intent.slice(intent.indexOf("pub const ACTIONS"), intent.indexOf("];", intent.indexOf("pub const ACTIONS")));
    for (const action of Object.keys(COMMAND_PLACES)) expect(actions, action).toContain(`"${action}"`);
  });

  test("the ring and the words beside it name the same page of Settings", () => {
    const page = (target: string | undefined) => resolveTarget(target)?.page;
    const homes = [
      ...Object.keys(SETTING_PLACES).map((setting) => ({ what: setting, home: whereItLives("change_setting", { setting }) })),
      ...Object.keys(COMMAND_PLACES).map((action) => ({ what: action, home: whereItLives(action) })),
    ];
    const apart = homes.filter(({ home }) => home && page(entry(home.place)?.target?.tab) !== page(home.target)).map(({ what, home }) => `${what}: ${home?.path}, but ${entry(home?.place)?.path.join(" › ")}`);
    expect(apart).toEqual([]);
  });

  test("a command that changes nothing has none", () => {
    expect(placeOf("open_app", { name: "Notepad" })).toBeUndefined();
    expect(placeOf("change_setting")).toBeUndefined();
    expect(placeOf("change_setting", { setting: "dock.autoHide" })).toBe("setting.dock.docktab.auto-hide");
    expect(placeOf("set_accent", { color: "#A855F7" })).toBe("setting.theme.themetab.accent-colour");
  });
});

describe("Lens Command's Show me", () => {
  test("opens Settings on the control's own section and puts the ring around the control", async () => {
    await showSetting(whereItLives("change_setting", { setting: "dock.iconSize" })!);
    expect(calls).toEqual(["open_surface", "is_surface_visible_cmd"]);
    expect(sent.map((e) => e.name)).toEqual(["lens://settings-tab", GUIDE_EVENTS.highlight]);
    expect(sent[0].payload).toBe("dock#layout");
    expect(sent[1].payload).toMatchObject({ title: "Icon size", target: { tab: "dock", label: "Icon size" } });
  });

  test("where the Guide has no entry, Settings opens at the page", async () => {
    await showSetting({ target: "focus" });
    await showSetting({ target: "dock#style", place: "setting.that.is.gone" });
    expect(sent.map((e) => [e.name, e.payload])).toEqual([["lens://settings-tab", "focus"], ["lens://settings-tab", "dock#style"]]);
  });
});
