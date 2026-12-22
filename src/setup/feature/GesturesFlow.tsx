// Camera gestures setup and tutorial (docs/GESTURES.md, "Setting up"): what it is and how your
// camera is kept private, a camera check that shows you as a stick figure (your picture only if
// you ask), one page each to try the
// moves, the choices, and Done. Nothing is saved until Finish; Skip setup leaves gestures off.
import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Cpu, Eye, EyeOff } from "lucide-react";
import { RainbowOrb } from "../Tour";
import { SetupSlides, SlideHead, TryItem, DoneSlide } from "./SetupSlides";
import { CALIBRATE_PAGES, GESTURE_PAGES, GESTURE_TUTORIAL, NO_PICTURE_MS, START_CHOICES, SWIPES, WHEN_CHOICES, calibrationFrom, gestureDraft, gesturePatch, gestureSummary, moveLine, rateLine, slideLevel, type GestureDraft, type SitSample } from "./flows";
import { Classifier, handSize, palmCenter, palmFacing, pose as poseOf, type Gesture, type Hand } from "../../gestures/classify";
import { FigureView } from "../../gestures/figure";
import { BUDDY_ON } from "../../features";
import type { SetupBuddyHandle } from "../../buddy/SetupBuddy";
import { GESTURES, type GestureSettings } from "../../gestures/catalog";
import { GestureGlyph } from "../../gestures/Glyphs";
import { useHandFeed, toCamera } from "../../gestures/useHandFeed";
import { EVENT_GESTURE_CAMERAS, EVENT_GESTURE_STATE, gestures, type GestureCamera, type GestureState } from "../../mobile/api";
import { oops, quiet } from "../../ui/oops";
import { fillStyle } from "../../ui/motion";
import type { LensConfig } from "../../types/lens";

const name = (id: string) => GESTURES.find((g) => g.id === id)?.name ?? id;

/** What each move page needs before it ticks off and moves on by itself. */
const PAGE_MOVES: Record<string, readonly string[]> = { sit: ["sit"], wake: ["wake"], swipes: SWIPES, pinch: ["pinch", "grab"], holds: ["point", "fist"] };
/** How long a finished page stays up, so the ticks can be seen, before the next one. */
const NEXT_AFTER_MS = 1400;

/**
 * The person's Lens Buddy, standing in the corner: it copies you and cheers at each tick. Only in a
 * build with the Buddy in it (src/features.ts); its code is fetched when this setup opens.
 */
const SetupBuddy = BUDDY_ON ? React.lazy(() => import("../../buddy/SetupBuddy")) : null;

export interface GesturesFlowProps {
  config: LensConfig;
  save: (next: LensConfig) => void;
  onClose: () => void;
  accent?: string;
  /** "calibrate": Settings › Recalibrate, only the "where you sit" page; Finish saves just that. */
  mode?: "setup" | "calibrate";
}

export const GesturesFlow: React.FC<GesturesFlowProps> = ({ config, save, onClose, accent, mode = "setup" }) => {
  const PAGES = mode === "calibrate" ? CALIBRATE_PAGES : GESTURE_PAGES;
  const g = (config.gestures as Partial<GestureSettings> | undefined) ?? {};
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<GestureDraft>(() => gestureDraft(g));
  const [cam, setCam] = useState<GestureState>({ watching: false, awake: false });
  const [seenHand, setSeenHand] = useState(false);
  const [inView, setInView] = useState(false);
  const [done, setDone] = useState<Set<string>>(new Set());
  const doneNow = useRef(done);
  doneNow.current = done;
  const [level, setLevel] = useState<number | null>(null);
  // The wake page's live read of your hand: what to change, and how far through the hold you are.
  const [wakeHint, setWakeHint] = useState<"" | "open" | "turn" | "hold">("");
  const [wakePct, setWakePct] = useState(0);
  // Pages that already moved on by themselves, so going Back to one doesn't skip it again.
  const advanced = useRef(new Set<string>());
  const [cameras, setCameras] = useState<GestureCamera[]>([]);
  // The camera is open but no frame has come for a while (lid shut, shutter on, a virtual camera).
  const [noPicture, setNoPicture] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Draws the figure every screen frame, gliding between the camera's checks.
  const figure = useRef<FigureView | null>(null);
  if (!figure.current) figure.current = new FigureView(() => canvas.current);
  useEffect(() => () => figure.current?.stop(), []);
  const buddy = useRef<SetupBuddyHandle>(null);
  // Privacy first: the stick figure, and your picture only while you ask for it (never saved).
  const [showPicture, setShowPicture] = useState(false);
  const picture = useRef<HTMLVideoElement>(null);
  const page = PAGES[index].id;
  const eyebrow = (what: string) => `Step ${index + 1} of ${PAGES.length} · ${what}`;
  // The camera is on from the camera check to the last move, only while this window shows.
  const cameraPage = ["camera", "sit", "wake", "swipes", "pinch", "holds"].includes(page);
  // The "where you sit" page: a still, open palm held up, frame by frame.
  const sit = useRef<SitSample[]>([]);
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
  const openCamera = cameras.find((c) => c.active);
  const cameraName = cameras.find((c) => c.id === draft.camera)?.label ?? (openCamera ? `Automatic (${openCamera.label})` : "");

  // Show picture: this window opens the same camera for a mirrored preview behind the figure.
  // Only while it's on and a camera page shows; nothing is recorded, saved or sent.
  const pictureFrom = openCamera?.id || draft.camera;
  useEffect(() => {
    if (!showPicture || !cameraPage || !cam.watching) return;
    let live = true;
    let got: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: pictureFrom ? { deviceId: { exact: pictureFrom } } : true, audio: false })
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        got = s;
        if (picture.current) {
          picture.current.srcObject = s;
          picture.current.play().catch(quiet);
        }
      })
      .catch(() => live && setShowPicture(false));
    return () => {
      live = false;
      got?.getTracks().forEach((t) => t.stop());
      if (picture.current) picture.current.srcObject = null;
    };
  }, [showPicture, cameraPage, cam.watching, pictureFrom]);

  // Each page starts its readers fresh, so a move made on one page doesn't count on the next.
  useEffect(() => {
    wake.current.reset();
    moves.current.reset();
    setLevel(null);
  }, [page]);

  // A move counts on its own page only, so a page never ticks (and moves on) before you try it.
  const mark = (id: string) => {
    if (!PAGE_MOVES[page]?.includes(id)) return;
    if (!doneNow.current.has(id)) buddy.current?.play("cheer");
    setDone((s) => (s.has(id) ? s : new Set(s).add(id)));
  };

  useHandFeed(cameraPage, (hand: Hand | null) => {
    setInView(!!hand);
    if (hand) setSeenHand(true);
    figure.current?.setHand(hand);
    buddy.current?.setHand(hand);
    const now = performance.now();
    const raw = hand ? toCamera(hand) : null;
    if (page === "sit") {
      if (raw && poseOf(raw) === "palm" && palmFacing(raw)) {
        const [x, y] = palmCenter(raw);
        sit.current = [...sit.current.filter((q) => now - q.t <= 2000), { t: now, size: handSize(raw), x, y }];
        const cal = calibrationFrom(sit.current);
        if (cal && !done.has("sit")) {
          setDraft((d) => ({ ...d, calibration: cal }));
          mark("sit");
        }
      } else sit.current = [];
    }
    const woke = wake.current.push(now, raw);
    if (woke.includes("wake")) mark("wake");
    if (page === "wake") {
      const p = raw ? poseOf(raw) : null;
      setWakeHint(!raw ? "" : p !== "palm" ? "open" : !palmFacing(raw) ? "turn" : "hold");
      setWakePct(wake.current.wakeProgress(now));
    }
    const got: Gesture[] = moves.current.push(now, raw);
    for (const x of got) mark(x === "release" ? "grab" : x);
    const drag = moves.current.drag;
    setLevel(drag.active ? slideLevel(drag.dy) : null);
  }, (b) => {
    figure.current?.setBody(b);
    buddy.current?.setBody(b);
  });

  // While you slide, the bar shows the real volume once Lens has set it (it really changes here).
  const shownLevel = level === null ? null : typeof cam.level === "number" ? cam.level : level;

  // A move page whose moves have all ticked moves on by itself after a moment.
  const pageMoves = PAGE_MOVES[page];
  const pageDone = !!pageMoves && pageMoves.every((m) => done.has(m));
  useEffect(() => {
    if (!pageDone || advanced.current.has(page)) return;
    const t = window.setTimeout(() => {
      advanced.current.add(page);
      setIndex((i) => (PAGES[i]?.id === page ? i + 1 : i));
    }, NEXT_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [pageDone, page]);

  const skipAll = () => {
    gestures.tryCamera(null).catch(quiet);
    gestures.practice(false).catch(quiet);
    onClose();
  };
  const finish = () => {
    if (mode === "calibrate") {
      // Only where you sit changes; everything else stays as it was.
      save({ ...config, gestures: { ...g, calibration: draft.calibration } as unknown as LensConfig["gestures"] });
      window.setTimeout(() => gestures.apply().catch(quiet), 400);
      gestures.practice(false).catch(quiet);
      onClose();
      return;
    }
    save({ ...config, gestures: gesturePatch(g, draft) as unknown as LensConfig["gestures"] });
    // Saved with the config; then the gestures window follows it.
    window.setTimeout(() => gestures.apply().catch(oops("turn on camera gestures")), 400);
    onClose();
  };
  const skipStep = () => {
    if (page === "choices") setDraft((d) => ({ ...d, when: gestureDraft(null).when, alwaysLooking: gestureDraft(null).alwaysLooking }));
    setIndex((i) => i + 1);
  };

  const cameraLine = cam.note
    ? cam.note
    : pageDone && !advanced.current.has(page)
      ? "Nice, that's all of them. On to the next step…"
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
      <div className={`fsu-view ${showPicture ? "has-picture" : ""}`}>
        {showPicture && <video ref={picture} className="fsu-picture" muted playsInline aria-hidden />}
        <canvas ref={canvas} width={640} height={480} className="fsu-hand" aria-label="You and your hand, as a stick figure" />
        {SetupBuddy ? (
          <React.Suspense fallback={null}>
            <SetupBuddy ref={buddy} className="fsu-buddy" />
          </React.Suspense>
        ) : null}
        <button type="button" className="fsu-picture-toggle" aria-pressed={showPicture} onClick={() => setShowPicture((v) => !v)}>
          {showPicture ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
          {showPicture ? "Hide picture" : "Show picture"}
        </button>
      </div>
      <div className="fsu-stage-line" aria-live="polite">
        <span className={`fsu-dot ${cam.watching ? "is-on" : ""}`} aria-hidden />
        {cameraLine}
      </div>
      {shownLevel !== null && (
        <div className="fsu-level" role="meter" aria-label="Volume, as you slide" aria-valuemin={0} aria-valuemax={100} aria-valuenow={shownLevel}>
          <span style={fillStyle(shownLevel / 100)} />
          <b>{shownLevel} %</b>
        </div>
      )}
    </div>
  );

  return (
    <SetupSlides
      title="Set up camera gestures"
      accent={accent}
      pages={PAGES}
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
              sub="About 2 minutes. Nothing is saved until you press Finish."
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
                <b>Picture hidden</b> You show up as a stick figure. Your picture shows only if you ask, and is never saved.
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
                  <option value="">{openCamera && !draft.camera ? `Automatic (${openCamera.label})` : "Automatic"}</option>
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

      {page === "sit" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead
              eyebrow={mode === "calibrate" ? "Camera gestures · Where you sit" : eyebrow("Where you sit")}
              title="Sit how you normally sit"
              lead="Then hold up an open palm where it's comfortable, and keep it still until this ticks."
              sub="After this, Lens answers a hand about here. Someone walking past, or you getting up, doesn't move anything."
            />
            <ul className="fsu-tries">
              <TryItem
                done={done.has("sit")}
                icon={<GestureGlyph id="wake" />}
                title="Your hand, where you sit"
                line={done.has("sit") ? "Got it. Lens answers a hand about here." : inView ? "Open palm facing the camera, held still…" : "Hold up an open palm."}
              />
            </ul>
          </div>
          {handStage}
        </div>
      )}

      {page === "wake" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Wake Lens")} title="Raise an open palm" lead="Face your palm to the camera and hold it still until this ticks." sub="That wakes Lens, and nothing else works until you do. It sleeps again after 4 seconds without a move, so scratching your nose never does anything." />
            <ul className="fsu-tries">
              <TryItem
                done={done.has("wake")}
                icon={<GestureGlyph id="wake" />}
                title={name("wake")}
                line={
                  done.has("wake")
                    ? "Lens is awake. That's the move."
                    : wakeHint === "open"
                      ? "Open your hand, fingers spread."
                      : wakeHint === "turn"
                        ? "Turn your palm to face the camera."
                        : wakeHint === "hold"
                          ? "That's it. Hold still…"
                          : "Hold it still until this ticks."
                }
                state={done.has("wake") ? undefined : wakeHint === "hold" ? `${Math.round(wakePct * 100)} %` : undefined}
              />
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
            <SlideHead eyebrow={eyebrow("Pinch")} title="Pinch to play, slide for volume" lead="Tap your thumb to your first finger to play, or hold them together and slide for volume." sub="The volume really changes here, so you can hear it work." />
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
            <SlideHead eyebrow={eyebrow("Point and fist")} title="Point, or make a fist" lead="Point one finger up and hold it to ask Lens something out loud. Hold a fist to stop the camera." sub={g.enabled ? "Here the fist only ticks. After setup it turns the camera off for 10 minutes." : "Here the fist only ticks. Camera gestures stay off until you press Finish, so your desktop doesn't answer yet."} />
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
            <SlideHead eyebrow={eyebrow("Your choices")} title="When may the camera be on?" lead="Pick when Lens may open the camera. It's never on while the PC is locked." sub="You can change all of this later in Settings › Hands-free › Camera gestures." />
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
            <div className="tour-path" role="radiogroup" aria-label="How a move starts">
              {START_CHOICES.map((o) => (
                <button key={o.label} data-weight="medium" type="button" role="radio" aria-checked={draft.alwaysLooking === o.looking} className={`tour-path-btn ${draft.alwaysLooking === o.looking ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, alwaysLooking: o.looking }))}>
                  <span className="tour-path-title">{o.label}</span>
                  <span className="tour-path-desc">{o.line}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {page === "done" && mode === "calibrate" && (
        <DoneSlide
          title={draft.calibration ? "Lens knows where you sit" : "Where you sit isn't set"}
          sub={draft.calibration ? "Finish saves it. Lens then answers a hand about where you held it." : "Go back and hold up an open palm, or close this to keep things as they were."}
          rows={[`Where you sit: ${draft.calibration ? "set" : "not set"}`]}
        />
      )}
      {page === "done" && mode !== "calibrate" && <DoneSlide title="Camera gestures are ready" sub="Finish turns them on with these choices. Practice and every gesture's action are in Settings › Hands-free › Camera gestures." rows={gestureSummary(draft, cameraName)} />}
    </SetupSlides>
  );
};
