// The encoder behind every README and site GIF (docs/media/GIF_STANDARD.md).
//
// A reel is a list of clips joined by short crossfades. A clip is either one still held for a while,
// or a sequence of frames played at 30 fps (a hover sweep, a spinner, a moving backdrop). Every
// reel becomes three files in docs/media:
//   <id>.mp4    H.264 at 30 fps, the master (the website plays this)
//   <id>.gif    for the README: the highest frame rate and width that fit the size budget
//   <id>.webp   the poster (the first frame)
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, copyFileSync } from "node:fs";
import { join } from "node:path";

export const STANDARD = {
  fps: 30, // the MP4 master
  fade: 0.35, // crossfade between clips, seconds
  width: 1280, // MP4 width
  gifBudget: 9 * 1024 * 1024, // GitHub shows README images up to 10 MB
  // GIF tries, best first: [width, fps]. The first one under the budget wins.
  gifTries: [[960, 25], [880, 25], [800, 20], [720, 20], [640, 15]],
};

const ffmpeg = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });

/** A still held for `hold` seconds. */
export const still = (file, hold = 1.2) => ({ files: [file], hold });
/** Frames played at `fps` (each file is one frame). */
export const sequence = (files, fps = 30) => ({ files, fps });

/**
 * Encodes `clips` into docs/media/<id>.{mp4,gif,webp}. `tmp` is a scratch folder.
 * Returns { seconds, mp4, gif, poster, gifWidth, gifFps } (sizes in bytes).
 */
export function encodeReel({ id, clips, outDir, tmp, opts = {} }) {
  const o = { ...STANDARD, ...opts };
  const dir = join(tmp, `${id}-clips`);
  mkdirSync(dir, { recursive: true });
  // Each clip becomes an input; sequences go through an image2 pattern so ffmpeg reads them in order.
  const inputs = [];
  const lengths = [];
  clips.forEach((c, i) => {
    if (c.files.length === 1 && c.hold) {
      inputs.push("-loop", "1", "-framerate", String(o.fps), "-t", String(c.hold + o.fade), "-i", c.files[0]);
      lengths.push(c.hold + o.fade);
    } else {
      const sdir = join(dir, String(i).padStart(3, "0"));
      mkdirSync(sdir, { recursive: true });
      c.files.forEach((f, k) => copyFileSync(f, join(sdir, `${String(k).padStart(4, "0")}.png`)));
      inputs.push("-framerate", String(c.fps ?? o.fps), "-i", join(sdir, "%04d.png"));
      lengths.push(c.files.length / (c.fps ?? o.fps));
    }
  });
  // Same size and rate for every input, then a chain of crossfades.
  let graph = clips.map((_, i) => `[${i}:v]scale=${o.width}:-2:flags=lanczos,fps=${o.fps},format=yuv420p,setsar=1[v${i}];`).join("");
  let last = "[v0]", len = lengths[0];
  for (let i = 1; i < clips.length; i++) {
    const off = Math.max(0, len - o.fade);
    graph += `${last}[v${i}]xfade=transition=fade:duration=${o.fade}:offset=${off.toFixed(3)}[x${i}];`;
    last = `[x${i}]`;
    len = off + lengths[i];
  }
  const mp4 = join(outDir, `${id}.mp4`), gif = join(outDir, `${id}.gif`), poster = join(outDir, `${id}.webp`);
  ffmpeg([...inputs, "-filter_complex", graph + `${last}null[out]`, "-map", "[out]", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
  let gifWidth = 0, gifFps = 0;
  for (const [w, fps] of o.gifTries) {
    ffmpeg(["-i", mp4, "-vf", `fps=${fps},scale=${w}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, gif]);
    gifWidth = w; gifFps = fps;
    if (statSync(gif).size <= o.gifBudget) break;
  }
  ffmpeg(["-i", clips[0].files[0], "-vf", `scale=${Math.min(o.width, 960)}:-2`, "-c:v", "libwebp", "-quality", "78", poster]);
  return { seconds: +len.toFixed(1), mp4: statSync(mp4).size, gif: statSync(gif).size, poster: statSync(poster).size, gifWidth, gifFps };
}
