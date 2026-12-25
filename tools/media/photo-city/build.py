"""Bakes the Photo City wallpaper layers from one CC0 HDR photo (docs/plans/photo-city.md).

Source: "Joburg Central Sunset" by Dimitrios Savva (photography) and Greg Zaal (processing),
Poly Haven, CC0 (https://polyhaven.com/a/sunset_jhbcentral). Download the 16k .hdr, then:

    python3 -I tools/media/photo-city/crop.py sunset_jhbcentral_16k.hdr /tmp/city \
        --yaw -62 --pitch 9 --fov 96 --width 3200 --height 1600
    python3 -I tools/media/photo-city/build.py /tmp/city.npy public/wallpapers/photo-city

Writes, at the crop's size:
  city.webp  RGB = the buildings, exposure-normalised (soft twilight light, close to albedo);
             A   = buildings (1) vs sky (0), edge-refined so antennas and railings stay thin.
  lights.webp   R   = window glass (where lights can come on), soft edged;
             G   = a random number per window (the shader lights windows below a threshold, so
                   the city fills in window by window as the evening goes on);
             B   = lights already shining in the photo (street, cars, lamps): the night layer;
             A   = cloud detail of the photo's own sky, with the sky behind buildings filled in.
Needs numpy + opencv-python-headless (no scipy).
"""
import os
import sys

import cv2
import numpy as np

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
im = np.load(src).astype(np.float32)
H, W = im.shape[:2]
L = im @ np.array([0.2126, 0.7152, 0.0722], np.float32)
lg = np.log(L + 1e-3)


def box(x, r):
    return cv2.blur(x, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_REFLECT)


def guided(I, p, r, eps):
    """He et al. guided filter (grey guide)."""
    mI, mp = box(I, r), box(p, r)
    cIp = box(I * p, r) - mI * mp
    vI = box(I * I, r) - mI * mI
    a = cIp / (vI + eps)
    b = mp - a * mI
    return box(a, r) * I + box(b, r)


# ---- 1. Sky mask --------------------------------------------------------------------------
mu = cv2.GaussianBlur(lg, (0, 0), 2.5)
var = cv2.GaussianBlur(lg * lg, (0, 0), 2.5) - mu * mu
cand = ((L > 0.52) & (var < 0.004)).astype(np.uint8)
cand = cv2.morphologyEx(cand, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
n, lab = cv2.connectedComponents(cand, connectivity=4)
top = set(np.unique(lab[: H // 50]).tolist()) - {0}
sky = np.isin(lab, list(top)).astype(np.uint8)
# Fill small holes in the sky (cloud texture that failed the variance test).
inv = (1 - sky).astype(np.uint8)
n2, lab2, stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
for i in range(1, n2):
    x, y, w, h, area = stats[i]
    if area < 2500 and y + h < H * 0.7:
        sky[lab2 == i] = 1
# Buildings rise from the bottom edge: a "building" island floating in the sky is a dark cloud.
bld = (1 - sky).astype(np.uint8)
n4, lab4 = cv2.connectedComponents(bld, connectivity=8)
ground = set(np.unique(lab4[-2:]).tolist()) - {0}
sky = (~np.isin(lab4, list(ground))).astype(np.uint8)
# The variance test eats a few pixels of sky along every edge; near the edge, brightness alone
# decides (the dusk sky is far brighter than any facade).
k = np.ones((13, 13), np.uint8)
band = (cv2.dilate(sky, k) > 0) & (cv2.erode(sky, k) == 0)
sky = np.where(band, (L > 0.5).astype(np.uint8) & (cv2.dilate(sky, k) > 0), sky).astype(np.uint8)
hard = sky.astype(np.float32)
soft = np.clip(guided(lg, hard, 3, 1e-3), 0, 1)
soft = np.where(cv2.dilate(hard, np.ones((7, 7))) == 0, 0, soft)
soft = np.where(cv2.erode(hard, np.ones((7, 7))) == 1, 1, soft)
city_a = 1.0 - soft
city_a = np.clip((city_a - 0.12) / 0.76, 0, 1)
city_a = city_a * city_a * (3 - 2 * city_a)  # tighter edge: no sky halo around the towers

# ---- 2. Buildings: exposure normalise + a gentle filmic curve ------------------------------
bmask = city_a > 0.5
key = float(np.exp(np.mean(np.log(L[bmask] + 1e-4))))
expo = 0.18 / key
lin = im * expo
# Keep it linear-ish but compress highlights so the shader has headroom; stored as sRGB.
lin = lin / (1 + lin * 0.25)
# Edge decontamination: partly-sky pixels take the colour of the solid building next to them, so
# the bright dusk sky doesn't outline every roof once the shader relights the buildings.
# The sky part of city.webp gets the same treatment (push-pull fill), or mipmaps would blend the
# bright sky back into the edge and draw a halo by day.
solid = (city_a > 0.97).astype(np.float32)
fill_rgb = np.zeros_like(lin)
have = np.zeros(solid.shape, np.float32)
for sigma in (2.5, 8, 24, 64):
    num = cv2.GaussianBlur(lin * solid[..., None], (0, 0), sigma)
    den = cv2.GaussianBlur(solid, (0, 0), sigma)
    take = (have == 0) & (den > 0.02)
    fill_rgb[take] = num[take] / den[take][:, None]
    have[take] = 1
fill_rgb[have == 0] = lin[solid > 0].mean(axis=0)
lin = np.where((city_a < 0.97)[..., None], fill_rgb, lin)
srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.maximum(lin, 0), 1 / 2.4) - 0.055)
rgb8 = np.clip(srgb * 255 + 0.5, 0, 255).astype(np.uint8)
a8 = np.clip(city_a * 255 + 0.5, 0, 255).astype(np.uint8)
city = np.dstack([rgb8, a8])
cv2.imwrite(os.path.join(outdir, "city.webp"), city[:, :, [2, 1, 0, 3]], [cv2.IMWRITE_WEBP_QUALITY, 90])

# ---- 3. Lights already in the photo (emissive) ---------------------------------------------
local = cv2.GaussianBlur(L, (0, 0), 6)
glow = np.clip((L - local * 1.8) / (local + 0.02), 0, None) * bmask
warm = (im[..., 0] > im[..., 2] * 1.15) | (im[..., 0] > im[..., 1] * 1.4)  # tungsten, tail lights
emis = np.clip(glow * 0.35, 0, 1) * np.where(warm, 1.0, 0.6)
emis = cv2.GaussianBlur(emis, (0, 0), 0.8)

# ---- 4. Windows: darker cells on the facades -----------------------------------------------
# Glass reads darker than the wall around it at twilight. Find those cells, keep box-ish ones.
facade = (city_a > 0.98).astype(np.uint8)
facade = cv2.erode(facade, np.ones((5, 5), np.uint8))
wall = box(lg, 9)
dark = (wall - lg)  # >0 where darker than surroundings
cellm = ((dark > 0.22) & (facade > 0)).astype(np.uint8)
cellm = cv2.morphologyEx(cellm, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
n3, lab3, st3, _ = cv2.connectedComponentsWithStats(cellm, connectivity=4)
rng = np.random.default_rng(1729)
win = np.zeros((H, W), np.float32)
wid = np.zeros((H, W), np.float32)
keep = 0
ids = rng.random(n3)
for i in range(1, n3):
    x, y, w, h, area = st3[i]
    if area < 14 or h > 70 or (w > 90 and h > 16) or w > 520:
        continue
    fill = area / float(w * h)
    if fill < 0.45:
        continue
    if y > H * 0.78 and x < W * 0.47:
        continue  # the camera's own rooftop in the foreground
    # Ribbon windows (the tower's floors) light in segments, like offices do.
    segs = max(1, int(round(w / 36.0))) if w > 60 else 1
    for k in range(segs):
        x0 = x + (w * k) // segs
        x1 = x + (w * (k + 1)) // segs
        # A clean rectangle reads better than a ragged blob or a ring (frames detected, not glass).
        sl = (slice(y, y + h), slice(x0, max(x0 + 1, x1 - 1)))
        win[sl] = 1.0
        wid[sl] = 0.02 + 0.96 * rng.random()
        keep += 1
win = cv2.GaussianBlur(win, (0, 0), 0.6)
# Spread ids a pixel so the soft edge carries the same threshold.
wid = cv2.dilate(wid, np.ones((3, 3), np.uint8))

# ---- 5. Sky detail: the photo's clouds relative to a smooth gradient -----------------------
small = cv2.resize(lg, (W // 8, H // 8), interpolation=cv2.INTER_AREA)
smask = cv2.resize(soft, (W // 8, H // 8), interpolation=cv2.INTER_AREA) > 0.9
# Keep two cells clear of every building: mixed pixels would darken the sky's base near edges and
# leave a bright outline in the cloud detail.
smask = cv2.erode(smask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
fill = cv2.inpaint(((small - small.min()) / (np.ptp(small) + 1e-6) * 255).astype(np.uint8), (1 - smask).astype(np.uint8), 12, cv2.INPAINT_TELEA)
fill = fill.astype(np.float32) / 255 * (np.ptp(small) + 1e-6) + small.min()
skyfill = np.where(smask, small, fill)
base = cv2.GaussianBlur(skyfill, (0, 0), 18)
det_lo = skyfill - base
full_lo = cv2.resize(det_lo, (W, H), interpolation=cv2.INTER_CUBIC)
full_base = cv2.resize(base, (W, H), interpolation=cv2.INTER_CUBIC)
det_hi = np.where(soft > 0.9, lg - full_base, full_lo)
det_hi = np.where(soft > 0.9, det_hi, full_lo)
det = np.clip(det_hi * 1.6 * 0.5 + 0.5, 0, 1)  # 0.5 = average sky

aux = np.dstack([
    np.clip(win * 255 + 0.5, 0, 255),
    np.clip(wid * 255 + 0.5, 0, 255),
    np.clip(emis * 255 + 0.5, 0, 255),
    np.clip(det * 255 + 0.5, 0, 255),
]).astype(np.uint8)
cv2.imwrite(os.path.join(outdir, "lights.webp"), aux[:, :, [2, 1, 0, 3]], [cv2.IMWRITE_WEBP_QUALITY, 101])

# Debug previews (not shipped).
dbg = os.environ.get("PHOTO_CITY_DEBUG")
if dbg:
    cv2.imwrite(os.path.join(dbg, "mask.jpg"), (city_a * 255).astype(np.uint8)[::2, ::2])
    cv2.imwrite(os.path.join(dbg, "win.jpg"), (np.dstack([win * 0, win * 255 * (wid > 0), emis * 255]) ).astype(np.uint8)[::2, ::2])
    cv2.imwrite(os.path.join(dbg, "det.jpg"), (det * 255).astype(np.uint8)[::2, ::2])
print({"size": (W, H), "windows": keep, "exposure": round(expo, 3)})
