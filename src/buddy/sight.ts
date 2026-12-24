// Lens Buddy: the studio's camera (docs/plans/buddy-copies-you.md). The one file of the Buddy that
// opens one, and only once Lens Core has said yes (sense.ts). A frame goes into two small models that
// come with Lens and run in this window, and is closed. Points and numbers go on (mirror.ts). No
// picture is shown, kept or sent (CAMPTON_PHILOSOPHY §7.4; buddySight.test.ts holds this file to it).
import { bestCamera } from "../gestures/cameras";
import { quiet } from "../ui/oops";
import { faceOf, type BodyPoints, type FaceResult, type FaceSeen } from "./mirror";
import { cardName, isStandIn } from "./render/card";
import { SightError } from "./sense";

/** What one frame showed. A part that wasn't looked for this time is left out; one that isn't there is null. */
export interface Look {
  /** Seconds since the look before. */
  dt: number;
  face?: FaceSeen | null;
  /** Mirrored, as a person sees themselves. */
  body?: BodyPoints | null;
  /** The picture's width against its height. */
  wide: number;
}

export interface SightAsk {
  see: (look: Look) => void;
  /** It is over, though nobody asked for that: the camera was unplugged or taken by Windows, or the models can't look here. */
  lost: (why: "gone" | "blind") => void;
  /** Aborting it closes the camera, however far it has got. */
  signal: AbortSignal;
  /** The one the person picked for camera gestures; "" leaves it to Lens. */
  camera?: string;
  /** Told once how it goes here, for Lens's own log on this PC. */
  told?: (line: string) => void;
}

/** Bundled with Lens (tools/gestures/fetch-model.mjs). */
const BASE = "/mediapipe";
/** Enough for a face at arm's length, and light to look through. */
const PICTURE = { width: 640, height: 480, frameRate: { ideal: 30, max: 30 } } as const;
/** The body is looked for in one frame of so many, and the face in the others. */
const BODY_EVERY = 3;
/** No frame by then: the camera is read through a video element instead. */
const WAITS_MS = 3000;
/** One look can fail, on a dropped frame. This many in a row, and none will work. */
const FAILS_MOST = 45;
/** By this many looks it is up to speed, and it is known how long one takes. */
const LOOKS_TOLD = 150;

/** Not in the DOM types yet. */
interface Reader {
  read(): Promise<{ value?: VideoFrame; done: boolean }>;
  cancel(): Promise<void>;
}
type Processor = new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> };

interface Model<R> {
  detectForVideo(frame: TexImageSource, at: number): R;
  close(): void;
}
interface BodyResult {
  landmarks: readonly (readonly { x: number; y: number; visibility?: number }[])[];
}

/** False where a program stands in for the graphics card: the models then run on the processor, as the figure does. */
function hasCard(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return false;
  const real = !isStandIn(cardName(gl));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return real;
}

interface Models {
  face: Model<FaceResult>;
  /** Without it, it still copies a face. */
  body: Model<BodyResult> | null;
  /** They run on the graphics card. */
  card: boolean;
}

async function loadModels(): Promise<Models> {
  const { FaceLandmarker, FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(BASE);
  const card = hasCard();
  const made = <T,>(name: string, make: (base: { modelAssetPath: string; delegate: "GPU" | "CPU" }) => Promise<T>): Promise<T> => {
    const on = (delegate: "GPU" | "CPU") => make({ modelAssetPath: `${BASE}/${name}.task`, delegate });
    return card ? on("GPU").catch(() => on("CPU")) : on("CPU");
  };
  const face = await made("face_landmarker", (baseOptions) =>
    FaceLandmarker.createFromOptions(files, { baseOptions, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true }),
  );
  const body = await made("pose_landmarker_lite", (baseOptions) => PoseLandmarker.createFromOptions(files, { baseOptions, runningMode: "VIDEO", numPoses: 1 })).catch(quiet);
  return { face, body: body ?? null, card };
}

const close = (stream: MediaStream): void => stream.getTracks().forEach((t) => t.stop());

async function openCamera(media: MediaDevices, picked: string): Promise<MediaStream> {
  const open = (id: string) => media.getUserMedia({ audio: false, video: { ...PICTURE, ...(id ? { deviceId: { exact: id } } : {}) } });
  try {
    if (picked) {
      const own = await open(picked).catch((e: unknown) => (/NotFound|Overconstrained/.test(String((e as Error)?.name)) ? null : Promise.reject(e)));
      if (own) return own;
    }
    const first = await open("");
    // Windows' own choice is often a camera made by a program, which shows nothing while that isn't running.
    const cameras = (await media.enumerateDevices()).filter((d) => d.kind === "videoinput").map((d) => ({ id: d.deviceId, label: d.label }));
    const better = bestCamera(cameras, first.getVideoTracks()[0]?.getSettings().deviceId ?? "");
    const other = better ? await open(better).catch(quiet) : null;
    if (!other) return first;
    close(first);
    return other;
  } catch (e) {
    const name = String((e as Error | null)?.name);
    throw new SightError(/NotAllowed|Security/.test(name) ? "blocked" : /NotFound|Overconstrained/.test(name) ? "none" : "taken");
  }
}

/** Hands on every frame of the camera until it ends, and closes each. */
async function everyFrame(stream: MediaStream, look: (frame: TexImageSource, wide: number) => void, signal: AbortSignal): Promise<void> {
  const track = stream.getVideoTracks()[0];
  const Made = (window as unknown as { MediaStreamTrackProcessor?: Processor }).MediaStreamTrackProcessor;
  if (Made && track) {
    const reader = new Made({ track }).readable.getReader() as unknown as Reader;
    const stop = () => void reader.cancel().catch(quiet);
    signal.addEventListener("abort", stop, { once: true });
    let frames = 0, late = false;
    const timer = window.setTimeout(() => {
      late = frames === 0;
      if (late) stop();
    }, WAITS_MS);
    try {
      for (;;) {
        const { value: frame, done } = await reader.read();
        if (done || signal.aborted) {
          frame?.close();
          break;
        }
        if (!frame) continue;
        frames++;
        try {
          look(frame, frame.displayWidth / Math.max(1, frame.displayHeight));
        } finally {
          frame.close();
        }
      }
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
    if (!late) return;
  }
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  // Frames keep coming even where play() is refused.
  await video.play().catch(quiet);
  while (!signal.aborted && track?.readyState === "live") {
    if (video.readyState >= 2) look(video, video.videoWidth / Math.max(1, video.videoHeight));
    await new Promise((next) => window.setTimeout(next, 33));
  }
  video.srcObject = null;
}

export type OpenSight = (ask: SightAsk) => Promise<void>;

/**
 * Opens the camera and says what it sees until `signal` is aborted. Resolves once it looks. The
 * models are there first, so the light on the camera comes on only when there is something to look
 * with. Rejects with a `SightError`.
 */
export async function openSight({ see, lost, signal, camera = "", told }: SightAsk, load = loadModels): Promise<void> {
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia || !(await media.enumerateDevices()).some((d) => d.kind === "videoinput")) throw new SightError("none");
  const models = await load().catch((e: unknown) => {
    told?.(`The models for the studio's camera didn't load: ${e}`);
    throw new SightError("model");
  });
  const over = () => {
    models.face.close();
    models.body?.close();
  };
  if (signal.aborted) return over();
  const stream = await openCamera(media, camera).catch((e: unknown) => {
    over();
    throw e;
  });
  if (signal.aborted) {
    close(stream);
    return over();
  }
  signal.addEventListener("abort", () => close(stream), { once: true });

  const started = performance.now();
  let looks = 0, fails = 0, last = started, cost = 0, done = 0;
  const look = (frame: TexImageSource, wide: number): void => {
    const now = performance.now();
    // Looking takes no more than half of the time, so on a slow PC the figure still moves smoothly.
    if (now - done < cost) return;
    const seen: Look = { dt: (now - last) / 1000, wide };
    try {
      if (++looks % BODY_EVERY === 0 && models.body) {
        const points = models.body.detectForVideo(frame, now).landmarks[0];
        seen.body = points ? points.map((p) => [1 - p.x, p.y, p.visibility ?? 0]) : null;
      } else seen.face = faceOf(models.face.detectForVideo(frame, now));
      fails = 0;
    } catch (e) {
      // The next frame is a thirtieth of a second away.
      if (++fails === FAILS_MOST) {
        told?.(`The studio can't look at the camera: ${e}`);
        close(stream);
      }
      return;
    }
    done = performance.now();
    const took = done - now;
    cost = cost ? cost + (took - cost) * 0.1 : took;
    last = now;
    if (looks === LOOKS_TOLD) {
      const every = Math.round((LOOKS_TOLD * 1000) / (now - started));
      told?.(`The studio looks at the camera ${every} times a second on the ${models.card ? "graphics card" : "processor"}, ${cost.toFixed(1)} ms a look${models.body ? "" : ", without the body"}`);
    }
    see(seen);
  };
  void everyFrame(stream, look, signal)
    .catch(quiet)
    .finally(() => {
      close(stream);
      over();
      if (!signal.aborted) lost(fails < FAILS_MOST ? "gone" : "blind");
    });
}
