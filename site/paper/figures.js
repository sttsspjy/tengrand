// Small paper models that stand on the rings, one family for each group of skills. Every model is one piece of geometry with its own colours; its foot is at 0 and it looks along +z.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sheet, poly, mesh, arcPts, clamp, smooth } from "./fold.js";

const PI = Math.PI, W = "#f6f4f0", P = "#ff5257", L = "#ffb9b6", N = "#0f1650", B = "#8ea3ff", Y = "#ffc64a", D = "#2c40cf";
const lin = new Map(), rgb = (c) => { if (!lin.has(c)) lin.set(c, new THREE.Color(c)); return lin.get(c); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), AT = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

// collects parts; every method takes size, place of the middle of the foot, colour and turn
class Model {
  list = [];
  add(g, x, y, z, col, r = []) {
    if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count;
    if (!g.attributes.aSide) { // folded solid: the surface pattern lies on each face from its own side
      const p = g.attributes.position, m = g.attributes.normal, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = Math.abs(m.getX(i)), b = Math.abs(m.getY(i)), c = Math.abs(m.getZ(i)); uv[i * 2] = a > b && a > c ? p.getZ(i) : p.getX(i); uv[i * 2 + 1] = b > a && b > c ? p.getZ(i) : p.getY(i); }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("aSide", new THREE.BufferAttribute(new Float32Array(n), 1));
    }
    if (!g.attributes.aTint) { const t = new Float32Array(n * 3), c = rgb(col); for (let i = 0; i < n; i++) t.set([c.r, c.g, c.b], i * 3); g.setAttribute("aTint", new THREE.BufferAttribute(t, 3)); }
    g.applyMatrix4(M.compose(AT.set(x, y, z), Q.setFromEuler(E.set(r[0] ?? 0, r[1] ?? 0, r[2] ?? 0, "YXZ")), ONE)); this.list.push(g); return this;
  }
  box(w, h, d, x, y, z, col, r) { return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, z, col, r); }
  rod(a, b, h, x, y, z, col, r, seg = 14) { return this.add(new THREE.CylinderGeometry(b, a, h, seg).translate(0, h / 2, 0), x, y, z, col, r); }
  ball(q, x, y, z, col, sy = 1) { return this.add(new THREE.SphereGeometry(q, 14, 10).scale(1, sy, 1), x, y, z, col); }
  card(pts, x, y, z, col, r, t = 0.012, holes) { return this.add(sheet(poly(pts, holes), { t, seg: 12 }), x, y, z, col, r); }
  put(m, x, y, z, ry = 0, s = 1) { for (const g of m.list) this.list.push(g.clone().applyMatrix4(M.compose(AT.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(s, s, s)))); return this; }
  done(s = 1) { const g = mergeGeometries(this.list); g.scale(s, s, s); return g; }
}
const rnd = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const block = (w, h, y = 0) => [[-w / 2, y], [w / 2, y], [w / 2, y + h], [-w / 2, y + h]];

// ---- people and robots. arm: how far both arms reach forward (0 down, 1 level); walk: a step
function person(coat, hair, { arm = 0, walk = 0.35, bun, sit } = {}) {
  const m = new Model(), hip = sit ? 0.02 : 0.085;
  for (const s of [-1, 1]) sit ? m.rod(0.013, 0.015, 0.075, s * 0.02, hip + 0.012, 0, N, [PI / 2 - 0.1, 0, 0]).rod(0.012, 0.013, 0.07, s * 0.02, hip - 0.055, 0.078, N) : m.rod(0.012, 0.016, 0.09, s * 0.018, 0, s * walk * 0.09, N, [-s * walk, 0, 0]);
  m.rod(sit ? 0.04 : 0.05, 0.027, 0.125, 0, hip - 0.01, 0, coat, [], 18).ball(0.028, 0, hip + 0.113, 0, coat, 0.5);
  for (const s of [-1, 1]) m.rod(0.0115, 0.013, 0.095, s * 0.036 , hip + 0.112, 0, coat, [PI - arm * 1.45 + (arm ? 0 : s * walk * 1.1), 0, arm ? 0 : -s * 0.16]);
  m.rod(0.01, 0.01, 0.03, 0, hip + 0.112, 0, W).ball(0.031, 0, hip + 0.158, 0, W, 1.08).ball(0.0325, 0, hip + 0.166, -0.007, hair, 1.0); if (bun) m.ball(0.015, 0, hip + 0.198, -0.018, hair);
  return m;
}
function robot(body, face, { arm = 0, walk = 0.3, hat, wave } = {}) {
  const m = new Model(); for (const s of [-1, 1]) m.box(0.026, 0.06, 0.03, s * 0.026, 0, s * walk * 0.05, N).box(0.03, 0.012, 0.045, s * 0.026, 0, s * walk * 0.05 + 0.006, W);
  m.box(0.1, 0.095, 0.07, 0, 0.058, 0, body).box(0.05, 0.035, 0.006, 0, 0.09, 0.036, W).box(0.012, 0.01, 0.01, -0.012, 0.102, 0.037, P).box(0.012, 0.01, 0.01, 0.012, 0.102, 0.037, N);
  for (const s of [-1, 1]) { const up = wave && s > 0; m.box(0.02, 0.085, 0.022, s * 0.063, 0.138, 0, face, [up ? 0 : PI - arm * 1.45, 0, up ? -0.35 : 0]); }
  m.rod(0.012, 0.012, 0.02, 0, 0.15, 0, N).box(0.088, 0.066, 0.064, 0, 0.166, 0, face).box(0.07, 0.036, 0.006, 0, 0.181, 0.032, N).box(0.012, 0.016, 0.005, -0.017, 0.191, 0.036, Y).box(0.012, 0.016, 0.005, 0.017, 0.191, 0.036, Y);
  if (hat) m.ball(0.04, 0, 0.234, 0, Y, 0.75).rod(0.053, 0.05, 0.006, 0, 0.232, 0, Y); else m.rod(0.003, 0.003, 0.03, 0, 0.232, 0, N).ball(0.009, 0, 0.267, 0, P);
  return m;
}

// ---- things ----
const HUES = [P, W, L, B, N, Y, D];
function book(w, h, d, cover) { return new Model().box(w, h * 0.16, d, 0, 0, 0, cover).box(w, h * 0.16, d, 0, h * 0.84, 0, cover).box(w * 0.94, h * 0.7, d * 0.92, w * 0.015, h * 0.15, 0, W).box(w * 0.04, h, d, -w / 2, 0, 0, cover); }
function pile(n, seed, w = 0.13) { const m = new Model(); let y = 0; for (let i = 0; i < n; i++) { const h = 0.024 + rnd(seed + i) * 0.014; m.put(book(w - i * 0.004, h, w * 0.76, HUES[(seed + i * 3) % 4]), (rnd(seed + i * 5) - 0.5) * 0.02, y, 0, (rnd(seed + i * 9) - 0.5) * 0.7); y += h; } m.top = y; return m; }
function shelf(seed, frame = W, back = N) {
  const w = 0.32, h = 0.37, d = 0.095, m = new Model(); m.box(w, h, 0.012, 0, 0, -d / 2, back); for (const s of [-1, 1]) m.box(0.014, h, d, (s * w) / 2, 0, 0, frame); for (let k = 0; k < 4; k++) m.box(w + 0.014, 0.014, d, 0, (k * (h - 0.014)) / 3, 0, frame);
  for (let k = 0; k < 3; k++) { let x = -w / 2 + 0.014, i = 0; while (x < w / 2 - 0.03) { const r = rnd(seed + k * 31 + i * 7), t = 0.013 + r * 0.015, v = 0.068 + rnd(seed + k * 11 + i * 3) * 0.03, gap = rnd(seed + k * 5 + i * 13) > 0.88; if (!gap) m.box(t - 0.002, v, 0.066, x + t / 2, 0.014 + (k * (h - 0.014)) / 3, 0.006, HUES[Math.floor(rnd(seed + k * 17 + i) * 6.99)]); x += gap ? 0.03 : t; i++; } }
  return m;
}
function globe() {
  const m = new Model(), g = new THREE.IcosahedronGeometry(0.098, 9), p = g.attributes.position, t = new Float32Array(p.count * 3); // land as a few round patches [lat, lon, size]
  const land = [[50, 20, 16], [58, 60, 22], [55, 100, 22], [35, 105, 17], [22, 78, 11], [12, 20, 19], [-8, 24, 15], [-24, 24, 9], [-25, 134, 15], [48, -100, 20], [62, -110, 18], [36, -98, 13], [18, -98, 6], [-6, -60, 15], [-22, -58, 11], [-40, -68, 7], [72, -42, 10], [-86, 0, 14]].map(([a, o, s]) => { const y = (a * PI) / 180, l = (o * PI) / 180; return [Math.cos(y) * Math.sin(l), Math.sin(y), Math.cos(y) * Math.cos(l), Math.cos((s * PI) / 180)]; });
  for (let i = 0; i < p.count; i += 3) { const v = [0, 0, 0]; for (let k = 0; k < 3; k++) { v[0] += p.getX(i + k); v[1] += p.getY(i + k); v[2] += p.getZ(i + k); } const l = Math.hypot(...v), on = land.some(([a, b, c, s]) => (a * v[0] + b * v[1] + c * v[2]) / l > s), c = rgb(on ? W : B); for (let k = 0; k < 3; k++) { t.set([c.r, c.g, c.b], (i + k) * 3); if (on) p.setXYZ(i + k, p.getX(i + k) * 1.03, p.getY(i + k) * 1.03, p.getZ(i + k) * 1.03); } }
  g.setAttribute("aTint", new THREE.BufferAttribute(t, 3)); m.add(g, 0, 0.19, 0, W, [0, 0, -0.4]);
  const arc = [...arcPts(0, 0, 0.124, -PI / 2, PI / 2, 24), ...arcPts(0, 0, 0.11, PI / 2, -PI / 2, 24)]; m.card(arc, 0, 0.19, 0, P, [0, 0, -0.4], 0.014);
  return m.rod(0.062, 0.05, 0.014, 0, 0, 0, P, [], 24).rod(0.011, 0.008, 0.06, 0, 0.012, 0, P);
}
function openBook(s = 1, cover = P) { const m = new Model(); for (const k of [-1, 1]) m.box(0.078 * s, 0.006, 0.1 * s, k * 0.037 * s, 0, 0, cover, [0, 0, k * 0.28]).box(0.07 * s, 0.012, 0.09 * s, k * 0.034 * s, 0.006, 0, W, [0, 0, k * 0.28]); return m; }
function drawers() { const m = new Model().box(0.13, 0.27, 0.11, 0, 0, 0, L); for (let k = 0; k < 3; k++) { const o = k === 1 ? 0.075 : 0.004, y = 0.012 + k * 0.085; m.box(0.114, 0.075, k === 1 ? 0.08 : 0.01, 0, y, 0.055 + o / 2 - 0.002, W).box(0.04, 0.01, 0.01, 0, y + 0.036, 0.062 + (k === 1 ? 0.075 : 0), N); } for (let i = 0; i < 5; i++) m.box(0.095, 0.078, 0.004, 0, 0.115 + (i % 2) * 0.012, 0.05 + i * 0.014, HUES[i % 4], [-0.1, 0, 0]); return m; }
function papers() { // a page with lines, and a lens over it
  const m = new Model().card(block(0.17, 0.24), -0.03, 0, -0.02, W, [-0.1, 0.12, 0]).box(0.19, 0.014, 0.08, -0.03, 0, 0, N); for (let i = 0; i < 6; i++) m.box(i % 3 === 2 ? 0.07 : 0.12, 0.009, 0.005, -0.03 - (i % 3 === 2 ? 0.025 : 0), 0.055 + i * 0.028, -0.012 - i * 0.003, i === 3 ? P : B, [-0.1, 0.12, 0]);
  const hole = new THREE.Path(arcPts(0, 0, 0.05, 0, 2 * PI, 28).map(([x, y]) => new THREE.Vector2(x, y))); return m.card(arcPts(0, 0, 0.068, 0, 2 * PI, 32), 0.045, 0.15, 0.05, P, [0, 0.1, 0], 0.016, [hole]).rod(0.013, 0.011, 0.1, 0.09, 0.008, 0.045, N, [0, 0, 0.45]);
}
const pc = () => new Model().box(0.075, 0.18, 0.12, 0.105, 0, 0, W).box(0.05, 0.008, 0.006, 0.105, 0.15, 0.06, N).box(0.05, 0.008, 0.006, 0.105, 0.13, 0.06, N).rod(0.012, 0.012, 0.006, 0.105, 0.06, 0.06, P, [PI / 2, 0, 0]).box(0.19, 0.13, 0.016, -0.045, 0.06, 0, N).box(0.17, 0.108, 0.006, -0.045, 0.071, 0.009, B).box(0.016, 0.03, 0.006, -0.075, 0.115, 0.013, W).box(0.016, 0.03, 0.006, -0.015, 0.115, 0.013, W).box(0.05, 0.01, 0.006, -0.045, 0.088, 0.013, W).box(0.03, 0.06, 0.014, -0.045, 0, -0.008, W).box(0.09, 0.008, 0.06, -0.045, 0, 0, W);
function chip() { const m = new Model().box(0.17, 0.17, 0.022, 0, 0.055, 0, N).box(0.1, 0.1, 0.008, 0, 0.09, 0.013, Y).box(0.055, 0.055, 0.006, 0, 0.1125, 0.018, P); for (let i = 0; i < 6; i++) { const q = -0.0625 + i * 0.025; m.box(0.009, 0.05, 0.007, q, 0.01, 0, W).box(0.009, 0.026, 0.007, q, 0.225, 0, W); for (const s of [-1, 1]) m.box(0.026, 0.009, 0.007, s * 0.097, 0.136 + q, 0, W); } return m.box(0.2, 0.012, 0.07, 0, 0, 0, L); }
function gpu() { const m = new Model().box(0.27, 0.115, 0.04, 0, 0.03, 0, W).box(0.29, 0.014, 0.06, 0, 0, 0, N).box(0.012, 0.15, 0.052, -0.14, 0.012, 0, B); for (const x of [-0.065, 0.065]) { m.rod(0.046, 0.046, 0.006, x, 0.0875, 0.02, N, [PI / 2, 0, 0], 24).rod(0.012, 0.012, 0.012, x, 0.0875, 0.02, P, [PI / 2, 0, 0]); for (let i = 0; i < 7; i++) { const a = (i / 7) * 2 * PI; m.box(0.013, 0.03, 0.004, x + Math.cos(a) * 0.012, 0.0875 + Math.sin(a) * 0.012, 0.028, L, [0.35, 0, a - PI / 2]); } } return m; }
function easel() { const m = new Model(); for (const s of [-1, 1]) m.rod(0.007, 0.006, 0.29, s * 0.07, 0, 0.02, N, [-0.1, 0, s * 0.17]); m.rod(0.007, 0.006, 0.28, 0, 0, -0.08, N, [0.28, 0, 0]).box(0.19, 0.15, 0.012, 0, 0.09, 0.024, W, [-0.1, 0, 0]).box(0.166, 0.126, 0.006, 0, 0.102, 0.03, B, [-0.1, 0, 0]); return m.card([[-0.083, 0], [0.083, 0], [0.083, 0.03], [0.045, 0.062], [0.012, 0.03], [-0.03, 0.082], [-0.083, 0.026]], 0, 0.102, 0.036, D, [-0.1, 0, 0], 0.006).rod(0.016, 0.016, 0.005, 0.046, 0.196, 0.026, Y, [PI / 2 - 0.1, 0, 0]); }
function house() { return new Model().box(0.17, 0.12, 0.12, 0, 0, 0, W).add(new THREE.CylinderGeometry(0.0001, 0.145, 0.085, 4, 1).rotateY(PI / 4).translate(0, 0.0425, 0), 0, 0.12, 0, P).box(0.04, 0.07, 0.008, -0.035, 0, 0.06, N).box(0.045, 0.04, 0.008, 0.04, 0.05, 0.06, Y).box(0.024, 0.06, 0.024, 0.05, 0.15, -0.02, L); }
function crane() { const m = new Model(), h = 0.36; m.box(0.12, 0.02, 0.1, 0, 0, 0, N); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.007, h, 0.007, x * 0.02, 0.02, z * 0.02, Y); for (let i = 0; i < 7; i++) for (const s of [0, PI / 2, PI, -PI / 2]) m.box(0.005, 0.062, 0.004, -Math.cos(s) * 0.02 * 0 + Math.sin(s) * 0.02 - Math.cos(s) * 0.018, 0.024 + i * 0.05, Math.cos(s) * 0.02 + Math.sin(s) * 0.018, Y, [0, s, -0.68]);
  m.box(0.32, 0.016, 0.022, 0.08, h, 0, Y).box(0.05, 0.05, 0.05, 0, h - 0.045, 0.012, W).box(0.05, 0.045, 0.04, -0.065, h - 0.03, 0, N).box(0.003, 0.13, 0.003, 0.2, h - 0.13, 0, N).box(0.075, 0.05, 0.05, 0.2, h - 0.18, 0, P); for (const s of [-1, 1]) m.box(0.004, 0.115, 0.004, s * 0.001, h + 0.055, 0, N, [0, 0, s * 1.15]); return m.box(0.012, 0.07, 0.012, 0, h, 0, Y); }
function wall() { const m = new Model(); for (let r = 0; r < 5; r++) for (let i = 0; i < 5 - Math.max(0, r - 2); i++) m.box(0.056, 0.032, 0.05, -0.125 + i * 0.06 + (r % 2) * 0.03, r * 0.035, 0, [P, L, P, W][(r * 3 + i * 7) % 4]); return m; }
function gear(R, col, hub, teeth = 10) { const p = []; for (let i = 0; i < teeth; i++) for (const [f, k] of [[-0.3, 0.8], [-0.2, 1], [0.2, 1], [0.3, 0.8]]) { const a = ((i + f) / teeth) * 2 * PI; p.push([Math.cos(a) * R * k, Math.sin(a) * R * k]); } const hole = new THREE.Path(arcPts(0, 0, R * 0.3, 0, 2 * PI, 20).map(([x, y]) => new THREE.Vector2(x, y))); return new Model().card(p, 0, R, 0, col, [], 0.03, [hole]).rod(R * 0.2, R * 0.2, 0.06, 0, R, -0.03, hub, [PI / 2, 0, 0]); }
const gears = () => new Model().put(gear(0.105, P, N, 12), -0.045, 0.012, 0).put(gear(0.062, W, N, 8), 0.105, 0.012, 0.012).box(0.3, 0.014, 0.08, 0.02, 0, 0, N);
function browser() { const m = new Model().box(0.3, 0.21, 0.014, 0, 0.02, 0, W).box(0.3, 0.035, 0.02, 0, 0.198, 0, N).box(0.18, 0.02, 0.07, 0, 0, 0, N); [P, Y, B].forEach((c, i) => m.rod(0.007, 0.007, 0.006, -0.13 + i * 0.022, 0.216, 0.01, c, [PI / 2, 0, 0])); return m.box(0.12, 0.075, 0.008, -0.07, 0.105, 0.009, P).box(0.1, 0.011, 0.006, 0.07, 0.165, 0.009, N).box(0.1, 0.008, 0.006, 0.07, 0.145, 0.009, B).box(0.075, 0.008, 0.006, 0.058, 0.128, 0.009, B).box(0.055, 0.02, 0.008, 0.048, 0.096, 0.009, D).box(0.078, 0.04, 0.006, -0.091, 0.045, 0.009, L).box(0.078, 0.04, 0.006, 0, 0.045, 0.009, L).box(0.078, 0.04, 0.006, 0.091, 0.045, 0.009, L); }
const cursor = () => new Model().card([[0, 0.25], [0, 0.03], [0.05, 0.077], [0.082, 0.0], [0.118, 0.016], [0.086, 0.09], [0.155, 0.094]], -0.06, 0.02, 0, W, [0, 0, 0], 0.034).card([[-0.016, 0.285], [-0.016, -0.008], [0.044, 0.05], [0.074, -0.022], [0.138, 0.007], [0.107, 0.077], [0.192, 0.081]], -0.06, 0.02, -0.018, N, [], 0.02).box(0.12, 0.014, 0.08, 0, 0, 0, P);
const pencil = (h = 0.3, c = Y) => new Model().rod(0.0005, 0.024, 0.05, 0, 0, 0, L, [], 6).rod(0.0005, 0.0085, 0.018, 0, -0.001, 0, N, [], 6).rod(0.024, 0.024, h - 0.09, 0, 0.05, 0, c, [], 6).rod(0.025, 0.025, 0.016, 0, h - 0.04, 0, W, [], 12).rod(0.023, 0.021, 0.026, 0, h - 0.024, 0, P, [], 12);
const phone = () => new Model().box(0.115, 0.225, 0.016, 0, 0.012, 0, N).box(0.1, 0.2, 0.006, 0, 0.0245, 0.008, B).box(0.08, 0.05, 0.006, 0, 0.16, 0.012, W).box(0.08, 0.026, 0.006, 0, 0.12, 0.012, P).box(0.08, 0.026, 0.006, 0, 0.086, 0.012, W).box(0.08, 0.026, 0.006, 0, 0.052, 0.012, W).box(0.14, 0.014, 0.07, 0, 0, 0, W);
function switches() { const m = new Model().box(0.2, 0.2, 0.014, 0, 0.012, 0, L).box(0.22, 0.014, 0.07, 0, 0, 0, N); [[P, 1], [B, -1]].forEach(([c, s], i) => m.box(0.05, 0.034, 0.01, 0, 0.145 - i * 0.055, 0.01, c).rod(0.017, 0.017, 0.01, 0.025, 0.162 - i * 0.055, 0.005, c, [PI / 2, 0, 0], 18).rod(0.017, 0.017, 0.01, -0.025, 0.162 - i * 0.055, 0.005, c, [PI / 2, 0, 0], 18).rod(0.014, 0.014, 0.014, s * 0.025, 0.162 - i * 0.055, 0.01, W, [PI / 2, 0, 0], 18)); return m.box(0.15, 0.008, 0.01, 0, 0.046, 0.008, W).rod(0.014, 0.014, 0.016, 0.03, 0.05, 0.008, N, [PI / 2, 0, 0], 18); }
function store(c = P, k = 3) { const m = new Model(); for (let i = 0; i < k; i++) m.rod(0.082, 0.082, 0.056, 0, i * 0.068, 0, i === 1 ? W : c, [], 28).rod(0.076, 0.076, 0.012, 0, i * 0.068 + 0.056, 0, N, [], 28); return m.box(0.014, 0.01, 0.008, 0.02, 0.022, 0.08, Y).box(0.014, 0.01, 0.008, 0.02, 0.158, 0.08, Y); }
function rack(c = N) { const m = new Model().box(0.13, 0.28, 0.11, 0, 0, 0, c); for (let i = 0; i < 6; i++) { m.box(0.112, 0.034, 0.008, 0, 0.018 + i * 0.043, 0.055, i % 3 === 1 ? L : W).box(0.05, 0.006, 0.006, -0.02, 0.032 + i * 0.043, 0.059, N); [P, Y].forEach((q, j) => m.box(0.009, 0.009, 0.006, 0.028 + j * 0.016, 0.031 + i * 0.043, 0.059, q)); } return m; }
const terminal = () => new Model().box(0.21, 0.15, 0.014, 0, 0.016, 0, N).box(0.21, 0.022, 0.018, 0, 0.156, 0, W).box(0.23, 0.014, 0.07, 0, 0, 0, L).box(0.034, 0.01, 0.006, -0.066, 0.115, 0.009, P, [0, 0, -0.6]).box(0.034, 0.01, 0.006, -0.066, 0.101, 0.009, P, [0, 0, 0.6]).box(0.05, 0.01, 0.006, -0.014, 0.09, 0.009, W).box(0.1, 0.009, 0.006, -0.03, 0.065, 0.009, B).box(0.07, 0.009, 0.006, -0.045, 0.044, 0.009, B);
function cloud(h, c = W) { const p = [[0.052, -0.05, 0.03], [0.07, 0.012, 0.05], [0.045, 0.075, 0.022]], m = new Model().rod(0.006, 0.005, h, 0, 0, 0, N).rod(0.04, 0.036, 0.01, 0, 0, 0, N); for (const [r, x, y] of p) for (const z of [-0.022, 0.022]) m.card(arcPts(x, y, r, 0, 2 * PI, 28), 0, h, z * (r / 0.07), c, [], 0.022); return m.card([[-0.1, 0], [0.118, 0], [0.118, 0.04], [-0.1, 0.05]].map(([x, y]) => [x, y - 0.021]), 0, h, 0, c, [], 0.05); }
function ship() { const m = new Model().card([[-0.15, 0.075], [-0.115, 0], [0.1, 0], [0.165, 0.09], [0.12, 0.075]], 0, 0.004, 0, N, [], 0.085).box(0.24, 0.012, 0.088, -0.02, 0.016, 0, P).box(0.045, 0.085, 0.06, -0.105, 0.078, 0, W).box(0.047, 0.014, 0.062, -0.105, 0.135, 0, N).rod(0.011, 0.011, 0.035, -0.115, 0.163, 0, P); for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - (i === 2 ? 1 : 0); k++) for (const z of [-0.02, 0.02]) m.box(0.05, 0.03, 0.036, -0.045 + i * 0.054, 0.079 + k * 0.031, z, [P, W, L, B, Y][(i * 2 + k * 3 + (z > 0 ? 1 : 0)) % 5]); return m; }
const boxes = () => { const m = new Model(); [[-0.05, 0, P], [0.05, 0, W], [-0.05, 1, B], [0.05, 1, L], [0, 2, P]].forEach(([x, k, c]) => { m.box(0.094, 0.052, 0.07, x, k * 0.055, 0, c); for (let i = 0; i < 5; i++) m.box(0.005, 0.044, 0.004, x - 0.036 + i * 0.018, k * 0.055 + 0.004, 0.036, N); }); return m; };
const lamp = () => new Model().rod(0.05, 0.03, 0.2, 0, 0, 0, W, [], 20).rod(0.043, 0.0385, 0.045, 0, 0.05, 0, P, [], 20).rod(0.0355, 0.032, 0.045, 0, 0.13, 0, P, [], 20).rod(0.045, 0.045, 0.01, 0, 0.2, 0, N, [], 20).rod(0.024, 0.024, 0.038, 0, 0.21, 0, Y).rod(0.036, 0.001, 0.035, 0, 0.248, 0, P, [], 20);

const cart = () => { const m = new Model().box(0.15, 0.01, 0.085, 0, 0.03, 0, W).box(0.15, 0.01, 0.085, 0, 0.105, 0, W); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.008, 0.11, 0.008, x * 0.07, 0.02, z * 0.037, W).rod(0.012, 0.012, 0.008, x * 0.06, 0.012, z * 0.04, N, [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) m.box(0.013, 0.05 + rnd(i) * 0.015, 0.06, -0.055 + i * 0.0155, 0.115, 0, HUES[(i * 3) % 6]).box(0.013, 0.05, 0.06, -0.055 + i * 0.0155, 0.04, 0, HUES[(i * 5 + 1) % 6]); return m; };
const S = {
  shelf: () => shelf(3), shelf2: () => shelf(41, P, D), globe, drawers, papers,
  ladder: () => { const m = shelf(77, L, N); for (const s of [-1, 1]) m.box(0.008, 0.36, 0.01, 0.06 + s * 0.028, 0, 0.115, Y, [-0.17, 0, 0]); for (let i = 0; i < 7; i++) m.box(0.056, 0.007, 0.01, 0.06, 0.03 + i * 0.046, 0.11 - i * 0.0079, Y); return m.put(person(P, N, { arm: 1.3, walk: 0, bun: true }), 0.06, 0.125, 0.105, PI, 0.92); },
  reader: () => { const q = pile(5, 2, 0.17); return q.put(person(P, N, { sit: true, arm: 0.85 }), 0, q.top - 0.012, -0.02).put(openBook(0.62, N), 0, q.top + 0.108, 0.088); },
  books: () => pile(8, 11, 0.16),
  carrier: () => person(W, P, { arm: 0.95, bun: true }).put(pile(5, 5, 0.085), 0, 0.165, 0.09),
  trolley: () => person(D, Y, { arm: 0.7 }).put(cart(), 0, 0, 0.17, PI / 2),
  robot: () => robot(P, W, { wave: true }), robotB: () => robot(W, L, {}), robotC: () => robot(B, W, { arm: 0.9 }).put(chip(), 0, 0.09, 0.115, 0, 0.5),
  pc, chip, gpu, house, painter: () => easel().put(robot(L, W, { arm: 1, walk: 0 }), 0.15, 0, 0.09, -2.3),
  desk: () => new Model().box(0.2, 0.01, 0.1, 0, 0.1, 0.06, W).box(0.01, 0.1, 0.09, -0.09, 0, 0.06, W).box(0.01, 0.1, 0.09, 0.09, 0, 0.06, W).box(0.09, 0.005, 0.06, 0, 0.11, 0.055, N).box(0.09, 0.06, 0.005, 0, 0.112, 0.09, N, [0.25, 0, 0]).box(0.05, 0.075, 0.05, 0, 0, -0.04, P).put(person(P, N, { sit: true, arm: 0.7 }), 0, 0.055, -0.035),
  plan: () => person(P, N, { arm: 1 }).box(0.16, 0.1, 0.006, 0, 0.14, 0.105, W, [-0.35, 0, 0]).box(0.07, 0.04, 0.006, -0.028, 0.18, 0.096, B, [-0.35, 0, 0]).box(0.03, 0.055, 0.006, 0.045, 0.165, 0.1, L, [-0.35, 0, 0]),
  beam: () => new Model().put(robot(P, W, { hat: true, wave: false }), 0, 0, -0.17).put(robot(W, B, { hat: true, walk: -0.3 }), 0, 0, 0.17).box(0.045, 0.035, 0.52, 0.075, 0.13, 0, Y),
  crane, mason: () => wall().put(robot(B, W, { hat: true, arm: 1, walk: 0 }), 0.17, 0, 0.07, -1.9), gears, helper: () => robot(L, W, { hat: true, arm: 0.95 }).box(0.075, 0.05, 0.05, 0, 0.12, 0.1, P),
  browser, cursor, phone, switches, pencil: () => new Model().put(pencil(0.32), 0, 0, 0), drawer: () => person(W, N, { arm: 1 }).put(pencil(0.24, P), 0, 0.05, 0.1), swatch: () => { const m = new Model().box(0.12, 0.014, 0.06, 0, 0, 0, N); [P, Y, W, B, D].forEach((c, i) => m.card(block(0.055, 0.21), 0, 0.02, i * 0.009 - 0.018, c, [0, 0, 0.7 - i * 0.35], 0.007)); return m; },
  store: () => store(P), storeB: () => store(B, 2), rack: () => rack(N), rackB: () => rack(D), terminal, cogs: () => new Model().put(gear(0.085, Y, N, 10), 0, 0.012, 0).box(0.13, 0.014, 0.07, 0, 0, 0, N),
  ship, cloud: () => cloud(0.2), boxes, lamp,
};
// who stands on which ring, in order, and how large; those in WALK look where they are going, the rest turn towards the reader
const RINGS = [
  [1.12, ["shelf", "carrier", "globe", "reader", "shelf2", "trolley", "papers", "drawers", "ladder", "carrier", "books", "globe", "reader"]],
  [1.1, ["robot", "pc", "robotC", "gpu", "painter", "robotB", "house", "chip", "desk", "robotC"]],
  [1.16, ["plan", "beam", "crane", "helper", "mason", "robotB", "gears", "helper"]],
  [1.2, ["browser", "drawer", "cursor", "phone", "pencil", "switches", "swatch"]],
  [1.12, ["store", "rack", "terminal", "storeB", "cogs", "rackB"]],
  [0.98, ["ship", "cloud", "boxes", "lamp"]],
], WALK = new Set(["carrier", "trolley", "robotC", "robotB", "plan", "beam", "helper", "drawer", "ship"]);

const SEEN = PI / 18; // where the camera stands

// The figures of all rings. pose() stands them up on the lifted ring and moves them round it.
export async function buildFigures(st, rings, breathe) {
  const group = new THREE.Group(), mat = st.mat("figure", { tint: true, through: 0.12, tooth: 1.6 }), geos = new Map(), all = [];
  for (const [k, [size, names]] of RINGS.entries()) {
    const r = k === 5 ? 0.205 : rings[k].z + (k ? 0 : -0.01);
    all.push({ r, way: k % 2 ? -1 : 1, list: names.map((name, i) => { const id = name + size; if (!geos.has(id)) geos.set(id, S[name]().done(size)); const m = mesh(geos.get(id), mat); m.visible = false; group.add(m); return { m, a: (i / names.length) * 2 * PI, walk: WALK.has(name), n: i }; }) }); await breathe?.();
  }
  const rot = new THREE.Matrix4(), tip = new THREE.Matrix4(), size = new THREE.Vector3();
  return { group, pose(lift, top, turn, step) {
    all.forEach(({ r, way, list }, k) => { const v = lift[k];
      for (const f of list) {
        const up = clamp(v * 1.7 - 0.5 - 0.2 * rnd(f.n + k * 9)); f.m.visible = up > 0.004; if (!f.m.visible) continue;
        const a = f.a - way * turn, e = smooth(up), over = e + 0.1 * Math.sin(up * PI) * up, x = Math.cos(a) * r, z = Math.sin(a) * r, hop = f.walk ? Math.abs(Math.sin(step * 9 + f.n * 2)) * 0.012 : 0;
        // it folds up from the ring; outwards is the way of the ring's radius
        rot.makeRotationY(f.walk ? (way > 0 ? PI - a : -a) : SEEN + Math.sin(PI / 2 - a - SEEN)); tip.makeRotationAxis(size.set(-Math.sin(a), 0, Math.cos(a)), (1 - over) * 1.25);
        f.m.matrix.multiplyMatrices(tip, rot).scale(size.set(0.6 + 0.4 * e, Math.max(0.02, over), 0.6 + 0.4 * e)).setPosition(x, top[k] + hop, z); f.m.matrixWorldNeedsUpdate = true;
      } });
  } };
}
