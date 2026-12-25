"""Rectilinear crop out of an equirectangular HDR (Radiance .hdr) -> float32 .npy + preview PNG.

python3 -I crop.py <in.hdr> <out-prefix> --yaw 0 --pitch 4 --fov 80 --width 3840 --height 2160
"""
import argparse, os
os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
import cv2
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--yaw", type=float, default=0.0)
ap.add_argument("--pitch", type=float, default=0.0)
ap.add_argument("--fov", type=float, default=80.0)
ap.add_argument("--width", type=int, default=3840)
ap.add_argument("--height", type=int, default=2160)
ap.add_argument("--exposure", type=float, default=0.0)
a = ap.parse_args()

eq = cv2.imread(a.src, cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32)  # RGB linear
H, W = eq.shape[:2]
f = (a.width / 2) / np.tan(np.radians(a.fov) / 2)
xs = (np.arange(a.width) - a.width / 2 + 0.5)
ys = (np.arange(a.height) - a.height / 2 + 0.5)
X, Y = np.meshgrid(xs, ys)
# camera ray (x right, y up, z forward), then pitch then yaw
d = np.stack([X, -Y, np.full_like(X, f)], -1)
d /= np.linalg.norm(d, axis=-1, keepdims=True)
p, yv = np.radians(a.pitch), np.radians(a.yaw)
y2 = d[..., 1] * np.cos(p) + d[..., 2] * np.sin(p)
z2 = -d[..., 1] * np.sin(p) + d[..., 2] * np.cos(p)
x3 = d[..., 0] * np.cos(yv) + z2 * np.sin(yv)
z3 = -d[..., 0] * np.sin(yv) + z2 * np.cos(yv)
lon = np.arctan2(x3, z3)          # 0 = image centre
lat = np.arcsin(np.clip(y2, -1, 1))
u = ((lon / (2 * np.pi) + 0.5) % 1.0) * W - 0.5
v = (0.5 - lat / np.pi) * H - 0.5
out = cv2.remap(eq, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_WRAP)
out = np.maximum(out, 0) * (2 ** a.exposure)
np.save(a.out + ".npy", out.astype(np.float16))
prev = out / (1 + out)  # Reinhard preview
prev = np.clip(prev ** (1 / 2.2) * 255, 0, 255).astype(np.uint8)
cv2.imwrite(a.out + "_prev.jpg", prev[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
print(out.shape, float(out.mean()), float(np.percentile(out, 99.9)))
