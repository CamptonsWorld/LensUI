// Lens Pets: the `pet-*` windows (docs/plans/pets.md, wave 2). A transparent canvas over one whole display,
// click-through everywhere except the pet: the page reports the pet's rectangle with `pet_set_hit_rect` (at
// least once a second; Rust drops a rect older than 3 s) and Rust lets the pointer through everywhere else.
//
// One owner for the pet's state: this surface. It keeps the latest facts from Rust (pet://env, pet://world,
// pet://settings), Lens Magic's presence (lens-magic:presence, and today's AI events until the harness emits
// presence everywhere), and asks src/pets/desk/controller.ts what to draw and how fast to run. The sprite loop
// runs at the level's budget (LEVEL_BUDGET), sleeps whenever the picture can't change by itself, and never
// runs while the pet is hidden, off, or the page is not visible.
//
// Pointer: press and drag the pet (the window keeps the pointer while it is held), let go and it falls to
// the nearest floor; a click opens the pet's menu; a quick double click pets it.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { PetEnv as RustPetEnv, PetWorldFacts, PetConfig } from "../types/generated";
import type { MagicPresence, PetEnv, PetSettings, PetSpec, PetWorld, Rect } from "../pets/types";
import { withPetDefaults } from "../pets/types";
import { drawPet, frameAt } from "../pets/art/render";
import { sanitizePetSpec } from "../pets/art/validate";
import { STARTER_PETS, starterById } from "../pets/art/starters";
import { AI_EVENT, presenceFromEvent } from "../pets/life/magicLink";
import { AWAY_MS } from "../pets/life/visibility";
import { NoticeQueue, newAttention, wants, type Notice } from "../pets/life/notices";
import { AGENTS_EVENT, agentsFromEvent, nextLapse, type AgentStatus } from "../pets/life/agentLink";
import { appCue, musicSignal, PERCH_EVENT, timerSignal, type AppSignals } from "../pets/life/apps";
import { PRESENCE_EVENT } from "../lensmagic/agent/presence";
import {
  createDesk, deskCommand, HEARTBEAT_MS, hitRect, menuActions, menuSize, placeMenu, sameRect, settleDown, setDeskPet, tickDesk, touchZone,
  type Desk, type DeskFrame, type DeskPointer, type DeskWorldFacts, type MenuAction,
} from "../pets/desk/controller";
import { PetMenu } from "../pets/desk/PetMenu";
import { PET_COMMANDS, type PetCommand } from "../pets/life/behaviour";
import { HERO_FRAME_URL, HERO_GLASS_URL } from "../browser/heroLogo";
import { useLensState } from "../hooks/useLensState";
import { screenPoint } from "../ui/screenPoint";
import { logFail, quiet } from "../failsafe/calls";
import "./PetSurface.css";

/** Two clicks closer than this are a pat, not two menu opens. */
const DOUBLE_MS = 280;
/** A press that moves further than this is a drag. */
const DRAG_PX = 4;
/** The menu closes by itself when the pointer has been away from it this long (presses elsewhere on the
 *  screen never reach a click-through window, so this stands in for "click outside"). */
const MENU_IDLE_MS = 6000;
/** How long a connected app's line from the pet chat stays over the pet. */
const SAID_MS = 7000;
/** How long a bubble stays (Settings > Pets > Bubble time). */
const saidMs = (s: PetSettings | null) => (s?.bubbleSeconds ? Math.min(20, Math.max(3, s.bubbleSeconds)) * 1000 : SAID_MS);
/** A pet that fades under the pointer is drawn this solid while the pointer rests on it. */
const HOVER_FADE = 0.18;

const NO_ENV: PetEnv = {
  fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false,
  onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0,
};

const toSettings = (c: PetConfig | null | undefined): PetSettings | null => (c ? withPetDefaults(c as Partial<PetSettings>) : null);

/** The adopted pet from the shelf, checked by the same gate as every import; a starter if it is missing or bad. */
async function loadPet(active: string | null): Promise<PetSpec> {
  if (active) {
    const shelf = await invoke<unknown[]>("pet_list").catch(() => [] as unknown[]);
    const raw = shelf.find((p) => !!p && typeof p === "object" && (p as { id?: unknown }).id === active);
    if (raw) {
      const r = sanitizePetSpec(raw);
      if ("spec" in r) return r.spec;
      console.warn(`[lens] pet: the adopted pet couldn't be read (${r.error}); showing a starter instead`);
    }
    const starter = starterById(active);
    if (starter) return starter;
  }
  return STARTER_PETS[0];
}

function worldOf(w: PetWorldFacts): DeskWorldFacts {
  return { width: w.width, height: w.height, scale: w.scale, work: w.work, dock: w.dock, topBar: w.topBar, windows: w.windows };
}

/** The Pet lab's map (docs/plans/pets.md §11.1): the floors and walls the pet sees, as hairlines. */
function mapKey(w: PetWorld): string {
  return [...w.floors.map((f) => `${f.kind}${Math.round(f.x)},${Math.round(f.y)},${Math.round(f.w)}`), ...w.walls.map((x) => `${x.side}${Math.round(x.x)},${Math.round(x.y)},${Math.round(x.h)}`), `h${Math.round(w.home.x)},${Math.round(w.home.y)}`].join("|");
}

const PetMap: React.FC<{ world: PetWorld }> = ({ world }) => (
  <svg className="pet-map" width="100%" height="100%" aria-hidden="true">
    {world.walls.map((w, i) => (
      <line key={`w${i}`} className="pet-map-wall" x1={w.x} y1={w.y} x2={w.x} y2={w.y + w.h} />
    ))}
    {world.floors.map((f, i) => (
      <g key={`f${i}`} className={`pet-map-floor is-${f.kind}`}>
        <line x1={f.x} y1={f.y - 1} x2={f.x + f.w} y2={f.y - 1} />
        <text x={f.x + 6} y={f.y - 6}>{f.kind === "ground" ? "Ground" : f.kind === "dock" ? "Dock" : f.kind === "topbar" ? "Top Bar" : "Window"}</text>
      </g>
    ))}
    <circle className="pet-map-home" cx={world.home.x} cy={world.home.y - 3} r={4} />
  </svg>
);

interface MenuState {
  open: boolean;
  rect: Rect & { side: "right" | "left" };
  actions: MenuAction[];
}

export const PetSurface: React.FC = () => {
  const { config, updateConfig } = useLensState();
  const canvas = useRef<HTMLCanvasElement>(null);
  const follow = useRef<HTMLDivElement>(null);
  const bubbleEl = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(STARTER_PETS[0].name);
  const [bubble, setBubble] = useState<string | null>(null);
  /** A connected app's line from the pet chat (pet://say), shown for a few seconds over any Magic bubble. */
  const [said, setSaid] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [note, setNote] = useState(false);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Who is drawn: the pet's sprite, or the Lens orb (settings.roamer). */
  const [orb, setOrb] = useState(false);
  const orbEl = useRef<HTMLDivElement>(null);
  /** The Pet lab is open (the map shows when asked). */
  const [lab, setLab] = useState({ on: false, map: false });
  const [mapWorld, setMapWorld] = useState<PetWorld | null>(null);

  // Everything the loop reads lives in one ref, so events and pointer handlers never re-render the page.
  const live = useRef({
    settings: null as PetSettings | null,
    env: NO_ENV,
    world: null as DeskWorldFacts | null,
    magic: null as MagicPresence | null,
    desk: null as Desk | null,
    pointer: {} as DeskPointer,
    hover: null as { x: number; y: number; down: boolean; since: number } | null,
    /** What the Lens apps are doing, as far as the pet may know (src/pets/life/apps.ts). */
    apps: {} as AppSignals,
    agents: [] as AgentStatus[],
    agentTimer: 0,
    musicSpot: null as { centre: number; width: number } | null,
    timersDone: 0,
    downloadsDone: null as Set<string> | null,
    note: false,
    /** The pet's box of the last frame drawn, logical px: where a touch landed (head or body). */
    petBox: null as Rect | null,
    frame: null as DeskFrame | null,
    menuRect: null as Rect | null,
    held: false,
    sent: { rect: null as Rect | null, held: false, at: 0 },
    drawn: null as { x: number; y: number; w: number; h: number } | null,
    bubble: null as string | null,
    ask: false,
    reduced: false,
    /** Behind the Dock, as last told to Rust (pet_layer). */
    behind: false,
    orb: false,
    labMap: false,
    mapKey: "",
    /** The Dock is showing (pet://dock); hidden, a pet on it sinks with it (pets.md §12.2). */
    dockShown: true,
    /** Notice bubbles waiting (pets.md §12.3), and who was asking for attention last time. */
    notices: new NoticeQueue(),
    asking: new Set<string>(),
    poke: () => {},
    report: (_force?: boolean) => {},
    takeSettings: (_c: PetConfig | null | undefined, _reload?: boolean) => {},
    closeMenu: () => {},
  });
  const cfgRef = useRef(config);
  cfgRef.current = config;

  // ------------------------------------------------------------------ the loop
  useEffect(() => {
    document.documentElement.classList.add("lens-pet-page");
    const L = live.current;
    let timer = 0;
    let raf = 0;
    let due = 0;
    let alive = true;

    const stop = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      timer = 0;
      raf = 0;
    };

    const sizeCanvas = () => {
      const c = canvas.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
        L.drawn = null;
      }
    };

    /** Sends the hit rect when it changed, when held changed, or when the heartbeat is due. */
    const report = (force = false) => {
      const f = L.frame;
      const rect = f?.box && !document.hidden ? hitRect(f.box, L.menuRect) : L.menuRect && !document.hidden ? hitRect(null, L.menuRect) : null;
      const now = performance.now();
      const s = L.sent;
      const changed = !sameRect(rect, s.rect) || L.held !== s.held;
      if (!changed && !(rect && (force || now - s.at >= HEARTBEAT_MS))) return;
      s.rect = rect;
      s.held = L.held;
      s.at = now;
      const r = rect ?? { x: 0, y: 0, w: 0, h: 0 };
      invoke("pet_set_hit_rect", { x: r.x, y: r.y, w: r.w, h: r.h, held: L.held }).catch(logFail("Pet", "report where the pet is"));
    };

    const paint = (f: DeskFrame) => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx || !L.desk) return;
      ctx.imageSmoothingEnabled = false;
      if (L.drawn) ctx.clearRect(L.drawn.x - 2, L.drawn.y - 2, L.drawn.w + 4, L.drawn.h + 4);
      L.drawn = null;
      const el = follow.current;
      if (!f.draw || !f.box) {
        if (el) el.style.visibility = "hidden";
        return;
      }
      const d = f.draw;
      if (L.orb) {
        // The Lens orb roams: the same engine, a squash-and-stretch body instead of a sprite (pets.md §11.4).
        const o = orbEl.current;
        if (o && o.dataset.pose !== d.pose) o.dataset.pose = d.pose;
        if (o) o.dataset.flip = d.flip ? "1" : "0";
      } else {
        const side = L.desk.spec.size * d.zoom;
        if (d.tilt) {
          // Carried: it hangs from the hand (the top of its box) and its feet trail behind.
          ctx.save();
          ctx.translate(d.x + side / 2, d.y);
          ctx.rotate((d.tilt * Math.PI) / 180);
          ctx.translate(-(d.x + side / 2), -d.y);
          drawPet(ctx, L.desk.spec, d.pose, d.frame, d.zoom, d.x, d.y, d.flip);
          ctx.restore();
          const m = Math.ceil(side * 0.4);
          L.drawn = { x: d.x - m, y: d.y - m, w: side + m * 2, h: side + m * 2 };
        } else {
          drawPet(ctx, L.desk.spec, d.pose, d.frame, d.zoom, d.x, d.y, d.flip);
          L.drawn = { x: d.x, y: d.y, w: side, h: side };
        }
        L.petBox = f.box;
      }
      if (el) {
        el.style.visibility = "visible";
        el.style.width = `${f.box.w}px`;
        el.style.height = `${f.box.h}px`;
        el.style.transform = `translate3d(${f.box.x}px, ${f.box.y}px, 0)`;
      }
      // Keep a one-line bubble on screen near the edges.
      const b = bubbleEl.current;
      if (b) {
        const bw = b.offsetWidth;
        const centre = f.box.x + f.box.w / 2;
        const left = Math.max(8, Math.min(centre - bw / 2, window.innerWidth - 8 - bw));
        b.style.left = `${Math.round(left - f.box.x)}px`;
      }
    };

    const schedule = (f: DeskFrame) => {
      stop();
      if (!alive || document.hidden || f.fps <= 0) return; // hidden, off or not visible: nothing runs
      if (f.sleepMs !== null) {
        if (Number.isFinite(f.sleepMs)) timer = window.setTimeout(poke, Math.min(f.sleepMs, 2_000_000_000));
        return;
      }
      const every = 1000 / f.fps;
      due = performance.now() + every;
      if (every > 50) {
        // Slow rates wake on a timer, then draw on the next frame: no 60 Hz callbacks for a 2-8 fps pet.
        timer = window.setTimeout(() => (raf = requestAnimationFrame(tick)), every - 4);
        return;
      }
      const wait = (t: number) => {
        if (t < due - 4) raf = requestAnimationFrame(wait);
        else tick();
      };
      raf = requestAnimationFrame(wait);
    };

    function tick() {
      raf = 0;
      timer = 0;
      if (!alive || !L.desk || !L.settings || !L.world) return;
      const env = L.reduced && !L.env.reducedMotion ? { ...L.env, reducedMotion: true } : L.env;
      const scale = window.devicePixelRatio || L.world.scale || 1;
      const hover = L.hover ? { hover: L.hover, hoverMs: Date.now() - L.hover.since } : {};
      // How solid it is drawn: the chosen opacity, and nearly gone while the pointer rests on it (if chosen).
      const faded = L.settings.hideOnHover && !!L.hover && Date.now() - L.hover.since > 250 && !L.held;
      const solid = String(((L.settings.opacity || 100) / 100) * (faded ? HOVER_FADE : 1));
      if (canvas.current && canvas.current.style.opacity !== solid) canvas.current.style.opacity = solid;
      const tickNow = Date.now();
      if (L.apps.music && L.apps.music.spot !== L.musicSpot) L.apps.music = { ...L.apps.music, spot: L.musicSpot };
      const cue = appCue(L.settings.apps, L.apps, tickNow, L.dockShown ? L.world.dock : null);
      const f = tickDesk(L.desk, { settings: L.settings, env, world: { ...L.world, scale }, magic: L.magic, now: tickNow, dockHidden: !L.dockShown, cue, agents: L.agents }, { ...L.pointer, ...hover });
      if (!!f.note !== L.note) setNote((L.note = !!f.note));
      L.pointer = L.pointer.dragTo ? { dragTo: L.pointer.dragTo } : {};
      L.frame = f;
      sizeCanvas();
      paint(f);
      report();
      if (f.draw && f.behind !== L.behind) {
        L.behind = f.behind;
        invoke("pet_layer", { behind: f.behind }).catch(logFail("Pet", "move the pet behind the Dock"));
      }
      if (L.labMap && L.desk.lastWorld) {
        const k = mapKey(L.desk.lastWorld);
        if (k !== L.mapKey) {
          L.mapKey = k;
          setMapWorld(L.desk.lastWorld);
        }
      }
      if (f.bubble !== L.bubble) setBubble((L.bubble = f.bubble));
      if (f.ask !== L.ask) setAsk((L.ask = f.ask));
      if (!f.draw) L.closeMenu(); // hidden or put away: the menu goes with the pet
      schedule(f);
    }

    function poke() {
      stop();
      if (!alive || document.hidden) return;
      raf = requestAnimationFrame(tick);
    }
    L.poke = poke;
    L.report = report;

    // Heartbeat: the loop may sleep for minutes at Resting, but Rust forgets a rect after 3 s.
    const beat = window.setInterval(() => report(), HEARTBEAT_MS);

    const onVisible = () => {
      if (document.hidden) {
        stop();
        report(true); // no pet while the page can't draw it
      } else poke();
    };
    document.addEventListener("visibilitychange", onVisible);
    const onResize = () => {
      sizeCanvas();
      poke();
    };
    window.addEventListener("resize", onResize);
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    L.reduced = !!mq?.matches;
    const onMotion = () => {
      L.reduced = !!mq?.matches;
      poke();
    };
    mq?.addEventListener?.("change", onMotion);

    let petKey = "";
    const usePet = (active: string | null, force = false) => {
      const key = active ?? "";
      if (!force && key === petKey && L.desk) return;
      petKey = key;
      void loadPet(active).then((spec) => {
        if (!alive) return;
        if (L.desk) setDeskPet(L.desk, spec);
        else L.desk = createDesk(spec, (spec.seed ^ Date.now()) >>> 0, frameAt);
        setName(spec.name);
        poke();
      });
    };
    const takeSettings = (c: PetConfig | null | undefined, reload = false) => {
      const s = toSettings(c);
      if (!s) return;
      L.settings = s;
      const wantOrb = s.roamer === "orb";
      if (wantOrb !== L.orb) {
        L.orb = wantOrb;
        L.drawn = null;
        const c = canvas.current;
        c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
        setOrb(wantOrb);
      }
      usePet(s.active, reload);
      poke();
    };

    const subs: Promise<UnlistenFn>[] = [
      listen<RustPetEnv>("pet://env", (e) => {
        const prev = L.env;
        const next = e.payload as PetEnv;
        L.env = next;
        // The idle clock ticks on every pass; only wake for a real change (or crossing into "away").
        const same = (Object.keys(next) as (keyof PetEnv)[]).every((k) => k === "idleMs" || next[k] === prev[k]);
        if (!same || next.idleMs > AWAY_MS !== prev.idleMs > AWAY_MS) poke();
      }),
      listen<PetWorldFacts>("pet://world", (e) => {
        L.world = worldOf(e.payload);
        poke();
      }),
      listen<PetConfig>("pet://settings", (e) => takeSettings(e.payload, true)),
      // Rust tells us where the pointer is only while it is next to the pet, and when a press lands off it.
      listen<{ x: number; y: number; down: boolean } | null>("pet://pointer", (e) => {
        const L = live.current;
        const p = e.payload;
        L.hover = p ? { x: p.x, y: p.y, down: p.down, since: L.hover?.since ?? Date.now() } : null;
        L.poke();
      }),
      listen<null>("pet://press-outside", () => live.current.closeMenu?.()),
      // A move someone asked for: the Pet lab or an app over MCP (lens_pet_do).
      listen<{ move?: unknown }>("pet://do", (e) => {
        const m = e.payload?.move;
        if (typeof m !== "string" || !PET_COMMANDS.includes(m as PetCommand) || !L.desk) return;
        if (!deskCommand(L.desk, m as PetCommand)) console.info(`[lens] pet: can't ${m} right now`);
        poke();
      }),
      listen<{ on?: unknown; map?: unknown }>("pet://lab", (e) => takeLab(e.payload)),
      listen<{ shown?: unknown }>("pet://dock", (e) => {
        L.dockShown = e.payload?.shown !== false;
        poke();
      }),
      // Bubbles (pets.md §12.3): Lens's own notifications (already quiet under Do Not Disturb), apps that start
      // asking for attention, and the lab's sample. Only the app's name and the title, never the body.
      listen<{ appName?: unknown; title?: unknown }>("lens://notification", (e) => {
        const app = typeof e.payload?.appName === "string" ? e.payload.appName : "Lens";
        const title = typeof e.payload?.title === "string" ? e.payload.title : "";
        notice({ app, title, source: "lens" });
      }),
      listen<{ apps?: { exePath: string; processName: string }[] }>("lens://dock-attention", (e) => {
        const apps = Array.isArray(e.payload?.apps) ? e.payload.apps.filter((a) => typeof a?.exePath === "string" && typeof a?.processName === "string") : [];
        const { names, now } = newAttention(L.asking, apps);
        L.asking = now;
        if (!names.length) return;
        invoke<boolean>("get_dnd_cmd")
          .then((dnd) => {
            if (!dnd) for (const app of names) notice({ app, title: "Wants your attention", source: "app" });
          })
          .catch(quiet);
      }),
      listen<{ app?: unknown; title?: unknown }>("pet://notify", (e) => {
        notice({ app: typeof e.payload?.app === "string" ? e.payload.app : "Lens", title: typeof e.payload?.title === "string" ? e.payload.title : "", source: "sample" });
      }),
      // Lens apps (pets.md §15): only what Lens already knows. Playing or paused, a timer's end, a finished
      // download, Lens listening. Never a title, a label, a file name or any sound.
      listen<{ status?: unknown; trackKey?: unknown }>("lens://music/now", (e) => {
        const status = typeof e.payload?.status === "string" ? e.payload.status : "none";
        const trackKey = typeof e.payload?.trackKey === "string" ? e.payload.trackKey : "";
        L.apps.music = musicSignal(L.apps.music, { status, trackKey }, Date.now());
        poke();
      }),
      listen<{ centre?: unknown; width?: unknown } | null>(PERCH_EVENT, (e) => {
        const c = Number(e.payload?.centre), w = Number(e.payload?.width);
        const spot = e.payload && Number.isFinite(c) && Number.isFinite(w) ? { centre: c, width: w } : null;
        L.musicSpot = spot;
        if (L.apps.music) L.apps.music = { ...L.apps.music, spot };
        poke();
      }),
      listen<{ endsAtMs: number | null; paused: boolean; done: boolean }[]>("lens://coreapp-timers", (e) => {
        const items = Array.isArray(e.payload) ? e.payload : [];
        const rang = items.filter((t) => t?.done).length;
        if (rang > L.timersDone) L.apps.timerRangAt = Date.now();
        L.timersDone = rang;
        L.apps.timerEndsAt = timerSignal(items);
        poke();
      }),
      listen<{ id?: unknown; state?: unknown }[]>("lens://browser/downloads", (e) => {
        const done = new Set((Array.isArray(e.payload) ? e.payload : []).filter((d) => d?.state === "done" || d?.state === "complete" || d?.state === "completed").map((d) => String(d.id)));
        if (L.downloadsDone && [...done].some((id) => !L.downloadsDone!.has(id))) L.apps.downloadAt = Date.now();
        L.downloadsDone = done;
        poke();
      }),
      listen<{ state?: unknown }>("lens://voice/state", (e) => {
        L.apps.listening = e.payload?.state === "listening";
        poke();
      }),
      // AI apps (pets.md §16): what each connected app says it is doing. Shown only when the person lets them.
      listen<unknown>(AGENTS_EVENT, (e) => {
        L.agents = agentsFromEvent(e.payload);
        window.clearTimeout(L.agentTimer);
        const lapse = nextLapse(L.agents, Date.now());
        if (lapse !== null) L.agentTimer = window.setTimeout(poke, lapse + 50);
        poke();
      }),
      listen<{ id?: unknown }>("pet://preview", (e) => {
        // A preview that replaced the adopted pet's file: show the new look.
        if (L.settings?.active && e.payload?.id === L.settings.active) usePet(L.settings.active, true);
      }),
      listen<MagicPresence>(PRESENCE_EVENT, (e) => {
        L.magic = e.payload;
        poke();
      }),
      // A connected app spoke in the pet chat: one safe line over the pet (Rust picked it), and a little lean-in.
      listen<{ text?: unknown }>("pet://say", (e) => {
        const t = typeof e.payload?.text === "string" ? e.payload.text : "";
        if (!t) return;
        setSaid(t);
        L.pointer.petted = true;
        poke();
      }),
      ...Object.values(AI_EVENT).map((name) =>
        listen<unknown>(name, (e) => {
          const p = presenceFromEvent(name, e.payload, Date.now());
          if (!p) return;
          // Streams send a delta per token: a fresh "thinking" changes nothing the pet shows.
          if (p.state === "thinking" && L.magic?.state === "thinking") {
            L.magic = p;
            return;
          }
          L.magic = p;
          poke();
        }),
      ),
    ];

    let noticeTimer = 0;
    function showNotice() {
      window.clearTimeout(noticeTimer);
      const now = Date.now();
      const perHour = L.settings?.bubblesPerHour ?? 0;
      const text = L.notices.next(now, perHour);
      if (text) {
        setSaid(text);
        L.pointer.petted = true; // it turns to you and leans in
        poke();
      }
      const due = L.notices.dueIn(now, perHour);
      if (due !== null) noticeTimer = window.setTimeout(showNotice, Math.max(due, saidMs(L.settings)));
    }

    function notice(n: Notice) {
      if (!wants(L.settings?.notify ?? "lens", n.source)) return;
      // Hidden (full screen, a game, a meeting, put away): nothing to say it with; the Notification Center has it.
      if (n.source !== "sample" && !L.frame?.draw) return;
      L.notices.push(n);
      showNotice();
    }

    function takeLab(p: { on?: unknown; map?: unknown } | null | undefined) {
      const on = p?.on === true;
      const map = on && p?.map === true;
      L.labMap = map;
      L.mapKey = "";
      if (!map) setMapWorld(null);
      setLab({ on, map });
      poke();
    }
    invoke<{ on?: unknown; map?: unknown; dockShown?: unknown }>("pet_lab_peek")
      .then((p) => {
        L.dockShown = p?.dockShown !== false;
        takeLab(p);
      })
      .catch(quiet);

    invoke<RustPetEnv>("pet_env").then((env) => {
      if (alive && env) {
        L.env = env as PetEnv;
        poke();
      }
    }).catch(quiet);
    invoke<PetWorldFacts | null>("pet_world").then((w) => {
      if (alive && w && !L.world) {
        L.world = worldOf(w);
        poke();
      }
    }).catch(quiet);

    L.takeSettings = takeSettings;
    sizeCanvas();

    return () => {
      alive = false;
      stop();
      window.clearInterval(beat);
      window.clearTimeout(noticeTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("resize", onResize);
      mq?.removeEventListener?.("change", onMotion);
      L.frame = null;
      L.menuRect = null;
      report(true);
      subs.forEach((p) => p.then((off) => off()).catch((e) => console.warn("[lens] pet: couldn't stop listening", e)));
    };
  }, []);

  // Settings from the config as well: pet://settings only fires on a change, the config arrives at start.
  useEffect(() => {
    if (config?.pet) live.current.takeSettings(config.pet);
  }, [config?.pet]);

  // ------------------------------------------------------------------ menu
  const closeMenu = useCallback(() => setMenu((m) => (m && m.open ? { ...m, open: false } : m)), []);
  live.current.closeMenu = closeMenu;
  // A bubble that just appeared is placed on the next frame (the loop may be asleep).
  useEffect(() => live.current.poke(), [bubble, said]);
  useEffect(() => {
    if (!said) return;
    const t = window.setTimeout(() => setSaid(null), saidMs(live.current.settings));
    return () => window.clearTimeout(t);
  }, [said]);
  const menuGone = useCallback(() => {
    setMenu(null);
    live.current.menuRect = null;
    live.current.report(true);
  }, []);

  const openMenu = () => {
    const L = live.current;
    const box = L.frame?.box;
    if (!box || !L.settings) return;
    const actions = menuActions(L.settings);
    const bar = L.world?.topBar;
    const top = bar && bar.y <= 0 ? bar.y + bar.h : 0;
    const rect = placeMenu(box, menuSize(actions.length), { width: window.innerWidth, height: window.innerHeight, top });
    L.menuRect = rect;
    L.report(true);
    setMenu({ open: true, rect, actions });
  };

  // While the menu is open the pointer must come back to it now and then; presses elsewhere never reach us.
  useEffect(() => {
    if (!menu?.open) return;
    let t = window.setTimeout(closeMenu, MENU_IDLE_MS);
    const stay = () => {
      window.clearTimeout(t);
      t = window.setTimeout(closeMenu, MENU_IDLE_MS);
    };
    window.addEventListener("pointermove", stay);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("pointermove", stay);
    };
  }, [menu?.open, closeMenu]);

  const pick = (a: MenuAction) => {
    const L = live.current;
    closeMenu();
    switch (a) {
      case "pet":
        L.pointer.petted = true;
        L.poke();
        return;
      case "sitHere":
        if (L.desk) deskCommand(L.desk, "sit");
        L.poke();
        return;
      case "settle":
        if (L.desk) settleDown(L.desk, Date.now());
        L.poke();
        return;
      case "putAway": {
        const cfg = cfgRef.current;
        if (cfg?.pet) void updateConfig({ ...cfg, pet: { ...cfg.pet, level: "off" } }).catch(logFail("Pet", "put the pet away"));
        else invoke("save_config_patch_cmd", { patch: { pet: { level: "off" } } }).catch(logFail("Pet", "put the pet away"));
        return;
      }
      case "studio":
        invoke("open_surface", { label: "petmaker" }).catch(logFail("Pet", "open the Pet maker"));
        return;
      case "chat": {
        // Beside the pet: its top centre in screen px, so the chat sits just above it.
        const box = L.frame?.box;
        const at = box ? screenPoint(box.x + box.w / 2, box.y) : Promise.resolve(null);
        void at.then((p) => invoke("pet_chat_open", p ? { x: p.x, y: p.y } : {})).catch(logFail("Pet", "open the pet chat"));
        return;
      }
      case "magic": {
        const box = L.frame?.box;
        const at = box ? screenPoint(box.x + box.w / 2, box.y).then((p) => p.x) : Promise.resolve(null);
        void at.then((anchorX) => invoke("toggle_lens_magic", { anchorX })).catch(logFail("Pet", "open Lens Magic"));
        return;
      }
    }
  };

  // ------------------------------------------------------------------ pointer
  const drag = useRef<{ id: number; sx: number; sy: number; dx: number; dy: number; moved: boolean } | null>(null);
  const clickTimer = useRef(0);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (e.button !== 0 || !L.desk?.state) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: L.desk.state.x - e.clientX, dy: L.desk.state.y - e.clientY, moved: false };
    // Held from the press on, so the window keeps the pointer even if the first move leaves the old rect.
    L.held = true;
    L.report(true);
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > DRAG_PX) {
      d.moved = true;
      setDragging(true);
      closeMenu();
    }
    if (!d.moved) return;
    live.current.pointer.dragTo = { x: e.clientX + d.dx, y: e.clientY + d.dy };
    live.current.poke();
  };

  const end = (e: React.PointerEvent<HTMLDivElement>, click: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const L = live.current;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    L.held = false;
    if (d.moved) {
      setDragging(false);
      L.pointer = { released: true };
      L.poke();
    } else if (click) {
      if (clickTimer.current) {
        // A quick second click: a pat, not a second menu.
        window.clearTimeout(clickTimer.current);
        clickTimer.current = 0;
        closeMenu();
        // Head or body: a pat pleases it, a poke startles it, and too many of either and it steps away.
        const b = L.petBox;
        if (b) L.pointer.touch = touchZone(b, e.clientY);
        else L.pointer.petted = true;
        L.poke();
      } else {
        const wasOpen = !!menu?.open;
        clickTimer.current = window.setTimeout(() => {
          clickTimer.current = 0;
          if (wasOpen) closeMenu();
          else openMenu();
        }, DOUBLE_MS);
      }
    }
    L.report(true);
  };

  useEffect(() => () => window.clearTimeout(clickTimer.current), []);

  return (
    <>
      <canvas ref={canvas} className="lens-pet-canvas" aria-hidden="true" />
      {lab.map && mapWorld ? <PetMap world={mapWorld} /> : null}
      <div ref={follow} className={`pet-follow${dragging ? " is-dragging" : ""}${lab.on ? " is-lab" : ""}`}>
        {orb ? (
          <div ref={orbEl} className="pet-orb" data-pose="idle" aria-hidden="true">
            <span className="pet-orb-body">
              <img className="pet-orb-glass" src={HERO_GLASS_URL} alt="" draggable={false} />
              <img className="pet-orb-frame" src={HERO_FRAME_URL} alt="" draggable={false} />
            </span>
          </div>
        ) : null}
        <div
          className="pet-hit"
          role="button"
          aria-label={`${name}, your desktop pet`}
          aria-haspopup="menu"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={(e) => end(e, true)}
          onPointerCancel={(e) => end(e, false)}
          onLostPointerCapture={(e) => end(e, false)}
          onContextMenu={(e) => e.preventDefault()}
        />
        {said || bubble ? (
          <div ref={bubbleEl} key={said ?? bubble ?? ""} className="pet-bubble" role="status">
            {said ?? bubble}
          </div>
        ) : null}
        {ask ? <span className="pet-ask-mark" aria-label="Needs your OK" role="img" /> : null}
        {note && !ask ? <span className="pet-note" aria-hidden="true">♪</span> : null}
      </div>
      {menu ? (
        <PetMenu name={name} actions={menu.actions} rect={menu.rect} open={menu.open} onPick={pick} onClose={closeMenu} onGone={menuGone} />
      ) : null}
    </>
  );
};

export default PetSurface;
