// The scroll, turned into numbers: how far the screen is folded, where the camera is, which lamp is on, which words show.
import * as THREE from "three";
import { DATA, W, FOOT } from "./parts.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoother = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// centres of the niches when the screen stands flat
const total = W.reduce((a, b) => a + b, 0), X0 = []; W.reduce((a, w) => (X0.push(a), a + w), -total / 2);
const at = (k) => { const n = DATA[k], r = n.open; return [X0[n.panel] + (r[0] + r[2]) / 2, FOOT + (r[1] + r[3]) / 2]; };
const C = Object.fromEntries(["chime", "narc", "cens", "brush", "mag", "seal", "scr", "pea", "grid"].map((k) => [k, at(k)]));
const SK = ["grid", "cens", "brush", "mag", "seal", "scr"];

// cam: [u, position, look-at]; stops have zero speed, "via" points are passed through
const cams = {
  l: {
    keys: [
      [0, [-0.98, 1.16, 5.72], [-0.7, 0.93, 0]], [0.46, [-0.98, 1.14, 5.66], [-0.73, 0.93, 0]],
      [1.27, [C.narc[0] - 0.035, 0.6, 1.13], [C.narc[0] - 0.028, 0.56, 0]], [1.78, [C.narc[0] - 0.035, 0.607, 1.115], [C.narc[0] - 0.028, 0.56, 0]],
      [2.08, [0.95, 0.9, 1.5], [0.8, 0.86, 0], "via"],
      [2.38, [2.62, 1.02, 1.42], [1.5, 0.96, 0]], [2.76, [2.55, 1.0, 1.46], [1.45, 0.96, 0]],
    ],
    sk: { d: 1.62, x: 0.27, y: -0.02 }, stage: { d: 1.02, x: -0.125, h: 0.22, lift: -0.039, edge: 0.885, back: 0.2, fan: 0.285, plume: 0.92 }, end: [1.02, 0.1],
out: [[5.12, [C.pea[0] + 0.1, C.pea[1], 1.6], [C.pea[0], C.pea[1], 0]], [5.38, [0.05, 1.16, 5.9], [0.05, 0.93, 0], "via"], [5.62, [-0.05, 1.05, 5.45], [0.0, 0.93, 0]], [6, [-0.05, 1.04, 5.4], [0.0, 0.93, 0]]],
  },
  p: {
    keys: [
      [0, [-0.55, 1.2, 5.6], [0.0, 0.55, 0]], [0.5, [-0.45, 1.15, 5.3], [0.0, 0.55, 0]],
      [1.27, [-0.172, 0.6, 1.2], [-0.172, 0.5, 0]], [1.78, [-0.172, 0.595, 1.19], [-0.172, 0.5, 0]],
      [2.08, [0.95, 0.9, 1.7], [0.8, 0.8, 0], "via"],
      [2.38, [1.345, 0.59, 1.18], [1.081, 0.503, 0]], [2.76, [1.335, 0.59, 1.165], [1.081, 0.503, 0]],
    ],
    sk: { d: 1.75, x: 0, y: -0.27 }, stage: { d: 1.55, x: 0, h: 0.24, lift: -0.15, edge: 1.4, back: 0.2, fan: 0.23, plume: 0.88 }, end: [0, 0],
    out: [[5.12, [C.pea[0], C.pea[1], 1.7], [C.pea[0], C.pea[1], 0]], [5.36, [0.0, 1.2, 8.4], [0.0, 0.8, 0], "via"], [5.62, [0, 1.1, 5.9], [0, 0.45, 0]], [6, [0.0, 1.1, 5.85], [0, 0.45, 0]]],
  },
};
export const POSE = cams;

function track(keys, u, P, Lk) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = clamp((u - a[0]) / h);
  const tan = (k, c, j) => { const q = keys[k]; if (q[3] !== "via") return 0; const o = keys[k - 1], n = keys[k + 1]; return ((n[c][j] - o[c][j]) / (n[0] - o[0])); };
  const t2 = t * t, t3 = t2 * t, f = (c, j) => (2 * t3 - 3 * t2 + 1) * a[c][j] + (t3 - 2 * t2 + t) * h * tan(i, c, j) + (3 * t2 - 2 * t3) * b[c][j] + (t3 - t2) * h * tan(i + 1, c, j);
  P.set(f(1, 0), f(1, 1), f(1, 2)); Lk.set(f(2, 0), f(2, 1), f(2, 2));
}
const steps = (f, n, a, b, move) => { const x = clamp((f - a) / (b - a)) * n, i = Math.min(n - 1, Math.floor(x)); return i === n - 1 ? n - 1 : i + smoother(1 - move, 1, x - i); };

const s = { eye: { alive: new THREE.Vector3(), chime: new THREE.Vector3(), pea: new THREE.Vector3() }, origin: new THREE.Vector3(), key: {}, hand: 0 };
const eyeSk = SK.map(() => new THREE.Vector3()), p1 = new THREE.Vector3(), l1 = new THREE.Vector3(), p2 = new THREE.Vector3(), l2 = new THREE.Vector3();
const AJAR = [25, 15, 5, 4, 3, 2.5, 2, 1.5, 1, 1], VAR = [2, -1.5, 1, -2.5, 2, 0.5, -1.5, 2.5, -1, 1.5];

export function story(u, P) {
  const ab = P;
  // ---------------- folds
  const shut = smoother(5.26, 5.62, u);
  const open = smoother(0, 0.56, u) * 0.24 + smoother(0.42, 1.3, u) * 0.76;
  const hero = lerp(47, 2.5, open), about = smoother(1.8, 2.36, u) * (1 - smoother(2.74, 3.06, u)), wake = smoother(5.2, 5.32, u);
  const flat = 1 - smoother(3.86, 3.98, u);
  const base = u < 3.5 ? lerp(hero, 27, about) : u < 4.5 ? 2.5 * flat : 9 * wake, vary = u < 3.5 ? lerp(1 - open, 1, about) : 0;
  s.fold = (i) => { const c = u > 5 ? smoother(0, 1, clamp((u - 5.2 - Math.min(i, 9 - i) * 0.018 - i * 0.006) / 0.32)) : 0; return lerp(base + VAR[i] * vary, 89.6 - (AJAR[i] + (i === 0 ? s.hand * 7 : 0)) * smoother(5.4, 5.7, u), c); };
  s.anchor = 0; s.yaw = shut * 0.98; s.endK = smoother(5.46, 5.7, u); s.shift = [shut * ab.end[0], shut * ab.end[1]];
  // ---------------- depth and lamps
  const gone = 1 - smoother(1.8, 1.98, u); s.al = { chime: smoother(1.08, 1.27, u) * gone, narc: smoother(1.14, 1.34, u) * gone, cens: smoother(1.2, 1.4, u) * gone }; // one shelf after another
  s.alive = Math.max(s.al.chime, s.al.narc); s.depth = u < 2.5 ? 0.2 : 0.17;
  s.lampOn = smoother(2.94, 3.1, u) * (1 - smoother(3.9, 3.99, u)); s.skill = steps(u - 3, 6, 0.1, 0.94, 0.32);
  s.enter = smoother(3.9, 3.99, u) * (u < 4.5 ? 1 : 0); s.enterLamp = smoother(3.9, 4.0, u); s.exit = u >= 4.5 ? 1 - smoother(5.105, 5.2, u) : 0; s.exitLamp = u >= 4.5 ? 1 - smoother(5.09, 5.2, u) : 0;
  s.stage = u > 3.95 && u < 5.2 ? 1 : 0;
  s.grow = u < 4.5 ? smoother(3.97, 4.12, u) : 1 - smoother(4.985, 5.11, u); s.stageZ = -2.05;
  s.at = steps(u - 4, 4, 0.12, 0.95, 0.42);
  s.brushes = smoother(4.12 + 0.83 * 0.4, 4.12 + 0.83 * 0.58, u); s.fan = smoother(4.12 + 0.83 * 0.68, 4.12 + 0.83 * 0.82, u); s.two = smoother(4.93, 5.005, u);
  s.turn = 0;
  s.swing = 0.24 * Math.exp(-Math.max(0, u - 1.2) * 9) * Math.sin((u - 1.2) * 24) * (u > 1.2 && u < 2.4 ? 1 : 0) + 0.16 * Math.exp(-Math.max(0, u - 4.0) * 12) * Math.sin((u - 4.0) * 34) * (u > 4 && u < 4.6 ? 1 : 0);
  // ---------------- light
  const dim = smoother(2.86, 3.08, u) * (1 - smoother(5.06, 5.22, u)), ql = smoother(0.95, 1.36, u) * (1 - smoother(1.8, 2.15, u));
  s.calm = Math.max(ql, ab === cams.p ? about * 1.25 : 0); s.mask = dim * (u < 4.4 ? 1 - smoother(3.93, 4.02, u) : 0); s.fill = lerp(1, 0.3, dim); s.keyIn = 1; s.slit = 1 - 0.95 * dim; s.dim = dim; s.about = about;
  const k = s.key; const end = smoother(5.14, 5.5, u); k.gain = lerp(lerp(1, 0.95, ql), 0.05, dim) * lerp(1, 0.84, about) * lerp(1, 0.9, end); k.angle = lerp(lerp(lerp(s.wide ?? 0.72, 0.6, ql), 0.8, end), 0.4, about); k.focus = lerp(1, 0.42, ql); k.at = [lerp(lerp(0.0, 1.05, about), -0.12, ql), lerp(lerp(lerp(0.8, 0.66, ql), 0.85, end), 1.3, about), -0.3 * about]; k.at[0] = lerp(k.at[0], ab.end[0] - 0.35, end);
  k.pos = (b) => [lerp(lerp(lerp(b[0], b[0] * 0.62, ql), 3.9, about), ab.end[0] - 2.5, end), lerp(lerp(lerp(b[1], 1.36, ql), 3.0, end), 3.1, about), lerp(lerp(b[2], 3.0, end), 3.0, about)];
  k.beam = [lerp(lerp(-0.75, C.narc[0] - 0.02, ql), ab.end[0] - 0.1, end), lerp(lerp(1.35, 0.62, ql), 1.15, end), lerp(-0.8, 0, ql)]; k.beamW = lerp(1, 0.44, ql); k.beamK = 1 - 0.6 * about;
  s.floor = u < 0.95 || (u > 1.9 && u < 3.05) || u > 5.14 ? 1 : 0;
  s.sway = u > 3.92 && u < 5.2 ? [0.0, 0.0] : u >= 5.2 ? [0.2 * smoother(5.2, 5.6, u), 0.06 * smoother(5.2, 5.6, u)] : u < 2.4 ? [lerp(lerp(0.2, 0.1, smoother(0.6, 1.2, u)), 0.07, smoother(1.8, 2.2, u)), lerp(0.06, 0.05, ql)] : [0.07 * (1 - smoother(3.82, 3.92, u)), 0.05 * (1 - smoother(3.82, 3.92, u))]; s.ql = ql;
  // ---------------- camera
  const Q = ab.keys[2]; s.eye.alive.set(Q[1][0] + 0.04, Q[1][1] - 0.02, Q[1][2]);
  s.eye.chime.set(C.chime[0] - 0.02, C.chime[1] + 0.01, 1.25); s.eye.pea.set(C.pea[0] + 0.02, C.pea[1], 1.35);
  const skPose = (i, Pp, Ll) => { const c = C[SK[i]], q = ab.sk; Pp.set(c[0] + q.x * 0.72, c[1] + q.y + 0.01, q.d); Ll.set(c[0] + q.x, c[1] + q.y, 0); };
  SK.forEach((_, i) => { skPose(i, eyeSk[i], l1); eyeSk[i].x -= 0.03; }); s.eye.skill = (i) => eyeSk[Math.max(0, i)];
  s.camera = (Pp, Ll, sk) => {
    if (u < 3.1) track(ab.keys, Math.min(u, 2.76), Pp, Ll);
    if (u > 2.76 && u < 4.5) {
      const i = Math.min(4, Math.floor(sk)), f = clamp(sk - i); skPose(i, p1, l1); skPose(i + 1, p2, l2); p1.lerp(p2, f); l1.lerp(l2, f); p1.z += Math.sin(f * Math.PI) * 0.16;
      const w = smoother(2.76, 3.1, u); if (u < 3.1) { Pp.lerp(p1, w); Ll.lerp(l1, w); Pp.z += Math.sin(w * Math.PI) * 0.9; } else { Pp.copy(p1); Ll.copy(l1); }
      const c = C.chime, e = smoother(3.88, 4.03, u); Pp.lerp(p2.set(c[0] - 0.03, c[1] + 0.01, 1.3), e); Ll.lerp(l2.set(c[0] - 0.03, c[1], 0), e); Pp.z += Math.sin(e * Math.PI) * 0.35;
    }
    if (u >= 4.5) track(ab.out, u, Pp, Ll);
  };
  const wS = u < 4.5 ? smoother(3.99, 4.13, u) : 1 - smoother(4.975, 5.12, u); s.lift = s.stage ? ab.stage.lift * wS : 0;
  s.along = (X, a) => { const i = Math.min(2, Math.floor(a)); return lerp(X[i], X[i + 1], a - i); };
  // level camera: it slides and rises with the hand but never tilts, so the shelf stays a straight line
  s.stageCamera = (Pp, Ll, rest, st, tt, X, a) => {
    const o = s.origin, q = ab.stage, side = u < 4.5 ? smoother(4.05, 4.15, u) : 1 - smoother(4.98, 5.06, u);
    const x = o.x + s.along(X, a) + q.x * side, y = o.y + q.h - st.py * 0.018, dx = st.px * 0.012 + Math.sin(tt * 0.27) * 0.004;
    p1.set(x + dx, y, o.z + q.d); l1.set(x + dx, y, o.z - 0.02); Pp.lerp(p1, wS); Ll.lerp(l1, wS);
  };
  return s;
}

story.s = s;

/** Words: opacity only, always in place. */
export function layoutText(root) {
  const q = (x) => [...root.querySelectorAll(x)], sec = { hero: q(".hero")[0], quote: q(".quote")[0], about: q(".about")[0], sk: q(".sk")[0], end: q(".end")[0] }, pj = q(".pj"), li = q(".sk li"), more = q(".sk .more"), btn = q(".sk button");
  const kids = (e) => [...e.children], cache = new Map();
  const set = (e, o) => { o = Math.round(clamp(o) * 1000) / 1000; if (cache.get(e) === o) return; cache.set(e, o); e.style.opacity = o; e.style.visibility = o < 0.004 ? "hidden" : "visible"; };
  const run = (e, u, a, b, c, d, st = 0.02) => { const ks = kids(e); let any = 0; ks.forEach((k, i) => { const o = sm(a + i * st, b + i * st, u) * (1 - sm(c, d, u)); set(k, o); any = Math.max(any, o); }); set(e, any > 0 ? 1 : 0); };
  return { update(u, sk, s) {
    run(sec.hero, u, -1, -0.9, 0.44, 0.57); run(sec.quote, u, 1.24, 1.36, 1.782, 1.83); run(sec.about, u, 2.28, 2.37, 2.755, 2.8, 0.01);
    const o = sm(3.0, 3.1, u) * (1 - sm(3.868, 3.905, u)); set(sec.sk, o);
    if (o > 0) li.forEach((l, i) => { const w = sm(0.5, 0.2, Math.abs(sk - i)); if (l._w !== w) { l._w = w; l.style.setProperty("--w", w.toFixed(3)); btn[i].setAttribute("aria-expanded", w > 0.5); } });
    pj.forEach((p, i) => { const d = s.at - i, mid = u > 3.98 && u < 5.02 ? (d < 0 ? 1 - sm(0.012, 0.075, -d) : 1 - sm(0.003, 0.045, d)) : 0; /* out before the shelf has moved a hand's breadth, in when the last thing has left */ const inn = i === 0 ? sm(4.06, 4.125, u) : 1, out = i === 3 ? 1 - sm(4.935, 4.972, u) : 1; set(p, mid * inn * out); });
    run(sec.end, u, 5.54, 5.64, 9, 10, 0.015);
  } };
}
