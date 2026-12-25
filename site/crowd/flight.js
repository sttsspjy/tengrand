// The way from the chart down to the ground, along the front of it, and out between the blocks. f runs from 0 to 1.
import { FOV } from "./formations.js";
import { clamp, smooth } from "../util.js";
const R = Math.PI / 180;

// smooth curve through [t, ...values]; it starts at rest and leaves the last point at full speed
function curve(K) {
  const n = K.length, w = K[0].length, M = K.map((k, i) => k.map((v, c) => (!c || !i ? 0 : i === n - 1 ? (v - K[i - 1][c]) / (k[0] - K[i - 1][0]) : (K[i + 1][c] - K[i - 1][c]) / (K[i + 1][0] - K[i - 1][0]))));
  // no overshoot between two points
  for (let i = 1; i < n - 1; i++) for (let c = 1; c < w; c++) { const a = (K[i][c] - K[i - 1][c]) / (K[i][0] - K[i - 1][0]), b = (K[i + 1][c] - K[i][c]) / (K[i + 1][0] - K[i][0]); M[i][c] = a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(M[i][c]), 3 * Math.abs(a), 3 * Math.abs(b)); }
  return (t) => { let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], x = clamp((t - K[i][0]) / h), x2 = x * x, x3 = x2 * x; return K[i].map((v, c) => (2 * x3 - 3 * x2 + 1) * v + (x3 - 2 * x2 + x) * h * M[i][c] + (3 * x2 - 2 * x3) * K[i + 1][c] + (x3 - x2) * h * M[i + 1][c]); };
}

export function flight(key, aspect, V0) {
  const B = key.bars, th = B.th, dx = -Math.sin(th), dz = -Math.cos(th), ax = Math.cos(th), az = -Math.sin(th), gap = B.nx % 2 ? B.p / 2 : 0; // d: the way it goes, a: along the front, gap: the lane between two columns
  const cx = B.cx + ax * gap, cz = B.cz + az * gap, wide = B.nx * B.p + 6, half = (B.nz - 1) * B.p / 2 + B.w / 2, tall = aspect < 0.85;
  const graph = Math.max(25, (wide * (tall ? 0.8 : 1)) / aspect), lens = tall ? 40 : 30, near = tall ? 62 : 46;
  // time, target (along d, sideways, up), size of the picture at the target, lean from straight down, turn, lens
  const at = (x, z) => [(x - cx) * dx + (z - cz) * dz, (x - cx) * ax + (z - cz) * az], [s0, q0] = at(key.cam.x, key.cam.z), go = Math.atan2(dx, -dz) / R, size = (dist, fov) => Math.log(2 * dist * Math.tan((fov * R) / 2));
  const path = curve([
    [0, s0, q0, 0, Math.log(V0), key.cam.tilt / R, 0, FOV],
    [0.42, 0, -gap, tall ? 6 : 5.2, Math.log(graph), 83, go, lens],
    [0.66, 8, 0, 3.2, size(half + 14, near), 92.4, go, near],
    [1, 44, 0, 5.4, size(30, near), 97, go, near],
  ]);
  return { cx, cz, dx, dz, ax, az, half, gap, at: (f) => {
    const [, s, q, y, lv, tilt, turn, fov] = path(f), d = Math.exp(lv) / 2 / Math.tan((fov * R) / 2), T = tilt * R, A = turn * R, hx = Math.sin(A), hz = -Math.cos(A), tx = cx + dx * s + ax * q, tz = cz + dz * s + az * q;
    return { fov, d, tx, y, tz, x: tx - hx * d * Math.sin(T), h: Math.max(1.5, y + d * Math.cos(T)), z: tz - hz * d * Math.sin(T), air: smooth(f / 0.3) };
  } };
}
