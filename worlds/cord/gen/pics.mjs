import { hobby } from "./hobby.mjs";
import { even, settle } from "./name.mjs";
import { preview, length } from "./lib.mjs";
const S = "C:/Users/Jaeyoung/AppData/Local/Temp/claude/s/815808600664/scratchpad/cordf2/";
// Polyline with rounded corners. [x, y, radius?]
export function round(pts, r0 = 3.2) {
  const out = [[pts[0][0], pts[0][1], 0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], ax = a[0] - b[0], ay = a[1] - b[1], cx = c[0] - b[0], cy = c[1] - b[1], la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy), cos = (ax * cx + ay * cy) / la / lc, half = Math.acos(Math.max(-1, Math.min(1, cos))) / 2;
    const d = Math.min((b[2] || r0) / Math.tan(half), la * 0.48, lc * 0.48), p = [b[0] + (ax / la) * d, b[1] + (ay / la) * d], q = [b[0] + (cx / lc) * d, b[1] + (cy / lc) * d];
    for (let k = 0; k <= 14; k++) { const t = k / 14, u = 1 - t, w = Math.sin(half), W = u * u + 2 * u * t * w + t * t; out.push([(p[0] * u * u + 2 * u * t * w * b[0] + q[0] * t * t) / W, (p[1] * u * u + 2 * u * t * w * b[1] + q[1] * t * t) / W, 0]); }
  }
  out.push([pts.at(-1)[0], pts.at(-1)[1], 0]); return out;
}
const HW = 75; // every picture enters and leaves at y = 0, x = -+75
// arcs do not turn on their radius at once: a short average rounds the change from straight to bent
const soft = (P, r = 3, it = 2) => { for (let k = 0; k < it; k++) P = P.map((p, i) => { let x = 0, y = 0, n = 0; const w = Math.min(r, i, P.length - 1 - i); for (let j = i - w; j <= i + w; j++) { x += P[j][0]; y += P[j][1]; n++; } return [x / n, y / n, p[2]]; }); return P; };
const lay = (P) => settle(soft(even(P.map((p) => [p[0], p[1], 0]), 0.55)));
const SCRIBBLE = (dx, dy) => [[-39.5, 23, 12], [-33, 32, 90], [-38.5, 38, 180], [-42.5, 29, -90], [-34, 17.5, 0], [-24.5, 30, 90], [-30.5, 39.5, 180], [-36, 28, -92], [-26, 16.2, 0], [-15.5, 28, 90], [-20.5, 36, 180], [-25.5, 27, -90], [-17, 19.4, 2]].map(([x, y, a]) => [x + dx, y + dy, a]);
const bars = (h, w, g, x) => { const p = [[-HW, 0]]; for (const k of h) { p.push([x, 0, 2.5], [x, k, 2.5], [x + w, k, 2.5], [x + w, 0, 2.5]); x += w + g; } p.push([HW, 0]); return settle(soft(even(round(p).map((q) => [q[0], q[1], 0]), 0.55), 2, 1)); };
export const pics = {
  // Stand and cradle are the cord doubled, side by side and touching; the doubled stem runs on through the cradle as a short neck
  // and opens into the capsule. A low step at each side makes the foot.
  mic() {
    const g = 0.98, r = 9.4, Ri = r + 4.8, Ro = Ri + 2 * g, base = 3.6, stem = 10.5, cy = base + stem + Ro, top = cy + 23.5, arm = cy + 6.5, f = 2.1, q = 2.6;
    const turn = (cx, cy, r, a0, a1, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a), 0]; });
    // fillet between a circle of radius R about (0, cy) and the vertical line x = -g, outside the circle or inside it
    const fil = (R, out) => { const d = R + (out ? f : -f), x = -g - f, y = cy - Math.sqrt(d * d - x * x); return [x, y, (Math.atan2(y - cy, x) * 180) / Math.PI + 360]; };
    const [ox, oy, oa] = fil(Ro, true), [ix, iy, ia] = fil(Ri, false), foot = cy - r;
    // the capsule: the line comes up the neck, turns right along the base, goes all the way round and crosses its own beginning on the way down
    const kx = -g + q, kd = r - q, ky = cy - Math.sqrt(kd * kd - kx * kx), ka = (Math.atan2(ky - cy, kx) * 180) / Math.PI + 360;
    const L = [[-HW, 0, 0], ...round([[-23, 0], [-17.4, 0, 2.2], [-14.6, base, 2.2], [-g, base, 2.1], [-g, oy]], 2.2).slice(1),
      ...turn(ox, oy, f, 0, oa - 180), ...turn(0, cy, Ro, oa, 180, 60), [-Ro, arm, 0], ...turn(-(Ro + Ri) / 2, arm, g, 180, 0, 20), [-Ri, arm, 0], ...turn(0, cy, Ri, 180, ia, 60), ...turn(ix, iy, f, ia - 360, 0)];
    const K = [...turn(0, cy, r, 288, 360, 30), [r, top - r, 0], ...turn(0, top - r, r, 0, 90, 40)], half = [...L, [-g, foot - 3.4, 0], [-g + 0.35, foot - 1.9, 0], [0.9, foot - 0.35, 0], ...K];
    return settle(soft(even(half.concat(half.slice(0, -1).reverse().map(([x, y]) => [-x, y, 0])), 0.55), 2, 2));
  },
  house() {
    return lay(round([[-HW, 0], [-20, 0, 2.6], [-20, 20.5, 2.8], [0, 39, 2.6], [20, 20.5, 2.8], [20, 0, 2.6], [-13.6, 0, 4.6], [-13.6, 15.2, 3.4], [-7.8, 15.2, 3.2], [-1.6, 5.6, 2.4], [62, 69, 12], [HW, 76, 6], [HW + 1, 76]]));
  },
  // tangled speech inside a bubble, one end led out of it into three straight rows
  bubble() {
    const x = -27, y = 27, a = 24, b = 16.5, e = (t, k = 0) => { const c = Math.cos(t * Math.PI / 180), s = Math.sin(t * Math.PI / 180); return [x + a * Math.sign(c) * Math.abs(c) ** 0.86, y + b * Math.sign(s) * Math.abs(s) ** 0.86]; };
    const B = [[-HW - 1, 76, 0], [-HW + 1, 75.4, -12], [-63, 44, -62], [-47, 27, -14], ...SCRIBBLE(0, 0), [...e(4), 84], [...e(38), 142], [...e(90), 180], [...e(142), 218], [...e(180), -90], [...e(209), -58], [-45.6, 8, -100], [-48.4, 1.2, -118], [-46.8, 0.1, 14], [-36.6, 9.4, 28], [...e(-68), 2], [...e(-28), 50], [...e(-3), 80], [2.5, 35.2, 18]];
    return lay([...hobby(B), ...round([[2.6, 35.25], [12, 35.4, 3], [42, 35.4, 4.1], [42, 27, 4.1], [13, 27, 4.1], [13, 18.6, 4.1], [50, 18.6, 10], [HW - 9, 18.6, 9], [HW - 5, 0, 5], [HW, 0]]).slice(1)]);
  },
  // the phone's version: bubble above, rows below it
  bubble2() {
    const x = 0, y = 44, a = 23, b = 17, e = (t) => { const c = Math.cos(t * Math.PI / 180), s = Math.sin(t * Math.PI / 180); return [x + a * Math.sign(c) * Math.abs(c) ** 0.86, y + b * Math.sign(s) * Math.abs(s) ** 0.86]; };
    const q = 27, B = [[-HW - 1, 76, 0], [-HW + 1, 75.4, -6], [-44, 54, -24], [-20, 42.5, -4], ...SCRIBBLE(q, 17), [...e(4), 84], [...e(38), 142], [...e(90), 180], [...e(142), 218], [...e(180), -90], [...e(209), -58], [-18.6, 25, -100], [-21.4, 18.2, -118], [-19.8, 17.1, 14], [-9.6, 26.2, 28], [...e(-68), 2], [...e(-30), 48], [...e(-6), 76], [28, 49.4, 0], [32.5, 42, -92], [28, 11.2, -170]];
    return lay([...hobby(B), ...round([[28, 11.2], [27, 11, 3], [-22, 9.4, 5.6], [-22, -1.8, 5.6], [22, -1.8, 5.6], [22, -13, 5.6], [-22, -13, 5.6], [-22, -24.2, 5.6], [50, -24.2, 6], [HW - 9, -24.2, 6], [HW - 5, 0, 5], [HW, 0]]).slice(2)]);
  },
  // five bars of one width, their feet on one line; index.js stands them up off the table one after another
  bars() { return bars([8.5, 16, 12.5, 26, 40], 10, 5.2, -40); },
  bars2() { return bars([13, 27, 22, 45, 66], 8, 4.9, -30.5); },
};
if (process.argv[1].endsWith("pics.mjs")) {
  const out = Object.entries(pics).map(([k, f]) => { const P = f(); console.log(k, P.length, length(P).toFixed(0), P[0].map((v) => v.toFixed(1)), P.at(-1).map((v) => v.toFixed(1)), Math.max(...P.map((p) => p[2])).toFixed(1)); return P; });
  preview(out, S + "pics.jpg", { cols: 2, tilt: 12, W: 1800, H: 1560, box: [-64, -30, 64, 64], ...(process.argv[2] ? { box: process.argv[2].split(',').map(Number) } : {}) });
}
