import { hobby } from "./hobby.mjs";
import { fair, relax, resample, preview, length, minGap, V } from "./lib.mjs";
const S = "C:/Users/Jaeyoung/AppData/Local/Temp/claude/s/815808600664/scratchpad/cordf2/";
// Give a flat curve alternating crossings: over, under, over ...
export function alternate(P, first = 1, amp = 1.6) {
  const X = [], n = P.length;
  for (let i = 0; i < n - 1; i++) for (let j = i + 3; j < n - 1; j++) { const a = P[i], b = P[i + 1], c = P[j], d = P[j + 1], x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = d[0] - c[0], y2 = d[1] - c[1], D = x1 * y2 - y1 * x2; if (Math.abs(D) < 1e-9) continue; const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / D, u = ((c[0] - a[0]) * y1 - (c[1] - a[1]) * x1) / D; if (t >= 0 && t < 1 && u >= 0 && u < 1) X.push([i + t, j + u]); }
  const ev = X.flatMap(([a, b], k) => [[a, k], [b, k]]).sort((p, q) => p[0] - q[0]); const h = ev.map(([s], i) => [s, (i % 2 === 0 ? 1 : -1) * first]);
  const bad = X.filter((_, k) => { const o = ev.map((e, i) => (e[1] === k ? h[i][1] : 0)).filter(Boolean); return o[0] === o[1]; }).length; if (bad) console.log("not alternating at", bad);
  return P.map((p, i) => { let k = 0; while (k < h.length && h[k][0] < i) k++; const a = h[k - 1], b = h[k]; let z = 0; if (!a) z = b ? b[1] * Math.exp(-(((b[0] - i) / 6) ** 2)) : 0; else if (!b) z = a[1] * Math.exp(-(((i - a[0]) / 6) ** 2)); else { const t = (i - a[0]) / (b[0] - a[0]); z = a[1] + (b[1] - a[1]) * (t * t * (3 - 2 * t)); } return [p[0], p[1], 2.4 + amp * z]; });
}
const T = Math.PI * 2, line = (x, y0, y1, n = 4) => Array.from({ length: n }, (_, i) => [x, y0 + ((y1 - y0) * i) / (n - 1), 1]);
// Pull both ends apart along y by `by` in total while everything stays tied.
function tie(P, by, o = {}) {
  P = resample(P, 0.55); const y0 = P[0][1], y1 = P.at(-1)[1], x0 = P[0][0], x1 = P.at(-1)[0], n = P.length;
  const Q = relax(P, { iters: 5000, gravity: 0.006, bend: 0.32, minBend: 2.5, damp: 0.86, ...o, pull: (p, t) => { const k = Math.min(1, t * 1.35), e = k * k * (3 - 2 * k); p[0][1] = y0 + (by / 2) * e; p[n - 1][1] = y1 - (by / 2) * e; p[0][0] = x0 * (1 - e); p[n - 1][0] = x1 * (1 - e); p[0][2] = p[n - 1][2] = 1; o.also?.(p, t); } });
  return Q;
}
const ease = (P) => relax(resample(alternate(resample(P.map((p) => [p[0], p[1], 1]), 0.6), 1, 1.0), 0.55), { iters: 2200, anchor: 0.03, gravity: 0.004, bend: 0.55, minBend: 3.6 });
const trim = (P, y = 34) => { let a = P.findIndex((p) => p[1] < y), b = P.length - 1; while (P[b][1] < -y) b--; return P.slice(Math.max(0, a), b + 1); };
// The knot that keeps the cord from slipping out of the can: an overhand pulled tight.
export const stopper = (by = 43) => { const C = [[0, 60], [0, 36], [0.5, 18], [-3, 8], [-8, 0], [-6, -9], [2, -10], [8, -3], [7, 6], [0, 9.5], [-6, 5.5], [-3, -2], [0.5, -9], [0.5, -18], [0, -36], [0, -60]]; return tie(alternate(fair(C, { n: 420, lambda: 0.6 })), by); };
export const knots = {
  // Drawn open, like a pretzel: the lower half is the upper half turned over, so all bends are wide and the line hangs true.
  overhand(k = 1) {
    const H = [[0, 44, -90], [0, 15, -90], [-0.6, 7.4, -100], [-3.6, 0, -128], [-7.2, -7, -84], [-2.6, -12.2, 2], [5.6, -10.2, 34], [11, 0, 90]].map(([x, y, a], i) => [x * k, i ? y * k : y, a]);
    return ease(hobby([...H, ...H.slice(0, -1).reverse().map(([x, y, a]) => [x, -y, 180 - a])]));
  },
  eight(k = 1) {
    const H = [[0, 0, 24], [6.4, 5, 66], [7.0, 11.4, 98], [0.4, 17.4, 180], [-6.6, 11.4, -92], [-4.6, 3.4, -72], [-1.0, -7, -74], [0, -16, -90], [0, -44, -90]].map(([x, y, a], i) => [x * k, i < 8 ? y * k : y, a]);
    return ease(hobby([...H.slice(1).reverse().map(([x, y, a]) => [-x, -y, a]), ...H]));
  },
  bowline(by = 12, k = 1.22) {
    const C = [[0, 60, 1], [0, 35, 1], [0, 18, 3.5], [-0.8, 10, 3], [-1.6, 6, 1.6], [-4, 1, 2.6], [-1, -4, 4.2], [3.4, -3, 4], [4.4, 1.4, 2.4], [2, 5.4, 2.2], [-1.6, 6.6, 4], [-7, 3, 3], [-9.6, -6, 1], [-8, -14, 1], [0, -18, 1], [8, -14, 1], [7.6, -8.4, 1], [4, -5, 1.6], [1.4, 0, 3.4], [2.6, 6, 5], [3.2, 11, 3], [0, 15, 1], [-3.4, 12.5, 3.4], [-3.4, 7, 6.2], [-2.2, 2, 5.4], [-0.6, -4, 1.4], [-0.4, -10, 1], [0, -14, 2.4], [0, -18.2, 3.4], [0, -26, 1.4], [0, -48, 1], [0, -62, 1]];
    return tie(fair(C.map(([x, y, z]) => [x * k, y > 20 ? y : y * k, z]), { n: 520, lambda: 0.2 }), by, { iters: 6000, bend: 0.2, minBend: 2 });
  },
  // a flat mat the line runs straight through: the same turned half round, so it hangs true
  mat() {
    const H = [[0, 40, -90], [0, 21, -90]]; for (let t = -0.93; t < -0.01; t += 0.049) { const e = Math.min(1, (t + 1) / 0.16); H.push([(14.4 * Math.sin(2 * Math.PI * t) + 0.8 * Math.sin(4 * Math.PI * t)) * (0.6 + 0.4 * e), 12.6 * Math.sin(3 * Math.PI * t) - 3.4 * t]); }
    const K = [...H, [0, 0], ...H.slice().reverse().map(([x, y, a]) => [-x, -y, a])];
    return relax(resample(alternate(resample(hobby(K).map((p) => [p[0], p[1], 1]), 0.6), 1, 1.25), 0.55), { iters: 1500, anchor: 0.07, gravity: 0.012, bend: 0.3, minBend: 2 });
  },
  // Five wraps of one size and pitch round a core of two passes: the line comes down through the middle, turns up behind, winds
  // its way to the top, turns in over the edge behind and leaves through the middle again.
  barrel() {
    const n = 5, pitch = 2.03, g = 1.0, R = 2.05, zc = 3.9, P = [], per = 2 * Math.PI * R + 4 * g, half = (n * pitch) / 2, at = (x, y, z) => P.push([x, y, z]);
    // one turn round the core, as a flat oval; t = 0 is the middle of the back, going to the left behind and coming to the front from the left
    const oval = (t) => { let d = (((t % 1) + 1) % 1) * per; const a = Math.PI * R; if (d < g) return [-d, -R]; d -= g; if (d < a) { const q = -Math.PI / 2 - d / R; return [-g + R * Math.cos(q), R * Math.sin(q)]; } d -= a; if (d < 2 * g) return [-g + d, R]; d -= 2 * g; if (d < a) { const q = Math.PI / 2 - d / R; return [g + R * Math.cos(q), R * Math.sin(q)]; } d -= a; return [g - d, -R]; };
    for (const y of [66, 52, 38, 26]) at(0, y, 1); at(-0.5, 16, 2.2); for (let y = half + 1; y > -half - 0.5; y -= 1) at(-g, y, zc);
    const y0 = -half + 0.2, m = 40; at(-g + 0.1, y0 - 2.1, zc - 0.5); at(0.5, y0 - 3.1, zc - 1.9); at(1.5, y0 - 2.0, zc - 2.5);
    for (let i = Math.round(m * 0.02); i <= n * m - m * 0.04; i++) { const t = i / m, [x, z] = oval(t); at(x, y0 + t * pitch, zc + z); }
    const y1 = y0 + n * pitch; at(-0.2, y1 + 0.5, zc - 2.2); at(0.75, y1 + 1.0, zc - 1.3); at(g, y1 - 0.4, zc - 0.1); for (let y = half - 2; y > -half - 1; y -= 1) at(g, y, zc);
    at(0.5, -16, 2.2); for (const y of [26, 38, 52, 66]) at(0, -y, 1);
    return relax(resample(fair(P, { n: 1100, lambda: 0.006 }), 0.5), { iters: 1400, gravity: 0, bend: 0.12, minBend: 1.6, anchor: 0.012, anchorZ: 0.012, damp: 0.5 });
  },
  fist() {
    const a = 6.5, b = 4.35, zc = 7.6, P = [], n = 34, W = 2.08, sup = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.8);
    // turn the corner of the cube towards the viewer, then spin
    const ez = [0.5774, 0.5774, 0.5774], ex = [0.7071, -0.7071, 0], ey = [-0.4082, -0.4082, 0.8165], sp = 2.62, cs = Math.cos(sp), sn = Math.sin(sp);
    const rot = (v) => { const d = (u) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], x = d(ex), y = d(ey), z = d(ez); return [x * cs - y * sn, x * sn + y * cs, z]; };
    // three bands of three turns; each band runs outside the next and inside the one before; the step to the next turn is hidden under the crossing band
    const band = (f) => { const p0 = Math.PI / 2 + 0.35, p1 = Math.PI / 2 + T * 3 - 0.35, m = Math.round(((p1 - p0) / T) * n); for (let i = 0; i <= m; i++) { const ph = p0 + ((p1 - p0) * i) / m, q = (ph - Math.PI / 2) / T, k = Math.floor(q + 0.5), u = (q - k) / 0.11, st = u <= -1 ? 0 : u >= 1 ? 1 : 0.5 + 0.75 * u - 0.25 * u ** 3, turn = Math.min(2, Math.max(0, k - 1 + st)); P.push(rot(f(sup(Math.cos(ph)), sup(Math.sin(ph)), (turn - 1) * W))); } };
    band((c, s, o) => [a * c, b * s, o]); band((c, s, o) => [o, a * c, b * s]); band((c, s, o) => [b * s, o, a * c]);
    const mid = P.map(([x, y, z]) => [x, y, z + zc]);
    const all = [[0, 66, 1], [0, 46, 1], [0, 37, 1.1], [0.9, 29, 2.3], [mid[0][0] * 0.62, 20, 4.4], [mid[0][0] * 1.02, 11.5, 6.3], ...mid, [mid.at(-1)[0] * 1.3, Math.min(-14, mid.at(-1)[1] - 6), 4], [0, -26, 1.4], [0, -44, 1], [0, -66, 1]];
    console.log(mid[0], mid.at(-1));
    return relax(resample(fair(all, { n: 1700, lambda: 0.004 }), 0.5), { iters: 2500, gravity: 0.0, bend: 0.1, minBend: 1.4, damp: 0.6, anchor: 0.004, anchorZ: 0.004 });
  },
};
if (process.argv[1].endsWith("knots.mjs")) {
  const pick = process.argv[2]?.split(",") ?? Object.keys(knots), out = pick.map((k) => { console.time(k); const P = knots[k](); console.timeEnd(k); console.log(k, P.length, length(P).toFixed(1), "gap", minGap(P).toFixed(2), P[0].map((v) => +v.toFixed(1)), P.at(-1).map((v) => +v.toFixed(1))); return trim(P, 32); });
  preview(out, S + "knots.jpg", { cols: Math.min(3, out.length), tilt: 25, W: 1700, H: out.length > 3 ? 1700 : 950, box: [-24, -30, 24, 34] });
}
