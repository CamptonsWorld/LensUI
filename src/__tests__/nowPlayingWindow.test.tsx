// The Lens Music window (src/music/NowPlaying.tsx): it can be moved and closed like every Lens
// window, and it keeps the reference layout (2026-12-04): a rail, an artwork-tinted stage with a
// floating player bar, and a Now Playing column. Each list shows in one place.
import { beforeAll, describe, expect, mock, test } from "bun:test";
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

// The window reads saved choices from localStorage while it renders. Other test files put their own
// in place or take it away, so this file brings an empty one of its own when none is there.
beforeAll(() => {
  const g = globalThis as { localStorage?: unknown };
  if (!g.localStorage) {
    const mem = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  }
});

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

  test("three parts: the rail, the stage with the player bar on it, the Now Playing column", () => {
    const html = render(now);
    expect(html).toContain('aria-label="Your music"');
    expect(html.indexOf("lm-rail")).toBeLessThan(html.indexOf("lm-main"));
    expect(html.indexOf("lm-main")).toBeLessThan(html.indexOf('class="lm-bar"'));
    expect(html.indexOf('class="lm-bar"')).toBeLessThan(html.indexOf('class="lm-queue"'));
    // The song: the hero's title, the Now Playing card and the player bar, as in the reference.
    expect(count(html, ">Harbour Lights<")).toBe(3);
    expect(html).toContain(">Now playing<");
    expect(html).toContain("> Pause</button>");
  });

  test("play and shuffle: the hero pills and the bar, as in the reference; repeat once on the bar and once in the column", () => {
    const html = render(now);
    expect(count(html, 'aria-label="Pause"')).toBe(1);
    expect(count(html, "> Pause</button>")).toBe(1);
    expect(count(html, "> Shuffle</button>")).toBe(1);
    expect(count(html, 'aria-label="Repeat: off"')).toBe(2);
  });

  test("never asks for a Spotify developer app: your own songs instead of a setup card", () => {
    expect(sourceCaps("Spotify.exe", false).note).toBe("");
    const html = render(now);
    expect(html).not.toContain("Connect Spotify");
    expect(html).not.toContain("developer");
    expect(html).not.toContain("Client ID");
    expect(html).toContain('<span class="lm-nav-label">Recent</span>');
    expect(html).toContain('<span class="lm-nav-label">Liked</span>');
    // Without Spotify's library there are no playlists to list.
    expect(html).not.toContain(">On Spotify<");
  });

  test("the rail reads Home, Liked, Recent; Lyrics is on the player bar; the orb opens settings", () => {
    const html = render(now);
    const labels = [...html.matchAll(/<span class="lm-nav-label">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(labels.slice(0, 3)).toEqual(["Home", "Liked", "Recent"]);
    expect(labels).not.toContain("Lyrics");
    expect(html).toContain('aria-label="Lyrics (L)"'); // the player bar's button
    expect(html).toContain('class="lm-rail-orb" aria-label="Settings"');
    expect(html).not.toContain("lm-rail-brand-name");
  });

  test("Like works for every player and the play key has no progress ring", () => {
    const html = render(now);
    expect(html).toContain('aria-label="Like"');
    expect(html).toContain("> Add to Shelf</button>");
    expect(html).not.toContain("lm-play-ring-svg"); // Campton 2026-12-06: no ring around play
  });

  test("with two apps playing, the rail lists them once and the title bar has no picker", () => {
    const two = { ...now, sessions: [...now.sessions, { id: "msedge.exe", label: "Microsoft Edge", title: "Lecture", playing: false, active: false }] } as NowPlaying;
    const html = render(two);
    expect(count(html, "<select")).toBe(0);
    expect(html).toContain('role="radiogroup" aria-label="Playing in"');
    expect(count(html, '<span class="lm-nav-label">Microsoft Edge</span>')).toBe(1);
    expect(html).toContain('aria-checked="true"');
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
