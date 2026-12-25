// The way from the chart down to the ground, along the front of it and out between the blocks (f from 0 to 1), then up in a banked turn over
// the tallest block and down into its long shadow (f from 1 to END).
import { FOV } from "./formations.js";
import { clamp, lerp, smooth } from "../util.js";
const R = Math.PI / 180;
export const END = 2;

// smooth curve through [t, ...values]; it starts at rest, or with the speeds of `from`, and leaves the last point at full speed
function curve(K, from) {
  const n = K.length, w = K[0].length, M = K.map((k, i) => k.map((v, c) => (!c ? 0 : !i ? from?.[c - 1] ?? 0 : i === n - 1 ? (v - K[i - 1][c]) / (k[0] - K[i - 1][0]) : (K[i + 1][c] - K[i - 1][c]) / (K[i + 1][0] - K[i - 1][0]))));
  // no overshoot between two points
  for (let i = 1; i < n - 1; i++) for (let c = 1; c < w; c++) { const a = (K[i][c] - K[i - 1][c]) / (K[i][0] - K[i - 1][0]), b = (K[i + 1][c] - K[i][c]) / (K[i + 1][0] - K[i][0]); M[i][c] = a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(M[i][c]), 3 * Math.abs(a), 3 * Math.abs(b)); }
  return (t) => { let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], x = clamp((t - K[i][0]) / h), x2 = x * x, x3 = x2 * x; return K[i].map((v, c) => (2 * x3 - 3 * x2 + 1) * v + (x3 - 2 * x2 + x) * h * M[i][c] + (3 * x2 - 2 * x3) * K[i + 1][c] + (x3 - x2) * h * M[i + 1][c]); };
}

// sun: direction to the sun at that hour
export function flight(key, aspect, V0, sun) {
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
  const low = (f) => {
    const [, s, q, y, lv, tilt, turn, fov] = path(f), d = Math.exp(lv) / 2 / Math.tan((fov * R) / 2), T = tilt * R, A = turn * R, hx = Math.sin(A), hz = -Math.cos(A), x = cx + dx * s + ax * q - hx * d * Math.sin(T), z = cz + dz * s + az * q - hz * d * Math.sin(T), [cs, cq] = at(x, z);
    return [cs, cq, Math.max(1.5, y + d * Math.cos(T)), tilt, turn, 0, fov, d];
  };
  // the tower, and the way its shadow lies: e along it, up to the feet of whoever stands on top
  const hi = B.h[key.top] * 1.45, flat = Math.hypot(sun.x, sun.z), ex = -sun.x / flat, ez = -sun.z / flat, tx = B.x[key.top], tz = B.z[key.top], long = (hi * flat) / sun.y, [ts, tq] = at(tx, tz), es = ex * dx + ez * dz, eq = ex * ax + ez * az, on = (k) => [ts + es * k, tq + eq * k];
  let down = Math.atan2(ex, -ez) / R; while (down > go) down -= 360; // it turns left
  const h = 1e-3, a = low(1), b = low(1 - h), out = curve([
    [1, ...a.slice(0, 7)],
    [1.1, half + 9, -1, 4.6, 91, go - 38, 20, near],
    [1.25, half + 10, -2, 14, 78, lerp(go, down, 0.8), 32, near],
    [1.44, ...on(-13), 23, 62, down, 16, near],
    [1.65, ...on(-1), 25, 44, down - 4, 6, near],
    [1.84, ...on(long * 0.32), 16.5, 22, down - 14, 2, near],
    [END, ...on(long * 0.6), 6.5, 7, down - 36, 0, near],
  ], a.slice(0, 7).map((v, i) => (v - b[i]) / h));
  // x, y, z, and the angles: lean from straight down, turn, roll; dist: from where on the air is hazy
  return { cx, cz, dx, dz, ax, az, half, gap, shade: { x: tx, z: tz, ex, ez, long }, land: [0.18, 0.3, 0.45, 0.6].map((k) => [tx + ex * long * k, tz + ez * long * k]), at: (f) => {
    const [s, q, y, tilt, turn, roll, fov, d] = f <= 1 ? low(f) : [...out(f).slice(1), a[7]];
    return { fov, d, x: cx + dx * s + ax * q, h: y, z: cz + dz * s + az * q, tilt: tilt * R, turn: turn * R, roll: roll * R, air: smooth(f / 0.3) };
  } };
}
