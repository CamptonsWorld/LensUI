// The Lens Music window (src/music/NowPlaying.tsx): it can be moved and closed like every Lens
// window, and each thing shows in one place (the song in the hero, shuffle and repeat on the bar,
// the source in the title bar, one Connect Spotify).
import { describe, expect, mock, test } from "bun:test";
mock.module("@tauri-apps/api/core", () => ({
  invoke: async () => null,
  convertFileSrc: (p: string) => p,
  transformCallback: () => 0,
  SERIALIZE_TO_IPC_FN: "__TAURI_TO_IPC_KEY__",
  Channel: class {},
  Resource: class {},
  PluginListener: class {},
  addPluginListener: async () => ({}),
  isTauri: () => false,
}));
mock.module("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ setZoom: async () => {}, listen: async () => () => {} }) }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {}, emitTo: async () => {} }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "nowplaying", listen: async () => () => {}, onFocusChanged: async () => () => {} }) }));
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NowPlayingView } from "../music/NowPlaying";
import { sourceCaps, type NowPlaying } from "../music/model";

const now = {
  hasSession: true,
  sessionId: "Spotify.exe",
  sourceLabel: "Spotify",
  title: "Harbour Lights",
  artist: "Mira Vale",
  album: "Lens Sessions",
  artwork: null,
  trackKey: "k",
  status: "playing",
  positionMs: 60_000,
  updatedMs: 0,
  durationMs: 200_000,
  rate: 1,
  controls: { play: true, pause: true, next: true, prev: true, seek: true, shuffle: true, repeat: true },
  shuffle: false,
  repeat: "none",
  sessions: [{ id: "Spotify.exe", label: "Spotify", title: "Harbour Lights", playing: true, active: true }],
  sleepAtMs: null,
  sleepEndOfTrack: false,
} as unknown as NowPlaying;

const render = (n: NowPlaying, onClose: (() => void) | undefined = () => {}) =>
  renderToStaticMarkup(<NowPlayingView fixed={{ now: n, position: 60_000 }} onClose={onClose} />);
const count = (html: string, s: string) => html.split(s).length - 1;

describe("Lens Music window", () => {
  test("has a title bar to drag and the traffic lights to close it", () => {
    const html = render(now);
    expect(html).toContain('class="lm-titlebar" data-tauri-drag-region="true"');
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain('aria-label="Minimize"');
    // Nothing playing: still movable and closable.
    const empty = render({ ...now, hasSession: false } as NowPlaying);
    expect(empty).toContain("lm-titlebar");
    expect(empty).toContain('aria-label="Close"');
  });

  test("shows the song once: in the hero, not again in the queue or on the bar", () => {
    const html = render(now);
    expect(count(html, ">Harbour Lights<")).toBe(1);
    expect(html).not.toContain("lm-track-card");
    expect(html).not.toContain(">Now Playing<");
  });

  test("one play button, one shuffle, one repeat", () => {
    const html = render(now);
    expect(count(html, 'aria-label="Pause"')).toBe(1);
    expect(count(html, 'aria-label="Shuffle"')).toBe(1);
    expect(count(html, 'aria-label="Repeat: off"')).toBe(1);
  });

  test("never asks for a Spotify developer app: Your songs instead of a setup card", () => {
    expect(sourceCaps("Spotify.exe", false).note).toBe("");
    const html = render(now);
    expect(html).not.toContain("Connect Spotify");
    expect(html).not.toContain("developer");
    expect(html).not.toContain("Client ID");
    expect(html).toContain(">Played before</button>");
    expect(html).toContain(">Liked <");
    // Without Spotify's library there is no Library column to fill.
    expect(html).not.toContain('aria-label="Library"');
    expect(html).toContain("lm-no-side");
  });

  test("Like works for every player and the play button wears the progress ring", () => {
    const html = render(now);
    expect(html).toContain("> Like</button>");
    expect(html).toContain('stroke-dashoffset="70"');
  });

  test("with two apps playing, the source picker is in the title bar only", () => {
    const two = { ...now, sessions: [...now.sessions, { id: "msedge.exe", label: "Microsoft Edge", title: "Lecture", playing: false, active: false }] } as NowPlaying;
    const html = render(two);
    expect(count(html, "<select")).toBe(1);
    expect(html.indexOf("<select")).toBeLessThan(html.indexOf("lm-main"));
  });

  test("buttons are the shared raised ones and inputs the recessed pill", () => {
    const html = render(now);
    expect(html).toContain("lens-raised is-icon is-primary lm-play");
    const css = readFileSync(join(import.meta.dir, "../styles/raised.css"), "utf8");
    expect(css).toMatch(/\.lens-raised \{[^}]*box-shadow: var\(--_raised-shadow\)/);
    expect(css).toMatch(/\.lens-pill-input \{[^}]*border-radius: 999px;[^}]*box-shadow: var\(--_input-shadow\)/);
    expect(readFileSync(join(import.meta.dir, "../main.tsx"), "utf8")).toContain('import "./styles/raised.css";');
  });
});
