// Picks: a short list chosen by hand for the Overview's right column. Lens has no telemetry, so
// nothing in the store is ranked by how many people use it; this list is what we would show a
// friend. Every id must exist in its catalogue (store.test.ts checks), and every line is a short
// label of what you get, true to the app's or plugin's own page.

export interface Pick {
  kind: "app" | "plugin";
  id: string;
  /** One short line, at most 30 characters, no full stop. Shorter beside an Update pill. */
  line: string;
}

export const PICKS: Pick[] = [
  { kind: "app", id: "artcraft", line: "AI art and video, by storytold" },
  { kind: "plugin", id: "now-playing", line: "The song playing now" },
  { kind: "app", id: "ollama", line: "AI models on your PC" },
  { kind: "plugin", id: "pomodoro", line: "Focus for 25, rest for 5" },
  { kind: "app", id: "obs-studio", line: "Record and stream" },
];
