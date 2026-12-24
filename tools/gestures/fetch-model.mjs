// Bundles camera gestures' hand tracking with Lens (docs/GESTURES.md), so Lens never downloads
// anything for it at run time: copies MediaPipe's WASM runtime out of node_modules and fetches the
// Hand Landmarker model (and the Pose Landmarker model the setup's stick figure uses) once at build
// time, each checked against a pinned SHA-256. They land in public/mediapipe/ (git-ignored), which
// Vite copies into the app. With LENS_BUDDY=1 there is a third, for the Buddy that copies you.
//   node tools/gestures/fetch-model.mjs          (runs before every `bun run build`, and beside the
//                                                 dev server: vite.ts)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = path.join(root, "public", "mediapipe");
const MODELS = [
  {
    name: "hand_landmarker.task",
    // MediaPipe Hand Landmarker, float16, version 1 (Apache-2.0).
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    sha256: "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
    what: "hand model",
    without: "camera gestures will say so",
  },
  {
    name: "pose_landmarker_lite.task",
    // MediaPipe Pose Landmarker lite, float16, version 1 (Apache-2.0). Only the gestures setup and
    // Practice use it, for the stick figure; gestures work without it.
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    sha256: "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
    what: "body model",
    without: "the setup's stick figure shows the hand only",
  },
  {
    name: "face_landmarker.task",
    // MediaPipe Face Landmarker with expressions, float16, version 1 (Apache-2.0). For the Lens
    // Buddy studio's "Copy me" (src/buddy/sight.ts), so it is left out where Buddy is.
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    what: "face model",
    without: "Lens Buddy can't copy a face",
    flag: "LENS_BUDDY",
  },
];
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

fs.mkdirSync(out, { recursive: true });
const wasmDir = path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  const src = path.join(wasmDir, f);
  if (!fs.existsSync(src)) {
    console.warn(`[gestures] ${f} is missing (run bun install); camera gestures will say the hand model isn't in this build.`);
    continue;
  }
  fs.copyFileSync(src, path.join(out, f));
}
for (const MODEL of MODELS) {
  const dest = path.join(out, MODEL.name);
  if (MODEL.flag && process.env[MODEL.flag] !== "1") {
    fs.rmSync(dest, { force: true });
    continue;
  }
  if (fs.existsSync(dest) && sha(fs.readFileSync(dest)) === MODEL.sha256) {
    console.log(`[gestures] ${MODEL.what} present`);
    continue;
  }
  try {
    const r = await fetch(MODEL.url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    if (sha(b) !== MODEL.sha256) throw new Error("checksum mismatch");
    fs.writeFileSync(dest, b);
    console.log(`[gestures] ${MODEL.what} fetched and verified`);
  } catch (e) {
    // The rest of Lens builds fine; only this model's part is missing.
    console.warn(`[gestures] couldn't fetch the ${MODEL.what} (${e.message}); ${MODEL.without}.`);
  }
}
