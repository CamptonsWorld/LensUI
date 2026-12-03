// Lens Pets contact sheet: every starter pet in every pose (first frame), then a strip of its idle and walk
// frames, at 3x on a dark and a light desktop, plus a 6x close-up of three starters. Pixels are written straight
// into a PNG (zlib), so no browser is needed.
//
//   bun tools/pets/contact-sheet.mjs [outDir]       (default /mnt/project-files/pets/)
//   bun tools/pets/contact-sheet.mjs <outDir> --ids mochi,pip --size 48 --scale 6 --name test
//   bun tools/pets/contact-sheet.mjs <outDir> --frames walk,run --name walk   (every frame of those poses)
//   add --sil to draw pure silhouettes (shape check at 32 px)
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PET_POSES } from "../../src/pets/types.ts";
import { generateFrames, frameRGBA } from "../../src/pets/art/generate.ts";
import { STARTER_PETS } from "../../src/pets/art/starters.ts";
import { rollPet } from "../../src/pets/art/roll.ts";

const args = process.argv.slice(2);
const outDir = args[0] && !args[0].startsWith("--") ? args[0] : "/mnt/project-files/pets/";
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
mkdirSync(outDir, { recursive: true });

function crcTable() {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
}
const CRC = crcTable();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

class Img {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
    const [r, g, b] = hex(bg);
    for (let i = 0; i < w * h; i++) this.d.set([r, g, b, 255], i * 4);
  }
  rect(x, y, w, h, c) {
    const [r, g, b] = hex(c);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.d.set([r, g, b, 255], (j * this.w + i) * 4);
  }
  blit(rgba, fw, fh, x, y, s) {
    for (let j = 0; j < fh; j++)
      for (let i = 0; i < fw; i++) {
        const o = (j * fw + i) * 4;
        if (!rgba[o + 3]) continue;
        for (let dy = 0; dy < s; dy++)
          for (let dx = 0; dx < s; dx++) {
            const X = x + i * s + dx;
            const Y = y + j * s + dy;
            if (X < this.w && Y < this.h) this.d.set([rgba[o], rgba[o + 1], rgba[o + 2], 255], (Y * this.w + X) * 4);
          }
      }
  }
}
function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

const SIL = process.argv.includes("--sil");
function silhouette(rgba) {
  const o = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3]) o.set([20, 20, 24, 255], i);
  return o;
}
function sheet(pets, bg, cellBg, scale, poses, strips) {
  const size = Math.max(...pets.map((p) => p.size));
  const cell = size * scale + 8;
  const cols = poses.length + strips.reduce((n, s) => n + s.n, 0) + strips.length;
  const img = new Img(cols * cell + 16, pets.length * cell + 16, bg);
  pets.forEach((spec, row) => {
    const fr = generateFrames(spec);
    let col = 0;
    const draw = (f) => {
      const x = 8 + col * cell;
      const y = 8 + row * cell;
      img.rect(x, y, cell - 4, cell - 4, cellBg);
      img.blit(SIL ? silhouette(frameRGBA(fr, f)) : frameRGBA(fr, f), f.w, f.h, x + 2 + ((size - f.w) * scale) / 2, y + 2 + (size - f.h) * scale, scale);
      col++;
    };
    for (const p of poses) draw(fr.poses[p][0]);
    for (const s of strips) {
      col++;
      const fs = fr.poses[s.pose];
      for (let i = 0; i < s.n; i++) draw(fs[i % fs.length]);
    }
  });
  return img;
}

const ids = opt("ids", "");
const size = Number(opt("size", "32"));
const scale = Number(opt("scale", "3"));
const name = opt("name", "");
let pets = STARTER_PETS.map((p) => ({ ...p, size }));
if (ids === "roll") pets = Array.from({ length: 12 }, (_, i) => ({ ...rollPet(1000 + i * 77), size }));
else if (ids) pets = ids.split(",").map((id) => ({ ...STARTER_PETS.find((p) => p.id === id), size }));
const strips = [{ pose: "idle", n: 4 }, { pose: "walk", n: 6 }];

// --frames walk,run: every frame of each listed pose (one strip per pose) instead of first frames
const framesOpt = opt("frames", "");
const poseList = framesOpt ? [] : opt("poses", "") ? opt("poses").split(",") : PET_POSES;
const stripList = framesOpt ? framesOpt.split(",").map((pose) => ({ pose, n: Number(opt("n", "0")) || generateFrames(pets[0]).poses[pose].length })) : opt("poses", "") ? [] : strips;
if (name) {
  const img = sheet(pets, "#09090b", "#18181b", scale, poseList, stripList);
  writeFileSync(join(outDir, `${name}-dark.png`), png(img.w, img.h, img.d));
  const l = sheet(pets, "#fafafa", "#f0f0f2", scale, poseList, stripList);
  writeFileSync(join(outDir, `${name}-light.png`), png(l.w, l.h, l.d));
} else {
  const dark = sheet(pets, "#09090b", "#18181b", 3, PET_POSES, strips);
  writeFileSync(join(outDir, "contact-sheet-dark.png"), png(dark.w, dark.h, dark.d));
  const light = sheet(pets, "#fafafa", "#f0f0f2", 3, PET_POSES, strips);
  writeFileSync(join(outDir, "contact-sheet-light.png"), png(light.w, light.h, light.d));
  // close-up: three starters at 32 and 48, 6x, a few poses, on dark and light halves
  const picks = ["ember", "luna", "bolt"].map((id) => STARTER_PETS.find((p) => p.id === id));
  const cpets = [...picks, ...picks.map((p) => ({ ...p, size: 48 }))];
  const cposes = ["idle", "blink", "walk", "think", "ask", "happy"];
  const cd = sheet(cpets, "#09090b", "#18181b", 6, cposes, []);
  const cl = sheet(cpets, "#fafafa", "#f0f0f2", 6, cposes, []);
  const both = new Img(cd.w * 2, cd.h, "#09090b");
  for (let y = 0; y < cd.h; y++) {
    both.d.set(cd.d.subarray(y * cd.w * 4, (y + 1) * cd.w * 4), y * both.w * 4);
    both.d.set(cl.d.subarray(y * cl.w * 4, (y + 1) * cl.w * 4), (y * both.w + cd.w) * 4);
  }
  writeFileSync(join(outDir, "closeup.png"), png(both.w, both.h, both.d));
}
console.log("wrote", outDir);
