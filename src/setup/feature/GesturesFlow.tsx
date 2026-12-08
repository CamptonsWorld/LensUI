// Camera gestures setup and tutorial (docs/GESTURES.md, "Setting up"): what it is and how your
// camera is kept private, a camera check with your hand drawn as lines, one page each to try the
// moves, the choices, and Done. Nothing is saved until Finish; Skip setup leaves gestures off.
import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Cpu, EyeOff } from "lucide-react";
import { RainbowOrb } from "../Tour";
import { SetupSlides, SlideHead, TryItem, DoneSlide } from "./SetupSlides";
import { GESTURE_PAGES, GESTURE_TUTORIAL, NO_PICTURE_MS, SWIPES, WHEN_CHOICES, gestureDraft, gesturePatch, gestureSummary, moveLine, rateLine, slideLevel, type GestureDraft } from "./flows";
import { BONES, Classifier, type Gesture, type Hand } from "../../gestures/classify";
import { GESTURES, type GestureSettings } from "../../gestures/catalog";
import { GestureGlyph } from "../../gestures/Glyphs";
import { useHandFeed, toCamera } from "../../gestures/useHandFeed";
import { EVENT_GESTURE_CAMERAS, EVENT_GESTURE_STATE, gestures, type GestureCamera, type GestureState } from "../../mobile/api";
import { oops, quiet } from "../../ui/oops";
import { fillStyle } from "../../ui/motion";
import type { LensConfig } from "../../types/lens";

const name = (id: string) => GESTURES.find((g) => g.id === id)?.name ?? id;

export interface GesturesFlowProps {
  config: LensConfig;
  save: (next: LensConfig) => void;
  onClose: () => void;
  accent?: string;
}

export const GesturesFlow: React.FC<GesturesFlowProps> = ({ config, save, onClose, accent }) => {
  const g = (config.gestures as Partial<GestureSettings> | undefined) ?? {};
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<GestureDraft>(() => gestureDraft(g));
  const [cam, setCam] = useState<GestureState>({ watching: false, awake: false });
  const [seenHand, setSeenHand] = useState(false);
  const [inView, setInView] = useState(false);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [level, setLevel] = useState<number | null>(null);
  const [cameras, setCameras] = useState<GestureCamera[]>([]);
  // The camera is open but no frame has come for a while (lid shut, shutter on, a virtual camera).
  const [noPicture, setNoPicture] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const page = GESTURE_PAGES[index].id;
  const eyebrow = (what: string) => `Step ${index + 1} of ${GESTURE_PAGES.length} · ${what}`;
  // The camera is on from the camera check to the last move, only while this window shows.
  const cameraPage = ["camera", "wake", "swipes", "pinch", "holds"].includes(page);
  // Two readers of the same hand: one that needs the wake palm, one that's always awake.
  const wake = useRef(new Classifier({ sensitivity: draft.sensitivity }));
  const moves = useRef(new Classifier({ sensitivity: draft.sensitivity, alwaysAwake: true }));

  useEffect(() => {
    wake.current.setOptions({ sensitivity: draft.sensitivity });
    moves.current.setOptions({ sensitivity: draft.sensitivity });
  }, [draft.sensitivity]);

  useEffect(() => {
    const uns = [listen<GestureState>(EVENT_GESTURE_STATE, (e) => setCam(e.payload)), listen<GestureCamera[]>(EVENT_GESTURE_CAMERAS, (e) => setCameras(Array.isArray(e.payload) ? e.payload : []))];
    return () => uns.forEach((u) => void u.then((f) => f()));
  }, []);

  useEffect(() => {
    setNoPicture(false);
    if (!cam.watching || cam.rate) return;
    const t = window.setTimeout(() => setNoPicture(true), NO_PICTURE_MS);
    return () => window.clearTimeout(t);
  }, [cam.watching, cam.rate, draft.camera]);

  const pickCamera = (id: string) => {
    setDraft((d) => ({ ...d, camera: id }));
    setSeenHand(false);
    gestures.tryCamera(id).catch(oops("switch cameras"));
  };
  const cameraName = cameras.find((c) => c.id === draft.camera)?.label ?? "";

  // Each page starts its readers fresh, so a move made on one page doesn't count on the next.
  useEffect(() => {
    wake.current.reset();
    moves.current.reset();
    setLevel(null);
  }, [page]);

  const mark = (id: string) => setDone((s) => (s.has(id) ? s : new Set(s).add(id)));

  useHandFeed(cameraPage, (hand: Hand | null) => {
    setInView(!!hand);
    if (hand) setSeenHand(true);
    draw(canvas.current, hand);
    const now = performance.now();
    const raw = hand ? toCamera(hand) : null;
    const woke = wake.current.push(now, raw);
    if (woke.includes("wake")) mark("wake");
    const got: Gesture[] = moves.current.push(now, raw);
    for (const x of got) mark(x === "release" ? "grab" : x);
    const drag = moves.current.drag;
    setLevel(drag.active ? slideLevel(drag.dy) : null);
  });

  const skipAll = () => {
    gestures.tryCamera(null).catch(quiet);
    gestures.practice(false).catch(quiet);
    onClose();
  };
  const finish = () => {
    save({ ...config, gestures: gesturePatch(g, draft) as unknown as LensConfig["gestures"] });
    // Saved with the config; then the gestures window follows it.
    window.setTimeout(() => gestures.apply().catch(oops("turn on camera gestures")), 400);
    onClose();
  };
  const skipStep = () => {
    if (page === "choices") setDraft(gestureDraft(null));
    setIndex((i) => i + 1);
  };

  const cameraLine = cam.note
    ? cam.note
    : noPicture
      ? "No picture from this camera. Pick another one, or check its shutter or lid."
      : !cam.watching
      ? "Starting the camera…"
      : inView
        ? "Lens can see your hand."
        : seenHand
          ? "Your hand went out of view. Hold it up again."
          : "The camera is on. Hold up a hand, about an arm's length away.";

  const handStage = (
    <div className="fsu-stage">
      <canvas ref={canvas} width={320} height={240} className="fsu-hand" aria-label="Your hand, as lines" />
      <div className="fsu-stage-line" aria-live="polite">
        <span className={`fsu-dot ${cam.watching ? "is-on" : ""}`} aria-hidden />
        {cameraLine}
      </div>
      {level !== null && (
        <div className="fsu-level" role="meter" aria-label="Volume, as you slide" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level}>
          <span style={fillStyle(level / 100)} />
          <b>{level} %</b>
        </div>
      )}
    </div>
  );

  return (
    <SetupSlides
      title="Set up camera gestures"
      accent={accent}
      pages={GESTURE_PAGES}
      index={index}
      onIndex={setIndex}
      onSkipAll={skipAll}
      onFinish={finish}
      nextLabel={page === "welcome" ? "Turn on camera" : page === "done" ? "Finish" : undefined}
      skippable={(id) => GESTURE_TUTORIAL.has(id) || id === "choices"}
      onSkipStep={skipStep}
    >
      {page === "welcome" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <RainbowOrb size="small" />
            <SlideHead
              eyebrow="Camera gestures · Preview"
              title="Control Lens with your hand"
              lead="Lift a hand to your webcam and your desktop moves with it."
              sub="About 2 minutes. Nothing changes until you press Finish."
            />
          </div>
          <ul className="fsu-promises" aria-label="How your camera is kept private">
            <li>
              <Cpu size={18} aria-hidden />
              <span>
                <b>On this PC</b> Your hand is read here. Nothing is downloaded or sent.
              </span>
            </li>
            <li>
              <EyeOff size={18} aria-hidden />
              <span>
                <b>No pictures kept</b> Frames are read in memory and dropped. Lens never shows or saves the video.
              </span>
            </li>
          </ul>
        </div>
      )}

      {page === "camera" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Your camera")} title="Let's check your camera" lead="Hold up a hand and Lens draws what it sees." sub={rateLine(cam.rate) ?? "Good light on your hand helps. A window behind you makes it harder."} />
            {cameras.length > 1 && (
              <label className="fsu-row fsu-camera">
                <span>
                  <b>Camera</b>
                </span>
                <select className="cc-select" value={draft.camera} onChange={(e) => pickCamera(e.target.value)}>
                  <option value="">Windows default</option>
                  {cameras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {cam.note && (
              <div>
                <button
                  type="button"
                  data-weight="medium"
                  className="cc-btn"
                  onClick={() => {
                    gestures.practice(false).catch(quiet);
                    window.setTimeout(() => gestures.practice(true).catch(oops("start the camera")), 300);
                  }}
                >
                  Try again
                </button>
              </div>
            )}
          </div>
          {handStage}
        </div>
      )}

      {page === "wake" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Wake Lens")} title="Raise an open palm" lead="Face your palm to the camera and hold it still until this ticks." sub="That wakes Lens, and nothing else works until you do. It sleeps again after 4 seconds without a move, so scratching your nose never does anything." />
            <ul className="fsu-tries">
              <TryItem done={done.has("wake")} icon={<GestureGlyph id="wake" />} title={name("wake")} line={done.has("wake") ? "Lens is awake. That's the move." : "Hold it still until this ticks."} />
            </ul>
          </div>
          {handStage}
        </div>
      )}

      {page === "swipes" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Swipes")} title="Swipe to move your desktop" lead="With Lens awake, swipe with an open hand, quick and straight, about a hand's width." sub="Here they only tick. After setup they do what each line says." />
            <ul className="fsu-tries">
              {SWIPES.map((id) => (
                <TryItem key={id} done={done.has(id)} icon={<GestureGlyph id={id} />} title={name(id)} line={moveLine(g, draft, id)} />
              ))}
            </ul>
          </div>
          <div className="fsu-right">
            {handStage}
              <div className="tour-path" role="radiogroup" aria-label="Swipe direction">
                {[
                  { flip: false, label: "Content follows", line: "Like a trackpad: swipe left for the next desktop." },
                  { flip: true, label: "Hand points the way", line: "Swipe right for the next desktop." },
                ].map((o) => (
                  <button key={o.label} data-weight="medium" type="button" role="radio" aria-checked={draft.flip === o.flip} className={`tour-path-btn ${draft.flip === o.flip ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, flip: o.flip }))}>
                    <span className="tour-path-title">{o.label}</span>
                    <span className="tour-path-desc">{o.line}</span>
                  </button>
                ))}
              </div>
          </div>
        </div>
      )}

      {page === "pinch" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Pinch")} title="Pinch to play, slide for volume" lead="Tap your thumb to your first finger to play, or hold them together and slide for volume." sub="The volume here is only a preview. Your sound doesn't change in setup." />
            <ul className="fsu-tries">
              <TryItem done={done.has("pinch")} icon={<GestureGlyph id="pinch" />} title="Pinch and let go" line={moveLine(g, draft, "pinch")} />
              <TryItem done={done.has("grab")} icon={<GestureGlyph id="grab" />} title={name("grab")} line="Turns the volume up or down. Let go to keep it." />
            </ul>
          </div>
          {handStage}
        </div>
      )}

      {page === "holds" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Point and fist")} title="Point, or make a fist" lead="Point one finger up and hold it to ask Lens something out loud. Hold a fist to stop the camera." sub="Here the fist only ticks. After setup it turns the camera off for 10 minutes." />
            <ul className="fsu-tries">
              <TryItem done={done.has("point")} icon={<GestureGlyph id="point" />} title={name("point")} line={moveLine(g, draft, "point")} />
              <TryItem done={done.has("fist")} icon={<GestureGlyph id="fist" />} title={name("fist")} line="Stops watching. The camera turns off for 10 minutes." />
            </ul>
          </div>
          {handStage}
        </div>
      )}

      {page === "choices" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Your choices")} title="When may the camera be on?" lead="Pick when Lens may open the camera. It's never on while the PC is locked." sub="You can change all of this later in Settings › Lens Mobile › Camera gestures." />
          </div>
          <div className="fsu-choices">
            <div className="tour-path" role="radiogroup" aria-label="When the camera may be on">
              {WHEN_CHOICES.map((w) => (
                <button key={w.id} data-weight="medium" type="button" role="radio" aria-checked={draft.when === w.id} className={`tour-path-btn ${draft.when === w.id ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, when: w.id }))}>
                  <span className="tour-path-title">{w.label}</span>
                  <span className="tour-path-desc">{w.line}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {page === "done" && <DoneSlide title="Camera gestures are ready" sub="Finish turns them on with these choices. Practice and every gesture's action are in Settings › Lens Mobile › Camera gestures." rows={gestureSummary(draft, cameraName)} />}
    </SetupSlides>
  );
};

/** Your hand as white lines with blue joints, in your own view. */
function draw(c: HTMLCanvasElement | null, hand: Hand | null) {
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return;
  const w = c.width;
  const h = c.height;
  ctx.clearRect(0, 0, w, h);
  if (!hand) return;
  // Lines in the text colour, so the hand reads on light looks too.
  ctx.strokeStyle = getComputedStyle(c).color || "#fafafa";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const [a, b] of BONES) {
    ctx.beginPath();
    ctx.moveTo(hand[a][0] * w, hand[a][1] * h);
    ctx.lineTo(hand[b][0] * w, hand[b][1] * h);
    ctx.stroke();
  }
  ctx.fillStyle = "#60a5fa";
  for (const p of hand) {
    ctx.beginPath();
    ctx.arc(p[0] * w, p[1] * h, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
