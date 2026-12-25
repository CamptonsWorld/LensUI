// The short list of commands Lens search reads by itself (src/utils/nlActionRouter.ts): whole phrases
// only, because it once took "3 screen setup" as "dim the screen to 5%" and ran it on Enter.
import { describe, expect, mock, test } from "bun:test";

const calls: { cmd: string; args?: Record<string, unknown> }[] = [];
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => (calls.push({ cmd, args }), null),
  convertFileSrc: (p: string) => p,
  transformCallback: () => 0,
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {} }));

const { executeNaturalLanguagePlan, parseNaturalLanguageActions } = await import("../utils/nlActionRouter");
const labels = (q: string) => parseNaturalLanguageActions(q).map((a) => a.label);

describe("the older command list", () => {
  test("reads what people type for it", () => {
    for (const [say, label] of [
      ["mute", "Mute Master Volume"],
      ["unmute the volume", "Unmute Master Volume"],
      ["mute everything", "Mute Master Volume"],
      ["mute chrome", "Mute chrome"],
      ["please unmute Spotify", "Unmute spotify"],
      ["brightness 40%", "Brightness → 40%"],
      ["40% brightness", "Brightness → 40%"],
      ["set the brightness to 40 percent", "Brightness → 40%"],
      ["screen 40%", "Brightness → 40%"],
      ["volume 80", "Volume → 80%"],
      ["80% volume", "Volume → 80%"],
      ["night light on", "Night Light → 55%"],
      ["turn off the night light", "Night Light Off"],
      ["nightlight 60%", "Night Light → 60%"],
      ["tile windows", "Smart Organize Windows"],
      ["organize my windows", "Smart Organize Windows"],
      ["tile grid", "Tile 2×2 Quad Grid"],
      ["tile my windows in three columns", "Tile 3 Columns"],
      ["split window", "Tile 50/50 Split"],
      ["focus stack", "Tile Master-Stack"],
      ["80% opacity", "Window Opacity → 80%"],
      ["glass 60%", "Window Opacity → 60%"],
      ["sharp corners", "Window Roundness → 4px"],
      ["12px corners", "Window Roundness → 12px"],
      ["catppuccin theme", "Catppuccin Mocha Theme"],
      ["use the nord colours", "Nord Frost Theme"],
      ["theme dracula", "Dracula Glass Theme"],
      ["next desktop", "Next Desktop"],
      ["desktop left", "Previous Desktop"],
      ["new desktop", "New Virtual Desktop"],
      ["pause", "Play / Pause Media"],
      ["play music", "Play / Pause Media"],
      ["next track", "Next Track"],
      ["previous song", "Previous Track"],
      ["hide the taskbar", "Hide Windows Taskbar"],
      ["show taskbar", "Show Windows Taskbar"],
    ] as const) {
      expect(labels(say), say).toEqual([label]);
    }
    expect(labels("mute chrome, 40% brightness and tile split")).toEqual(["Mute chrome", "Brightness → 40%", "Tile 50/50 Split"]);
  });

  test("a search that only has a command's words in it stays a search", () => {
    for (const q of [
      "3 screen setup", "3 screens", "mute notifications", "mute my microphone", "mute me", "mute this tab", "set a hot corner", "round corners css", "corner desk 60",
      "reptile", "tile", "tile calculator", "organize windows folder", "snap window", "new desktop wallpaper", "new desktop computer", "next desktop pc",
      "hide the search box on the taskbar", "taskbar show seconds", "100 glass bottles", "glass 60", "stained glass", "opacity", "paper", "windows", "dracula", "theme", "dark theme park",
      "nord vpn", "midnight mode", "night light", "is night light on", "night light app", "warmth", "resume", "resume template", "play", "play chess", "pause for thought",
      "volume 140%", "sound 40", "audio 24", "7 volume box set", "brightness", "bright 90 bulbs", "how do i mute chrome", "next songs to learn",
    ]) {
      expect(labels(q), q).toEqual([]);
    }
  });

  test("half of what was asked is never a plan", () => {
    expect(labels("mute chrome and book a flight")).toEqual([]);
    expect(labels("brightness 40%, then write my essay")).toEqual([]);
  });

  test("it says what it did in Lens's name", async () => {
    calls.length = 0;
    const plan = parseNaturalLanguageActions("volume 30");
    expect(await executeNaturalLanguagePlan("volume 30", plan, {} as never, () => {})).toEqual(["Volume set to 30%"]);
    expect(calls[0]).toEqual({ cmd: "set_volume_cmd", args: { level: 30 } });
    expect(calls.find((c) => c.cmd === "push_notification_cmd")?.args).toMatchObject({ title: "Lens", appName: "Lens", body: "Volume set to 30%" });
  });
});
