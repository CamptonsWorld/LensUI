// Parity mock for Lens Music: the base harness mock plus music commands with sample data.
// Placeholder artwork and original placeholder lyrics only — no real songs or covers.
import { invoke as baseInvoke } from "../mock/core";
import { placeholderArt } from "../../../src/music/art";
export { convertFileSrc, isTauri } from "../mock/core";

const p = new URLSearchParams(location.search);
const scene = p.get("scene") || "";
const spotify = scene.includes("spotify");
const empty = scene === "np-empty" || scene === "imm-empty";
const noArt = scene.includes("noart");
const long = scene.includes("long");

const T0 = Date.now();
export const SAMPLE = {
  hasSession: !empty,
  sessionId: "Spotify.exe",
  sourceLabel: "Spotify",
  title: "Harbour Lights [From Lens: Original Score]",
  artist: "The Placeholders, Mira Vale & North Arcade",
  album: "Lens Sessions, Vol. 1",
  artwork: noArt ? null : placeholderArt("harbour-lights"),
  trackKey: "k-harbour",
  status: "playing",
  positionMs: long ? 200_500 : 64_000,
  updatedMs: T0,
  durationMs: 224_000,
  rate: 1,
  controls: { play: true, pause: true, next: true, prev: true, seek: true, shuffle: true, repeat: true },
  shuffle: false,
  repeat: "list",
  sessions: [
    { id: "Spotify.exe", label: "Spotify", title: "Harbour Lights", playing: true, active: true },
    { id: "msedge.exe", label: "Microsoft Edge", title: "Lecture 4 — Signals", playing: false, active: false },
  ],
  sleepAtMs: scene.includes("queue") ? T0 + 45 * 60_000 : null,
  sleepEndOfTrack: false,
};

const LYRICS = [
  "Neon rain across the harbour",
  "Every window holds a light",
  "I keep the radio on low",
  "So I can hear the city breathe",
  "Turn the corner, find the morning",
  "Paper boats along the tide",
  "Every echo calls me home",
  "Harbour lights, harbour lights",
].map((text, i) => ({ startMs: 48_000 + i * 6_500, text }));

// A long song with long lines (original placeholder text), for the long-lyrics scene.
const LONG = Array.from({ length: 140 }, (_, i) => ({
  startMs: 2_000 + i * 3_000,
  text: i % 7 === 3 ? "" : `${["Somewhere past the lighthouse and the last of the ferries", "We counted every window that was still awake", "And the radio kept singing what we couldn't say", "Harbour lights"][i % 4]} (${i + 1})`,
}));

const track = (n: number, title: string, artists: string, album: string, ms: number, explicit = false) => ({
  uri: `spotify:track:t${n}`, title, artists, album, durationMs: ms, explicit, image: placeholderArt(`q-${n}`, 96),
});

const rg = (n: number, title: string, kind: string, year: number) => ({ mbid: `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`, title, kind, year });
const CAT_ARTIST = {
  found: true, off: false, name: "", mbid: "m-1", kind: "Person", area: "Harbourtown", beginYear: 1991, endYear: null, tags: ["dream pop", "indie folk", "synth-pop"],
  about: { text: "Mira Vale is a placeholder singer-songwriter from the Lens test harbour. Her records pair soft synthesisers with field recordings of ferries, rain and late trains, and her live shows are known for paper lanterns.", url: "https://en.wikipedia.org/wiki/Example" },
  photo: { image: placeholderArt("artist-photo", 640), author: "A. Placeholder", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", pageUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg" },
  releases: [rg(1, "Night Market", "Album", 2025), rg(2, "Copper Skyline", "Single", 2024), rg(3, "Echo Field", "Album", 2022), rg(4, "Lanterns", "EP", 2020), rg(5, "First Light", "Album", 2017), rg(6, "Ferry Songs", "EP", 2015)],
  sourceUrl: "https://musicbrainz.org/artist/example", note: null,
};
const CAT_ALBUM = {
  found: true, off: false, title: "", artist: "", mbid: "00000000-0000-0000-0000-000000000003", kind: "Album", date: "2022-05-13", year: 2022, discs: 1, tags: ["dream pop"],
  tracks: ["Welcome Home", "Glass Canyon", "Signal Fires", "Undertow", "Paper Moon", "Northbound", "Glasshouse", "Last Ferry"].map((title, i) => ({ disc: 1, n: i + 1, title, lengthMs: 180_000 + i * 13_000 })),
  sourceUrl: "https://musicbrainz.org/release-group/example", note: null,
};

const handlers: Record<string, (a: any) => any> = {
  music_config_get: () => ({
    enabled: true, priority: ["spotify", "applemusic"], deny: ["teams"], allowOnly: [], miniPlayer: "dock", themeFollows: true, themeIntensity: 0.6,
    restoreDelayS: 20, lyrics: true, lyricsLrclib: true, lyricsFolder: null, lyricsOffsetMs: 0, windowStyle: "expanded", dither: true,
    sceneReactive: false, history: true, lastfm: false, artTint: scene !== "np-theme-accent" && p.get("art") !== "0", immersiveIdleS: 3, immersiveGlow: scene.includes("glow"), immersiveLyrics: true,
    lyricsTranslate: scene.includes("both"), lyricsTranslateTo: "French", lyricsView: scene.includes("both") ? "both" : "original", discord: false, discordAppId: "", discordPrivate: false,
    discordShowProgress: true, setupDone: !scene.includes("setup"), remoteIdleMin: 10, soundGlow: true, levelMeter: true, desktopLyrics: false,
    catalog: !scene.includes("nocat"),
    // Appearance (?bg=, ?size=, ?font=, ?cover=, ?rows=) for the looks shots.
    lookBackground: p.get("bg") ?? "art", lookSize: p.get("size") ?? "normal", lookFont: p.get("font") ?? "lens", lookCover: p.get("cover") ?? "rounded",
    lookRows: p.get("rows") ?? "comfortable", lookRail: p.get("rail") !== "0", lookQueue: p.get("queue") !== "0", liveVisual: p.get("live") !== "0",
  }),
  // "Fill in artist and album pages": placeholder answers shaped like MusicBrainz / Wikipedia ones.
  music_catalog_artist: (a) => (scene.includes("nocat") ? { ...CAT_ARTIST, found: false, off: true } : { ...CAT_ARTIST, name: a?.name ?? "" }),
  music_catalog_album: (a) => (scene.includes("nocat") ? { ...CAT_ALBUM, found: false, off: true } : { ...CAT_ALBUM, title: a?.album ?? "", artist: a?.artist ?? "" }),
  music_catalog_cover: (a) => placeholderArt(`rg-${a?.mbid ?? ""}`, 250),
  music_lyrics_offset: () => ({ songMs: 0, key: "0123456789abcdef0123456789abcdef" }),
  music_lyrics_nudge: (a) => ({ songMs: (a?.steps ?? 0) * 500, key: "0123456789abcdef0123456789abcdef" }),
  music_translation_get: () => null,
  music_discord_status: () => ({ status: "Off", pipes: ["\\\\.\\pipe\\discord-ipc-0"] }),
  music_glow_level: () => 0.5,
  // Tester mode scene: Lens Remote on with a pairing code waiting, Equalizer APO installed.
  music_remote_status: () => scene === "card-tester"
    ? { on: true, pairUrl: "http://192.168.1.20:43120/pair?t=" + "0123456789abcdef".repeat(4), address: "192.168.1.20:43120", phones: 0, idleMin: 10, note: null }
    : { on: false, pairUrl: null, address: "", phones: 0, idleMin: 10, note: null },
  music_eq_status: () => ({
    installed: scene === "card-tester", configDir: scene === "card-tester" ? "C:\\Program Files\\EqualizerAPO\\config" : null, active: scene === "card-tester" ? "bass" : "",
    presets: [["flat", "Flat"], ["bass", "More bass"], ["vocal", "Clear voices"], ["treble", "More treble"], ["night", "Late night (softer peaks)"]], bands: [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000],
  }),
  music_config_set: (a) => a.config,
  music_now: () => SAMPLE,
  music_control: () => true,
  music_lyrics: () => ({ found: true, synced: true, instrumental: false, lines: long ? LONG : LYRICS, source: "lrclib", sourceUrl: "https://lrclib.net/api/get/1", note: null }),
  // Like a real PC's history: songs, plus browser videos that Lens Music should leave out.
  music_history: () => [
    { title: "Harbour Lights [From Lens: Original Score]", artist: "The Placeholders", album: "Lens Sessions, Vol. 1", sourceLabel: "Spotify", durationMs: 224_000, atMs: T0 },
    { title: "this video proves placeholders are real", artist: "", album: "", sourceLabel: "Google Chrome", durationMs: 85_000, atMs: T0 - 2.9e6 },
    { title: "\u{1F3AE}", artist: "Sample Streamer", album: "", sourceLabel: "Google Chrome", durationMs: 54_000, atMs: T0 - 3.0e6 },
    { title: "Glass Canyon", artist: "Mira Vale", album: "Echo Field", sourceLabel: "Spotify", durationMs: 201_000, atMs: T0 - 7.2e6, art: placeholderArt("glass-canyon", 96) },
    { title: "Lecture 4 — Signals", artist: "Open Course", album: "", sourceLabel: "Microsoft Edge", durationMs: 2_700_000, atMs: T0 - 7.3e6 },
    { title: "Slow Static", artist: "North Arcade", album: "Low Orbit", sourceLabel: "Spotify", durationMs: 188_000, atMs: T0 - 7.5e6, art: placeholderArt("slow-static", 96) },
    { title: "Paper Tides", artist: "The Placeholders", album: "Lens Sessions, Vol. 1", sourceLabel: "Spotify", durationMs: 236_000, atMs: T0 - 7.8e6 },
    { title: "Copper Skyline", artist: "Mira Vale & North Arcade", album: "Copper Skyline – Single", sourceLabel: "Spotify", durationMs: 175_000, atMs: T0 - 8.1e6, art: placeholderArt("copper", 96) },
    { title: "Night Ferry", artist: "Harbour Choir", album: "Crossings (Deluxe)", sourceLabel: "Spotify", durationMs: 262_000, atMs: T0 - 8.4e6 },
    { title: "Lantern", artist: "North Arcade", album: "Low Orbit", sourceLabel: "Spotify", durationMs: 214_000, atMs: T0 - 8.7e6, art: placeholderArt("lantern", 96) },
    { title: "Westerly", artist: "The Placeholders", album: "Fundamentals, Vol. 2", sourceLabel: "Spotify", durationMs: 209_000, atMs: T0 - 9.0e6 },
    { title: "Welcome Home", artist: "Mira Vale", album: "Echo Field", sourceLabel: "Spotify", durationMs: 0, atMs: T0 - 9.3e6 },
    { title: "Bittersweet Hours", artist: "Harbour Choir and The Long-Named Ensemble", album: "Crossings (Deluxe)", sourceLabel: "Spotify", durationMs: 247_000, atMs: T0 - 9.6e6, art: placeholderArt("bitter", 96) },
    { title: "Short Clip", artist: "Someone", album: "", sourceLabel: "YouTube", durationMs: 40_000, atMs: T0 - 9.9e6 },
    { title: "Glass Canyon", artist: "Mira Vale", album: "Echo Field", sourceLabel: "Spotify", durationMs: 201_000, atMs: T0 - 8.64e7, art: placeholderArt("glass-canyon", 96) },
    { title: "Lantern", artist: "North Arcade", album: "Low Orbit", sourceLabel: "Spotify", durationMs: 214_000, atMs: T0 - 9e7, art: placeholderArt("lantern", 96) },
    { title: "Glass Canyon", artist: "Mira Vale", album: "Echo Field", sourceLabel: "Spotify", durationMs: 201_000, atMs: T0 - 1.7e8 },
    { title: "Harbour Lights [From Lens: Original Score]", artist: "The Placeholders, Mira Vale & North Arcade", album: "Lens Sessions, Vol. 1", sourceLabel: "Spotify", durationMs: 224_000, atMs: T0 - 1.8e8, art: placeholderArt("harbour-lights", 96) },
  ],
  music_spotify_status: () => ({ connected: spotify, clientId: spotify ? "0123456789abcdef0123456789abcdef" : null, redirectUri: "http://127.0.0.1:43117/callback", redirectUris: ["http://127.0.0.1:43117/callback", "http://127.0.0.1:43118/callback", "http://127.0.0.1:43119/callback"],
    scopes: [["user-read-playback-state", "See what's playing and your queue"], ["user-modify-playback-state", "Play, pause, skip and add to your queue"], ["playlist-read-private", "List your playlists in the sidebar"], ["user-library-modify", "Save (like) a track when you ask"]] }),
  music_spotify_queue: () => ({
    current: track(0, "Harbour Lights", "The Placeholders", "Lens Sessions, Vol. 1", 224_000),
    items: [
      track(1, "Glass Canyon", "Mira Vale", "Echo Field", 201_000),
      track(2, "Slow Static", "North Arcade", "Low Orbit", 188_000, true),
      track(3, "Paper Tides", "The Placeholders", "Lens Sessions, Vol. 1", 236_000),
      track(4, "Copper Skyline", "Mira Vale & North Arcade", "Copper Skyline – Single", 175_000),
      track(5, "Night Ferry", "Harbour Choir", "Crossings (Deluxe)", 262_000, true),
      track(6, "Lantern", "North Arcade", "Low Orbit", 214_000),
    ],
  }),
  music_spotify_playlists: () => [
    { uri: "spotify:playlist:p1", name: "Favourite Songs", owner: "You", count: 312, image: placeholderArt("pl-1", 64) },
    { uri: "spotify:playlist:p2", name: "Late Night Focus", owner: "You", count: 48, image: placeholderArt("pl-2", 64) },
    { uri: "spotify:playlist:p3", name: "Heavyweight D&B", owner: "You", count: 91, image: placeholderArt("pl-3", 64) },
  ],
  music_lastfm_status: () => ({ connected: false, pending: false, username: null }),
  music_level: () => 0.4,
  get_quick_state_cmd: () => ({ volume: 62, muted: false, brightness: 80, nightLightEnabled: false, nightLightWarmth: 40 }),
};

export async function invoke<T = any>(cmd: string, args?: any): Promise<T> {
  if (cmd in handlers) return handlers[cmd](args) as T;
  return baseInvoke<T>(cmd, args);
}
