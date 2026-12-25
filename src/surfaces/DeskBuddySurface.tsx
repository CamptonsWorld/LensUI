// Desk Buddy (docs/plans/lens-buddy.md): the Buddy on the desktop, in a small see-through window.
// Lens Core owns the window (src-tauri/src/buddy/desk.rs): it lets clicks through everywhere but the
// places this page reports, hides it over full screen apps and remembers where it was dragged.
//
// Click it and its talk box opens; it is the studio's own talk, voice and commands. Right-click it
// for a small menu. While Lens works in an app, it looks and points at the control Lens is on, and
// the rest of its life there (music, timers, being picked up) is src/buddy/deskLife.ts.
//
// Not shown yet: only registered when Lens is built with LENS_BUDDY=1 (src/features.ts).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow, primaryMonitor } from "@tauri-apps/api/window";
import { ArrowDownToLine, Clock, Ellipsis, Eye, EyeOff, MapPin, Minus, Plus, Scaling, Sparkles, Video } from "lucide-react";
import { BuddyView } from "../buddy/BuddyView";
import { DeskLife, SIGN_DOWN_LINE, voicePhase, type DeskPc, type DeskSide, type DeskTimer } from "../buddy/deskLife";
import { DESK_BOX, deskLines, deskSpots, nextSize, sizeOf } from "../buddy/deskSize";
import { BuddyEngine, LEVEL_FPS } from "../buddy/engine";
import { useKeptNote } from "../buddy/keepNote";
import { watchKeyboard } from "../buddy/keyboard";
import { wayTo } from "../buddy/pointing";
import { legsOf } from "../buddy/render/body";
import { standsIn } from "../buddy/render/layout";
import { buildFor } from "../buddy/render/shape";
import { holdsSign, putDownSign, saysAway } from "../buddy/sign";
import { nameNow, styleNow } from "../buddy/store";
import { SpeechBubble } from "../buddy/studio/SpeechBubble";
import { TalkBox, useCalled, useShown, useVoiceKey, useWatched } from "../buddy/studio/TalkBox";
import { TalkNews } from "../buddy/studio/TalkNews";
import { type DeskIs, type DeskMenuId, backInBox, deskMenu, pictureLabel, statusOf } from "../buddy/studio/model";
import { meet } from "../buddy/talk/fives";
import { lensTalkPorts } from "../buddy/talk/lensPorts";
import { bubbleOf, isKept, makesRoom, poseOf, type Bubble, type Offer } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import { offerFor } from "../buddy/talk/together";
import { useBuddySettings } from "../buddy/useBuddySettings";
import { useBuddyTalk } from "../buddy/useBuddyTalk";
import { peekFrom, useDesk } from "../buddy/useDesk";
import { useDrawingLog } from "../buddy/useDrawingLog";
import { useLensDoing } from "../buddy/useLensDoing";
import { useOutside } from "../buddy/useOutside";
import { useWish } from "../buddy/useWish";
import type { Way } from "../buddy/way";
import { wearNow } from "../buddy/wear";
import { logFail, quiet } from "../failsafe/calls";
import { GUIDE_EVENTS, type PlaceShown } from "../guide/coach";
import { ringNow } from "../presence/api";
import { EVT_RING, EVT_STEP, isMark, type PresenceEvent, type Round } from "../presence/types";
import type { Goal, NotificationCenterState, Went } from "../types/generated";
import { IconButton } from "../ui";
import { oops } from "../ui/oops";
import { useLensVoice } from "../buddy/useLensVoice";
import { VOICE_EVENTS, type VoiceResultEvent, type VoiceStateEvent } from "../voice/contract";
import "../buddy/studio/studio.css";
import "./deskBuddy.css";

/** A press that moves further than this is a drag, not a click. */
const DRAG_PX = 5;
/** An answer stays over its head this long once it has been said. */
const BUBBLE_MS = 12_000;
/** They have used what it showed them: nobody reads on, and it is gone before the Buddy leaves (GOES_BACK, src-tauri/src/buddy/desk/going.rs). */
const SERVED_MS = 1_500;
/** A line of its own over something that is back afterwards: long enough to read it, and nobody misses the next step. */
const OVER_MS = 5_000;
/** Asked to peek out from an edge, it says so there for this long, and then goes behind it. */
const SENT_MS = 3500;
/** A way that began has been told of by then. */
const THERE_MS = 900;
/** Lens Core drops a place it hasn't heard of for three seconds. */
const REPORT_MS = 1000;
/** An arm or a leg that has gone this far is told of sooner, but not more often than this. */
const MOVED_PX = 6;
const FOLLOWS_MS = 200;
/** A click this near to it is still one on it, in px of the page. */
const SPARE_PX = 4;
const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
/** It points at what "Show me" has found this long. */
const SHOWN_S = 6;
/** Moved while it points, its arm follows this often. */
const AIM_MS = 120;
/** Something half awake (quiet hours, Battery saver) needs no more than this. */
const QUIET_FPS = 15;
/** Slow moves need this many to look slow, not halting: while it breathes or stretches with someone it has them. */
const WITH_YOU_FPS = 30;
/** On its way every picture of the screen counts: its feet stand still on it while its window goes by. */
const ON_ITS_WAY_FPS = 240;
/** Its toes are a little lower than its soles are when it stands. */
const TOES_PX = 3;
/** Ctrl and the wheel change its size, one step in this long at most. */
const WHEEL_MS = 350;
const NOWHERE = { x: 0, y: 0 };

/** One line of its own: a timer that rang, something they asked to be told, or something long that is done. */
interface OwnLine {
  text: string;
  /** What it can do about that. */
  offer: Offer | null;
  /** The answer it comes over (`makesRoom`). */
  over: number | null;
}

const same = (a: DeskPc, b: DeskPc): boolean =>
  a.shown === b.shown && a.away === b.away && !a.idle === !b.idle && a.quiet === b.quiet && (a.side ?? null) === (b.side ?? null) && a.big === b.big && !a.sizing === !b.sizing && !a.under === !b.under;

/** Where its head is on the desktop, in physical px: a little above the middle of the figure, and `lower` (px of the page) while it sits. */
async function itsHead(figure: HTMLElement | null, lower: number): Promise<{ x: number; y: number }> {
  const at = await getCurrentWindow().outerPosition();
  const r = figure?.getBoundingClientRect();
  const px = window.devicePixelRatio || 1;
  return r ? { x: at.x + (r.x + r.width / 2) * px, y: at.y + (r.y + lower + r.height * 0.35) * px } : at;
}

/** How far the figure is from its usual place in the window, in px of the screen. */
function offBy(figure: HTMLElement | null): [number, number] {
  if (!figure) return [0, 0];
  const { e, f } = new DOMMatrix(getComputedStyle(figure).transform);
  const px = window.devicePixelRatio || 1;
  return [e * px, f * px];
}

/** The way from its head to the corner notifications come up in: the bottom right of the main display. */
async function wayToNotices(figure: HTMLElement | null, lower: number): Promise<{ x: number; y: number }> {
  const [head, screen] = await Promise.all([itsHead(figure, lower), primaryMonitor()]);
  if (!screen) return NOWHERE;
  const s = screen.scaleFactor;
  return { x: screen.position.x + screen.size.width - 200 * s - head.x, y: screen.position.y + screen.size.height - 160 * s - head.y };
}

const MENU_ICON: Record<DeskMenuId, React.ReactNode> = {
  studio: <Sparkles {...ICON} />,
  sign: <ArrowDownToLine {...ICON} />,
  stay: <MapPin {...ICON} />,
  peek: <Eye {...ICON} />,
  size: <Scaling {...ICON} />,
  film: <Video {...ICON} />,
  hour: <Clock {...ICON} />,
  away: <EyeOff {...ICON} />,
};

/** What a right click on it offers. */
const DeskMenu: React.FC<{ name: string; is: DeskIs; big: number; onPick: (id: DeskMenuId) => void; onSize: (up: boolean) => void }> = ({ name, is, big, onPick, onSize }) => {
  const list = useRef<HTMLDivElement>(null);
  const keys = () => [...(list.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
  useEffect(() => keys()[0]?.focus({ preventScroll: true }), []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const all = keys();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    all[(to + all.length) % all.length]?.focus();
  };
  return (
    <div className="dbd-menu" role="menu" aria-label={name} ref={list} onKeyDown={onKeyDown}>
      {deskMenu(is).map((m) =>
        m.id === "size" ? (
          <div key={m.id} className="dbd-menu-row dbd-menu-size" role="none">
            {MENU_ICON.size}
            <span>{m.label}</span>
            {[false, true].map((up) => (
              <button
                key={String(up)}
                type="button"
                role="menuitem"
                className="dbd-menu-step"
                aria-label={up ? "Bigger" : "Smaller"}
                aria-disabled={nextSize(big, up) === sizeOf(big) || undefined}
                onClick={() => onSize(up)}
              >
                {up ? <Plus {...ICON} /> : <Minus {...ICON} />}
              </button>
            ))}
          </div>
        ) : (
          <button key={m.id} type="button" role="menuitem" className="dbd-menu-row" onClick={() => onPick(m.id)}>
            {MENU_ICON[m.id]}
            <span>
              {m.label}
              {m.line ? <small>{m.line}</small> : null}
            </span>
          </button>
        ),
      )}
    </div>
  );
};

/** Pictures pass their own ports and engine; in Lens both are made here. */
export const DeskBuddySurface: React.FC<{ ports?: TalkPorts; engine?: BuddyEngine; startOpen?: boolean; startMenu?: boolean; still?: boolean }> = ({ ports: given, engine: posed, startOpen = false, startMenu = false, still = false }) => {
  const engine = useMemo(() => posed ?? new BuddyEngine(), [posed]);
  useSyncExternalStore(engine.subscribe, () => engine.version);
  const ports = useMemo(() => given ?? lensTalkPorts(), [given]);
  const choices = useBuddySettings();
  const { settings } = choices;
  const style = styleNow(settings);
  const name = nameNow(settings);
  /** What is really on it this moment. A sign it holds is up only while it has something to show (wear.ts). */
  const worn = wearNow(style, engine), signed = holdsSign(worn);
  const desk = useDesk();
  useKeptNote();
  useDrawingLog("the desktop");
  const life = useMemo(() => new DeskLife(engine), [engine]);
  const build = useMemo(() => buildFor(style.who, style.shape), [style.who, style.shape]);
  /** A block unit of the figure at its first size, in px of the page. */
  const unit = useRef(0);
  unit.current = standsIn(DESK_BOX.w, DESK_BOX.h, build).unit;
  /** It is on its way somewhere, or just coming to rest there. */
  const [moves, setMoves] = useState(false);
  /** On its way it has been told to stop already, for something that takes all of it. */
  const stays = useRef(false);
  /** It has sat down on the Dock since Lens Core put it there. */
  const satThere = useRef(false);

  const [open, setOpen] = useState(startOpen);
  const [menu, setMenu] = useState(startMenu);
  const [pc, setPc] = useState<DeskPc>({ shown: true, away: false, quiet: false });
  /** In the person's hand, or with the pointer on it: it comes out from the edge it peeks from. */
  const [held, setHeld] = useState(false);
  const [near, setNear] = useState(false);
  const [note, setNote] = useState<OwnLine | null>(null);
  const [typed, setTyped] = useState("");
  const [hidden, setHidden] = useState(-1);
  useLensDoing(engine, {
    quiet: () => life.hushed,
    onLong: (kind) => {
      const line = life.done(kind);
      if (line) tell(line);
    },
  });
  useOutside(engine);
  const box = useRef<HTMLInputElement>(null);
  const figure = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    engine.level = settings.level;
    engine.temper = settings.temper;
  }, [engine, settings.level, settings.temper]);
  useEffect(() => {
    document.documentElement.classList.add("desk-buddy-page");
    return () => document.documentElement.classList.remove("desk-buddy-page");
  }, []);

  const giveBack = useCallback((text: string) => setTyped((now) => backInBox(now, text)), []);
  /** The question in which it was sent to an edge, or along with the pointer: its box is in the way of that. */
  const [sent, setSent] = useState(-1);
  /** And the one in which it was called while the pointer was on it. */
  const calledIn = useRef(-1);
  /** What it does once it is where it was sent. */
  const there = useRef<(() => void) | null>(null);
  const peek = async (to: DeskSide | null): Promise<boolean> => {
    there.current = null;
    const { ask } = talkNow.current.now(), went = (await desk?.peek(to)) ?? false;
    if (went && to) setSent(ask);
    return went;
  };
  const go = async (to: Goal, x?: number, y?: number): Promise<Went | null> => {
    there.current = null;
    const { ask } = talkNow.current.now(), went = (await desk?.go(to, x, y)) ?? null;
    if (to === "follow" && went) setSent(ask);
    calledIn.current = went === "waits" ? ask : -1;
    return went;
  };
  const once = useCallback(
    (does: () => void) => {
      there.current = does;
      // With Windows' animations off it is there already, and no way there was told of.
      window.setTimeout(() => {
        if (there.current !== does || life.moves || calledIn.current >= 0) return;
        there.current = null;
        does();
      }, THERE_MS);
    },
    [life],
  );
  const talk = useBuddyTalk(engine, ports, choices, giveBack, { desk: desk && { ...desk, peek, go, here: true, once }, copying: "studio" });
  const talkNow = useRef(talk);
  talkNow.current = talk;
  const { ask, together, ring, served } = talk.state, phase = poseOf(talk.state);
  const again = useCallback(() => setHidden(-1), []);
  const tell = useCallback((text: string, offer: Offer | null = null) => {
    const { state } = talkNow.current;
    setNote({ text, offer, over: state.phase === "idle" ? state.ask : null });
  }, []);
  useVoiceKey(ports, talkNow, again);
  useCalled(ports, talkNow, again);
  useShown(ports, talkNow);
  useWatched(ports, talkNow);

  // A line for a birthday waits until someone is there to read it.
  useWish(engine, choices, phase === "idle" && !together && !ring && !still && pc.shown && !pc.away && !pc.quiet, tell);

  const said = bubbleOf(talk.state);
  const spoken = said && !(phase === "idle" && hidden === ask && said.kind !== "step") && !(note && makesRoom(talk.state, note.over)) ? said : null;
  const bubble: Bubble | null = spoken ?? (note ? { kind: "reply", text: note.text } : null);
  const waits = isKept(talk.state);
  useEffect(() => {
    if (phase !== "idle" || !said || waits || still) return;
    const t = window.setTimeout(() => setHidden(ask), served ? SERVED_MS : BUBBLE_MS);
    return () => window.clearTimeout(t);
  }, [phase, ask, said?.kind, said?.text, waits, served, still]);
  const read = useRef<OwnLine | null>(null);
  const noted = !!note && !spoken;
  useEffect(() => {
    if (!noted) {
      // They saw it, and have asked for something else since.
      if (note && read.current === note) setNote(null);
      return;
    }
    read.current = note;
    const t = window.setTimeout(() => setNote(null), isKept(talkNow.current.state) ? OVER_MS : BUBBLE_MS);
    return () => window.clearTimeout(t);
  }, [note, noted]);

  // ── It takes the keyboard only while its talk box or its menu is open ──
  const menuNow = useRef(menu);
  menuNow.current = menu;
  const toggle = useCallback((next: boolean) => {
    setOpen(next);
    setMenu(false);
  }, []);
  const typing = open || menu;
  // Peeking out from an edge, it comes all the way out for a talk, for something to say, while Lens
  // works, for a hand that comes near, and for as long as it holds up a sign.
  const side = held || pc.side === "dock" ? null : (pc.side ?? null), onDock = !held && pc.side === "dock";
  const out = typing || near || signed || bubble !== null || phase !== "idle" || engine.magic !== "idle";
  useEffect(() => life.peek(side, out), [life, side, out]);
  // ── How big it is there. The window follows, or is that big already (src-tauri/src/buddy/desk.rs) ──
  const { big = 1, sizing = false, under = false } = pc;
  const { soles, seat } = useMemo(() => deskLines(build), [build]);
  useLayoutEffect(() => {
    const { style: root } = document.documentElement;
    root.setProperty("--dbd-size", String(big));
    root.setProperty("--dbd-soles", `${soles}px`);
  }, [big, soles]);
  const deskNow = useRef(desk);
  deskNow.current = desk;
  const onSize = useCallback((up: boolean) => {
    const now = deskNow.current;
    const next = now && nextSize(now.big, up);
    if (next && next !== sizeOf(now.big)) now.grow(next.big);
  }, []);
  useEffect(() => {
    const el = figure.current;
    let last = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      if (e.timeStamp - last < WHEEL_MS) return;
      last = e.timeStamp;
      onSize(e.deltaY < 0);
    };
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, [onSize]);
  useEffect(() => {
    invoke("buddy_desk_typing", { on: typing }).catch(logFail("Lens Buddy", "take the keyboard"));
  }, [typing]);
  // Hidden for a game or the locked screen, it comes back as just the Buddy.
  useEffect(() => {
    if (pc.shown) return;
    talkNow.current.over();
    toggle(false);
    setNear(false);
  }, [pc.shown, toggle]);
  useEffect(() => {
    if (sent !== ask || phase !== "idle") return;
    const t = window.setTimeout(() => {
      if (box.current?.value) return;
      setHidden(ask);
      toggle(false);
    }, SENT_MS);
    return () => window.clearTimeout(t);
  }, [sent, ask, phase, toggle]);
  /** The keyboard has gone to another window. */
  const elsewhere = useRef(false);
  useEffect(() => {
    if (!open) return;
    elsewhere.current = false;
    box.current?.focus();
  }, [open]);
  // Gone to another window with nothing half said: the box closes and only the Buddy stays. Busy with what they asked, it
  // does that once it is done, or it would stand there with its box open and never go back to its place.
  const putAway = useCallback(() => {
    if (elsewhere.current && !box.current?.value && poseOf(talkNow.current.state) === "idle") toggle(false);
  }, [toggle]);
  useEffect(putAway, [phase, putAway]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") {
        // Words go into the talk box from wherever the keyboard is. A key of the bubble that was just clicked
        // has it, or had it and is gone. Ctrl and Alt together are AltGr, which types.
        const types = (e.key.length === 1 && e.key !== " ") || e.key === "Dead";
        if (types && !e.metaKey && e.ctrlKey === e.altKey && document.activeElement !== box.current) box.current?.focus();
        return;
      }
      if (menuNow.current) setMenu(false);
      else if (talkNow.current.state.phase !== "idle" || talkNow.current.state.together || talkNow.current.state.ring) talkNow.current.stop();
      else toggle(false);
    };
    const unwatch = watchKeyboard(
      () => {
        elsewhere.current = true;
        setMenu(false);
        putAway();
      },
      () => {
        elsewhere.current = false;
      },
    );
    window.addEventListener("keydown", onKey);
    return () => {
      unwatch();
      window.removeEventListener("keydown", onKey);
    };
  }, [toggle, putAway]);

  // ── Sitting on the Dock, and up from it (src-tauri/src/buddy/edge.rs) ──
  const { seated, joined } = engine;
  useEffect(() => {
    if (!onDock) return;
    // Dragged there it is put down on it. By itself it sits there already.
    if (!satThere.current) engine.sit("edge", Infinity, true);
    // Up for a dance, for a breath together, or because it was asked to: it stands on the Dock.
    else if (seated !== "edge" || joined) void deskNow.current?.go("off");
    satThere.current = true;
  }, [engine, onDock, seated, joined]);
  useEffect(() => {
    if (!onDock) satThere.current = false;
  }, [onDock]);

  // ── Where it takes the pointer ──
  /** How much lower its head is while it sits, in px of the page, and whether it is still on its way there. */
  const lower = useRef({ px: 0, moves: false });
  const styled = useRef(style);
  styled.current = style;
  /** Its bubble and its talk box, and whatever there is of it. A click between its arms and beside its legs goes to what is behind it. */
  const places = useCallback((): number[][] => {
    // In px of the screen: Windows' text size makes a page's own px bigger than the window's.
    const px = window.devicePixelRatio || 1;
    const boxes: number[][] = [];
    const add = (x: number, y: number, w: number, h: number, foot = Infinity): void => {
      const top = y - SPARE_PX, tall = Math.min(top + h + 2 * SPARE_PX, foot) - top;
      if (w > 0 && h > 0 && tall > 0) boxes.push([x - SPARE_PX, top, w + 2 * SPARE_PX, tall]);
    };
    for (const el of [...(panel.current?.children ?? []), side ? figure.current : null]) {
      const r = el?.getBoundingClientRect();
      if (r) add(r.x, r.y, r.width, r.height);
    }
    const box = side ? null : figure.current?.getBoundingClientRect();
    if (box) {
      const by = box.width / DESK_BOX.w;
      // Its legs hang before the Dock's apps, and under its soles there is nothing of it: clicks go to what is there.
      const foot = box.bottom - (onDock ? seat : Math.max(0, soles - TOES_PX)) * big;
      for (const [x, y, w, h] of deskSpots(wearNow(styled.current, engine), engine.pose, engine, engine.rig.size)) add(box.x + x * by, box.y + y * by, w * by, h * by, foot);
    }
    return boxes.map((b) => b.map((v) => Math.round(v * px)));
  }, [engine, soles, seat, big, side, onDock]);
  const told = useRef<{ at: number; places: number[][] }>({ at: 0, places: [] });
  const report = useCallback(() => {
    const now = places();
    told.current = { at: performance.now(), places: now };
    // The answer is how the PC is, for the moment before the first event about it.
    const body = { soles, seat, sits: engine.seated === "floor" }, rects = now.map(([x, y, w, h]) => ({ x, y, w, h }));
    invoke<DeskPc | null>("buddy_desk_hit", { rects, body }).then((is) => is && setPc((was) => (same(was, is) ? was : is)), quiet);
  }, [engine, soles, seat, places]);
  useEffect(report, [report, open, menu, bubble?.text, out, seated, under]);
  useEffect(() => {
    const t = window.setInterval(report, REPORT_MS);
    return () => window.clearInterval(t);
  }, [report]);

  useLensVoice(engine);

  // ── What Lens shows them in an app has a ring round it, and it points there while that is up (src-tauri/src/presence/ring.rs) ──
  // It is their turn then, whatever the AI had been at: the wand goes, and the hand is free to point.
  useEffect(() => {
    if (ring?.step) engine.setMagic("idle");
  }, [engine, ring?.step, ring?.id]);
  const round = useRef<Round | null>(null);
  const aimed = useRef(0);
  const aim = useCallback(async () => {
    const at = round.current;
    aimed.current = performance.now();
    const way = at?.target ? wayTo(at, await itsHead(figure.current, lower.current.px)) : null;
    if (round.current !== at) return;
    if (way) life.at(way, Infinity);
    else life.letDown();
  }, [life]);

  // ── Its life there: what Lens is on, the PC, music, timers and notifications ──
  const { restyle } = choices;
  // Someone who breathes along with their eyes closed touches nothing for a while, and has not gone away.
  const [beside, setBeside] = useState(false);
  useEffect(() => {
    if (together) setBeside(true);
    else if (!spoken) setBeside(false);
  }, [together, spoken]);
  useEffect(() => {
    if (still) return;
    const line = life.pc(beside ? { ...pc, away: false, idle: false } : pc), now = styled.current;
    // "Back in five" is over once they are.
    const over = life.back && holdsSign(now) && saysAway(now.sign);
    if (over) restyle(putDownSign(now));
    const says = line ?? (over && !pc.quiet ? SIGN_DOWN_LINE : null);
    if (says) tell(says);
  }, [life, pc, beside, still, restyle, tell]);
  const { music } = engine.around;
  useEffect(() => life.music(music), [life, music]);
  useEffect(() => {
    if (still) return;
    const news = async () => {
      const [all, way] = await Promise.all([invoke<NotificationCenterState>("get_notification_center_cmd"), wayToNotices(figure.current, lower.current.px)]);
      life.notices(all.items.map((n) => n.id), way);
    };
    const timers = (all: DeskTimer[] | null) => {
      const line = life.timers(all ?? []);
      if (line) tell(line, offerFor(line));
    };
    const missed = logFail("Lens Buddy", "follow what the PC is doing");
    news().catch(missed);
    invoke<DeskTimer[] | null>("coreapp_timers").then(timers, missed);
    const offs = [
      listen<DeskPc>("lens://buddy/desk-pc", (e) => setPc(e.payload)),
      // It is taken somewhere, or is there. Its px are those of the figure at its first size.
      listen<Way | null>("lens://buddy/desk-way", ({ payload: way }) => {
        life.goes(way, unit.current * (way?.legs[0]?.px ?? 1));
        setMoves(life.moves);
        // The pointer has come to rest somewhere: that is said and done.
        if (way && calledIn.current >= 0) setHidden(calledIn.current);
        calledIn.current = -1;
      }),
      listen("lens://buddy/desk-dropped", () => {
        setHeld(false);
        life.drop();
        if (round.current) void aim();
      }),
      // The pointer is on it, or off it. A page only hears of a pointer that moves, and one thrown to the
      // edge where it peeks out is still by then.
      listen<boolean>("lens://buddy/desk-over", (e) => setNear(e.payload)),
      listen("lens://notifications-changed", () => void news().catch(missed)),
      listen<DeskTimer[]>("lens://coreapp-timers", (e) => timers(e.payload)),
      // "Tell me when the download is done", and it is.
      listen<{ title: string; said: string; soon: boolean; aloud: boolean }>("lens://told", ({ payload: news }) => {
        const line = life.told(news.said || news.title, news.soon), offer = line ? offerFor(line) : null;
        // Said aloud if it speaks its answers, unless Lens Voice was asked and says it, or it is to be quiet.
        if (line && (news.aloud || life.hushed || !talkNow.current.announce(line, offer))) tell(line, offer);
      }),
      // Lens Voice listening somewhere else in Lens ("Hey Lens"): it looks up and listens too.
      listen<VoiceStateEvent>(VOICE_EVENTS.state, (e) => {
        if (talkNow.current.state.phase === "idle") engine.setTalk(voicePhase(e.payload));
      }),
      listen<VoiceResultEvent>(VOICE_EVENTS.result, ({ payload: r }) => {
        if (r.status === "done") engine.react("nod");
        else if (r.status === "failed") engine.react("shrug");
      }),
      listen<PresenceEvent>(EVT_STEP, async ({ payload }) => {
        const way = wayTo(payload, await itsHead(figure.current, lower.current.px));
        if (way && !round.current?.target) life.at(way);
      }),
      listen<Round>(EVT_RING, async ({ payload }) => {
        if (isMark(payload)) {
          const way = wayTo(payload, await itsHead(figure.current, lower.current.px));
          if (way) life.looks(way);
          return;
        }
        round.current = payload.target ? payload : null;
        void aim();
      }),
      // "Show me": it points at what the ring is around, for as long as the ring is there.
      listen<PlaceShown>(GUIDE_EVENTS.shown, async ({ payload: at }) => {
        const head = await itsHead(figure.current, lower.current.px);
        life.at({ x: at.x - head.x, y: at.y - head.y }, SHOWN_S);
      }),
    ];
    let last: { x: number; y: number } | null = null;
    offs.push(
      getCurrentWindow().onMoved(({ payload: p }) => {
        if (last) life.moved(p.x - last.x, p.y - last.y);
        last = p;
        if (round.current && performance.now() - aimed.current > AIM_MS) void aim();
      }),
    );
    for (const off of offs) off.catch(missed);
    // One that was up before this page was.
    void ringNow().then((up) => {
      if (!up?.target || isMark(up) || round.current) return;
      round.current = up;
      void aim();
    });
    return () => {
      for (const off of offs) void off.then((stop) => stop()).catch(quiet);
    };
  }, [engine, life, still, aim]);
  /** For each block unit that the engine has its head lower, in px of the page. */
  const perUnit = unit.current * big * legsOf(build);
  const onFrame = useCallback(
    (dt: number) => {
      if (!still) life.frame(dt);
      // Asked for a dance on the way, it stops for it.
      if (!life.onItsWay) stays.current = false;
      else if (engine.whole && !stays.current) {
        stays.current = true;
        void deskNow.current?.go("stay");
      }
      if (moves && !life.moves) {
        setMoves(false);
        // Not on the Dock after all.
        if (engine.seated === "edge" && !onDock) engine.sit(null);
        const does = there.current;
        there.current = null;
        does?.();
        if (round.current) void aim();
      }
      // Its talk box and its bubble stay over its head: they come down with it when it sits.
      const now = lower.current, px = Math.round(engine.lower * perUnit);
      if (px !== now.px) {
        lower.current = { px, moves: true };
        document.documentElement.style.setProperty("--dbd-lower", `${px}px`);
      } else if (now.moves) {
        now.moves = false;
        report();
      }
      // An arm went up, or it kicks a leg out: that is somewhere else to click now.
      const was = told.current;
      if (!still && performance.now() - was.at >= FOLLOWS_MS) {
        const is = places();
        if (is.length !== was.places.length || is.some((b, i) => b.some((v, k) => Math.abs(v - was.places[i][k]) > MOVED_PX))) report();
        else was.at = performance.now() - FOLLOWS_MS / 2;
      }
    },
    [engine, life, still, perUnit, report, places, moves, onDock, aim],
  );

  // ── Drag it to move it (Lens Core moves the window, and says when it is let go); click it to talk ──
  const press = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (e.button === 0) press.current = { x: e.clientX, y: e.clientY };
  };
  const onMove = (e: React.PointerEvent) => {
    const from = press.current;
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
    press.current = null;
    const off = offBy(figure.current);
    setHeld(true);
    there.current = null;
    life.pickUp();
    const px = window.devicePixelRatio || 1;
    invoke("buddy_desk_drag", { x: from.x * px, y: from.y * px, off }).catch((e: unknown) => {
      setHeld(false);
      life.drop();
      logFail("Lens Buddy", "move it")(e);
    });
  };
  const onUp = () => {
    if (!press.current) return;
    press.current = null;
    // A click on it while its hand is up is your hand (`onMeet`).
    if (!engine.offers) toggle(!open);
  };

  const pick = (id: DeskMenuId) => {
    setMenu(false);
    if (id === "studio") void invoke("open_surface", { label: "buddy" }).catch(oops("open the Lens Buddy studio"));
    else if (id === "sign") restyle(putDownSign(style));
    else if (id === "stay") void desk?.go("stay");
    else if (id === "peek" && desk) {
      toggle(false);
      if (side) void desk.peek(null);
      else void peekFrom(desk, ["bottom", "left", "right"]).then((at) => at ?? tell("There's no edge here to hide behind."));
    }
    else if (id === "film") desk?.film(!desk.filmed);
    else if (id === "hour") desk?.rest();
    else desk?.set(false);
  };

  const status = statusOf({
    asleep: engine.asleep, magic: engine.magic, attention: "idle", level: settings.level, reel: false, talk: phase, together: together?.kind, doing: talk.state.doing, waits: talk.state.waits,
    offers: engine.offers, seated: engine.seated, walks: life.onItsWay, shows: ring !== null,
  });
  return (
    <div className="dbd" data-side={side ?? undefined} data-out={out ? "" : undefined} data-sizing={sizing ? "" : undefined} data-under={under ? "" : undefined}>
      <div className="dbd-panel" ref={panel}>
        {menu ? <DeskMenu name={name} is={{ filmed: !!desk?.filmed, peeks: !!side, signed, follows: desk?.follows }} big={desk?.big ?? 1} onPick={pick} onSize={onSize} /> : null}
        {bubble && !menu ? (
          <SpeechBubble
            bubble={bubble}
            name={name}
            talk={spoken ? talk : null}
            offer={note?.offer}
            onOffer={(say) => {
              setNote(null);
              again();
              talk.send(say);
            }}
            onHide={() => (spoken ? setHidden(ask) : setNote(null))}
            onLeave={() => box.current?.focus()}
          />
        ) : null}
        {open && !menu ? (
          <div className="dbd-talk">
            <TalkBox talk={talk} name={name} typed={typed} onTyped={setTyped} box={box} onStart={again} small />
            <IconButton size="sm" label="More" aria-haspopup="menu" aria-expanded={menu} icon={<Ellipsis {...ICON} />} onClick={() => setMenu(!menu)} />
          </div>
        ) : null}
      </div>
      <div
        className="dbd-figure"
        ref={figure}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (press.current = null)}
        onPointerEnter={() => setNear(true)}
        onPointerLeave={() => setNear(false)}
        onTransitionEnd={report}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu(true);
        }}
      >
        {pc.shown && desk?.on !== false ? (
          <BuddyView
            engine={engine}
            style={style}
            shot="full"
            follow={settings.follow}
            label={pictureLabel(name, worn, status)}
            maxFps={moves ? ON_ITS_WAY_FPS : Math.max(engine.joined ? WITH_YOU_FPS : 0, pc.quiet || pc.away ? QUIET_FPS : LEVEL_FPS[settings.level])}
            paused={still}
            onFrame={onFrame}
            onMeet={(five) => meet(five, engine, talk)}
            ownColours={settings.ownColours}
            steady
            quiet
          />
        ) : null}
        <button type="button" className="dbd-open" data-weight="light" aria-expanded={open} aria-label={`Talk to ${name}`} onClick={(e) => e.detail === 0 && toggle(!open)} />
      </div>
      <TalkNews state={spoken ? talk.state : { ...talk.state, show: null, offer: note?.offer ?? null, choices: [], walk: null, together: null, learned: null }} bubble={bubble} />
    </div>
  );
};
