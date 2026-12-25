import { hobby } from "./hobby.mjs";
import { relax, resample, preview, minGap, length, V } from "./lib.mjs";
// The name, drawn as a pen would draw it: points in units of x height, with the direction of the pen where it matters.
// a, o and g are coils: the joining stroke runs into the top of the bowl, goes round once clockwise, passes over its own
// beginning and leaves from the top. So a bowl needs no turning back, and the cord always lies on the ground or on itself.
const COIL = (w, h = 1) => { const c = w / 2, t = [c * 0.30, h * 0.845, 52]; return [t, [c, h, 0], [w, h * 0.5, -90], [c * 0.98, 0, 180], [0, h * 0.47, 90], t, [c, h, 0]]; };
// A pointed top: up at an angle, one short turn, straight down again.
const TIP = (x, a, h = 1) => [[x, h * 0.86, a], [x + 0.115, h * 1.0, 0], [x + 0.21, h * 0.85, -86]];
export const L = {
  J: { w: 1.0, p: [[-0.86, 1.5, 66], [-0.34, 1.98, 16], [0.12, 2.06, -4], [0.5, 1.6, -91], [0.46, 0.6, -92], [0.36, -0.5, -98], [-0.04, -1.08, 180], [-0.44, -0.74, 84], [0.36, -0.12, 34]] },
  a: { w: 1.42, p: [...COIL(0.84), [0.70, 0.985, -8], [0.915, 0.68, -90], [0.925, 0.36, -90], [1.17, 0.0, 0]] },
  e: { w: 0.96, p: [[0.52, 0.56, 56], [0.4, 1.0, 180], [0.0, 0.48, -90], [0.44, 0.0, 0], [0.86, 0.4, 62]] },
  y: { w: 1.38, p: [...TIP(0.02, 58), [0.24, 0.46, -90], [0.55, 0.0, 0], [0.88, 0.45, 66], ...TIP(0.96, 70), [1.12, 0.45, -91], [1.02, -0.5, -98], [0.62, -1.08, 180], [0.22, -0.74, 84], [1.02, -0.12, 34]] },
  o: { w: 1.2, p: [...COIL(0.86), [0.98, 0.86, 0]] },
  u: { w: 1.60, p: [...TIP(0.08, 36, 0.985), [0.30, 0.42, -90], [0.68, 0.0, 0], [1.04, 0.42, 64], ...TIP(1.14, 68), [1.30, 0.42, -90], [1.56, 0.0, 0]] },
  n: { w: 1.4, p: [[0.36, 0.42, 52], ...TIP(0.66, 50), [0.81, 0.45, -90], [0.80, 0.13, -90], [0.90, 0.02, 0], [0.99, 0.13, 90], [1.00, 0.45, 86], [1.44, 1.0, 0], [1.83, 0.5, -90], [2.10, 0.0, 0]] },
  g: { w: 1.1, p: [...COIL(0.84), [0.70, 0.985, -8], [0.915, 0.68, -90], [0.90, 0.2, -92], [0.82, -0.5, -98], [0.42, -1.08, 180], [0.02, -0.74, 84], [0.92, -0.1, 27], [2.4, 0.06, 4], [3.6, 0.0, 0]] },
};
export const KERN = { Ja: 0.06, ae: 0.03, ey: 0.03, yo: 0.09, ou: 0.06, un: -0.1, ng: 1.0 };
export function word(str, { xh = 11, slant = 0.2, kern = KERN, raw = false } = {}) {
  let x = 0; const K = [];
  [...str].forEach((c, i) => { for (const p of L[c].p) K.push([x + p[0], p[1], p[2] ?? null, p[3]]); x += L[c].w + (kern[str.slice(i, i + 2)] ?? 0); });
  if (raw) return K;
  return hobby(K).map((p) => [(p[0] + p[1] * slant) * xh, p[1] * xh, p[2] ? 1 : 0]);
}
// The same as lib resample, keeping the "under" mark.
export function even(P, step) { const Q = [[...P[0]]]; let left = step; for (let i = 1; i < P.length; i++) { let [x, y] = P[i - 1]; let d = Math.hypot(P[i][0] - x, P[i][1] - y); while (d >= left && d > 1e-9) { const t = left / d; x += (P[i][0] - x) * t; y += (P[i][1] - y) * t; Q.push([x, y, P[i][2]]); d -= left; left = step; } left -= d; } return Q; }
// Heights: a later pass rests on every earlier one, with long easy ramps.
export function settle(P) {
  const n = P.length, h = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), skip = Math.ceil(3.2 / h), pairs = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < j - skip; i++) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (d < 1.95) pairs.push([i, j, Math.sqrt(3.85 - d * d)]); }
  let v = new Float64Array(n).fill(1); for (const [a, b, q] of pairs) v[b] = Math.max(v[b], v[a] + q);
  for (let k = 0; k < 1400; k++) { const q = v.slice(); for (let i = 2; i < n - 2; i++) q[i] = Math.max(1, v[i] + 0.4 * ((v[i - 1] + v[i + 1]) / 2 - v[i]) - 0.06 * (v[i - 2] - 4 * v[i - 1] + 6 * v[i] - 4 * v[i + 1] + v[i + 2]) - 0.004); v = q; for (const [a, b, g] of pairs) { const e = g - (v[b] - v[a]); if (e > 0) { v[b] += e * 0.7; v[a] = Math.max(1, v[a] - e * 0.3); } } }
  return P.map((p, i) => [p[0], p[1], v[i]]);
}
if (process.argv[1].endsWith("name.mjs")) {
  const S = "C:/Users/Jaeyoung/AppData/Local/Temp/claude/s/815808600664/scratchpad/cordf2/";
  const P = settle(even(word("Jaeyoung"), 0.55)); const cut = P.filter((p) => p[0] < 138);
  preview([cut], S + "name.jpg", { tilt: +(process.argv[2] ?? 5), W: 1600, H: 640 }); console.log(P.length, length(P), P[0], P.at(-1), Math.max(...P.map((p) => p[2])));
}
