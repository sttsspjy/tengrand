# The ground: heavy handmade paper. Fine tooth, long pulp fibres pressed into the sheet, slow clouds of thicker and thinner pulp.
# Tiles. Red, green = slope; blue = tone. Writes ../paper.jpg   (python gen/paper.py)
import numpy as np, os
from PIL import Image
N = 2048; rng = np.random.default_rng(7)
fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.rfftfreq(N)[None, :] * N; f = np.hypot(fx, fy)
def band(lo, hi, p=0.0, seed=0):  # noise between two frequencies (cycles per tile)
    z = np.fft.rfft2(np.random.default_rng(seed).standard_normal((N, N))); w = np.exp(-(f / hi) ** 4) * (1 - np.exp(-(f / lo) ** 4)) / np.maximum(f, 1) ** p
    a = np.fft.irfft2(z * w, s=(N, N)); return (a - a.mean()) / a.std()
def strokes(n, len0, len1, w, seed):  # soft curved fibres, drawn with wrap-around
    r = np.random.default_rng(seed); a = np.zeros((N, N), np.float32); k = np.arange(-4, 5); gx, gy = np.meshgrid(k, k)
    for _ in range(n):
        L = r.uniform(len0, len1); m = int(L); x, y, t = r.uniform(0, N), r.uniform(0, N), r.uniform(0, 2 * np.pi); c0, c1 = r.normal(0, 2.6 / L), r.normal(0, 5.0 / L / L)
        s = np.arange(m); th = t + c0 * s + c1 * s * s + np.cumsum(r.normal(0, 0.012, m)); xs = x + np.cumsum(np.cos(th)); ys = y + np.cumsum(np.sin(th)); amp = r.uniform(0.35, 1.0) * np.minimum(1, np.minimum(s, m - s) / (0.2 * m)); ww = w * r.uniform(0.7, 1.4)
        ix, iy = np.floor(xs).astype(int), np.floor(ys).astype(int); dx, dy = xs - ix, ys - iy
        for ox in range(-4, 5):
            for oy in range(-4, 5):
                g = amp * np.exp(-(((ox - dx) ** 2 + (oy - dy) ** 2) / (2 * ww * ww))); np.add.at(a, ((iy + oy) % N, (ix + ox) % N), (g * 0.4 / ww).astype(np.float32))
    return a
fine = np.tanh(strokes(5200, 90, 300, 1.15, 3) * 0.9); long = np.tanh(strokes(620, 260, 760, 1.7, 5) * 1.0)
tooth, grain, cloud, mid = band(60, 260, 0.4, 1), band(200, 620, 0.0, 2), band(1, 9, 1.0, 4), band(8, 50, 0.7, 6)
H = 0.85 * tooth + 0.35 * grain + 1.5 * mid + 1.5 * fine + 2.2 * long
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / 2; s = 1 / (3.2 * np.hypot(gx, gy).std() + np.hypot(gx, gy).mean())
tone = 0.42 * cloud + 0.30 * mid + 0.16 * tooth + 0.9 * (fine - fine.mean()) + 1.3 * (long - long.mean()); tone = tone / (3.0 * tone.std())
out = np.stack([0.5 + 0.5 * gx * s, 0.5 - 0.5 * gy * s, 0.5 + 0.5 * tone], -1)
Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "paper.jpg"), quality=62, subsampling=2)
lit = np.clip(0.55 - 0.5 * (gx * s * -0.7 + gy * s * -0.6) + 0.08 * tone, 0, 1); Image.fromarray((lit * 255).astype(np.uint8)).save(os.path.join(os.environ.get("TEMP", "."), "paper_lit.png"))
