# Turns the two baked dunes into the files the horizon transition loads: python dune.py near.png far.png <outdir>
import sys, json, numpy as np
from PIL import Image
def load(p): return np.asarray(Image.open(p)).astype(np.float32) / 255
def crest(im):  # height of the skyline in every column, in pixels from the top, with sub-pixel cover
    a = im[..., 3] ** 2; h = a.shape[0]; return h - a.sum(0)
def fill(im, y, k):  # carry the first rows of sand up over the empty sky so filtering never mixes in black
    h, w = im.shape[:2]; top = np.clip(np.ceil(y).astype(int) + k, 0, h - 1); rows = np.arange(h)[:, None]; idx = np.maximum(rows, top[None, :]); a = np.maximum(im[..., 3:4], 1e-3); c = im[..., :3] / np.where(im[..., 3:4] > .5, a, 1); return np.take_along_axis(c, idx[..., None].repeat(3, 2), 0)
near, far, out = load(sys.argv[1]), load(sys.argv[2]), sys.argv[3]
curves = {}
for name, im, q, wide in (("near", near, 84, 2400), ("far", far, 80, 1400)):
    y = crest(im); c = fill(im, y, 2); t0 = max(0, int(y.min()) - 24); t1 = im.shape[0] if name == "near" else min(im.shape[0], int(y.max()) + 220); c = c[t0:t1]; W = im.shape[1]
    n = 512; xs = (np.arange(n) + .5) / n * W - .5; ys = np.interp(xs, np.arange(W), np.convolve(np.pad(y, 2, "edge"), np.ones(5) / 5, "valid")) - t0
    curves[name] = {"w": W, "h": int(t1 - t0), "y": [round(float(v) / W, 5) for v in ys]}          # in plate widths
    img = Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)); img = img.resize((wide, round(wide * (t1 - t0) / W)), Image.LANCZOS); img.save(f"{out}/{name}.jpg", quality=q, subsampling=0, optimize=True); print(name, img.size, ys.min(), ys.max())
open(f"{out}/crest.json", "w").write(json.dumps(curves, separators=(",", ":")))
