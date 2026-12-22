// The music mini player (src/music/MiniPlayer.tsx): one pill with a resting face (title, visualizer,
// app name), a control strip when pointed at (Previous, Like, volume notches, settings, hide) and a
// settings face (move to the Top Bar, which end of the Dock, visualizer, app name, all settings).
import { describe, expect, mock, test } from "bun:test";
mock.module("@tauri-apps/api/core", () => ({
  invoke: async () => null, convertFileSrc: (p: string) => p, transformCallback: () => 0, SERIALIZE_TO_IPC_FN: "__TAURI_TO_IPC_KEY__",
  Channel: class {}, Resource: class {}, PluginListener: class {}, addPluginListener: async () => ({}), isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {}, emitTo: async () => {} }));
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MiniPlayer } from "../music/MiniPlayer";
import { MINI_DEFAULTS, readMiniPrefs } from "../music/miniPrefs";
import type { NowPlaying } from "../music/model";

const now = {
  hasSession: true, sessionId: "Spotify.exe", sourceLabel: "Spotify", title: "Harbour Lights", artist: "Mira Vale", album: "", artwork: null, trackKey: "k",
  status: "playing", positionMs: 60_000, updatedMs: 0, durationMs: 200_000, rate: 1,
  controls: { play: true, pause: true, next: true, prev: true, seek: true, shuffle: true, repeat: true },
  sessions: [{ id: "Spotify.exe", label: "Spotify", title: "Harbour Lights", playing: true, active: true }],
} as unknown as NowPlaying;
const render = (p: Partial<React.ComponentProps<typeof MiniPlayer>> = {}) => renderToStaticMarkup(<MiniPlayer fixed={{ now, position: 60_000 }} {...p} />);

describe("Music mini player", () => {
  test("rest: title, a visualizer and the app's name; play and next", () => {
    const html = render();
    expect(html).toContain("lm-mini-viz is-on");
    expect(html).toContain('class="lm-mini-source">Spotify<');
    expect(html).toContain('aria-label="Pause"');
    expect(html).toContain('aria-label="Next song"');
  });
  test("pointed at: Previous, Like, volume down and up in notches, settings and hide", () => {
    const html = render({ hover: true });
    for (const l of ["Previous song", "Like", "Volume down", "Volume up", "Mini player settings", "Hide the music player"]) expect(html).toContain(`aria-label="${l}"`);
    expect(html).toContain('role="meter"');
  });
  test("settings face: move to the Top Bar, which end of the Dock, visualizer, app name, all settings", () => {
    const html = render({ face: "settings" });
    expect(html).toContain("is-settings");
    for (const l of ["Move to the Top Bar", "Visualizer", "App name", "All Lens Music settings"]) expect(html).toContain(`aria-label="${l}"`);
    expect(html).toContain("left end\"");
    expect(render({ face: "settings", variant: "topbar" })).toContain('aria-label="Move to the Dock"');
  });
  test("prefs fall back to the defaults when nothing is saved", () => {
    expect(readMiniPrefs()).toEqual(MINI_DEFAULTS);
  });
});

// 0.7 review: the Dock visualizer must not run a per-frame loop, must pause when hidden, and must
// follow Lens's own motion setting (data-motion), not only Windows'.
describe("mini player visualizer cost", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(import.meta.dir, "../music/MiniPlayer.tsx"), "utf8") as string;
  test("no animation-frame loop", () => expect(src).not.toContain("requestAnimationFrame"));
  test("pauses when the window is hidden", () => expect(src).toContain("visibilitychange"));
  test("follows Lens's motion setting", () => {
    expect(src).toContain("reducedMotion()");
    expect(src).toContain('attributeFilter: ["data-motion"]');
  });
  // The Dock's auto-hide only slides it off with CSS: the page still counts as visible, so the
  // level poll (about 8 calls a second) went on for the whole song (frontend audit F7).
  test("stops asking for the level while its Dock is auto-hidden", () => {
    expect(src).toContain("if (!bars || offscreen || !prefs.visualizer");
    expect(src).toContain("motion.visualizer, offscreen]);");
    const dock = require("node:fs").readFileSync(require("node:path").join(import.meta.dir, "../surfaces/DockSurface.tsx"), "utf8") as string;
    expect(dock).toContain('<MiniPlayer variant="dock" offscreen={!dockVisible}');
  });
});

// 2026-12-08 (ORION): Hide used to last only until the next song, with no way back meanwhile. Now it
// folds the pill to a small note in the same spot, saved on this PC, until it is shown again.
describe("hiding the mini player", () => {
  test("folded: a small note to bring it back, nothing else", () => {
    const html = render({ face: "folded" });
    expect(html).toContain("lm-mini-folded");
    expect(html).toContain("Show the music player");
    expect(html).not.toContain("lm-mini-slot");
  });
  test("the folded state is saved on this PC, not per song", () => {
    const g = globalThis as { localStorage?: unknown };
    const had = g.localStorage;
    g.localStorage = { getItem: (k: string) => (k === "lens.music.mini" ? JSON.stringify({ folded: true }) : null) };
    try {
      expect(readMiniPrefs().folded).toBe(true);
    } finally {
      g.localStorage = had;
    }
    const src = require("node:fs").readFileSync(require("node:path").join(import.meta.dir, "../music/MiniPlayer.tsx"), "utf8") as string;
    expect(src).not.toContain("hiddenFor");
    expect(src).toContain("saveMiniPrefs({ folded: true })");
    expect(src).toContain("prefs.folded");
  });
});
