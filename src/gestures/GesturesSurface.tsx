// The hidden gestures window (docs/GESTURES.md). Exists only while camera gestures are on, and
// opens the camera only while Lens says it may (Settings › Lens Mobile › When the camera may be
// on). Frames are read into MediaPipe's Hand Landmarker, which runs here on this PC from files
// bundled with Lens; nothing is fetched, recorded, written to disk or sent anywhere. Only gesture
// names (and, while a game or the practice view is open, the hand's position) leave this window.
// While the setup or Practice is open, a small body model also runs, so they can draw a stick
// figure of you instead of your picture; only its points leave, and only then.
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Classifier, STILL_GRAB, type Calibration, handSize, palmCenter, palmFacing, pinchRatio, pose, type Gesture, type Hand } from "./classify";
import { quiet } from "../ui/oops";
import { bestCamera } from "./cameras";

interface WatchPlan {
  watch: boolean;
  games: boolean;
  sensitivity: number;
  /** The Top Bar chip may spell out the moves once Lens is awake. */
  hints?: boolean;
  /** Practice is on (Settings or the gestures setup): send the hand's points. */
  practice?: boolean;
  /** The camera's device id; "" or missing for Windows' default. */
  camera?: string;
  /** The test trace is on (LENS_GESTURE_TRACE=1): send what each check saw to `gestures_trace`. */
  trace?: boolean;
  /** Where the person sits: moves count only from a hand that fits it. */
  calibration?: Calibration | null;
  /** No open-palm wake: a hand where the person sits is awake at once. */
  alwaysLooking?: boolean;
}

/** After waking, hints wait this long: someone who knows the moves is already moving. */
const HINT_AFTER_MS = 600;
/** Sliding a grab this share of a hand-size is one volume step (2 %). */
export const STEP_PER_HAND = 0.07;

const LABELS: Record<string, string> = {
  desktop_next: "Next desktop",
  desktop_prev: "Previous desktop",
  overview: "Overview",
  show_desktop: "Show the desktop",
  play_pause: "Play or pause",
  next_track: "Next track",
  prev_track: "Previous track",
  mute: "Mute",
  search: "Search",
  launcher: "Launcher",
  snip: "Snip",
  voice: "Ask Lens",
};

/** How long the gesture card shows what a move did. */
const FIRED_SHOW_MS = 1800;

/** Bundled with Lens (tools/gestures/fetch-model.mjs). */
const BASE = "/mediapipe";

type Landmarker = { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: { x: number; y: number; z: number; visibility?: number }[][] }; close: () => void };

async function loadLandmarker(): Promise<Landmarker> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(BASE);
  const opts = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: `${BASE}/hand_landmarker.task`, delegate },
    runningMode: "VIDEO" as const,
    numHands: 1,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
  });
  try {
    return (await vision.HandLandmarker.createFromOptions(fileset, opts("GPU"))) as unknown as Landmarker;
  } catch {
    return (await vision.HandLandmarker.createFromOptions(fileset, opts("CPU"))) as unknown as Landmarker;
  }
}

/** The small body model for the stick figure (setup and Practice only). */
async function loadBodyMarker(): Promise<Landmarker> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(BASE);
  const opts = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: `${BASE}/pose_landmarker_lite.task`, delegate },
    runningMode: "VIDEO" as const,
    numPoses: 1,
  });
  try {
    return (await vision.PoseLandmarker.createFromOptions(fileset, opts("GPU"))) as unknown as Landmarker;
  } catch {
    return (await vision.PoseLandmarker.createFromOptions(fileset, opts("CPU"))) as unknown as Landmarker;
  }
}

/** The stick figure's body is checked at most this often (the hand is checked faster). */
const BODY_GAP_MS = 200;

/** After the camera couldn't be opened, wait this long before trying again (no blinking light). */
const RETRY_CAMERA_MS = 30_000;

/** The frame reader a MediaStreamTrackProcessor gives (Chromium; not in the DOM types yet). */
type FrameReader = { read: () => Promise<{ value?: VideoFrame; done: boolean }>; cancel: () => Promise<void> };
type TrackProcessorCtor = new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> };

/**
 * How many checks a second Lens should make: every camera frame (30 a second) while awake, in a
 * game or Practice, or while a hand has been in view in the last 2 s, so a move made the moment
 * a hand comes up still lands; 5 while nobody's hand is in view, so idle watching stays light.
 */
export function wantedGap(awake: boolean, handSeenMsAgo = Infinity): number {
  return awake || handSeenMsAgo < HAND_FAST_MS ? 33 : 200;
}
/** After the last hand was seen, checks stay fast this long. */
export const HAND_FAST_MS = 2000;

export function GesturesSurface() {
  useEffect(() => {
    let stream: MediaStream | null = null;
    let video: HTMLVideoElement | null = null;
    let reader: FrameReader | null = null;
    let marker: Landmarker | null = null;
    let timer = 0;
    let disposed = false;
    let plan: WatchPlan = { watch: false, games: false, sensitivity: 3 };
    let practice = false;
    let pausedUntil = 0;
    const clf = new Classifier({ sensitivity: 3 });
    let wokeAt = 0;
    let hinting = false;
    let sentSteps = 0;
    let level: number | null = null;
    // Every start gets a number; a start that finishes after a stop (or a newer start) backs out,
    // so the camera can never be opened twice or left open after Lens said stop.
    let generation = 0;
    let starting = false;
    let retryAt = 0;
    let modelMissing = false;
    // Checks a second, measured: shown in Practice and the setup so a slow PC is visible.
    let rate = 0;
    let rateFrom = 0;
    let rateCount = 0;
    let lastCheck = 0;
    // When a hand was last in view (checks run fast for a while after), and start timings.
    let handAt = -Infinity;
    let startedAt = 0;
    let firstFrame = false;
    // What one hand check costs, in ms (a running average): shown in Practice, to judge this PC.
    let cost = 0;
    let note: string | null = null;
    // The camera the open stream came from, so a new pick restarts it.
    let using = "";
    // Frames that reached the reader since this camera opened.
    let frames = 0;
    // With no camera picked: the one Lens chose (a USB webcam over the built-in, never a virtual one).
    let auto = "";
    // The stick figure's body model: loaded the first time Practice or the setup needs it.
    let body: Landmarker | null = null;
    let bodyLoading = false;
    let bodyMissing = false;
    let lastBody = 0;

    // The test trace (only with LENS_GESTURE_TRACE=1): lines are sent in batches twice a second.
    let traceLines: string[] = [];
    let traceAt = 0;
    const traceLine = (line: string, now_ = false) => {
      if (!plan.trace) return;
      traceLines.push(line);
      const now = performance.now();
      if (now_ || now - traceAt >= 500 || traceLines.length > 200) {
        traceAt = now;
        const lines = traceLines;
        traceLines = [];
        invoke("gestures_trace", { lines }).catch(quiet);
      }
    };
    const f2 = (n: number) => n.toFixed(2);

    // The cue last sent (a move under way or missed), so it's sent only when it changes.
    let cueKey = "";
    const cueNow = () => (plan.games || practice ? null : clf.cue);
    // The gesture that last ran (or was tried and couldn't), for the gesture card.
    let lastFired: { gesture: string; ok: boolean; label: string; note: string | null; at: number } | null = null;
    // The card last sent, so it's sent only when it changes.
    let hudKey = "";
    /**
     * The gesture card above the Dock (Rust: gesture_hud.rs): on screen while Lens is awake, while
     * a move is under way or missed, and for a moment after one runs. Never in a game or Practice.
     */
    const hud = () => {
      const recent = lastFired && performance.now() - lastFired.at < FIRED_SHOW_MS ? lastFired : null;
      const cue = cueNow();
      // Always looking has no wake step, so "Lens is awake" would just sit there: only moves show.
      const awakeCard = clf.awake && !plan.alwaysLooking;
      const show = !!stream && !plan.games && !practice && (awakeCard || !!cue || !!recent || clf.drag.active);
      const card = show ? { show, awake: awakeCard, cue, sliding: clf.drag.active, level: clf.drag.active ? level : null, fired: recent ? { gesture: recent.gesture, ok: recent.ok, label: recent.label, note: recent.note } : null } : { show: false };
      // Progress in tenths, so a hold sends ten updates, not thirty a second.
      const key = JSON.stringify(card, (k, v) => (k === "progress" && typeof v === "number" ? Math.round(v * 10) : v));
      if (key === hudKey) return;
      hudKey = key;
      invoke("gestures_hud", { card }).catch(quiet);
    };
    /** `fired`: the gesture that just ran (with `label`), or was tried while switched off. */
    const state = (label?: string, n?: string | null, fired?: { gesture: string; ok: boolean }) => {
      if (n !== undefined) note = n;
      return invoke("gestures_state", {
        cue: stream ? cueNow() : null,
        fired: fired ?? null,
        watching: !!stream,
        awake: clf.awake || plan.games,
        label: label ?? null,
        note: note ?? null,
        level: clf.drag.active ? level : null,
        hint: hinting && clf.awake,
        rate: stream ? rate : null,
        cost: stream && cost ? Math.round(cost) : null,
      }).catch(quiet);
    };

    const stop = () => {
      // Whatever the trace still holds goes out now (a fist stops the camera mid-batch).
      if (traceLines.length) traceLine("STOP camera closed", true);
      generation++;
      starting = false;
      window.clearTimeout(timer);
      reader?.cancel().catch(quiet);
      reader = null;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      if (video) video.srcObject = null;
      clf.reset();
      hinting = false;
      rate = 0;
      state();
      hud();
    };

    const start = async () => {
      if (stream || starting || disposed || modelMissing || Date.now() < retryAt) return;
      starting = true;
      startedAt = performance.now();
      firstFrame = false;
      const mine = ++generation;
      let got: MediaStream;
      const picked = plan.camera || "";
      const want = picked || auto;
      try {
        // Small on purpose: enough for a hand, poor for anything else, light on the CPU. 30 frames
        // a second so a move is seen within a frame; frames that aren't due are dropped unread.
        got = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, frameRate: { ideal: 30, max: 30 }, ...(want ? { deviceId: { exact: want } } : {}) },
          audio: false,
        });
      } catch (e) {
        if (mine !== generation) return;
        starting = false;
        retryAt = Date.now() + RETRY_CAMERA_MS;
        const s = String(e);
        if (!picked && auto) {
          // The camera Lens chose went away: go back to Windows' default at once.
          auto = "";
          retryAt = 0;
        }
        void listCameras();
        state(undefined, want && (s.includes("NotFound") || s.includes("Overconstrained")) ? "That camera isn't connected. Pick another one." : s.includes("NotFound") || s.includes("Overconstrained") ? "No camera found. Plug one in, then try again." : s.includes("NotAllowed") ? "Windows blocked the camera for Lens. Turn it on in Windows Settings › Privacy & security › Camera." : "Couldn't open the camera. Close any app using it, then try again.");
        return;
      }
      if (mine !== generation || disposed) {
        got.getTracks().forEach((t) => t.stop());
        return;
      }
      traceLine(`START camera open after ${Math.round(performance.now() - startedAt)} ms`);
      if (!marker) {
        try {
          const m0 = performance.now();
          marker = await loadLandmarker();
          traceLine(`START hand model loaded in ${Math.round(performance.now() - m0)} ms`);
        } catch {
          got.getTracks().forEach((t) => t.stop());
          if (mine !== generation) return;
          starting = false;
          modelMissing = true;
          state(undefined, "The hand model isn't in this build of Lens, so gestures can't start.");
          return;
        }
        if (mine !== generation || disposed) {
          got.getTracks().forEach((t) => t.stop());
          return;
        }
      }
      const openId = got.getVideoTracks()[0]?.getSettings().deviceId ?? "";
      const cams = await listCameras(openId);
      if (mine !== generation || disposed) {
        got.getTracks().forEach((t) => t.stop());
        return;
      }
      // Nothing picked and Windows' default is a virtual or built-in camera: open the better one.
      const better = picked ? null : bestCamera(cams, openId);
      if (better && better !== auto) {
        got.getTracks().forEach((t) => t.stop());
        auto = better;
        starting = false;
        void start();
        return;
      }
      stream = got;
      using = picked;
      traceLine(`CAMERA open "${got.getVideoTracks()[0]?.label ?? "?"}" ${JSON.stringify(got.getVideoTracks()[0]?.getSettings() ?? {})}`);
      starting = false;
      retryAt = 0;
      note = null;
      rateFrom = performance.now();
      rateCount = 0;
      const track = got.getVideoTracks()[0];
      const Processor = (window as unknown as { MediaStreamTrackProcessor?: TrackProcessorCtor }).MediaStreamTrackProcessor;
      if (Processor && track) {
        // Frames arrive as the camera makes them, so the checks don't depend on page timers,
        // which WebView2 slows down in a hidden window.
        reader = new Processor({ track }).readable.getReader() as unknown as FrameReader;
        frames = 0;
        state();
        void pump(mine, reader);
        // No frame from the reader after 3 s: read the camera through a video element instead.
        window.setTimeout(() => {
          if (mine !== generation || frames > 0 || !stream) return;
          reader?.cancel().catch(quiet);
          reader = null;
          void useVideo(mine, got);
        }, 3000);
      } else {
        await useVideo(mine, got);
      }
    };

    /** Fallback: a video element and a timed loop. */
    const useVideo = async (mine: number, got: MediaStream) => {
      video = video ?? document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = got;
      // The stream keeps delivering frames even if play() is refused, so detection still works.
      await video.play().catch(quiet);
      if (mine !== generation) return;
      state();
      loop(mine);
    };

    /** Tells Settings and the setup which cameras there are (names show once the camera is allowed). */
    const listCameras = async (active?: string) => {
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        const cams = all.filter((d) => d.kind === "videoinput").map((d) => ({ id: d.deviceId, label: d.label, active: !!active && d.deviceId === active }));
        invoke("gestures_cameras", { cameras: cams.map((c, i) => ({ ...c, label: c.label || `Camera ${i + 1}` })) }).catch(quiet);
        return cams;
      } catch {
        /* no list: the pickers keep "Automatic" */
        return [];
      }
    };

    /** The stick figure's body, for the setup and Practice: a few times a second, mirrored. */
    const checkBody = (src: HTMLVideoElement, now: number) => {
      if (!practice || bodyMissing) return;
      if (!body) {
        if (!bodyLoading) {
          bodyLoading = true;
          loadBodyMarker()
            .then((m) => {
              if (disposed || !practice) m.close();
              else body = m;
            })
            // Not in this build: the figure shows the hand only.
            .catch(() => (bodyMissing = true))
            .finally(() => (bodyLoading = false));
        }
        return;
      }
      if (now - lastBody < BODY_GAP_MS) return;
      lastBody = now;
      let points: number[] = [];
      try {
        const lm = body.detectForVideo(src, now).landmarks?.[0];
        if (lm) points = lm.flatMap((p) => [1 - p.x, p.y, p.visibility ?? 1]);
      } catch {
        /* a dropped frame */
      }
      invoke("gestures_body", { points }).catch(quiet);
    };
    const dropBody = () => {
      body?.close();
      body = null;
    };

    /** Reads camera frames and checks the ones that are due. */
    const pump = async (mine: number, r: FrameReader) => {
      while (mine === generation && !disposed) {
        let frame: VideoFrame | undefined;
        try {
          const res = await r.read();
          if (res.done) break;
          frame = res.value;
        } catch {
          break;
        }
        if (!frame) continue;
        frames++;
        try {
          const now = performance.now();
          if (mine === generation && now - lastCheck >= wantedGap(clf.awake || plan.games || practice, now - handAt) - 8) {
            lastCheck = now;
            let hand: Hand | null = null;
            try {
              const res = marker!.detectForVideo(frame as unknown as HTMLVideoElement, now);
              const lm = res.landmarks?.[0];
              if (lm) hand = lm.map((p) => [p.x, p.y, p.z]);
            } catch {
              /* a dropped frame */
            }
            const took = performance.now() - now;
            cost = cost ? cost * 0.9 + took * 0.1 : took;
            step(now, hand);
            checkBody(frame as unknown as HTMLVideoElement, now);
          }
        } finally {
          frame.close();
        }
      }
      // The camera stopped by itself (unplugged, or taken by Windows): start again on the next check.
      if (mine === generation && stream && reader === r) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
        reader = null;
        retryAt = Date.now() + 3000;
        state(undefined, "The camera stopped. Lens tries again in a moment.");
      }
    };

    /** Fallback where frames can't be read directly: a timed loop over a video element. */
    const loop = (mine: number) => {
      if (mine !== generation || !stream || !video || !marker) return;
      const now = performance.now();
      let hand: Hand | null = null;
      if (video.readyState >= 2) {
        try {
          const r = marker.detectForVideo(video, now);
          const lm = r.landmarks?.[0];
          if (lm) hand = lm.map((p) => [p.x, p.y, p.z]);
        } catch {
          /* a dropped frame */
        }
      }
      step(now, hand);
      if (video.readyState >= 2) checkBody(video, now);
      timer = window.setTimeout(() => loop(mine), wantedGap(clf.awake || plan.games || practice, performance.now() - handAt));
    };

    /** One check: classify the hand, run what it did, and keep the Top Bar chip current. */
    const step = (now: number, hand: Hand | null) => {
      rateCount++;
      if (!firstFrame) {
        firstFrame = true;
        traceLine(`START first check ${Math.round(now - startedAt)} ms after the camera was asked for`);
      }
      if (hand) handAt = now;
      if (now - rateFrom >= 2000) {
        const next = Math.round((rateCount * 1000) / (now - rateFrom));
        rateFrom = now;
        rateCount = 0;
        if (next !== rate) {
          rate = next;
          if (practice) state();
        }
      }
      const was = clf.awake;
      const got: Gesture[] = clf.push(now, hand);
      if (plan.trace) {
        const c = hand ? palmCenter(hand) : null;
        traceLine(
          hand && c
            ? `C t=${Math.round(now)} rate=${rate} cost=${Math.round(cost)} hand=1 pose=${clf.pose} face=${palmFacing(hand) ? 1 : 0} pr=${f2(pinchRatio(hand))} size=${f2(handSize(hand))} x=${f2(c[0])} y=${f2(c[1])} awake=${clf.awake ? 1 : 0} off=${clf.offside ?? "-"} cue=${JSON.stringify(clf.cue)} drag=${clf.drag.active ? f2(clf.drag.dy) : "-"}${got.length ? " GOT=" + got.join(",") : ""}`
            : `C t=${Math.round(now)} rate=${rate} cost=${Math.round(cost)} hand=0 awake=${clf.awake ? 1 : 0}${got.length ? " GOT=" + got.join(",") : ""}`,
        );
      }
      const cue = cueNow();
      const key = cue ? JSON.stringify(cue, (k, v) => (k === "progress" ? Math.round(v * 10) : v)) : "";
      if (clf.awake !== was) {
        wokeAt = now;
        hinting = false;
        cueKey = key;
        state();
      } else if (key !== cueKey) {
        cueKey = key;
        state();
      }
      hud();
      for (const g of got) void handle(g);
      // Hints appear only after a pause, and not in games or Practice.
      if (clf.awake && !hinting && plan.hints !== false && !plan.games && !practice && now - wokeAt > HINT_AFTER_MS && !got.length) {
        hinting = true;
        state();
      }
      // A grab in progress: the volume follows the hand, a step at a time.
      if (clf.drag.active && !plan.games) {
        // Nothing until the hand has slid a little: a pinch held still is a pinch, not a volume change.
        const dy = clf.drag.dy;
        const slid = Math.abs(dy) <= STILL_GRAB ? 0 : dy - Math.sign(dy) * STILL_GRAB;
        const steps = Math.trunc(slid / STEP_PER_HAND);
        const delta = steps - sentSteps;
        if (delta !== 0) {
          sentSteps = steps;
          invoke<number | null>("gestures_adjust", { steps: delta })
            .then((v) => {
              if (typeof v === "number" && clf.drag.active) {
                level = v;
                state("Volume");
                hud();
              }
            })
            .catch((e) => traceLine(`ADJUST error ${String(e)}`));
        }
      }
      if (plan.games || practice) {
        const c = hand ? palmCenter(hand) : [0.5, 0.5];
        // Mirrored, so moving your hand right moves things right. Only a game reads this.
        if (plan.games) invoke("gestures_hand", { x: 1 - c[0], y: c[1], pinch: hand ? pose(hand) === "pinch" : false, present: !!hand }).catch(quiet);
        if (practice) invoke("gestures_points", { points: hand ? hand.flatMap((p) => [1 - p[0], p[1], p[2]]) : [] }).catch(quiet);
      }
    };

    const handle = async (g: Gesture) => {
      if (g === "wake" || g === "sleep") return;
      if (g === "grab" || g === "release" || g === "pinch") {
        sentSteps = 0;
        level = null;
      }
      if (g === "grab" || g === "release") {
        sentSteps = 0;
        level = null;
        if (g === "grab" && !plan.games) state("Volume");
        else state();
        return;
      }
      if (g === "fist" && !plan.games && !practice) {
        // "Stop watching me": the camera goes off for 10 minutes.
        pausedUntil = Date.now() + 10 * 60_000;
        stop();
        state("Gestures paused for 10 minutes");
        return;
      }
      let fired: { action: string; ok: boolean; note: string | null } | null = null;
      const said = (label: string, ok: boolean, why: string | null) => {
        lastFired = { gesture: g, ok, label, note: why, at: performance.now() };
        state(label, undefined, { gesture: g, ok });
        hud();
      };
      try {
        fired = await invoke<{ action: string; ok: boolean; note: string | null } | null>("gestures_fire", { gesture: g });
        traceLine(`FIRED ${g} ${JSON.stringify(fired)}`, true);
      } catch (e) {
        traceLine(`FIRE error ${g} ${String(e)}`);
        said(`Couldn't run ${g.replace("_", " ")}`, false, null);
        return;
      }
      if (plan.games || practice) return;
      if (!fired) {
        // Seen, but this move is switched off or set to nothing: say so, so it isn't silence.
        said("That move is off in Settings", false, null);
        return;
      }
      const name = LABELS[fired.action] ?? fired.action;
      said(fired.ok ? name : `Couldn't: ${name}`, fired.ok, fired.note);
    };

    const follow = (next: WatchPlan) => {
      plan = next;
      // The plan carries Practice too: a window built for Practice never heard its event.
      if (typeof next.practice === "boolean" && next.practice !== practice) {
        practice = next.practice;
        if (practice) {
          pausedUntil = 0;
          retryAt = 0;
        } else dropBody();
      }
      clf.setOptions({ sensitivity: plan.sensitivity, alwaysAwake: plan.games || practice, calibration: plan.calibration ?? null, alwaysLooking: !!plan.alwaysLooking });
      const want = (plan.watch || practice) && (practice || Date.now() >= pausedUntil);
      // Another camera was picked: close this one and open that.
      if (want && stream && (plan.camera || "") !== using) {
        stop();
        retryAt = 0;
      }
      if (want && !stream) void start();
      if (!want && (stream || starting)) stop();
    };

    const check = async () => {
      if (disposed) return;
      try {
        follow(await invoke<WatchPlan>("gestures_should_watch"));
      } catch {
        follow({ watch: false, games: false, sensitivity: 3, hints: true });
      }
    };

    // Lens sends the plan whenever it changes; the poll is a backstop.
    const poll = window.setInterval(check, 2000);
    void check();
    const unPlan = listen<WatchPlan>("lens://gestures/plan", (e) => follow(e.payload));
    const un = listen<boolean>("lens://gestures/practice", (e) => {
      practice = !!e.payload;
      if (practice) {
        // Practice tries again at once: the person is looking at it.
        pausedUntil = 0;
        retryAt = 0;
      } else dropBody();
      void check();
    });
    return () => {
      disposed = true;
      window.clearInterval(poll);
      [un, unPlan].forEach((u) => u.then((f) => f()).catch(quiet));
      stop();
      marker?.close();
      dropBody();
    };
  }, []);
  return null;
}

export default GesturesSurface;
