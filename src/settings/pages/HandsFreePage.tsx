// Lens › Hands-free: everything you do without touching the PC. Camera gestures (your hand at
// the webcam) and Voice (hold to talk, "Lens…") on one page. Moved here from Lens Mobile and
// Lens Magic on 2026-12-08 (docs/plans/gestures.md); old links to either section land here.

import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Camera, Mic } from "lucide-react";
import { GestureGlyph } from "../../gestures/Glyphs";
import { Hero, HeroTile, Row, Section, Segmented, Select, StateNote, Toggle } from "../ui/primitives";
import { FillSlider } from "../ui/FillSlider";
import type { PageProps } from "./common";
import { EVENT_GESTURE_CAMERAS, EVENT_GESTURE_STATE, gestures, openFeatureSetup, type GestureCamera, type GestureState } from "../../mobile/api";
import { useHandFeed, toCamera } from "../../gestures/useHandFeed";
import { FigureView } from "../../gestures/figure";
import { rateLine } from "../../setup/feature/flows";
import { Classifier } from "../../gestures/classify";
import { ACTIONS, GESTURES, actionFor, action, keyFor, remap, sensitivityWord, type ActionId, type GestureSettings, type RemapId } from "../../gestures/catalog";
import { VoiceCard } from "../../components/VoiceCard";
import { voiceStatus, VOICE_EVENTS } from "../../voice/contract";
import "./mobilePage.css";
import { oops, quiet } from "../../ui/oops";
import { ARCADE_ON } from "../../features";

const PICK = ACTIONS.map((a) => ({ id: a.id, label: a.label }));

/** Lens › Hands-free: camera gestures and voice. */
export const HandsFreePage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const g: GestureSettings = (config.gestures as GestureSettings | undefined) ?? { enabled: false, when: "media", sensitivity: 3, off: [] };
  const [gs, setGs] = useState<GestureState>({ watching: false, awake: false });
  const [cameras, setCameras] = useState<GestureCamera[]>([]);
  const [voiceOn, setVoiceOn] = useState<boolean | null>(null);

  useEffect(() => {
    voiceStatus()
      .then((s) => setVoiceOn(!!s.config.enabled))
      .catch(quiet);
    const un = [
      listen<GestureState>(EVENT_GESTURE_STATE, (e) => setGs(e.payload)),
      listen<GestureCamera[]>(EVENT_GESTURE_CAMERAS, (e) => setCameras(Array.isArray(e.payload) ? e.payload : [])),
      // The Voice card below saves its own settings; the tile above follows them.
      listen(VOICE_EVENTS.state, () => voiceStatus().then((s) => setVoiceOn(!!s.config.enabled)).catch(quiet)),
    ];
    return () => un.forEach((u) => u.then((f) => f()).catch(quiet));
  }, []);

  const setGestures = (patch: Partial<GestureSettings>) => {
    updateConfig({ ...config, gestures: { ...g, ...patch } as typeof config.gestures });
    // The setting is saved with the config; then the gestures window follows it.
    window.setTimeout(() => gestures.apply().catch(oops("apply the camera gesture settings")), 400);
  };
  /** Points one gesture row at an action. The default is stored as no key; Nothing turns it off. */
  const point = (id: RemapId, to: ActionId) => {
    const key = keyFor(g, id);
    setGestures({ map: remap(g, id, to), off: (g.off ?? []).filter((k) => k !== key) });
  };
  /** Turning gestures on the first time opens the setup; it switches them on at Finish. */
  const switchGestures = (on: boolean) => {
    if (on && !g.setupDone) openFeatureSetup("gestures").catch(oops("open the camera gestures setup"));
    else setGestures({ enabled: on });
  };
  const toVoiceCard = section === "voice" || section === "voice-commands";
  const toVoice = () => document.querySelector('[data-section="voice"]')?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <>
      <Hero>
        <HeroTile icon={<Camera size={15} aria-hidden />} label="Camera gestures" value={!g.enabled ? "Off" : gs.watching ? "Camera on" : "Waiting"} active={g.enabled}>
          <Toggle label="Camera gestures" checked={g.enabled} onChange={switchGestures} />
        </HeroTile>
        <HeroTile icon={<Mic size={15} aria-hidden />} label="Voice" value={voiceOn === null ? "…" : voiceOn ? "On" : "Off"} active={!!voiceOn} onClick={toVoice} />
      </Hero>

      <Section id="gestures" title="Camera gestures" summary={g.enabled ? "On (preview)" : "Off"} forceOpen={section === "gestures"}>
        <div className="lmob-intro lmob-gx-intro" data-guide-id="handsfree.gestures">
          Lift a hand to the webcam and your desktop moves with it. Wake Lens with an open palm, then swipe, pinch or point.
          <div>
            <button type="button" data-weight="medium" className="cc-btn cc-btn-ghost" onClick={() => openFeatureSetup("gestures").catch(oops("open the camera gestures setup"))}>
              {g.setupDone ? "Run setup again" : "Set up gestures"}
            </button>
          </div>
        </div>
        <Row label="Camera gestures" desc="Preview, off until you turn it on. Your hand is read on this PC and no picture is kept or sent. A camera chip shows in the Top Bar whenever the camera is on.">
          <Toggle label="Camera gestures" checked={g.enabled} onChange={switchGestures} />
        </Row>
        {/* Right under the switch, so it's seen before the rows it explains (not below Practice). */}
        {!g.enabled && (
          <StateNote
            kind="info"
            action={
              <button type="button" data-weight="medium" className="cc-btn" onClick={() => switchGestures(true)}>
                Turn on
              </button>
            }
          >
            Camera gestures are off, so your desktop doesn't answer your hand.
          </StateNote>
        )}
        <Row label="When the camera may be on">
          <Segmented
            label="When the camera may be on"
            value={(g.when as "media" | "games" | "always") || "media"}
            disabled={!g.enabled}
            options={[
              { id: "media", label: "While media plays" },
              ARCADE_ON ? { id: "games", label: "Only in games" } : { id: "games", label: "Only in Practice" },
              { id: "always", label: "Always" },
            ]}
            onChange={(v) => setGestures({ when: v })}
          />
        </Row>
        {cameras.length > 1 && (
          <Row label="Camera" desc="Which camera watches for your hand. Automatic picks a USB webcam, and never a virtual camera.">
            <Select
              label="Camera"
              value={g.camera ?? ""}
              options={[{ id: "", label: "Automatic" }, ...cameras.map((c) => ({ id: c.id, label: c.label }))]}
              onChange={(v) => setGestures({ camera: v })}
            />
          </Row>
        )}
        <Row label="Where you sit" desc={g.calibration ? "Lens answers a hand about where you held it up in the setup, so someone walking past doesn't move anything." : "Not set yet, so any hand in view can make a move. Set it so Lens answers only you, where you sit."}>
          <button type="button" data-weight="medium" className="cc-btn" onClick={() => openFeatureSetup("calibrate").catch(oops("open the camera gestures setup"))}>
            {g.calibration ? "Recalibrate" : "Set where you sit"}
          </button>
        </Row>
        <Row label="Always looking" desc={g.calibration ? "No open-palm wake: a hand where you sit works at once. Lens still ignores a hand passing by." : "No open-palm wake. Where you sit isn't set yet, so any hand in view works at once. Set it first."}>
          <Toggle label="Always looking" checked={!!g.alwaysLooking} disabled={!g.enabled} onChange={(v) => setGestures({ alwaysLooking: v })} />
        </Row>
        <Row label="Sensitivity" desc="How small a move Lens reacts to.">
          <div className="lmob-gx-sens">
            <FillSlider
              label="Sensitivity"
              value={g.sensitivity}
              min={1}
              max={5}
              unit=""
              valueText={sensitivityWord(g.sensitivity)}
              disabled={!g.enabled}
              onCommit={(v) => v !== g.sensitivity && setGestures({ sensitivity: v })}
            />
          </div>
        </Row>

        <div className="lmob-gx" role="list" aria-label="Your gestures">
          <div className="lmob-gx-head">Your gestures</div>
          {GESTURES.map((x) => {
            const now = x.remap ? actionFor(g, x.id as RemapId) : null;
            return (
              <div key={x.id} className={`lmob-gx-row ${now === "none" ? "is-off" : ""}`} role="listitem">
                <span className="lmob-gx-glyph">
                  <GestureGlyph id={x.id} />
                </span>
                <span className="lmob-gx-text">
                  <b>{x.name}</b>
                  <span>{now ? action(now).line : x.does}</span>
                </span>
                {now && (
                  <span className="lmob-gx-pick">
                    <Select label={`${x.name} does`} value={now} options={PICK} onChange={(v) => point(x.id as RemapId, v as ActionId)} />
                  </span>
                )}
              </div>
            );
          })}
        </div>

          <Row
            label="Swipe direction"
            desc={g.flip ? "Your hand points the way: swipe right for the next desktop." : "Content follows your hand, like a trackpad: swipe left for the next desktop."}
          >
            <Segmented
              label="Swipe direction"
              value={g.flip ? "points" : "follows"}
              options={[
                { id: "follows", label: "Content follows" },
                { id: "points", label: "Hand points the way" },
              ]}
              onChange={(v) => setGestures({ flip: v === "points" })}
            />
          </Row>
          <Row label="Show hints in the Top Bar" desc="When you pause with Lens awake, the camera chip lists your moves.">
            <Toggle label="Show hints in the Top Bar" checked={g.hints ?? true} onChange={(v) => setGestures({ hints: v })} />
          </Row>
        {gs.note && <StateNote kind="error">{gs.note}</StateNote>}
        <Practice enabled={g.enabled} sensitivity={g.sensitivity} rate={gs.rate} cost={gs.cost} level={gs.level} />
      </Section>

      <Section id="voice" title="Voice" summary="Hold to talk, “Lens…” commands, conversation mode" defaultOpen={toVoiceCard} forceOpen={toVoiceCard}>
        <div data-guide-id="handsfree.voice">
          <VoiceCard />
        </div>
      </Section>
    </>
  );
};

/** What Practice calls each move and pose, in the words the gesture list uses. */
const SEEN: Record<string, string> = {
  wake: "Open palm: Lens is awake",
  sleep: "Asleep",
  swipe_left: "Swipe left",
  swipe_right: "Swipe right",
  swipe_up: "Swipe up",
  swipe_down: "Swipe down",
  pinch: "Pinch",
  grab: "Pinch, hold and slide",
  release: "Let go",
  point: "Point up",
  fist: "Fist",
};
const POSE: Record<string, string> = { palm: "Open palm", fist: "Fist", point: "Pointing up", pinch: "Pinch", other: "In view" };

/** Practice: your hand's skeleton (never the video) and what Lens recognises, live. */
const Practice: React.FC<{ enabled: boolean; sensitivity: number; rate?: number | null; cost?: number | null; level?: number | null }> = ({ enabled, sensitivity, rate, cost, level }) => {
  const [on, setOn] = useState(false);
  const [seen, setSeen] = useState<string>("");
  const [pose, setPose] = useState<string>("");
  const [slide, setSlide] = useState<string>("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const clf = useRef(new Classifier({ sensitivity, alwaysAwake: true }));
  useEffect(() => clf.current.setOptions({ sensitivity }), [sensitivity]);
  // Gestures switched off while Practice is open: Practice stops too.
  useEffect(() => {
    if (!enabled) setOn(false);
  }, [enabled]);

  // The camera runs only while Practice is open and Settings is on screen (useHandFeed).
  const figure = useRef<FigureView | null>(null);
  if (!figure.current) figure.current = new FigureView(() => canvas.current);
  useEffect(() => () => figure.current?.stop(), []);
  useHandFeed(
    on,
    (hand) => {
      figure.current?.setHand(hand);
      if (!hand) {
        setPose("");
        setSlide("");
        clf.current.push(performance.now(), null);
        return;
      }
      // The practice view sees the person's view (already mirrored); the classifier expects the
      // camera's own image.
      const got = clf.current.push(performance.now(), toCamera(hand)) as readonly string[];
      setPose(POSE[String(clf.current.pose)] ?? "In view");
      // While a grab is held, the classifier reports how far the hand has slid (up is positive).
      const drag = clf.current.drag;
      setSlide(drag.active ? (drag.dy > 0 ? "Sliding up: volume up" : drag.dy < 0 ? "Sliding down: volume down" : "Pinch, hold and slide") : "");
      if (got.length) {
        const last = String(got[got.length - 1]);
        setSeen(SEEN[last] ?? last.replace(/_/g, " "));
      }
    },
    (b) => figure.current?.setBody(b),
  );

  return (
    <div className="lmob-practice">
      <div className="lmob-practice-head">
        <div>
          <b>Practice</b>
          <span>Shows you as a stick figure while this is open, never your picture. Moves don't do anything here, so try them freely. Pinch, hold and slide really changes the volume.</span>
        </div>
        <button type="button" data-weight="medium" className="cc-btn" disabled={!enabled} onClick={() => setOn((v) => !v)}>
          {on ? "Stop practice" : "Start practice"}
        </button>
      </div>
      {on && (
        <div className="lmob-practice-body">
          <canvas ref={canvas} width={320} height={240} className="lmob-skeleton" aria-label="You and your hand, as a stick figure" />
          <div className="lmob-practice-read" aria-live="polite">
            <span>Hand</span>
            <b>{pose || "Not in view"}</b>
            <span>Last gesture</span>
            <b>{slide ? (typeof level === "number" ? `Volume ${level} %` : slide) : seen || "None yet"}</b>
            {rateLine(rate) && <span className="lmob-practice-rate">{rateLine(rate)}</span>}
            {!!cost && <span className="lmob-practice-rate">Each check takes {cost} ms.</span>}
          </div>
        </div>
      )}
    </div>
  );
};

export default HandsFreePage;
