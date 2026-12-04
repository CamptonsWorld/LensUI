// The hidden gestures window (docs/GESTURES.md). Exists only while camera gestures are on, and
// opens the camera only while Lens says it may (Settings › Lens Mobile › When the camera may be
// on). Frames are read into MediaPipe's Hand Landmarker, which runs here on this PC from files
// bundled with Lens; nothing is fetched, recorded, written to disk or sent anywhere. Only gesture
// names (and, while a game or the practice view is open, the hand's position) leave this window.
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Classifier, palmCenter, pose, type Gesture, type Hand } from "./classify";
import { quiet } from "../ui/oops";

interface WatchPlan {
  watch: boolean;
  games: boolean;
  sensitivity: number;
  /** The Top Bar chip may spell out the moves once Lens is awake. */
  hints?: boolean;
}

/** After waking, hints wait this long: someone who knows the moves is already moving. */
const HINT_AFTER_MS = 600;
/** Sliding a grab one tenth of a hand-size is one volume step (2 %). */
const STEP_PER_HAND = 0.1;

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

/** Bundled with Lens (tools/gestures/fetch-model.mjs). */
const BASE = "/mediapipe";

type Landmarker = { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: { x: number; y: number; z: number }[][] }; close: () => void };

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

export function GesturesSurface() {
  useEffect(() => {
    let stream: MediaStream | null = null;
    let video: HTMLVideoElement | null = null;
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

    const state = (label?: string, note?: string) =>
      invoke("gestures_state", {
        watching: !!stream,
        awake: clf.awake || plan.games,
        label: label ?? null,
        note: note ?? null,
        level: clf.drag.active ? level : null,
        hint: hinting && clf.awake,
      }).catch(quiet);

    const stop = () => {
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      if (video) video.srcObject = null;
      clf.awake = false;
      state();
    };

    const start = async () => {
      if (stream || disposed) return;
      try {
        // Small and slow on purpose: enough for a hand, poor for anything else, light on the CPU.
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, frameRate: { ideal: 15, max: 15 } }, audio: false });
      } catch (e) {
        stream = null;
        state(undefined, String(e).includes("NotFound") ? "No camera found." : "Lens couldn't open the camera (another app may be using it).");
        return;
      }
      if (disposed) return stop();
      video = video ?? document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      // The stream keeps delivering frames even if play() is refused, so detection still works.
      await video.play().catch(quiet);
      if (!marker) {
        try {
          marker = await loadLandmarker();
        } catch {
          stop();
          state(undefined, "The hand model isn't in this build of Lens, so gestures can't start.");
          return;
        }
      }
      state();
      loop();
    };

    const loop = () => {
      if (!stream || !video || !marker) return;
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
      const was = clf.awake;
      const got: Gesture[] = clf.push(now, hand);
      if (clf.awake !== was) {
        wokeAt = now;
        hinting = false;
        state();
      }
      for (const g of got) void handle(g);
      // Hints appear only after a pause, and not in games or Practice.
      if (clf.awake && !hinting && plan.hints !== false && !plan.games && !practice && now - wokeAt > HINT_AFTER_MS && !got.length) {
        hinting = true;
        state();
      }
      // A grab in progress: the volume follows the hand, a step at a time.
      if (clf.drag.active && !plan.games && !practice) {
        const steps = Math.trunc(clf.drag.dy / STEP_PER_HAND);
        const delta = steps - sentSteps;
        if (delta !== 0) {
          sentSteps = steps;
          invoke<number | null>("gestures_adjust", { steps: delta })
            .then((v) => {
              if (typeof v === "number" && clf.drag.active) {
                level = v;
                state("Volume");
              }
            })
            .catch(quiet);
        }
      }
      if (plan.games || practice) {
        const c = hand ? palmCenter(hand) : [0.5, 0.5];
        // Mirrored, so moving your hand right moves things right.
        invoke("gestures_hand", { x: 1 - c[0], y: c[1], pinch: hand ? pose(hand) === "pinch" : false, present: !!hand }).catch(quiet);
        if (practice) invoke("gestures_points", { points: hand ? hand.flatMap((p) => [1 - p[0], p[1], p[2]]) : [] }).catch(quiet);
      }
      // 15 fps while awake or playing; 5 fps while only watching for the wake palm.
      timer = window.setTimeout(loop, clf.awake || plan.games || practice ? 66 : 200);
    };

    const handle = async (g: Gesture) => {
      if (g === "wake" || g === "sleep") return;
      if (g === "grab" || g === "release") {
        sentSteps = 0;
        level = null;
        if (g === "grab" && !plan.games && !practice) state("Volume");
        else state();
        return;
      }
      if (g === "fist" && !plan.games) {
        // "Stop watching me": the camera goes off for 10 minutes.
        pausedUntil = Date.now() + 10 * 60_000;
        stop();
        state("Gestures paused for 10 minutes");
        return;
      }
      let action: string | null = null;
      try {
        action = await invoke<string | null>("gestures_fire", { gesture: g });
      } catch {
        state(`Couldn't run ${g.replace("_", " ")}`);
        return;
      }
      if (action) state(LABELS[action] ?? action);
    };

    const check = async () => {
      if (disposed) return;
      try {
        plan = await invoke<WatchPlan>("gestures_should_watch");
      } catch {
        plan = { watch: false, games: false, sensitivity: 3, hints: true };
      }
      clf.setOptions({ sensitivity: plan.sensitivity, alwaysAwake: plan.games || practice });
      const want = (plan.watch || practice) && Date.now() >= pausedUntil;
      if (want && !stream) void start();
      if (!want && stream) stop();
    };

    const poll = window.setInterval(check, 2000);
    void check();
    const un = listen<boolean>("lens://gestures/practice", (e) => {
      practice = !!e.payload;
      if (practice) pausedUntil = 0;
      void check();
    });
    return () => {
      disposed = true;
      window.clearInterval(poll);
      un.then((f) => f()).catch(quiet);
      stop();
      marker?.close();
    };
  }, []);
  return null;
}

export default GesturesSurface;
