// Draws the silhouette of a tree crown that leans over from the left of a house: the trailing edge of the shadow.
//   node transitions/sun-shadow/bake/bake.mjs  ->  tree.webp (1024 x 1024 grey, white = shade)
import fs from "node:fs"; import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const N = 2048, out = fileURLToPath(new URL("../tree.webp", import.meta.url)), A = new Uint8Array(N * N);
let st = 21; const R = () => { st = (st + 0x6d2b79f5) | 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const disc = (x, y, r) => { const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(N - 1, Math.ceil(x + r)); for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(N - 1, y + r); j++) for (let i = i0; i <= i1; i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) A[j * N + i] = 255; };
// A leaf: two arcs meeting in a point, seen at any tilt, so some are broad and some are slivers.
const leaf = (x, y, a, len, wide) => { const c = Math.cos(a), s = Math.sin(a), r = len + 2; for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(N - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(N - 1, x + r); i++) { const u = ((i - x) * c + (j - y) * s) / len, v = (-(i - x) * s + (j - y) * c) / len; if (u > 0 && u < 1 && Math.abs(v) < wide * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.9)) A[j * N + i] = 255; } };
let leaves = 0;
function branch(x, y, a, len, w, depth) {
  let bend = (R() - 0.5) * 0.004; const n = Math.ceil(len / 3); const kids = depth > 0 ? 2 + (R() < 0.55 ? 1 : 0) : 0, at = Array.from({ length: kids }, (_, i) => 0.42 + (0.58 * (i + R() * 0.7)) / kids);
  for (let s = 0; s < n; s++) { const k = s / n; disc(x, y, Math.max(1.2, w * (1 - 0.45 * k))); x += Math.cos(a) * 3; y += Math.sin(a) * 3; a += bend * 3; bend += (R() - 0.5) * 0.0022; bend *= 0.98; a += (-Math.PI / 2 - a) * 0.0016;
    while (at.length && k >= at[0]) { at.shift(); branch(x, y, a + (R() < 0.5 ? -1 : 1) * (0.28 + R() * 0.62), len * (0.60 + R() * 0.24), w * 0.58, depth - 1); }
    if (depth <= 1 && R() < (depth === 0 ? 0.085 : 0.03)) { leaf(x, y, a + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.8), 34 + R() * 34, 0.12 + R() * 0.24); leaves++; } }
  if (depth === 0) for (let k = 0; k < 3; k++) { leaf(x, y, a + (R() - 0.5) * 2.1, 30 + R() * 34, 0.12 + R() * 0.24); leaves++; }
}
// The trunk stands low on the right; limbs reach out to the left and up.
for (const [x, y, a, l, w, d] of [[0.80, 1.02, -2.05, 560, 26, 5], [0.86, 0.95, -1.62, 600, 24, 5], [0.90, 1.0, -2.55, 520, 20, 5], [1.0, 0.72, -2.72, 520, 16, 5], [1.02, 0.45, -2.60, 480, 15, 5], [1.0, 0.25, -2.85, 460, 14, 5], [1.02, 0.10, -3.05, 420, 12, 5], [0.98, 0.85, -3.0, 460, 14, 4], [0.72, 0.60, -2.95, 560, 13, 5], [0.70, 0.30, -3.05, 520, 11, 5], [0.62, 0.84, -2.70, 460, 11, 4], [0.95, 0.55, -3.2, 700, 15, 5]]) branch(x * N, y * N, a, l, w, d);
const raw = out + ".raw"; fs.writeFileSync(raw, A); execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", `${N}x${N}`, "-i", raw, "-vf", "scale=1024:1024:flags=area", "-pix_fmt", "yuv420p", "-c:v", "libwebp", "-quality", "80", "-compression_level", "6", out]); fs.rmSync(raw);
let s = 0; for (const v of A) s += v ? 1 : 0; console.log(leaves, "leaves", (s / N / N).toFixed(2), "covered", fs.statSync(out).size, "bytes"); if (process.argv[2]) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", out, process.argv[2]]);
