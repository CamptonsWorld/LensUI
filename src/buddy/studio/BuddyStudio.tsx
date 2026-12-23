// Lens Buddy: the studio. One window to make a Buddy, move it and talk to it. The Buddy's stage is the
// whole window; everything else sits lightly over it: the name at the top left, the view keys at the
// bottom left, the box you talk through at the bottom, and on the right one panel with a rail of
// icons (Look, Body, Face, Outfit, Moves, Voice). The panel folds to its rail, and "Just the Buddy"
// (or a double click on the stage) hides everything but the Buddy. Share and the studio's own
// settings open from the header. The Buddy notices being dressed: it looks at the panel, smiles at a
// new look, spins for Surprise me, shakes its head at Start over and nods at its name.
//
// The studio holds no behaviour of its own. Every key calls the engine, every choice is one field of
// the remembered settings (src/buddy/store.ts) or of the engine's rig, and the talk is the same state
// machine wherever it runs (src/buddy/talk). It needs nothing from Lens Core directly, so the same
// component is the window's content (src/surfaces/BuddySurface.tsx) and the harness's
// (tools/parity/buddy): each hands it the talk ports for where it is.
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowUp, ChevronLeft, ChevronRight, Dices, Maximize2, MessageCircle, Mic, Minimize2, Minus, Palette, PanelRightClose, PanelRightOpen, PersonStanding, Play, Plus,
  RotateCcw, Rotate3d, Settings2, Share2, Shirt, Smile, Square, TriangleAlert, Undo2, Volume2, X, Zap,
} from "lucide-react";
import { LensOrb } from "../../presence/LensOrb";
import { Button, Chip, IconButton, KeyChip } from "../../ui";
import { BuddyView, ZOOM_MAX, ZOOM_MIN } from "../BuddyView";
import { BuddyEngine } from "../engine";
import { moveForKey, type MoveId } from "../moves";
import { REEL_SECONDS, cuesBetween, type ReelCue } from "../reel";
import { SHOT_COPY } from "../render/layout";
import { STUDIO_TABS, nameNow, styleNow, type BuddySettings, type StudioTab } from "../store";
import { rollStyle } from "../share";
import { styleFor } from "../style";
import { bubbleOf, wordsOf, type Bubble } from "../talk/machine";
import type { TalkPorts } from "../talk/ports";
import { useTalk } from "../talk/useTalk";
import { BUDDY_SHOTS, type BuddyRig, type BuddyShot, type BuddyStyle, type MagicState } from "../types";
import { useBuddySettings } from "../useBuddySettings";
import { MicError, VoiceReactor, openMic, type Mic as OpenMic, type MicStatus } from "../voice";
import { Choices } from "./Choices";
import { NameField } from "./NameField";
import { ColourTab, FaceTab } from "./LookTab";
import { Pop } from "./Pop";
import { MoreTab } from "./MoreTab";
import { MovesTab } from "./MovesTab";
import { ShapeTab } from "./ShapeTab";
import { ShareTab } from "./ShareTab";
import { TalkTab } from "./TalkTab";
import { WearTab } from "./WearTab";
import { BUBBLE_WAIT, LENS_STATES, REEL_KEY, TAB_COPY, backInBox, hintFor, lensStateForKey, pictureLabel, sayPlaceholder, statusOf } from "./model";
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
  /** False where a microphone can't be opened just to measure loudness (a browser preview): that row is left out. */
  micAllowed?: boolean;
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
/** The microphone key held this long is being held, not tapped: letting go sends. */
const MIC_HOLD_MS = 350;
const stillWanted = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** One press of a turn key goes this far round, and one press of a zoom key this much closer. */
/** Each press of a turn key: an eighth of the way round. */
const TURN_STEP = Math.PI / 4;
/** The turn key: once round in about twelve seconds. */
const SPIN = (Math.PI * 2) / 12;
const ZOOM_STEP = 1.25;

/** What the Buddy is hearing, thinking or saying, in a bubble over the stage. */
const SpeechBubble: React.FC<{ bubble: Bubble; name: string; onHide: () => void; onAgain: (() => void) | null; onUndo: (() => void) | null }> = ({ bubble, name, onHide, onAgain, onUndo }) => {
  const waiting = (bubble.kind === "heard" || bubble.kind === "thinking") && !bubble.text;
  const words = bubble.kind === "reply" ? wordsOf(bubble.text) : [];
  return (
    <div className={`bst-bubble is-${bubble.kind}`}>
      <b className="bst-bubble-who">{bubble.kind === "heard" ? "You" : name}</b>
      <p role="status">
        {bubble.kind === "trouble" ? <TriangleAlert size={13} strokeWidth={2.2} aria-hidden="true" /> : null}
        {waiting ? (
          <span className="bst-dots">
            {BUBBLE_WAIT[bubble.kind as "heard" | "thinking"]}
            <i aria-hidden="true" />
            <i aria-hidden="true" />
            <i aria-hidden="true" />
          </span>
        ) : bubble.kind === "reply" ? (
          // Words it has not reached yet wait in quieter ink. The text itself never changes, so a
          // screen reader reads the answer once.
          words.map((w, i) => (
            <span key={i} className={i < (bubble.said ?? words.length) ? undefined : "is-unsaid"}>
              {w}{" "}
            </span>
          ))
        ) : (
          bubble.text
        )}
      </p>
      {bubble.kind === "reply" || bubble.kind === "trouble" ? (
        <span className="bst-bubble-keys">
          {onUndo ? <IconButton size="sm" label="Undo what it did" icon={<Undo2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={onUndo} /> : null}
          {bubble.kind === "reply" && onAgain ? (
            <IconButton size="sm" label="Say it aloud" icon={<Volume2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={onAgain} />
          ) : null}
          <IconButton size="sm" label="Hide this" icon={<X size={12} strokeWidth={2.4} aria-hidden="true" />} onClick={onHide} />
        </span>
      ) : null}
    </div>
  );
};

export const BuddyStudio: React.FC<BuddyStudioProps> = ({ ports, engine: given, windowButtons, still = false, micAllowed = true }) => {
  const own = useMemo(() => new BuddyEngine(), []);
  const engine = given ?? own;
  // Asleep, the mood, the level and the talk change rarely; the studio redraws its chrome only when they do.
  useSyncExternalStore(engine.subscribe, () => engine.version);

  const { settings, patch, restyle } = useBuddySettings();
  const style = styleNow(settings);
  const name = nameNow(settings);
  const [rig, setRig] = useState<BuddyRig>(() => ({ ...engine.rig }));
  const [mic, setMic] = useState<MicStatus>("off");
  const [reelOn, setReelOn] = useState(false);
  const [status, setStatus] = useState("Awake");
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const [hidden, setHidden] = useState(-1);
  // Surprise me and Start over each keep what was there, so one press of Undo puts it back.
  const [undo, setUndo] = useState<{ name: string; style: BuddyStyle } | null>(null);
  const [pop, setPop] = useState<"" | "share" | "gear">("");
  const popFor = (which: "share" | "gear") => (open: boolean) => setPop(open ? which : "");
  // The panel folded to its rail, and everything hidden but the Buddy. Neither is remembered.
  const [folded, setFolded] = useState(false);
  const [bare, setBare] = useState(false);
  // How the stage is being looked at: closer or further than the shot, and turned or not. Not
  // remembered: the studio opens facing you, at the shot you left it on.
  const [zoom, setZoom] = useState(1);
  const [turned, setTurned] = useState(false);
  const [spinning, setSpinning] = useState(false);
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
    setZoom(1);
  };

  // Words the microphone heard before something else closed it wait in the box, to send or change.
  // Words that got no answer go back in the box, unless the person has typed something new there.
  const giveBack = useCallback((text: string) => setTyped((now) => backInBox(now, text)), []);
  const talk = useTalk(engine, ports, { name, brain: settings.brain, speak: settings.speak, voice: settings.voice, acts: settings.acts, onKept: giveBack });
  const talkNow = useRef(talk);
  talkNow.current = talk;
  const phase = talk.state.phase;
  // A brain that runs outside Lens has to start up first: the Buddy shows it loading until the first
  // word of the answer comes, then searching while the rest does (src/buddy/states.ts).
  const connecting = phase === "thinking" && !talk.state.reply && !talk.state.doing && settings.brain !== "lens";
  useEffect(() => {
    engine.connecting = connecting;
  }, [engine, connecting]);
  const bubble = bubbleOf(talk.state);

  const reel = useRef<{ t: number; backTo: BuddyShot } | null>(null);
  const openedMic = useRef<OpenMic | null>(null);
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
  }, [engine, settings.level]);

  const onRig = useCallback(
    (p: Partial<BuddyRig>) => {
      Object.assign(engine.rig, p);
      setRig({ ...engine.rig });
    },
    [engine],
  );
  const onLook = useCallback((point: { x: number; y: number } | null) => engine.attend(point, "pad"), [engine]);
  const onMove = useCallback((id: MoveId) => engine.perform(id), [engine]);
  const onLens = useCallback(
    (id: Exclude<MagicState, "idle">) => {
      const holds = LENS_STATES.find((s) => s.id === id)?.holds;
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
  }, [engine]);
  const onMic = useCallback(
    (on: boolean) => {
      stopMic();
      if (!on) {
        setMic("off");
        return;
      }
      setMic("starting");
      const ticket = micTicket.current;
      void openMic().then(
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
          if (ticket === micTicket.current) setMic(e instanceof MicError ? e.status : "unavailable");
        },
      );
    },
    [stopMic],
  );
  useEffect(() => stopMic, [stopMic]);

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
        doing: talkNow.current.state.doing, waits: talkNow.current.state.waits,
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

  // ── Talking to it ──
  const say = () => {
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    setHidden(-1);
    talk.send(text);
  };
  // Called straight from the press, with nothing awaited first: a microphone opens only that way.
  const toggleListening = () => {
    setHidden(-1);
    if (talk.state.phase === "listening") talk.listenDone();
    else talk.listen();
  };
  // Held, the microphone key sends on release. Tapped, it listens until the next tap. A click with
  // no pointer behind it is a keyboard's or a screen reader's, and works like a tap.
  const micHeld = useRef<number | null>(null);
  const micDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    micHeld.current = talk.state.phase === "listening" ? null : e.timeStamp;
    e.currentTarget.setPointerCapture(e.pointerId);
    toggleListening();
  };
  const micUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const from = micHeld.current;
    micHeld.current = null;
    if (from !== null && e.timeStamp - from >= MIC_HOLD_MS) talk.listenDone();
  };
  const micLost = () => {
    if (micHeld.current !== null) talk.stop();
    micHeld.current = null;
  };
  const micClick = (e: React.MouseEvent) => {
    if (e.detail === 0) toggleListening();
  };
  // The key Lens Voice is held with, while this window is in front.
  useEffect(
    () =>
      ports.holdKey?.({
        start: () => {
          setHidden(-1);
          talkNow.current.listen();
        },
        send: () => talkNow.current.listenDone(),
        cancel: () => talkNow.current.stop(),
      }),
    [ports],
  );

  // Keys play moves anywhere in the window. Ctrl, Alt and Win belong to Windows and Lens.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (e.key === "Escape" && talkNow.current.state.phase !== "idle") {
        talkNow.current.stop();
        return;
      }
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const move = moveForKey(e.key);
      const lens = lensStateForKey(e.key);
      if (move) engine.perform(move.id);
      else if (lens) onLens(lens.id);
      else if (e.key === REEL_KEY) toggleReel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine, onLens, toggleReel]);


  const micOn = mic === "listening" || mic === "starting";
  const listening = phase === "listening";
  const busy = phase === "thinking" || phase === "speaking";
  const hint = hintFor({ reel: reelOn, asleep: engine.asleep, level: settings.level, follow: settings.follow, talk: phase });
  const showBubble = bubble !== null && !(phase === "idle" && hidden === talk.state.ask);

  // ── Making it: a new one by chance, or the first one again, each with a way back ──
  const keepForUndo = () => setUndo({ name, style });
  const surprise = () => {
    keepForUndo();
    patch({ style: rollStyle() });
    // Once round, quickly, and back to the front: a new Buddy turns up. Still, it just says hello.
    if (stillWanted()) {
      engine.perform("hello");
      return;
    }
    engine.spin = (Math.PI * 2 * 1000) / SPIN_MS;
    window.setTimeout(() => {
      engine.spin = 0;
      const round = Math.PI * 2;
      engine.turn = { x: Math.round(engine.turn.x / round) * round, y: 0 };
      engine.perform("hello");
    }, SPIN_MS);
  };
  const startOver = () => {
    keepForUndo();
    patch({ style: styleFor("ray") });
    engine.perform("shake");
  };
  const undoIt = () => {
    if (!undo) return;
    setUndo({ name, style });
    patch({ name: undo.name, style: undo.style });
  };
  // A Buddy brought out of the kept ones, or brought in, can be put back the same way.
  const replace = (next: BuddySettings) => {
    keepForUndo();
    patch({ ...next, tab: settings.tab });
    engine.perform("hello");
  };
  // Dressing it: a new look or a new thing to wear gets a smile.
  const dress = (p: Partial<BuddyStyle>) => {
    restyle(p);
    if (p.material || p.palette || p.wear || p.hair) engine.perform("smile");
  };
  const rename = (next: string) => {
    patch({ name: next });
    engine.perform("nod");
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
      if (e.key === "Escape") setBare(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bare]);

  return (
    <div className={`bst${bare ? " is-bare" : ""}${folded ? " is-folded" : ""}`} data-who={style.who} data-material={style.material}>
      <div
        className="bst-stage"
        onDoubleClick={(e) => {
          // A double click on the stage is "Just the Buddy"; on a key or the talk box it is not.
          if ((e.target as HTMLElement).closest("button, input, .bst-bubble")) return;
          setBare(!bare);
        }}
      >
        <div className="bst-stage-view">
          <BuddyView
            engine={engine}
            style={style}
            shot={settings.shot}
            follow={settings.follow}
            label={pictureLabel(name, style, status)}
            paused={still}
            onFrame={onFrame}
            turnable
            zoom={zoom}
            onZoom={setZoom}
          />
          {showBubble && bubble ? (
            <SpeechBubble
              bubble={bubble}
              name={name}
              onHide={() => setHidden(talk.state.ask)}
              onAgain={talk.canSpeak && phase === "idle" ? talk.again : null}
              onUndo={phase === "idle" && talk.state.undo.length ? talk.undo : null}
            />
          ) : null}
          {hint && !bare ? <p className="bst-hint">{hint}</p> : null}
        </div>
      </div>

      <header className="bst-head" data-tauri-drag-region>
        <LensOrb size={20} />
        <div className="bst-title" data-tauri-drag-region>
          <NameField name={name} onName={rename} className="bst-name-title" />
          <span data-tauri-drag-region role="status">
            Lens Buddy. {status}
          </span>
        </div>
        <span className="bst-head-gap" data-tauri-drag-region />
        {listening ? (
          <Chip className="bst-mic" icon={<Mic size={12} aria-hidden />} label="Microphone on. Press to stop listening." onClick={talk.stop}>
            Listening
          </Chip>
        ) : micOn ? (
          <Chip className="bst-mic" icon={<Mic size={12} aria-hidden />} label="Microphone on. Press to turn it off." onClick={() => onMic(false)}>
            Microphone on
          </Chip>
        ) : null}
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
          <ShareTab settings={settings} onSettings={patch} onReplace={replace} onStartOver={startOver} />
        </Pop>
        <Pop
          open={pop === "gear"}
          onOpen={popFor("gear")}
          label="Studio settings"
          className="bst-gear-pop"
          trigger={(t) => <IconButton size="sm" label="Studio settings: how lively, following the pointer" icon={<Settings2 {...ICON} />} {...t} />}
        >
          <MoreTab
                level={settings.level}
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
        <IconButton className="bst-unbare" size="sm" label="Show the studio again (Esc)" icon={<Minimize2 {...ICON} />} onClick={() => setBare(false)} />
      ) : null}

      <div className="bst-view" role="group" aria-label="How close, turn and zoom">
        <div className="bst-shots" role="radiogroup" aria-label="How close">
          {BUDDY_SHOTS.map((s) => (
            <button key={s} type="button" data-weight="light" role="radio" aria-checked={settings.shot === s} className="bst-shot" onClick={() => patch({ shot: s })}>
              {SHOT_COPY[s]}
            </button>
          ))}
        </div>
        <div className="bst-view-keys">
              <IconButton size="sm" label="Turn it to the left" icon={<ChevronLeft {...ICON} />} onClick={() => turnBy(-1)} />
          <IconButton size="sm" label="Turn it to the right" icon={<ChevronRight {...ICON} />} onClick={() => turnBy(1)} />
          <IconButton size="sm" label="Closer" disabled={zoom >= ZOOM_MAX} icon={<Plus {...ICON} />} onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z * ZOOM_STEP))} />
          <IconButton size="sm" label="Further back" disabled={zoom <= ZOOM_MIN} icon={<Minus {...ICON} />} onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z / ZOOM_STEP))} />
          <IconButton
            size="sm"
            label={spinning ? "Stop turning" : "Turn it slowly round"}
            aria-pressed={spinning}
            variant={spinning ? "default" : "ghost"}
            icon={<Rotate3d {...ICON} />}
            onClick={() => spin(!spinning)}
          />
          <IconButton size="sm" label="Face the front again" disabled={!turned && zoom === 1} icon={<RotateCcw {...ICON} />} onClick={faceFront} />
        </div>
      </div>

          <div className="bst-talk" role="group" aria-label={`Talk to ${name}`}>
        {talk.canListen ? (
          <IconButton
            className="bst-talk-mic"
            // While it listens this key is the one main action, so it wears the accent fill.
            variant={listening ? "primary" : "default"}
            label={listening ? "Stop listening and send" : `Speak to ${name}`}
            aria-pressed={listening}
            icon={<Mic size={16} strokeWidth={2.2} aria-hidden="true" />}
            onPointerDown={micDown}
            onPointerUp={micUp}
            onPointerCancel={micLost}
            onClick={micClick}
          />
        ) : null}
        <input
          ref={box}
          className="lens-pill-input bst-talk-box"
          type="text"
          value={typed}
          placeholder={listening ? "Listening" : sayPlaceholder(name)}
          aria-label={sayPlaceholder(name)}
          autoComplete="off"
          maxLength={600}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              say();
            }
          }}
        />
        {busy ? (
          <IconButton
            className="bst-talk-send"
            variant="default"
            label={phase === "speaking" ? "Stop speaking" : "Stop"}
            icon={<Square size={14} strokeWidth={2.4} aria-hidden="true" />}
            onClick={talk.stop}
          />
        ) : (
          <IconButton
            className="bst-talk-send"
            variant="primary"
            label="Send"
            disabled={!typed.trim()}
            icon={<ArrowUp size={16} strokeWidth={2.4} aria-hidden="true" />}
            onClick={say}
          />
        )}
      </div>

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
            value={folded ? ("" as StudioTab) : settings.tab}
            options={STUDIO_TABS.map((t) => ({ id: t, name: `${TAB_COPY[t].label}. ${TAB_COPY[t].line}` }))}
            onChange={openTab}
            render={(o) => (
              <>
                {TAB_ICON[o.id]}
                <span className="bst-rail-name">{TAB_COPY[o.id].label}</span>
              </>
            )}
          />
        </div>
        {folded ? null : (
          <div className="bst-panel" key={settings.tab}>
            {settings.tab === "look" ? <ColourTab style={style} onStyle={dress} /> : null}
            {settings.tab === "body" ? <ShapeTab style={style} onStyle={restyle} /> : null}
            {settings.tab === "face" ? <FaceTab style={style} onStyle={dress} /> : null}
            {settings.tab === "outfit" ? <WearTab style={style} onStyle={dress} /> : null}
            {settings.tab === "moves" ? (
              <MovesTab
                asleep={engine.asleep}
                magic={engine.magic}
                onMove={onMove}
                onLens={onLens}
                reel={
                  <Button
                    className="bst-reel"
                    icon={reelOn ? <Square {...ICON} /> : <Play {...ICON} />}
                    aria-keyshortcuts={REEL_KEY}
                    aria-pressed={reelOn}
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
                speak={settings.speak}
                voice={settings.voice}
                acts={settings.acts}
                turns={talk.state.turns}
                onBrain={(brain) => patch({ brain })}
                onSpeak={(speak) => patch({ speak })}
                onVoice={(voice) => patch({ voice })}
                onActs={(acts) => patch({ acts })}
                onTry={(line) => {
                  setTyped(line);
                  box.current?.focus();
                }}
                onForget={talk.clear}
              />
            ) : null}
          </div>
        )}
      </aside>
    </div>
  );
};
