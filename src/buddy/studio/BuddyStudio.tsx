// Lens Buddy: the studio. One window to make a Buddy, move it and talk to it. The Buddy's stage is the
// whole window; everything else sits lightly over it: the name at the top left, the view keys on the
// left, the box you talk through at the bottom, and on the right one panel with a rail of tabs (Look,
// Body, Face, Outfit, Moves, Voice). The page is written in the order it is read: the bubble comes right
// before the box, so Shift+Tab from the box reaches its keys. The panel folds to its rail, and "Just the Buddy"
// (or a double click on the stage) hides everything but the Buddy. Share and the studio's own
// settings open from the header. The Buddy notices being dressed: it looks at the panel, smiles at a
// new look, spins for Surprise me, shakes its head at Start over and nods at its name.
//
// The studio holds no behaviour of its own. Every key calls the engine, every choice is one field of
// the remembered settings (src/buddy/store.ts) or of the engine's rig, and the talk is the same state
// machine wherever it runs (src/buddy/talk). It needs nothing from Lens Core directly, so the same
// component is the window's content (src/surfaces/BuddySurface.tsx) and the harness's
// (tools/parity/buddy): each hands it the talk ports for where it is.
import React, { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Camera, ChevronLeft, ChevronRight, Dices, Maximize2, MessageCircle, Mic, Minimize2, Minus, Palette, PanelRightClose, PanelRightOpen, PersonStanding, Play, Plus, RotateCcw, Rotate3d, Settings2, Share2, Shirt, Smile, Square, Undo2, Zap } from "lucide-react";
import { logFail } from "../../failsafe/calls";
import { LensOrb } from "../../presence/LensOrb";
import { Button, Chip, IconButton, KeyChip } from "../../ui";
import { BuddyView, ZOOM_MAX, ZOOM_MIN } from "../BuddyView";
import type { ClipWish } from "../clip";
import { BuddyEngine, type Playable } from "../engine";
import { moveForKey } from "../moves";
import { entrance, outfitOn } from "../outfits";
import { WIDGETS_PLACE } from "../outside";
import { REEL_SECONDS, cuesBetween, type ReelCue } from "../reel";
import { SHOT_COPY } from "../render/layout";
import { STUDIO_TABS, nameNow, styleNow, type BuddySettings, type StudioTab } from "../store";
import { rollStyle } from "../share";
import { signAlong } from "../sign";
import { styleFor } from "../style";
import { meet } from "../talk/fives";
import { bubbleOf, poseOf } from "../talk/machine";
import type { TalkPorts } from "../talk/ports";
import { TEMPER_HELLO } from "../temper";
import { BUDDY_SHOTS, type BuddyRig, type BuddyShot, type BuddyStyle, type MagicState, type OwnColours } from "../types";
import { useBuddySettings } from "../useBuddySettings";
import { useBuddyTalk } from "../useBuddyTalk";
import type { DeskSwitch } from "../useDesk";
import type { Sky } from "../useOutside";
import { SenseError, type SensePort } from "../sense";
import type { OpenSight } from "../sight";
import { withTaught } from "../taught";
import { useWish } from "../useWish";
import type { BuddySound } from "../sounds";
import { MicError, VoiceReactor, openMic, type Mic as OpenMic, type MicStatus } from "../voice";
import { followEmpty, wearNow } from "../wear";
import { Choices, tabWord } from "./Choices";
import { NameField } from "./NameField";
import { ColourTab, FaceTab } from "./LookTab";
import { Pop } from "./Pop";
import { MoreTab } from "./MoreTab";
import { LessonCard } from "./LessonCard";
import { MovesTab } from "./MovesTab";
import { ShapeTab } from "./ShapeTab";
import { ShareTab } from "./ShareTab";
import { TalkTab } from "./TalkTab";
import { WearTab, type WeatherSwitch } from "./WearTab";
import { LENS_STATES, PROCESSOR_NOTE_MS, REEL_KEY, SIGHT_COPY, SOUND_COPY, TAB_COPY, TALK_KEY, backInBox, hintFor, lensStateForKey, pictureLabel, sightLine, statusOf, wornCount } from "./model";
import { SpeechBubble } from "./SpeechBubble";
import { TalkBox, useCalled, useShown, useVoiceKey, useWatched } from "./TalkBox";
import { TalkNews } from "./TalkNews";
import { useSight } from "./useSight";
import "./studio.css";

export interface BuddyStudioProps {
  /** How a talk reaches a brain, a voice and a microphone here. */
  ports: TalkPorts;
  /** The Buddy to show. The window passes one that listens to Lens; leave it out and the studio makes its own. */
  engine?: BuddyEngine;
  /** The window's own buttons, shown at the end of the header. */
  windowButtons?: React.ReactNode;
  /** Holds time still, so a picture of the studio is the same every time. */
  still?: boolean;
  /** The switch that puts it on the desktop. Left out where there is none (the website, the preview). */
  desk?: DeskSwitch | null;
  /** What it knows of the weather. Left out where it can't know any. */
  sky?: Sky;
  /** False where a microphone can't be opened just to measure loudness (a browser preview): that row is left out. */
  micAllowed?: boolean;
  /** Who says yes to the microphone and the camera. Left out where the browser itself asks. */
  sense?: SensePort;
  /** Opens the camera, to copy the person and to be taught a move. Left out where there is none to be had. */
  sight?: OpenSight;
}

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
const RAIL_ICON = { size: 17, strokeWidth: 2, "aria-hidden": true } as const;
const TAB_ICON: Record<StudioTab, React.ReactNode> = {
  look: <Palette {...RAIL_ICON} />,
  body: <PersonStanding {...RAIL_ICON} />,
  face: <Smile {...RAIL_ICON} />,
  outfit: <Shirt {...RAIL_ICON} />,
  moves: <Zap {...RAIL_ICON} />,
  voice: <MessageCircle {...RAIL_ICON} />,
};
/** Surprise me spins it once round in this long. */
const SPIN_MS = 750;
const stillWanted = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Each press of a turn key: an eighth of the way round. */
const TURN_STEP = Math.PI / 4;
/** The turn key: once round in about twelve seconds. */
const SPIN = (Math.PI * 2) / 12;
const ZOOM_STEP = 1.25;
/** While it copies the person they see it as they see themselves in a mirror: from the waist up. */
const MIRROR_VIEW = { shot: "bust", zoom: 0.64 } as const;
/** While it breathes or stretches with them they see all of it, up to its hands over its head. */
const WHOLE_VIEW = { shot: "full", zoom: 0.8 } as const;

export const BuddyStudio: React.FC<BuddyStudioProps> = ({ ports, engine: given, windowButtons, still = false, desk = null, sky, micAllowed = true, sense, sight: openSight }) => {
  const own = useMemo(() => new BuddyEngine(), []);
  const engine = given ?? own;
  // Asleep, the mood, the level and the talk change rarely; the studio redraws its chrome only when they do.
  const version = () => engine.version;
  useSyncExternalStore(engine.subscribe, version, version);

  const { settings, patch, restyle } = useBuddySettings();
  const style = styleNow(settings);
  const name = nameNow(settings);
  const [rig, setRig] = useState<BuddyRig>(() => ({ ...engine.rig }));
  const [mic, setMic] = useState<MicStatus>("off");
  const [reelOn, setReelOn] = useState(false);
  const [status, setStatus] = useState("Awake");
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const panel = useId();
  const [hidden, setHidden] = useState(-1);
  // Surprise me and Start over each keep what was there, so one press of Undo puts it back.
  const [undo, setUndo] = useState<Pick<BuddySettings, "name" | "style" | "voice" | "speed" | "pitch" | "brain" | "temper"> | null>(null);
  const [pop, setPop] = useState<"" | "share" | "gear">("");
  // Asked for a clip or a picture of itself, the Share popover opens on the panel that makes one.
  const [clip, setClip] = useState<ClipWish | null>(null);
  const popFor = (which: "share" | "gear") => (open: boolean) => {
    setPop(open ? which : "");
    setClip(null);
  };
  const makeClipOf = (wish: ClipWish) => {
    setBare(false);
    setClip(wish);
    setPop("share");
  };
  // The panel folded to its rail, and everything hidden but the Buddy. Neither is remembered.
  const [folded, setFolded] = useState(false);
  const [bare, setBare] = useState(false);
  // How the stage is being looked at: closer or further than the shot, and turned or not. Not
  // remembered: the studio opens facing you, at the shot you left it on.
  const [zoom, setZoom] = useState(1);
  const [turned, setTurned] = useState(false);
  const [spinning, setSpinning] = useState(false);
  // On a PC whose graphics card can't draw it, the stage first says why it moves in fewer steps.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!slow) return;
    const t = window.setTimeout(() => setSlow(false), PROCESSOR_NOTE_MS);
    return () => window.clearTimeout(t);
  }, [slow]);
  const turnBy = (dir: 1 | -1) => {
    engine.turn = { x: engine.turn.x + dir * TURN_STEP, y: engine.turn.y };
  };
  const spin = (on: boolean) => {
    engine.spin = on ? SPIN : 0;
    setSpinning(on);
  };
  useEffect(() => () => void (engine.spin = 0), [engine]);
  const faceFront = () => {
    spin(false);
    // The nearest way back to the front: never more than half a turn.
    const round = Math.PI * 2;
    engine.turn = { x: Math.round(engine.turn.x / round) * round, y: 0 };
    zoomTo(1);
  };

  // Copying the person, and being taught a move (useSight.ts).
  const sight = useSight(engine, openSight, sense);
  const seeing = sight !== null && sight.phase !== "off";
  const sightNow = useRef(sight);
  sightNow.current = sight;
  // The view goes to a mirror's by itself, or back to where all of it can be seen, and home when that is
  // over. Moved by hand, it stays where it was put.
  const { joined } = engine;
  const [led, setLed] = useState<{ shot: BuddyShot; zoom: number } | null>(null);
  useEffect(() => setLed(joined ? WHOLE_VIEW : seeing ? MIRROR_VIEW : null), [joined, seeing]);
  const view = led ?? { shot: settings.shot, zoom };
  const zoomTo = (next: number) => {
    if (led) patch({ shot: led.shot });
    setLed(null);
    setZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)));
  };

  // Words the microphone heard before something else closed it wait in the box, to send or change.
  // Words that got no answer go back in the box, unless the person has typed something new there.
  const giveBack = useCallback((text: string) => setTyped((now) => backInBox(now, text)), []);
  const talk = useBuddyTalk(engine, ports, { settings, patch }, giveBack, {
    desk, onDress: () => keepForUndo(), clip: makeClipOf, copying: sight ? { on: seeing, sees: sight.phase === "copying", copy: sight.copy, teach: sight.teach } : undefined,
  });
  const talkNow = useRef(talk);
  talkNow.current = talk;
  // It can't copy someone and breathe with them.
  useEffect(() => {
    if (seeing) talkNow.current.over();
  }, [seeing]);
  const { together, ring } = talk.state, phase = poseOf(talk.state);
  // A brain that runs outside Lens has to start up first: the Buddy shows it loading until the first
  // word of the answer comes, then searching while the rest does (src/buddy/states.ts).
  const connecting = phase === "thinking" && !talk.state.reply && !talk.state.doing && settings.brain !== "lens";
  useEffect(() => {
    engine.connecting = connecting;
  }, [engine, connecting]);
  const bubble = bubbleOf(talk.state);
  // Out on the desktop, that one says it.
  useWish(engine, { settings, patch }, phase === "idle" && !together && !ring && !still && !desk?.on, talk.greet);
  const { guide } = ports;
  const weather: WeatherSwitch | undefined = sky === undefined ? undefined : {
    on: settings.weather, sky,
    onChange: (on) => patch({ weather: on, ...(on ? { style: followEmpty(style) } : {}) }),
    ...(guide ? { onShow: () => void guide.show(WIDGETS_PLACE).catch(logFail("Lens Buddy", "show where it is")) } : {}),
  };

  const reel = useRef<{ t: number; backTo: BuddyShot } | null>(null);
  const openedMic = useRef<OpenMic | null>(null);
  const micAsked = useRef(false);
  const micTicket = useRef(0);
  const reactor = useRef(new VoiceReactor());
  const statusNow = useRef(status);
  // While it glances at the panel the header still says what it was doing.
  const glancing = useRef(false);
  const turnedNow = useRef(false);
  const settingsNow = useRef(settings);
  settingsNow.current = settings;

  useEffect(() => {
    engine.level = settings.level;
    engine.temper = settings.temper;
  }, [engine, settings.level, settings.temper]);

  const onRig = useCallback(
    (p: Partial<BuddyRig>) => {
      Object.assign(engine.rig, p);
      setRig({ ...engine.rig });
    },
    [engine],
  );
  const onLook = useCallback((point: { x: number; y: number } | null) => engine.attend(point, "pad"), [engine]);
  const onMove = useCallback((move: Playable) => engine.perform(move), [engine]);
  const onLens = useCallback(
    (id: Exclude<MagicState, "idle">) => {
      const holds = LENS_STATES.find((s) => s.id === id)?.holds;
      // It can't show that and breathe with someone.
      talkNow.current.over();
      engine.setMagic(holds && engine.magic === id ? "idle" : id);
    },
    [engine],
  );

  // ── The microphone that only measures loudness: off until the person turns it on ──
  const stopMic = useCallback(() => {
    micTicket.current++;
    openedMic.current?.stop();
    openedMic.current = null;
    engine.hear(null);
    if (micAsked.current) sense?.off("microphone");
    micAsked.current = false;
  }, [engine, sense]);
  const onMic = useCallback(
    (on: boolean) => {
      stopMic();
      if (!on) {
        setMic("off");
        return;
      }
      setMic("starting");
      const ticket = micTicket.current;
      micAsked.current = true;
      void (sense?.on("microphone") ?? Promise.resolve()).then(() => openMic()).then(
        (opened) => {
          // Turned off again while Windows was still asking.
          if (ticket !== micTicket.current) {
            opened.stop();
            return;
          }
          openedMic.current = opened;
          reactor.current = new VoiceReactor();
          setMic("listening");
        },
        (e: unknown) => {
          if (ticket !== micTicket.current) return;
          stopMic();
          setMic(e instanceof MicError ? e.status : ((e instanceof SenseError && e.why) || "unavailable"));
        },
      );
    },
    [stopMic, sense],
  );
  useEffect(() => stopMic, [stopMic]);
  // Out of sight, in a call or a game, Lens ends it, and the row says why.
  useEffect(
    () =>
      sense?.ended((why) => {
        if (micAsked.current) setMic(why);
        stopMic();
      }),
    [sense, stopMic],
  );

  // ── The reel ──
  const stopReel = useCallback(() => {
    const was = reel.current;
    if (!was) return;
    reel.current = null;
    setReelOn(false);
    engine.setMagic("idle");
    engine.enter();
    patch({ shot: was.backTo });
  }, [engine, patch]);
  const toggleReel = useCallback(() => {
    if (reel.current) {
      stopReel();
      return;
    }
    talkNow.current.over();
    // "Sleep" toggles, so this wakes a sleeping Buddy before the show.
    if (engine.asleep) engine.perform("sleep");
    reel.current = { t: -1, backTo: settingsNow.current.shot };
    setReelOn(true);
  }, [engine, stopReel]);
  const play = useCallback(
    (cue: ReelCue) => {
      if (cue.presence === "leave") engine.leave();
      if (cue.presence === "enter") engine.enter();
      if (cue.shot) patch({ shot: cue.shot });
      if (cue.magic) engine.setMagic(cue.magic);
      if (cue.move) engine.perform(cue.move);
    },
    [engine, patch],
  );

  // Once a frame, before the engine steps: the reel's cues, the voice, and the header's one line.
  const onFrame = useCallback(
    (dt: number) => {
      const run = reel.current;
      if (run) {
        const from = run.t;
        run.t = from < 0 ? 0 : from + dt;
        for (const cue of cuesBetween(from, run.t)) play(cue);
        if (run.t >= REEL_SECONDS) stopReel();
      }
      const listening = openedMic.current;
      if (listening) engine.hear(reactor.current.sample(listening.level(), dt));
      const next = statusOf({
        asleep: engine.asleep, magic: engine.magic, attention: glancing.current ? "idle" : engine.attention, level: engine.level, reel: reel.current !== null, talk: engine.talk,
        copying: sightNow.current?.phase === "copying", together: talkNow.current.state.together?.kind,
        doing: talkNow.current.state.doing, waits: talkNow.current.state.waits, offers: engine.offers, seated: engine.seated, shows: talkNow.current.state.ring !== null,
      });
      if (next !== statusNow.current) {
        statusNow.current = next;
        setStatus(next);
      }
      const isTurned = Math.cos(engine.turn.x) < 0.9999 || Math.abs(engine.turn.y) > 0.01 || engine.spin !== 0;
      if (isTurned !== turnedNow.current) {
        turnedNow.current = isTurned;
        setTurned(isTurned);
      }
    },
    [engine, play, stopReel],
  );

  // ── Talking to it (TalkBox.tsx) ──
  const showBubbleAgain = useCallback(() => setHidden(-1), []);
  const toBox = useCallback(() => box.current?.focus(), []);
  /** Something to say goes in the box, to send or to change first. */
  const toSay = (line: string) => {
    setTyped(line);
    toBox();
  };
  useVoiceKey(ports, talkNow, showBubbleAgain);
  useCalled(ports, talkNow, showBubbleAgain);
  useShown(ports, talkNow);
  useWatched(ports, talkNow);

  // Keys play moves anywhere in the window. Ctrl, Alt and Win belong to Windows and Lens.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (e.key === "Escape" && (talkNow.current.state.phase !== "idle" || talkNow.current.state.together || talkNow.current.state.ring)) {
        talkNow.current.stop();
        return;
      }
      // One press is one step out: of the lesson, and then the camera is off.
      if (e.key === "Escape" && sightNow.current && (sightNow.current.lesson || sightNow.current.phase !== "off")) {
        e.preventDefault();
        if (sightNow.current.lesson) sightNow.current.over();
        else sightNow.current.copy(false);
        return;
      }
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const move = moveForKey(e.key);
      const lens = lensStateForKey(e.key);
      if (move) engine.perform(move.id);
      else if (lens) onLens(lens.id);
      else if (e.key === REEL_KEY) toggleReel();
      else if (e.key === TALK_KEY) {
        // Or the box would get the key as well.
        e.preventDefault();
        toBox();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine, onLens, toggleReel, toBox]);

  const micOn = mic === "listening" || mic === "starting";
  const listening = phase === "listening";
  const busy = phase === "thinking" || phase === "speaking";
  const hint = hintFor({ reel: reelOn, asleep: engine.asleep, level: settings.level, follow: settings.follow, talk: phase, slow, together: together !== null, offers: engine.offers });
  const showBubble = bubble !== null && (bubble.kind === "step" || !(phase === "idle" && hidden === talk.state.ask));

  // ── Making it: a new one by chance, or the first one again, each with a way back ──
  const sound: BuddySound = { voice: settings.voice, speed: settings.speed, pitch: settings.pitch };
  const keepForUndo = () => setUndo({ name, style, ...sound, brain: settings.brain, temper: settings.temper });
  const surprise = () => {
    keepForUndo();
    patch({ style: signAlong(rollStyle(), style) });
    // Once round, quickly, and back to the front: a new Buddy turns up. Still, it just says hello.
    if (stillWanted()) {
      engine.react("hello");
      return;
    }
    engine.spin = (Math.PI * 2 * 1000) / SPIN_MS;
    window.setTimeout(() => {
      engine.spin = 0;
      const round = Math.PI * 2;
      engine.turn = { x: Math.round(engine.turn.x / round) * round, y: 0 };
      engine.react("hello");
    }, SPIN_MS);
  };
  const startOver = () => {
    keepForUndo();
    patch({ style: styleFor("ray"), temper: "calm" });
    engine.react("shake");
  };
  const undoIt = () => {
    if (!undo) return;
    keepForUndo();
    patch(undo);
  };
  // A Buddy brought out of the kept ones, or brought in, can be put back the same way.
  const replace = (next: BuddySettings) => {
    keepForUndo();
    patch({ ...next, tab: settings.tab });
    engine.react("hello");
  };
  // Dressing it: a new look or a new thing to wear gets a smile, and an outfit makes an entrance.
  const dress = (p: Partial<BuddyStyle>) => {
    restyle(p);
    if (p.material || p.palette || p.wear || p.hair) engine.react(entrance(style, { ...style, ...p }));
  };
  // A whole outfit, or taking everything off, takes the place of all it had on, so Undo puts that
  // back. Going from one outfit to the next keeps the first Undo: what the person had chosen themselves.
  const dressWhole = (p: Partial<BuddyStyle>) => {
    if (outfitOn(style) === null || !p.wear || wornCount({ wear: p.wear }) === 0) keepForUndo();
    dress(p);
  };
  // Colours of the person's own: six new ones at once, or the first change to a set that came ready,
  // take the place of what was there, so Undo puts that back. After that, each turn of the wheel is part
  // of the same change.
  const recolour = (own: OwnColours, whole: boolean) => {
    if (whole || style.palette !== "own") keepForUndo();
    restyle({ palette: "own", own });
    if (whole) engine.react("smile");
  };
  const rename = (next: string) => {
    patch({ name: next });
    engine.react("nod");
  };
  // Choosing a panel: the Buddy glances over at it, then back.
  const glance = useRef(0);
  const openTab = (tab: StudioTab) => {
    patch({ tab });
    setFolded(false);
    if (engine.attention === "pointer") return;
    glancing.current = true;
    engine.attend({ x: 1.2, y: -0.2 }, "pad");
    window.clearTimeout(glance.current);
    glance.current = window.setTimeout(() => {
      engine.attend(null, "pad");
      glancing.current = false;
    }, 900);
  };
  useEffect(() => () => window.clearTimeout(glance.current), []);
  // Escape brings the studio back from "Just the Buddy".
  useEffect(() => {
    if (!bare) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setBare(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bare]);

  // The microphone and the camera, while they are on: the chips that must never be missed.
  const senses = (
    <>
      {listening ? (
        <Chip className="bst-mic" icon={<Mic size={12} aria-hidden />} label="Microphone on. Press to stop listening." onClick={talk.stop}>
          Listening
        </Chip>
      ) : micOn ? (
        <Chip className="bst-mic" icon={<Mic size={12} aria-hidden />} label="Microphone on. Press to turn it off." onClick={() => onMic(false)}>
          Microphone on
        </Chip>
      ) : null}
      {sight && seeing ? (
        <Chip className="bst-mic" icon={<Camera size={12} aria-hidden />} label={SIGHT_COPY.chipLabel} onClick={() => sight.copy(false)}>
          {SIGHT_COPY.chip}
        </Chip>
      ) : null}
    </>
  );
  // What the camera is up to, and why it has gone off where its own panel isn't there to say so.
  const about = sight ? sightLine(sight) || (settings.tab === "moves" && !folded ? "" : sight.why) : "";

  return (
    <div className={`bst${bare ? " is-bare" : ""}${folded ? " is-folded" : ""}`} data-who={style.who} data-material={style.material}>
      <header className="bst-head" data-tauri-drag-region>
        <LensOrb size={20} />
        <div className="bst-title" data-tauri-drag-region>
          <NameField name={name} onName={rename} className="bst-name-title" />
          <span data-tauri-drag-region>Lens Buddy. {status}</span>
        </div>
        <span className="bst-head-gap" data-tauri-drag-region />
        {bare ? null : senses}
        <div className="bst-make" role="group" aria-label="Make a new one">
          <Button size="sm" icon={<Dices {...ICON} />} aria-label="Surprise me" onClick={surprise}>
            <span className="bst-head-word">Surprise me</span>
          </Button>
          {undo ? <IconButton size="sm" label="Undo: put the last one back" icon={<Undo2 {...ICON} />} onClick={undoIt} /> : null}
        </div>
        <Pop
          open={pop === "share"}
          onOpen={popFor("share")}
          label="Your Buddies and sharing"
          className="bst-share-pop"
          trigger={(t) => <IconButton size="sm" label="Your Buddies and sharing" icon={<Share2 {...ICON} />} {...t} />}
        >
          <ShareTab settings={settings} onSettings={patch} onReplace={replace} onStartOver={startOver} wallpaper={ports.wallpaperPicture} copyFile={ports.copyFile} clip={clip} />
        </Pop>
        <Pop
          open={pop === "gear"}
          onOpen={popFor("gear")}
          label="Studio settings"
          className="bst-gear-pop"
          trigger={(t) => <IconButton size="sm" label="Studio settings: how lively, following the pointer" icon={<Settings2 {...ICON} />} {...t} />}
        >
          <MoreTab
                name={name}
                level={settings.level}
                desk={desk}
                follow={settings.follow}
                onLevel={(level) => patch({ level })}
                onFollow={(follow) => patch({ follow })}
                rig={rig}
                onRig={onRig}
                onLook={onLook}
                mic={micAllowed ? mic : "unavailable"}
                micAllowed={micAllowed}
                onMic={onMic}
              />
        </Pop>
        <IconButton size="sm" label="Just the Buddy (double-click the stage)" icon={<Maximize2 {...ICON} />} onClick={() => setBare(true)} />
        {windowButtons}
      </header>
      {bare ? (
        <div className="bst-bare-keys">
          {senses}
          <IconButton className="bst-unbare" size="sm" label="Show the studio again (Esc)" icon={<Minimize2 {...ICON} />} onClick={() => setBare(false)} />
        </div>
      ) : null}

      <div className="bst-view" role="group" aria-label="How close, turn and zoom">
        <Choices
          className="bst-shots"
          keyClass="bst-shot"
          weight="light"
          label="How close"
          value={view.shot}
          options={BUDDY_SHOTS.map((s) => ({ id: s }))}
          onChange={(shot) => {
            setLed(null);
            patch({ shot });
          }}
          render={(o) => SHOT_COPY[o.id]}
        />
        <div className="bst-view-keys">
          <IconButton size="sm" label="Turn it to the left" icon={<ChevronLeft {...ICON} />} onClick={() => turnBy(-1)} />
          <IconButton size="sm" label="Turn it to the right" icon={<ChevronRight {...ICON} />} onClick={() => turnBy(1)} />
          <IconButton size="sm" label="Closer" disabled={view.zoom >= ZOOM_MAX} icon={<Plus {...ICON} />} onClick={() => zoomTo(view.zoom * ZOOM_STEP)} />
          <IconButton size="sm" label="Further back" disabled={view.zoom <= ZOOM_MIN} icon={<Minus {...ICON} />} onClick={() => zoomTo(view.zoom / ZOOM_STEP)} />
          <IconButton
            size="sm"
            label={spinning ? "Stop turning" : "Turn it slowly round"}
            variant={spinning ? "default" : "ghost"}
            icon={<Rotate3d {...ICON} />}
            onClick={() => spin(!spinning)}
          />
          <IconButton size="sm" label="Face the front again" disabled={!turned && view.zoom === 1} icon={<RotateCcw {...ICON} />} onClick={faceFront} />
        </div>
      </div>

      <main
        className="bst-stage"
        onDoubleClick={(e) => {
          // A double click on the stage is "Just the Buddy"; on a key or the talk box it is not.
          if ((e.target as HTMLElement).closest("button, input, .bst-bubble, .bst-lesson")) return;
          setBare(!bare);
        }}
      >
        <div className="bst-stage-view">
          <BuddyView
            engine={engine}
            style={style}
            shot={view.shot}
            follow={settings.follow}
            label={pictureLabel(name, wearNow(style, engine), status)}
            paused={still}
            onFrame={onFrame}
            ownColours={settings.ownColours}
            turnable
            zoom={view.zoom}
            onZoom={zoomTo}
            onDrawer={setSlow}
            onMeet={(five) => meet(five, engine, talk)}
          />
          {showBubble && bubble ? (
            <SpeechBubble
              bubble={bubble}
              name={name}
              talk={talk}
              onHide={() => setHidden(talk.state.ask)}
              onLeave={toBox}
            />
          ) : null}
          {bare ? null : about ? <p className="bst-hint is-sight">{about}</p> : hint && !sight?.lesson ? <p className="bst-hint">{hint}</p> : null}
          {sight ? (
            <LessonCard
              sight={sight}
              taught={settings.taught}
              onPlay={onMove}
              onKeep={(move) => patch({ taught: withTaught(settings.taught, move) })}
              onLeave={() => (document.getElementById("bst-teach") ?? box.current)?.focus()}
            />
          ) : null}
        </div>
      </main>

      <TalkBox talk={talk} name={name} typed={typed} onTyped={setTyped} box={box} onStart={showBubbleAgain} />

      <aside className="bst-side" aria-label="Make your Buddy">
        <div className="bst-rail-col">
          <IconButton
            className="bst-fold"
            size="sm"
            label={folded ? "Open the panel" : "Fold the panel away"}
            icon={folded ? <PanelRightOpen {...ICON} /> : <PanelRightClose {...ICON} />}
            onClick={() => setFolded(!folded)}
          />
          <Choices
            className="bst-rail"
            label="Panel"
            panel={panel}
            value={folded ? "" : settings.tab}
            rest={settings.tab}
            options={STUDIO_TABS.map((t) => ({ id: t, name: `${TAB_COPY[t].label}. ${TAB_COPY[t].line}` }))}
            onChange={openTab}
            render={(o) => (
              <>
                {TAB_ICON[o.id]}
                <span className="bst-rail-name" id={tabWord(panel, o.id)}>
                  {TAB_COPY[o.id].label}
                </span>
              </>
            )}
          />
        </div>
        {folded ? null : (
          <div className="bst-panel" key={settings.tab} role="tabpanel" id={panel} aria-labelledby={tabWord(panel, settings.tab)}>
            {settings.tab === "look" ? (
              <ColourTab style={style} onStyle={dress} onOwn={recolour} ownColours={settings.ownColours} onOwnColours={(ownColours) => patch({ ownColours })} wallpaper={ports.wallpaper} />
            ) : null}
            {settings.tab === "body" ? <ShapeTab style={style} onStyle={restyle} /> : null}
            {settings.tab === "face" ? <FaceTab style={style} onStyle={dress} /> : null}
            {settings.tab === "outfit" ? <WearTab style={style} onStyle={dress} onOutfit={dressWhole} weather={weather} /> : null}
            {settings.tab === "moves" ? (
              <MovesTab
                style={style}
                temper={settings.temper}
                onTemper={(temper) => {
                  patch({ temper });
                  engine.react(TEMPER_HELLO[temper]);
                }}
                asleep={engine.asleep}
                seated={engine.seated !== null}
                magic={engine.magic}
                onMove={onMove}
                onLens={onLens}
                sight={sight}
                taught={settings.taught}
                onTaught={(taught) => patch({ taught })}
                onTry={toSay}
                desk={desk}
                onSay={(say) => {
                  showBubbleAgain();
                  talk.send(say);
                }}
                reel={
                  <Button
                    className="bst-reel"
                    icon={reelOn ? <Square {...ICON} /> : <Play {...ICON} />}
                    aria-keyshortcuts={REEL_KEY}
                    onClick={toggleReel}
                  >
                    {reelOn ? "Stop the reel" : "Play the reel"}
                    <span className="bst-key-chip" aria-hidden="true">
                      <KeyChip keys={REEL_KEY} />
                    </span>
                  </Button>
                }
              />
            ) : null}
            {settings.tab === "voice" ? (
              <TalkTab
                ports={ports}
                name={name}
                brain={settings.brain}
                claude={settings.claude}
                speak={settings.speak}
                sound={sound}
                acts={settings.acts}
                followUp={settings.followUp}
                memory={settings.memory}
                turns={talk.state.turns}
                onBrain={(brain) => patch({ brain })}
                onClaude={(claude) => patch({ claude })}
                onSpeak={(speak) => patch({ speak })}
                onSound={(to) => {
                  patch(to);
                  talk.sample(SOUND_COPY.sample(name), to);
                }}
                onActs={(acts) => patch({ acts })}
                onFollowUp={(followUp) => patch({ followUp })}
                onMemory={(memory) => patch({ memory })}
                onTry={toSay}
                onForget={talk.clear}
              />
            ) : null}
          </div>
        )}
      </aside>
      <TalkNews state={talk.state} bubble={showBubble ? bubble : null} />
    </div>
  );
};
