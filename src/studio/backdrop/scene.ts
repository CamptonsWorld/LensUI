/**
 * "Backdrop" Playground scene: any Backdrop Lab look as the live Lens wallpaper.
 *
 * Same engine and state object as the Lab (the wallpaper receives the share code by reference in
 * its scene settings, never a re-encoded video), so what you see in the Lab is what plays.
 *
 * Courtesy: 30 fps cap, adaptive resolution, the runner's pause rules (covered desktop,
 * fullscreen/games, battery), reduced motion → still frame, wall-clock motion that resumes from the
 * same moment, crossfades on every change, and a kept frame while the GPU context is restored.
 */
import { invoke } from "@tauri-apps/api/core";
import { sunPosition } from "../../playground/living/astro";
import { previewTime, readLiving, resolveLocation } from "../../playground/living/settings";
import { currentWeather } from "../../playground/living/weather";
import { listen } from "@tauri-apps/api/event";
import { WORLDS_ON } from "../../features";
import type { InputState, Palette, PointerSample, SceneInstance, SceneModule, SceneOptions, SettingField } from "../../playground/types";
import { normaliseOptions } from "../../playground/types";
import {
  BackdropRenderer,
  LoopClock,
  allPresets,
  applyReactions,
  artCanvas,
  besideWorld,
  cssGradient,
  decodeState,
  evenStops,
  evolve,
  keepOnly,
  keyframeState,
  loadWorld,
  packPalette,
  playlistIndex,
  presetById,
  rgbToHex,
  rowOf,
  turnNumber,
  withWorld,
  worldAt,
  worldNow,
  HERO_PRESET_ID,
  type BackdropState,
  type Keyframes,
  type Desk,
  type Reactions,
  type World,
  type WorldPixels,
  type WorldTurn,
  WORLDS,
} from "./engine";

import { goesOutside, likeOutside } from "./outside";

export const BACKDROP_SCENE_ID = "backdrop";

/** Presets offered in the wallpaper card (the Lab has the full list). */
const CARD_PRESETS = [
  "lens-nebula",
  "lens-obsidian-glow",
  "soft-lagoon",
  "soft-peach-mist",
  "light-gallery-beam",
  "light-edge-of-night",
  "nature-polar-curtain",
  "nature-moon-sea",
  "nature-afternoon-wall",
  "pattern-midnight-tiles",
  "glass-amethyst",
  "glass-night-drive",
];

const rgbHex = (c: { r: number; g: number; b: number }) => rgbToHex([c.r / 255, c.g / 255, c.b / 255]);

/** Resolves the state a set of scene options asks for (pure; exported for tests). */
export function resolveBackdrop(o: SceneOptions, palette: Palette | null): BackdropState {
  let s: BackdropState | null = null;
  if (o.preset === "custom" && typeof o.code === "string" && o.code) s = decodeState(o.code);
  if (!s) s = (presetById(String(o.preset)) ?? presetById(HERO_PRESET_ID)!).state;
  if (o.followTheme && palette) {
    s = { ...s, stops: evenStops(packPalette(rgbHex(palette.base), rgbHex(palette.accent), !palette.dark)) };
  }
  return s;
}

/** Keyframes travel in the `keys` text option as JSON { morning: code, … }. */
function parseKeyframes(text: unknown): Keyframes | null {
  if (typeof text !== "string" || !text) return null;
  try {
    const raw = JSON.parse(text) as Record<string, string>;
    const out: Keyframes = {};
    for (const k of ["morning", "noon", "evening", "night"] as const) {
      const st = raw[k] ? decodeState(raw[k]) : null;
      if (st) out[k] = st;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/** Where a wallpaper page's screen stands (surfaces/screenNumber.ts fills it in when there are several). */
export interface OwnDesk extends Desk {
  /** The main screen, counted from the left. */
  main: number;
  /** The key a world is given to this screen by. */
  key: string;
}

export function deskIn(o: SceneOptions): OwnDesk | null {
  return o.desk ? (JSON.parse(String(o.desk)) as OwnDesk) : null;
}

/** The world these options bring in place of the look's own: the one whose turn it is, or the one
 *  for this screen. */
export function worldOfNow(o: SceneOptions, now: Date, worlds = WORLDS_ON): string | null {
  if (!worlds) return null;
  const own = resolveBackdrop(o, null).world?.id;
  const rotates = o.worlds === "day" || o.worlds === "hour";
  const turns = rotates ? turnNumber(now, o.worlds as WorldTurn) - (Number(o.worldsSince) || 0) : 0;
  const desk = deskIn(o);
  const beside = desk ? desk.at - desk.main : 0;
  if (beside && o.worldsEach) {
    const given = WORLDS.find((w) => w.id === givenWorlds(o)[desk!.key])?.id;
    if (given) return worldAt(turns, given);
    // The main screen counts as 0, the others from the left.
    return own || rotates ? worldAt(turns, own, beside < 0 ? desk!.at + 1 : desk!.at) : null;
  }
  const main = rotates ? worldAt(turns, own) : own;
  const here = main && besideWorld(main, beside);
  return here && (rotates || here !== own) ? here : null;
}

/** The worlds somebody gave to a screen, by the screen's key, from the options they are saved in. */
export function givenWorlds(o: SceneOptions): Record<string, string> {
  try {
    const all: unknown = JSON.parse(String(o.screenWorlds || "{}"));
    return Object.fromEntries(Object.entries(all ?? {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}

/** True when a look these options ask for has a world that answers to the pointer. */
export function reactsToPointer(o: SceneOptions, worlds = WORLDS_ON): boolean {
  if (!worlds) return false;
  const own = resolveBackdrop(o, null);
  // One that comes in its turn, or that a screen was given, answers unless the look's own was told not to.
  const given = !!o.worldsEach && Object.keys(givenWorlds(o)).length > 0;
  if (given || worldOfNow(o, new Date(), worlds)) return own.world?.touch !== false;
  return [own, ...Object.values(parseKeyframes(o.keys) ?? {})].some((s) => !!s.world?.touch);
}

/** Lowest wallpaper resolution scale the adaptive step goes to (a weak GPU or software GL). */
const MIN_QUALITY = 0.25;

/** Pure: how a gap between two frames counts, for a scene asked to draw every `due` ms: 1 for slow,
 *  8 for very slow, -1 for on time, 0 for neither. Measured against the rate asked for: at the 15
 *  frames a second of the Light tier every frame used to count as slow. */
export function framePace(gap: number, due: number): -1 | 0 | 1 | 8 {
  if (gap >= 2000) return 0; // it was paused, or the PC slept
  if (gap > Math.max(90, due * 2.7)) return 8;
  if (gap > Math.max(50, due * 1.5)) return 1;
  return gap < Math.max(38, due * 1.15) ? -1 : 0;
}
/** How often the kept frame (shown if the GPU context is lost) is refreshed. */
export const KEEP_EVERY_MS = 3000;
/** How soon to ask again for a frame that couldn't be drawn yet. */
const RETRY_MS = 100;
/** A press that moved further than this, in CSS pixels, is a drag over the desktop and no click. */
const CLICK_PX = 6;

const WORLD_SETTINGS: SettingField[] = [
  {
    key: "worlds",
    label: "Rotate worlds",
    type: "choice",
    options: [
      { id: "off", label: "Off" },
      { id: "hour", label: "Every hour" },
      { id: "day", label: "Every day" },
    ],
    default: "off",
  },
  { key: "worldsSince", label: "When the first world came", type: "text", default: "", maxLength: 12 },
  { key: "worldsEach", label: "A different world on each screen", type: "toggle", default: false, hint: "Lens picks worlds for your other screens." },
  { key: "screenWorlds", label: "The worlds somebody gave to a screen", type: "text", default: "", maxLength: 1000 },
  // Never saved: every screen's own page fills it in (surfaces/screenNumber.ts).
  { key: "desk", label: "Where this screen stands", type: "text", default: "", maxLength: 300 },
];

/** How far the screens beside the main one see a world from the side, in radians for each screen. */
const FROM_THE_SIDE = 0.42;
/** What the pages of several screens tell each other: something in a world was touched. */
interface Touched {
  world: string;
  touch: string;
  /** When, in milliseconds since 1970. */
  at: number;
}
/** And where the pointer is on the screen `from`, counted from the left (0..1, y down), or that it left there. */
interface Pointed {
  from: number;
  pointer: [number, number] | null;
}
const TOUCHES = "lens.backdrop.touches";
/** Where the pointer is they tell at most this often. Worlds draw 12 pictures a second. */
const TELL_MS = 80;

export const backdropScene: SceneModule = {
  id: BACKDROP_SCENE_ID,
  name: "Backdrop Lab",
  blurb: "Your Backdrop Lab looks as a living wallpaper: gradients, light and glass, on a seamless loop.",
  interactive: false,
  reacts: (o) => reactsToPointer(o),
  calm: true,
  maxFps: 30,
  warmup: 1,
  settings: [
    {
      key: "preset",
      label: "Look",
      type: "choice",
      options: [{ id: "custom", label: "From Backdrop Lab" }, ...CARD_PRESETS.map((id) => ({ id, label: presetById(id)?.name ?? id }))],
      default: HERO_PRESET_ID,
    },
    { key: "code", label: "Backdrop code", type: "text", default: "", maxLength: 4000 },
    { key: "keys", label: "Time-of-day looks", type: "text", default: "", maxLength: 16000 },
    { key: "followTheme", label: "Follow theme colours", type: "toggle", default: false, hint: "Re-colour with the active theme pack; switching packs crossfades." },
    { key: "evolve", label: "Evolve slowly", type: "toggle", default: false, hint: "Drifts gently within the look's mood so it never quite repeats." },
    {
      key: "playlist",
      label: "Rotate looks",
      type: "choice",
      options: [
        { id: "off", label: "Off" },
        { id: "15", label: "Every 15 min" },
        { id: "60", label: "Every hour" },
      ],
      default: "off",
    },
    ...(WORLDS_ON ? WORLD_SETTINGS : []),
    { key: "timeOfDay", label: "Follow the time of day", type: "toggle", default: false, hint: "Follows the real Sun where you are (the Living themes location): brighter by day, warmer at golden hour, dimmer at night." },
    { key: "focusCalm", label: "Calm during Do Not Disturb", type: "toggle", default: true },
    { key: "warmWhenBusy", label: "Warm slightly when the PC is busy", type: "toggle", default: false },
    { key: "pulse", label: "Soft pulse on notifications", type: "toggle", default: false },
    { key: "albumColours", label: "Colours from what's playing", type: "toggle", default: false },
  ],
  create(ctx) {
    let opts = normaliseOptions(backdropScene, ctx.options);
    let palette = ctx.palette;
    let width = ctx.width;
    let height = ctx.height;
    let dpr = ctx.dpr;
    // Adaptive resolution: 0.25 … 1 of the device pixels (soft gradients hide it well; see step()).
    let quality = ctx.preview ? 1 : 0.5;
    const clock = new LoopClock(20);
    clock.time = ctx.preview ? 3 : 0;
    const startedAt = Date.now();
    let disposed = false;
    let renderer: BackdropRenderer | null = null;
    let fallback: CanvasRenderingContext2D | null = null;
    let base = resolveBackdrop(opts, palette);
    let keys = parseKeyframes(opts.keys);
    // With several screens: where this one stands. `desk` is null when each shows a world of its own.
    let stands: OwnDesk | null = null;
    let desk: OwnDesk | null = null;
    const findDesk = () => {
      stands = WORLDS_ON && !ctx.preview ? deskIn(opts) : null;
      desk = opts.worldsEach ? null : stands;
    };
    findDesk();
    const others = WORLDS_ON && !ctx.preview ? new BroadcastChannel(TOUCHES) : null;
    let applied = "";
    let lastLive = 0;
    let pulse = 0;
    // Adaptive resolution from the frame cadence the runner actually achieves.
    let slow = 0;
    let fast = 0;
    let lastStep = 0;
    let halfRate = false;
    let frameNo = 0;
    // While a world is on show: the size of its pixels. The canvas is then only as large as the art,
    // so none of the resolution steps above are needed.
    let pixels: WorldPixels | null = null;
    /** The size the canvas is shown at, in CSS pixels: a little over the screen's for a world. */
    let shown = { w: width, h: height };
    let retry = 0;
    /** Where the left button went down, while it is held. */
    let downAt: PointerSample | null = null;
    const react = { cpu: 0, focus: false, album: null as string[] | null };

    // The last good frame, kept small, shown if the GPU context is lost (driver reset, sleep, RDP).
    const parent = ctx.canvas.parentElement;
    let keep: HTMLCanvasElement | null = null;
    const snapshot = () => {
      if (!renderer || ctx.preview || !parent) return;
      if (!keep) {
        keep = document.createElement("canvas");
        keep.className = "bd-keep";
        keep.setAttribute("aria-hidden", "true");
        keep.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:none;pointer-events:none";
      }
      // Setting a canvas's size clears and reallocates it, so only when it changed. Pixel art is
      // small already, and is kept as it is.
      const share = pixels ? 1 : 4;
      const kw = Math.max(1, Math.round(ctx.canvas.width / share));
      const kh = Math.max(1, Math.round(ctx.canvas.height / share));
      if (keep.width !== kw) keep.width = kw;
      if (keep.height !== kh) keep.height = kh;
      showAs(keep, "100%");
      keep.getContext("2d")?.drawImage(ctx.canvas, 0, 0, kw, kh);
    };
    let lastKeep = -Infinity;
    let keepOn = false;
    const showKeep = (on: boolean) => {
      if (!keep || !parent) return;
      keepOn = on;
      if (on && !keep.isConnected) parent.append(keep);
      keep.style.display = on ? "block" : "none";
    };

    /** Shows a canvas over the whole screen: pixel by pixel for a world, at its `usual` size for a look. */
    const showAs = ({ style }: HTMLCanvasElement, usual: string) => {
      style.width = pixels ? `${shown.w}px` : usual;
      style.height = pixels ? `${shown.h}px` : usual;
      style.imageRendering = pixels ? "pixelated" : "";
    };
    const sizeCanvas = () => {
      const { canvas } = ctx;
      if (pixels) {
        const art = artCanvas(width, height, pixels, window.devicePixelRatio || 1);
        shown = art.css;
        if (canvas.width !== art.w) canvas.width = art.w;
        if (canvas.height !== art.h) canvas.height = art.h;
      } else {
        shown = { w: width, h: height };
        canvas.width = Math.max(1, Math.round(width * dpr * quality));
        canvas.height = Math.max(1, Math.round(height * dpr * quality));
      }
      showAs(canvas, "");
    };
    sizeCanvas();

    try {
      if (ctx.noGpu) throw new Error("software GPU: the 2D stand-in");
      renderer = new BackdropRenderer(ctx.canvas, {
        preserve: false,
        onLost: () => showKeep(true),
        onRestored: () => {
          renderer?.replace(target());
          draw();
        },
        onPixels: (next) => {
          pixels = next;
          sizeCanvas();
        },
      });
    } catch {
      renderer = null;
      fallback = ctx.canvas.getContext("2d");
    }

    /** The world on show in its turn. The last one stays until the next one's file is here. */
    let guest: World | null = null;
    let asked = "";
    /** Brings the world whose turn it is. True while its file is on the way and there is no last one. */
    const bringWorld = (): boolean => {
      const id = worldOfNow(opts, new Date());
      const world = id ? worldNow(id) : null;
      if (!id) guest = null;
      else if (world && world !== guest) {
        // The last one is still needed while the two crossfade.
        if (!ctx.preview) keepOnly(id, guest?.header.id ?? id);
        guest = world;
      } else if (world === null) void loadWorld(id); // Couldn't be read. Asks again after a while.
      else if (!world && asked !== id) {
        asked = id;
        void loadWorld(id).then(() => {
          if (disposed) return;
          apply(1200);
          draw();
        });
      }
      return world === undefined && !guest;
    };

    /** Whether the light or the weather outside may change the picture, as it was last put together. */
    let outside = false;
    const target = (): BackdropState => {
      let s = base;
      const now = Date.now();
      if (keys) {
        const d = new Date();
        s = keyframeState(keys, d.getHours() + d.getMinutes() / 60) ?? s;
      }
      if (opts.playlist !== "off") {
        const list = [base, ...CARD_PRESETS.map((id) => presetById(id)!.state).filter((p) => p.mode !== base.mode).slice(0, 5)];
        s = list[playlistIndex(startedAt, now, Number(opts.playlist) || 15, list.length)] ?? s;
      }
      // The next place on a line stands under the same sky, however that was chosen.
      if (guest) s = rowOf(s.world?.id)?.includes(guest.header.id) ? { ...s, world: { ...s.world!, id: guest.header.id } } : withWorld(s, guest, true);
      if (desk && s.world && !rowOf(s.world.id)) s = { ...s, world: { ...s.world, yaw: s.world.yaw + (desk.at - desk.main) * FROM_THE_SIDE } };
      if (opts.evolve) s = evolve(s, (now - startedAt) / 60000, 0.5, s.seed);
      // A world has a light of its own to follow the Sun with.
      if (opts.timeOfDay && s.world) s = { ...s, world: { ...s.world, light: "outside" } };
      outside = goesOutside(s);
      s = likeOutside(s);
      let sun: number | null = null;
      let weather: Reactions["weather"] = null;
      if (opts.timeOfDay && !s.world) {
        // The real Sun where you are, through Living Themes' public helpers (docs/LIVING_THEMES.md):
        // the same location setting and time-lapse preview as Sky. sin(altitude) is −1…1.
        const d = previewTime() ?? new Date();
        const { latitude, longitude } = resolveLocation(readLiving(), d);
        sun = Math.sin((sunPosition(d, latitude, longitude).altitude * Math.PI) / 180);
        // Live weather only when the person turned it on for Living themes (Open-Meteo, cached).
        const living = readLiving();
        if (living.weather.online) {
          const w = currentWeather(living);
          weather = (["clear", "cloudy", "rain", "snow", "storm"] as const).find((k) => k === w) ?? null;
        }
      }
      return applyReactions(s, {
        cpu: opts.warmWhenBusy ? react.cpu : 0,
        focus: !!opts.focusCalm && react.focus,
        sun,
        weather,
        album: opts.albumColours ? react.album : null,
      });
    };

    const drawFallback = () => {
      if (!fallback) return;
      // No WebGL2: a still gradient made from the same stops (never a blank desktop).
      const g = fallback.createLinearGradient(0, 0, ctx.canvas.width * 0.3, ctx.canvas.height);
      for (const st of base.stops) g.addColorStop(st.pos, st.color);
      fallback.fillStyle = g;
      fallback.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.canvas.style.background = cssGradient(base);
    };

    // Paused or still (reduced motion): changes must land in the very next (and maybe only) frame.
    const live = () => performance.now() - lastStep < 500;
    const apply = (fadeMs: number) => {
      if (bringWorld()) return;
      if (!live()) fadeMs = 0;
      const s = target();
      const key = JSON.stringify(s);
      if (key === applied) return;
      applied = key;
      clock.loop = s.loop;
      if (renderer) {
        if (fadeMs > 0) renderer.setState(s, { fadeMs });
        else renderer.replace(s);
      } else drawFallback();
    };
    renderer?.setDesk(desk);
    if (desk) clock.time = (Date.now() / 1000) % base.loop;
    // When a world is on its way, the first picture waits for it.
    if (renderer && !bringWorld()) {
      try {
        // Where looks compile in the background, the first one does too: the wallpaper appears a
        // moment later instead of the page stalling while the GPU builds it.
        if (renderer.compilesInBackground) renderer.setState(target());
        else renderer.replace(target());
        applied = JSON.stringify(target());
        clock.loop = base.loop;
      } catch {
        renderer.dispose();
        renderer = null;
        fallback = ctx.canvas.getContext("2d");
      }
    }
    if (!renderer) drawFallback();

    // System reactions (each opt-in, all local).
    const unsubs: Promise<() => void>[] = [];
    let poll = 0;
    if (!ctx.preview) {
      unsubs.push(listen("lens://notification", () => opts.pulse && (pulse = 1)).catch(() => () => {}));
      unsubs.push(
        listen<{ artwork?: string | null }>("lens://music/now", (e) => {
          if (!opts.albumColours || !e.payload?.artwork) return;
          import("../../music/art")
            .then(({ samplePalette }) => samplePalette(e.payload.artwork!))
            .then((p) => {
              react.album = p.slice(0, 5).map((x) => rgbToHex([x.color.r / 255, x.color.g / 255, x.color.b / 255]));
            })
            .catch(() => {});
        }).catch(() => () => {})
      );
      poll = window.setInterval(() => {
        // Paused, covered, hidden or a still frame: step() isn't running, so nothing would use
        // the answer. Ask nothing until the wallpaper is moving again.
        if (!live()) {
          // A picture that stands still changes its world, its light and its weather, too.
          if (outside || (guest && guest.header.id !== worldOfNow(opts, new Date()))) {
            apply(0);
            draw();
          }
          return;
        }
        if (opts.warmWhenBusy) invoke<{ cpuUsage: number }>("get_telemetry_cmd").then((t) => (react.cpu = (Number(t?.cpuUsage) || 0) / 100)).catch(() => {});
        if (opts.focusCalm) invoke<{ active: boolean }>("get_dnd_status_cmd").then((d) => (react.focus = !!d?.active)).catch(() => {});
      }, 5000);
    }

    /** The pointer while another screen has it. */
    let elsewhere: Pointed | null = null;
    let told: Pointed["pointer"] = null;
    let toldAt = 0;
    /** Tells the other screens where the pointer is, so that heads turn to it there, too. */
    const tell = (pointer: Pointed["pointer"]) => {
      const now = performance.now();
      if (!stands || (pointer?.[0] === told?.[0] && pointer?.[1] === told?.[1]) || (pointer && now - toldAt < TELL_MS)) return;
      [told, toldAt] = [pointer, now];
      others?.postMessage({ from: stands.at, pointer } satisfies Pointed);
    };
    /** Hands the pointer to the world. A press that stays in place is a click; dragging a selection
     *  over the desktop is none. What it touches happens on the other screens, too. */
    const touch = (input: InputState) => {
      for (const e of input.events) {
        if (e.button !== 0) continue;
        if (e.kind === "up" && downAt && Math.hypot(e.x - downAt.x, e.y - downAt.y) < CLICK_PX) {
          // It counts where it landed: by now the pointer may be on another screen.
          renderer?.pointAt([e.x / shown.w, e.y / shown.h]);
          const touched = renderer?.press();
          const world = renderer?.current?.world?.id;
          if (touched && world && desk) others?.postMessage({ world, touch: touched, at: Date.now() } satisfies Touched);
        }
        downAt = e.kind === "down" ? e : null;
      }
      const at: Pointed["pointer"] = input.inside ? [input.x / shown.w, input.y / shown.h] : null;
      renderer?.pointAt(at, elsewhere?.pointer && stands ? [elsewhere.from - stands.at + elsewhere.pointer[0], elsewhere.pointer[1]] : null);
      tell(at);
    };
    if (others) {
      others.onmessage = ({ data }: MessageEvent<Touched | Pointed>) => {
        if ("pointer" in data) {
          // The screen it left may say so after the one it went to has spoken.
          if (data.pointer || elsewhere?.from === data.from) elsewhere = data;
          return;
        }
        const world = renderer?.current?.world?.id;
        if (desk && world && (world === data.world || rowOf(world)?.includes(data.world))) renderer?.play(data.touch, (Date.now() - data.at) / 1000);
      };
    }

    /** Draws the next frame, unless it would look like the one on show. */
    const draw = () => {
      if (disposed || !renderer || !renderer.needsDraw(clock.time)) return;
      if (!renderer.render(clock.time)) {
        // The look is still being built, or the world's file is on its way. A wallpaper that stands
        // still gets no other frame, so this one is asked for again.
        if (!retry && !renderer.isLost) {
          retry = window.setTimeout(() => {
            retry = 0;
            draw();
          }, RETRY_MS);
        }
        return;
      }
      if (keepOn) showKeep(false);
      if (ctx.preview) return;
      // One kept frame every few seconds (it used to be copied on every frame of every third second).
      const now = performance.now();
      if (now - lastKeep >= KEEP_EVERY_MS) {
        lastKeep = now;
        snapshot();
      }
    };

    const instance: SceneInstance = {
      step(_dt, input) {
        const now = performance.now();
        if (lastStep && !ctx.preview && !pixels) {
          // Adaptive resolution and rate from the cadence the runner actually achieves. A weak GPU
          // (or software rendering) steps down fast: 6 very slow frames drop a quarter of the
          // resolution, down to 0.25; still slow at the floor, it draws every other frame (≈15 fps).
          const gap = now - lastStep;
          const pace = framePace(gap, ctx.frameMs?.() ?? 1000 / 30);
          if (pace > 0) slow += pace;
          else if (pace < 0) fast++;
          if (slow > 45 && quality > MIN_QUALITY) {
            quality = Math.max(MIN_QUALITY, quality - 0.25);
            slow = fast = 0;
            sizeCanvas();
          } else if (slow > 45 && !halfRate) {
            halfRate = true;
            slow = fast = 0;
          } else if (fast > 90) {
            if (halfRate) halfRate = false;
            else if (quality < 1) {
              quality = Math.min(1, quality + 0.125);
              sizeCanvas();
            }
            slow = fast = 0;
          }
        }
        lastStep = now;
        clock.tick(desk && renderer?.current?.world ? Date.now() / 1000 : undefined);
        renderer?.live();
        // Re-evaluate the living layers every 2 s (cheap), crossfading real changes.
        if (now - lastLive > 2000) {
          lastLive = now;
          apply(opts.evolve ? 2000 : 1200);
        }
        pulse = Math.max(0, pulse - 0.02);
        if (renderer) {
          renderer.setPulse(pulse);
          renderer.setCursor(input.x / Math.max(1, width), input.y / Math.max(1, height), 0);
          touch(input);
        }
      },
      render() {
        if (disposed) return;
        if (!renderer) return drawFallback();
        if (halfRate && !pixels && frameNo++ % 2 === 1) return;
        draw();
      },
      resize(w, h, d) {
        width = w;
        height = h;
        dpr = d;
        sizeCanvas();
        if (!renderer) drawFallback();
      },
      setPalette(p) {
        palette = p;
        if (opts.followTheme) {
          base = resolveBackdrop(opts, palette);
          apply(600);
        }
      },
      setOptions(o) {
        opts = normaliseOptions(backdropScene, o);
        base = resolveBackdrop(opts, palette);
        keys = parseKeyframes(opts.keys);
        findDesk();
        renderer?.setDesk(desk);
        apply(600);
      },
      dispose() {
        disposed = true;
        others?.close();
        clearInterval(poll);
        clearTimeout(retry);
        unsubs.forEach((u) => u.then((f) => f()));
        keep?.remove();
        renderer?.dispose();
      },
    };
    return instance;
  },
};

/** The ids shown in the wallpaper card, for tests. */
export const BACKDROP_CARD_PRESETS = CARD_PRESETS;
export { allPresets };
