// Where the camera is, what hour it is, and what the season does to both.
import * as THREE from "three";

export const HOLD = { hero: [0, .5], quote: [.34, .74], about: [.26, .76], skills: [.1, .92], projects: [.05, .94], contact: [.46, 1] };
export const STOPS = [[4.05, 4.19], [4.30, 4.44], [4.55, 4.69], [4.80, 4.94]];
export const NAME = { x: -50, z: -186, h: -30, y: 3.9 };

// u, x, z, metres above the ground there, heading (0 south, + west), pitch, lens (vertical degrees). m: the same for a tall screen.
export const CAM = [
  { u: 0.00, x: 0, z: 0, a: 2.0, h: -14, p: 6.4, f: 30, m: { h: -13.9, p: 8.0, f: 48, z: 25, x: 2 } },
  { u: 0.50, x: -2, z: -6, a: 2.1, h: -14, p: 6.4, f: 30, m: { h: -14.1, p: 8.0, f: 48, z: 19, x: 2 } },
  { u: 0.86, x: 26, z: -170, a: 7, h: 4, p: 3.0, f: 31, m: { f: 48 } },
  { u: 1.10, x: 20, z: -270, a: 14, h: 36, p: 2.0, f: 31, m: { f: 46 } },
  { u: 1.34, x: 26, z: -338, a: 17, h: 57, p: 1.2, f: 30, m: { f: 46, p: 1 } },
  { u: 1.74, x: 31, z: -346, a: 17, h: 57, p: 1.2, f: 30, m: { f: 46, p: 1 } },
  { u: 2.00, x: 6, z: -470, a: 13, h: 10, p: 4, f: 31, m: { f: 46 } },
  { u: 2.26, x: -22, z: -590, a: 4.2, h: -8, p: 9.4, f: 31, m: { f: 50, p: 11 } },
  { u: 2.76, x: -30, z: -660, a: 4.2, h: -10, p: 9.4, f: 31, m: { f: 50, p: 11 } },
  { u: 3.10, x: 0, z: -884, a: 6.6, h: -33, p: 8.6, f: 31, m: { f: 56, p: 5, x: 9, z: -840, a: 6, h: -42 } },
  { u: 3.51, x: 0, z: -886, a: 6.6, h: -33, p: 8.6, f: 31, m: { f: 56, p: 5, x: 9, z: -842, a: 6, h: -32 } },
  { u: 3.92, x: 0, z: -888, a: 6.6, h: -33, p: 8.6, f: 31, m: { f: 56, p: 5, x: 9, z: -844, a: 6, h: -22 } },
  { u: 3.99, x: 6, z: -968, a: 7.5, h: -33, p: 8.4, f: 31, m: { f: 52, p: 7 } },
  { u: 4.05, x: -11, z: -1040, a: 7.6, h: -29.5, p: 6.7, f: 31, m: { f: 48, h: -20 } },
  { u: 4.19, x: -13, z: -1046, a: 7.6, h: -29.5, p: 6.7, f: 31, m: { f: 48, h: -20 } },
  { u: 4.30, x: 26, z: -1176, a: 5.0, h: 22, p: 9.4, f: 29, m: { f: 44, h: 28 } },
  { u: 4.44, x: 28, z: -1182, a: 5.0, h: 22, p: 9.4, f: 29, m: { f: 44, h: 28 } },
  { u: 4.55, x: 34, z: -1372, a: 3.4, h: 66, p: 8.6, f: 32, m: { f: 48 } },
  { u: 4.69, x: 37, z: -1374, a: 3.4, h: 67, p: 8.6, f: 32, m: { f: 48 } },
  { u: 4.80, x: 153, z: -1354, a: 4.0, h: 112, p: 9.8, f: 31, m: { f: 48 } },
  { u: 4.94, x: 157, z: -1352, a: 4.0, h: 112, p: 9.8, f: 31, m: { f: 48 } },
  { u: 5.20, x: 186, z: -1435, a: 9.5, h: 192, p: 9.6, f: 36, m: { f: 48, h: 204 } },
  { u: 5.46, x: 168, z: -1344, a: 12.0, h: 221, p: 10.6, f: 31, m: { f: 46, h: 231 } },
  { u: 6.00, x: 163, z: -1339, a: 12.0, h: 221, p: 10.6, f: 31, m: { f: 46, h: 231 } },
];

// The hour. Colours are what the sky should look like on screen; sun and fill carry their strength separately.
const H = (u, az, el, sun, si, amb, ai, hor, mid, zen, glow, gi, haze, mist, cum, sheet, w, cover, stars, disc) => ({ u, az, el, sun, si, amb, ai, hor, mid, zen, glow, gi, haze, mist, cum, sheet, w, cover, stars, disc });
export const HOURS = [
  H(0.00, -66, -1.2, "#ff8f55", .0, "#6d93c4", .15, "#b9a59a", "#5f82a6", "#1d3857", "#ff8a4c", 1.5, .00055, .030, 0, 1.0, [0, 0, 1], .0, .16, 0),
  H(0.10, -65, 2.2, "#ffa166", 5.0, "#7096c6", .16, "#c2a799", "#6587a9", "#213d5f", "#ff914f", 1.45, .00045, .030, 0, 1.0, [0, 0, 1], .0, .10, 0),
  H(0.40, -62, 4.3, "#ffaa68", 6.4, "#6c96cc", .17, "#c8ae9e", "#6d8eae", "#284a70", "#ffa062", 1.05, .00026, .030, 0, 1.0, [0, 0, 1], .0, .0, 0),
  H(0.52, -61, 5.4, "#ffb476", 6.8, "#729bd0", .19, "#cfb9a8", "#7596b4", "#2f537b", "#ffa866", 1.1, .00030, .028, 0, 1.0, [0, 0, 1], .0, .0, 0),
  H(1.00, -58, 13, "#ffcf9c", 3.8, "#9dbad8", .42, "#d8d4cc", "#97b4ca", "#4a77a4", "#ffd0a0", .9, .00062, .006, .0, .5, [0, 0, 1], .10, 0, 0),
  H(1.20, -56, 17, "#ffd09e", 3.4, "#9fbcda", .44, "#d6d8d3", "#95b5cd", "#4a79a8", "#ffd8ae", .5, .00060, .002, .6, 0, [1, 0, 0], .12, 0, 0),
  H(1.50, -52, 21, "#ffd9ae", 3.4, "#a2bfdc", .46, "#d9dad4", "#93b6d0", "#4a7bab", "#ffe0bc", .4, .00055, .001, .8, 0, [1, 0, 0], .12, 0, 0),
  H(2.00, -44, 26, "#ffe9cc", 3.2, "#a6c4e2", .56, "#d9e2e4", "#9cc0da", "#5189bb", "#fff0d8", .25, .00050, .0, .8, .5, [1, 0, 0], .55, 0, 0),
  H(2.50, -24, 36, "#fff0dc", 3.2, "#a8c8e6", .60, "#dbe6ea", "#a4c8e0", "#5890c2", "#fff4e4", .2, .00048, .0, .9, .35, [.7, .3, 0], .60, 0, 0),
  H(3.10, 40, 46, "#fff4e4", 3.8, "#a4c4e4", .58, "#d6e2ea", "#9dc2de", "#4f88bd", "#fff6ea", .15, .00050, .0, 1, .30, [0, 1, 0], .86, 0, 0),
  H(3.60, 54, 36, "#fff0d8", 3.8, "#a4c2e0", .56, "#dbe2e4", "#a0c0d8", "#5088ba", "#fff0d8", .2, .00052, .0, 1, .35, [0, 1, 0], .86, 0, 0),
  H(3.92, 60, 26, "#ffe0b4", 3.7, "#a2bcd8", .54, "#e2dccb", "#a4bdcc", "#5486b2", "#ffe4b8", .4, .00056, .0, 1, .45, [0, .8, .2], .80, 0, 0),
  H(4.12, 62, 13, "#ffc07a", 3.2, "#9cb4d0", .46, "#ecd9b4", "#a9bcc2", "#5583a8", "#ffcc88", .55, .00062, .001, .85, .5, [0, .1, .9], .20, 0, 0),
  H(4.38, 66, 4.2, "#ff9a50", 2.5, "#88a2c2", .36, "#f0c088", "#86a3b2", "#35618a", "#ffae60", .7, .00074, .003, .6, .8, [0, 0, 1], .10, 0, 0),
  H(4.60, 70, -1.6, "#ff7a3a", .0, "#7793b6", .27, "#f0b87c", "#739ba4", "#28506e", "#ffa858", .6, .00050, .001, .2, 1.0, [0, 0, 1], .0, .02, 0),
  H(4.88, 74, -6, "#ff7a3a", .0, "#6583a8", .19, "#c4a272", "#4b7080", "#16304a", "#e0a058", .42, .00050, .002, 0, .8, [0, 0, .6], .0, .34, 0),
  H(5.20, 80, -11, "#8fb0e0", .0, "#6484ae", .12, "#616e7a", "#24384c", "#0d1b2d", "#8a6a5c", .25, .00080, .006, 0, .35, [0, 0, .12], .0, .9, 0),
  H(5.46, -120, 34, "#8fb0e8", .15, "#5a7fb4", .070, "#40596c", "#16283c", "#060d19", "#000000", .0, .00085, .007, 0, .0, [0, .02, 0], .0, 1, 0),
  H(6.00, -118, 35, "#8fb0e8", .15, "#5a7fb4", .070, "#3c5467", "#14263a", "#050c18", "#000000", .0, .00085, .007, 0, .0, [0, .02, 0], .0, 1, 0),
];

export const SEASONS = {
  summer: { ga: "#2a3820", gb: "#58683a", gc: "#a09a68", pl: "#d6d6c4", press: "#c6cb93", height: .78, density: 1, dry: .55, snow: 0, el: 1, dawn: { hor: [.86, 1.02, .98], mid: [.88, 1.06, 1.05], glow: [1, 1.24, 1.3], sun: [1, 1.14, 1.25] }, sky: {}, mist: 1, cum: 1, sheet: 1, bounce: "#4c5a30" },
  autumn: { ga: "#4b3a1c", gb: "#8f6f36", gc: "#c8a462", pl: "#ecdfc0", press: "#efd29a", height: .82, density: 1, dry: 1, snow: 0, el: .82, sky: { hor: [1.03, .99, .93], mid: [1.02, 1, .97], zen: [.98, .99, 1], sun: [1, .96, .86] }, mist: 1.1, cum: .62, sheet: 1.5, bounce: "#6e5a34" },
  snow: { ga: "#5f5038", gb: "#927c55", gc: "#bfa878", pl: "#d8c9a4", press: "#6b4f2c", height: .62, density: .34, dry: 1, snow: 1, el: .62, dawn: { hor: [.80, .95, 1.18], mid: [.72, .92, 1.06], zen: [.74, .90, 1.02], glow: [1, 1.22, 1.35], sun: [1, 1.18, 1.45], amb: [.86, .98, 1.1] }, sky: { hor: [1.06, 1.05, 1.06], mid: [1.22, 1.13, 1.06], zen: [1.35, 1.14, .98], sun: [1, .96, .93] }, mist: 1.3, cum: .45, sheet: 1.5, bounce: "#a9b6c8" },
};

// Monotone cubic through uneven keys: eases in and out by itself and never overshoots.
export function track(us, vs) {
  const n = us.length, d = [], m = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (us[i + 1] - us[i]));
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = us[i] - us[i - 1], b = us[i + 1] - us[i], w1 = 2 * b + a, w2 = b + 2 * a; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  return (u) => { if (u <= us[0]) return vs[0]; if (u >= us[n - 1]) return vs[n - 1]; let i = 0; while (u > us[i + 1]) i++; const h = us[i + 1] - us[i], t = (u - us[i]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * vs[i + 1] + (t3 - t2) * h * m[i + 1]; };
}
export function cameraTracks(height, tall) {
  const k = CAM.map((c) => ({ ...c, ...(tall ? c.m : null) })), us = k.map((c) => c.u); const y = k.map((c) => height(c.x, c.z) + c.a);
  const T = { x: track(us, k.map((c) => c.x)), z: track(us, k.map((c) => c.z)), y: track(us, y), h: track(us, k.map((c) => c.h)), p: track(us, k.map((c) => c.p)), f: track(us, k.map((c) => c.f)) };
  return (u) => { const x = T.x(u), z = T.z(u); let y = T.y(u), g = height(x, z) + (u > 3.92 ? 2.5 : 1.5); const over = y - g; if (over < 3) y = g + 3 * Math.exp((over - 3) / 3); return { x, y, z, h: T.h(u), p: T.p(u), f: T.f(u) }; };
}
export function hourTracks(season) {
  const s = SEASONS[season], early = s.dawn ?? {}, us = HOURS.map((h) => h.u), num = (f) => track(us, HOURS.map(f)); const lin = (key, k = 1) => { const mul = s.sky[key] ?? [1, 1, 1]; const c = HOURS.map((h) => { const q = new THREE.Color(h[key]), d = (h.u < .6 && early[key]) || [1, 1, 1]; return [q.r * mul[0] * d[0] * k, q.g * mul[1] * d[1] * k, q.b * mul[2] * d[2] * k]; }); const t = [0, 1, 2].map((i) => track(us, c.map((q) => q[i]))); return (u, out, m = 1) => out.set(t[0](u) * m, t[1](u) * m, t[2](u) * m); };
  // the low sun of winter: only high angles shrink, sunrise and sunset stay where they are
  const el = num((h) => (h.el > 0 && h.u < 5 ? h.el * (1 - (1 - s.el) * Math.min(1, h.el / 20)) : h.el));
  return { az: num((h) => h.az), el, beam: track([0, .04, .2, .5, .9, 1.05], [0, .16, .30, .14, .05, 0]), si: num((h) => h.si), ai: num((h) => h.ai), gi: num((h) => h.gi), haze: num((h) => h.haze), mist: num((h) => h.mist * s.mist), cum: num((h) => Math.min(1, h.cum * s.cum)), sheet: num((h) => Math.min(1, h.sheet * s.sheet)), cover: num((h) => h.cover), stars: num((h) => h.stars), disc: num((h) => h.disc), w: [0, 1, 2].map((i) => num((h) => h.w[i])), sun: lin("sun"), amb: lin("amb"), hor: lin("hor"), mid: lin("mid"), zen: lin("zen"), glow: lin("glow") };
}
