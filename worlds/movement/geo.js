// 2D shapes to bevelled solids. Units are millimetres.
import * as THREE from "three";

export const TAU = Math.PI * 2;
const hyp = Math.hypot;

/* ---------- 2D distance functions (negative inside) ---------- */
export const circle = (x, y, r) => (p, q) => hyp(p - x, q - y) - r;
export const capsule = (ax, ay, bx, by, ra, rb = ra) => (p, q) => {
  const vx = bx - ax, vy = by - ay, t = Math.min(1, Math.max(0, ((p - ax) * vx + (q - ay) * vy) / (vx * vx + vy * vy)));
  return hyp(p - ax - vx * t, q - ay - vy * t) - (ra + (rb - ra) * t);
};
export const box = (x, y, w, h, r = 0, rot = 0) => (p, q) => {
  const c = Math.cos(rot), s = Math.sin(rot), X = (p - x) * c + (q - y) * s, Y = -(p - x) * s + (q - y) * c;
  const a = Math.abs(X) - w + r, b = Math.abs(Y) - h + r;
  return hyp(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
};
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const uni = (k, ...f) => (p, q) => f.reduce((d, g) => smin(d, g(p, q), k), 1e3);
export const inter = (k, ...f) => (p, q) => -f.reduce((d, g) => smin(d, -g(p, q), k), 1e3);
export const sub = (k, a, ...f) => (p, q) => -f.reduce((d, g) => smin(d, g(p, q), k), -a(p, q));

/* ---------- contour of a distance function ---------- */
const area = (L) => { let a = 0; for (let i = 0, n = L.length; i < n; i++) { const p = L[i], q = L[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inside = (pt, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

export function contour(f, [x0, y0, x1, y1], h = 0.08, step = 0.09) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = f(x0 + i * h, y0 + j * h) || 1e-7;
  const pts = new Map(), next = new Map();
  const H = (i, j) => { const k = (j * nx + i) * 2; if (!pts.has(k)) { const a = v[j * nx + i], b = v[j * nx + i + 1]; pts.set(k, [x0 + (i + a / (a - b)) * h, y0 + j * h]); } return k; };
  const V = (i, j) => { const k = (j * nx + i) * 2 + 1; if (!pts.has(k)) { const a = v[j * nx + i], b = v[(j + 1) * nx + i]; pts.set(k, [x0 + i * h, y0 + (j + a / (a - b)) * h]); } return k; };
  const link = (a, b) => next.set(a, b);
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = v[j * nx + i] < 0, b = v[j * nx + i + 1] < 0, c = v[(j + 1) * nx + i + 1] < 0, d = v[(j + 1) * nx + i] < 0, m = a | (b << 1) | (c << 2) | (d << 3);
    if (!m || m === 15) continue;
    const B = () => H(i, j), R = () => V(i + 1, j), T = () => H(i, j + 1), L = () => V(i, j);
    // inside kept on the left
    switch (m) {
      case 1: link(B(), L()); break; case 2: link(R(), B()); break; case 4: link(T(), R()); break; case 8: link(L(), T()); break;
      case 3: link(R(), L()); break; case 6: link(T(), B()); break; case 12: link(L(), R()); break; case 9: link(B(), T()); break;
      case 7: link(T(), L()); break; case 14: link(L(), B()); break; case 13: link(B(), R()); break; case 11: link(R(), T()); break;
      case 5: link(B(), L()); link(T(), R()); break; case 10: link(R(), B()); link(L(), T()); break;
    }
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value, L = []; let k = start;
    while (next.has(k)) { L.push(pts.get(k)); const n = next.get(k); next.delete(k); k = n; }
    if (L.length > 8) loops.push(L);
  }
  const e = 1e-3;
  return loops.map((L) => {
    // even spacing, then pull every point exactly on to the edge
    const n = L.length, acc = [0]; for (let i = 0; i < n; i++) acc.push(acc[i] + hyp(L[(i + 1) % n][0] - L[i][0], L[(i + 1) % n][1] - L[i][1]));
    const len = acc[n], m = Math.max(16, Math.round(len / step)), out = [];
    for (let i = 0, k = 0; i < m; i++) {
      const s = (i / m) * len; while (acc[k + 1] < s) k++;
      const t = (s - acc[k]) / Math.max(1e-9, acc[k + 1] - acc[k]), a = L[k], b = L[(k + 1) % n]; let p = a[0] + (b[0] - a[0]) * t, q = a[1] + (b[1] - a[1]) * t;
      for (let r = 0; r < 3; r++) { const d = f(p, q), gx = (f(p + e, q) - f(p - e, q)) / (2 * e), gy = (f(p, q + e) - f(p, q - e)) / (2 * e), g2 = Math.max(0.25, gx * gx + gy * gy); p -= (d * gx) / g2; q -= (d * gy) / g2; }
      out.push([p, q]);
    }
    return out;
  });
}

/* ---------- mesh builder: position, normal, region (0 face, 1 bevel, 2 side) ---------- */
export class Mesher {
  constructor() { this.p = []; this.n = []; this.r = []; this.i = []; }
  v(x, y, z, nx, ny, nz, r) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.r.push(r); return this.r.length - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  add(g, m = null) {
    const o = this.r.length, P = g.attributes.position, N = g.attributes.normal, R = g.attributes.aReg, a = new THREE.Vector3(), nm = m && new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); if (m) a.applyMatrix4(m); this.p.push(a.x, a.y, a.z); a.fromBufferAttribute(N, i); if (m) a.applyMatrix3(nm).normalize(); this.n.push(a.x, a.y, a.z); this.r.push(R.getX(i)); }
    const I = g.index.array; for (let i = 0; i < I.length; i++) this.i.push(I[i] + o);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("aReg", new THREE.Float32BufferAttribute(this.r, 1));
    g.setIndex(this.i); return g;
  }
}
export const merge = (...gs) => { const m = new Mesher(); for (const g of gs) Array.isArray(g) ? m.add(g[0], g[1]) : m.add(g); return m.geo(); };
export const at = (x, y, z = 0, rz = 0) => new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z);

const CREASE = Math.cos(0.62);
// loops: outer counter-clockwise, holes clockwise. bevel: width on the plan; the top edge gets a softly rounded polished chamfer.
export function extrude(loops, z0, z1, { bevel = 0.12, bh = bevel, under = 0, segs = 4, bottom = true, crease = CREASE } = {}) {
  const M = new Mesher(), rings = [];
  for (const L of loops) {
    const n = L.length, seg = [];
    for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = hyp(dx, dy) || 1; seg.push([dy / l, -dx / l]); }
    const info = L.map((p, i) => {
      const a = seg[(i + n - 1) % n], b = seg[i], c = a[0] * b[0] + a[1] * b[1]; let mx = a[0] + b[0], my = a[1] + b[1]; const ml = hyp(mx, my) || 1; mx /= ml; my /= ml;
      const k = Math.min(2.2, 1 / Math.max(0.2, mx * b[0] + my * b[1]));
      return { p, m: [mx * k, my * k], split: c < crease, a, b, s: [mx, my] };
    });
    const prof = []; // [inset, z, nr, nz, region]
    prof.push([0, z0 + under, 1, 0, 2], [0, z1 - bh, 1, 0, 2]);
    if (bevel > 0) for (let s = 0; s <= segs; s++) {
      const t = s / segs, an = 0.3 + (Math.PI / 2 - 0.6) * t; // normal goes from near-side to near-top, never all the way: crisp borders
      const bow = 0.13 * Math.sin(Math.PI * t);
      prof.push([bevel * (t - bow * 0.7), z1 - bh + bh * (t + bow * 0.7), Math.cos(an), Math.sin(an), 1]);
    }
    if (under > 0) prof.unshift([under, z0, 0.707, -0.707, 1], [0, z0 + under, 0.707, -0.707, 1]);
    const pairs = under > 0 ? [[0, 1], [2, 3]] : [[0, 1]]; const base = under > 0 ? 4 : 2; if (bevel > 0) for (let s = 0; s < segs; s++) pairs.push([base + s, base + s + 1]);
    for (const [r0, r1] of pairs) {
      const row = (r, side) => info.map(({ p, m, split, a, b, s }) => { const q = prof[r], nn = split ? (side ? b : a) : s; return M.v(p[0] - m[0] * q[0], p[1] - m[1] * q[0], q[1], nn[0] * q[2], nn[1] * q[2], q[3], q[4]); });
      const lo = [row(r0, 0), row(r0, 1)], hi = [row(r1, 0), row(r1, 1)];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = lo[1][i], B = lo[0][j], C = hi[0][j], D = hi[1][i]; M.tri(A, B, C); M.tri(A, C, D); }
    }
    rings.push({ L, top: info.map(({ p, m }) => [p[0] - m[0] * bevel, p[1] - m[1] * bevel]), bot: info.map(({ p, m }) => [p[0] - m[0] * under, p[1] - m[1] * under]), a: area(L) });
  }
  const outers = rings.filter((r) => r.a > 0), holes = rings.filter((r) => r.a <= 0);
  for (const o of outers) {
    const mine = outers.length === 1 ? holes : holes.filter((h) => inside(h.L[0], o.L));
    const cap = (key, z, nz) => {
      const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y)), all = [o, ...mine], faces = THREE.ShapeUtils.triangulateShape(V(o[key]), mine.map((h) => V(h[key])));
      const ids = all.flatMap((r) => r[key].map(([x, y]) => M.v(x, y, z, 0, 0, nz, 0)));
      for (const [a, b, c] of faces) { const A = [a, b, c].map((k) => M.p.slice(ids[k] * 3, ids[k] * 3 + 2)), cr = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[1][1] - A[0][1]) * (A[2][0] - A[0][0]); cr * nz > 0 ? M.tri(ids[a], ids[b], ids[c]) : M.tri(ids[a], ids[c], ids[b]); }
    };
    cap("top", z1, 1); if (bottom) cap("bot", z0, -1);
  }
  return M.geo();
}
export const solid = (f, bb, z0, z1, o = {}) => extrude(contour(f, bb, o.h, o.step), z0, z1, o);
export const ring = (x, y, r, n = 72, cw = false) => Array.from({ length: n }, (_, i) => { const a = (cw ? -i : i) / n * TAU; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
export const arcs = (r) => Math.max(20, Math.min(220, Math.round(r * 40)));
export const disc = (r, z0, z1, o = {}, hole = 0) => extrude([ring(0, 0, r, arcs(r)), ...(hole ? [ring(0, 0, hole, arcs(hole) , true)] : [])], z0, z1, o);

// Profile of [r, z] points turned around z. Goes from the outside bottom to the top centre.
export function lathe(prof, n = 64) {
  const M = new Mesher(), seg = [];
  for (let i = 0; i < prof.length - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dz = prof[i + 1][1] - prof[i][1], l = hyp(dr, dz) || 1; seg.push([dz / l, -dr / l]); }
  seg.forEach((s, i) => {
    const mixN = (j) => { const t = seg[j]; if (!t) return s; const c = t[0] * s[0] + t[1] * s[1]; if (c < 0.86) return s; const x = t[0] + s[0], z = t[1] + s[1], l = hyp(x, z); return [x / l, z / l]; };
    const na = mixN(i - 1), nb = mixN(i + 1), reg = Math.abs(s[1]) > 0.96 ? 0 : Math.abs(s[1]) < 0.3 ? 2 : 1, rows = [[prof[i], na], [prof[i + 1], nb]].map(([p, q]) => Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * TAU, c = Math.cos(a), d = Math.sin(a); return M.v(p[0] * c, p[0] * d, p[1], q[0] * c, q[0] * d, q[1], reg); }));
    for (let k = 0; k < n; k++) { M.tri(rows[0][k], rows[0][k + 1], rows[1][k + 1]); M.tri(rows[0][k], rows[1][k + 1], rows[1][k]); }
  });
  return M.geo();
}

/* ---------- wheels ---------- */
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
// Slim watch teeth with an ogive tip. wheel = many teeth, drives leaves of a pinion.
export function toothLoop(z, m, { add = 0.95, ded = 1.25, w = 0.235, tip = 0.1 } = {}) {
  const R = (z * m) / 2, T = TAU / z, L = [];
  const ra = R + m * add, rd = R - m * ded;
  for (let i = 0; i < z; i++) {
    const a = i * T, P = (r, k) => L.push(pol(r, a + T * k));
    P(rd, -w - 0.03); P(R, -w);
    P(R + m * add * 0.42, -w * 0.83); P(R + m * add * 0.76, -w * 0.52); P(ra, -tip * 0.45); P(ra, tip * 0.45); P(R + m * add * 0.76, w * 0.52); P(R + m * add * 0.42, w * 0.83);
    P(R, w); P(rd, w + 0.03);
  }
  return L;
}
export const PINION = { add: 0.62, ded: 1.45, w: 0.165, tip: 0.13 };
const rotL = (L, a) => { const c = Math.cos(a), s = Math.sin(a); return L.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
// Windows between spokes, with rounded inner corners.
export function windows(r0, r1, n, spoke, { taper = 0.75, k = 0.22, step = 0.08, swirl = 0 } = {}) {
  const half = Math.PI / n;
  const f = inter(k, (p, q) => hyp(p, q) - r1, (p, q) => r0 - hyp(p, q), (p, q) => {
    const r = hyp(p, q), a = Math.atan2(q, p) + swirl * (r - r0) / (r1 - r0), w = spoke * (1 + (taper - 1) * (r - r0) / (r1 - r0));
    return Math.max(-(half + a), a - half) * r * Math.cos(Math.max(0, Math.min(1.2, half - Math.abs(a)))) + w * 0.5 + (r < 0.01 ? 9 : 0);
  });
  const g = (p, q) => { const a = Math.atan2(q, p); return Math.abs(a) > half * 1.6 + Math.abs(swirl) ? 1 : f(p, q); };
  const L = contour(g, [-r1, -r1 - 0.1, r1 + 0.1, r1 + 0.1], 0.05, step).filter((l) => l.length > 12)[0];
  if (!L) return [];
  const cw = [...L].reverse();
  return Array.from({ length: n }, (_, i) => rotL(cw, (i / n) * TAU));
}
export function wheel(z, m, th, { spokes = 5, spoke = 0.42, rim = 0.42, hub = 0.8, bore = 0.2, bevel = 0.035, wbevel = 0.07, tooth, swirl = 0, taper = 0.7 } = {}) {
  const R = (z * m) / 2, r1 = R - m * 1.25 - rim;
  return extrude([toothLoop(z, m, tooth), ...(spokes ? windows(hub, r1, spokes, spoke, { swirl, taper }) : []), ring(0, 0, bore, 24, true)], -th / 2, th / 2, { bevel: bevel, segs: 2 });
}
export const pinion = (z, m, z0, z1) => extrude([toothLoop(z, m, PINION)], z0, z1, { bevel: 0.03, segs: 2 });

// Flat ribbon standing on edge along a spiral. Attribute aS = 0 inside .. 1 outside; shape is made in the vertex shader.
export function spiral(turns, w, h, per = 90) {
  const N = Math.round(turns * per), p = [], n = [], s = [], r = [], ix = [];
  // corners: [radial, z]
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], nn = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let i = 0; i <= N; i++) for (let k = 0; k < 4; k++) for (const e of [c[k], c[(k + 1) % 4]]) { p.push(e[0] * w / 2, e[1] * h / 2, 0); n.push(nn[k][0], 0, nn[k][1]); s.push(i / N); r.push(k % 2 ? 2 : 0); }
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 8 + k * 2, b = a + 1, d = a + 8, e = a + 9; ix.push(a, b, e, a, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 1)); g.setAttribute("aReg", new THREE.Float32BufferAttribute(r, 1)); g.setIndex(ix); return g;
}
// Box ribbon along a plan curve, standing on edge (springs, tape).
export function band(pts, w, z0, z1, closed = false) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hyp(dx, dy) || 1, ww = typeof w === "function" ? w(i / (n - 1)) : w; L.push([pts[i][0] - (dy / l) * ww / 2, pts[i][1] + (dx / l) * ww / 2]); R.push([pts[i][0] + (dy / l) * ww / 2, pts[i][1] - (dx / l) * ww / 2]); }
  return extrude([[...R, ...L.reverse()]], z0, z1, { bevel: 0.02, segs: 1 });
}
export const bez = (a, b, c, d, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return [0, 1].map((k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); });

/* ---------- small parts ---------- */
export function screw(r = 0.7, h = 0.4, slot = 0.13) {
  const half = (s) => { const L = [], n = 40, a0 = Math.asin(slot / r); for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI - 2 * a0) * i / n; L.push([s * r * Math.cos(a), s * r * Math.sin(a)]); } return L; };
  return merge(extrude([half(1)], -h * 0.45, 0, { bevel: r * 0.13, bh: r * 0.1, segs: 4, bottom: false }), extrude([half(-1)], -h * 0.45, 0, { bevel: r * 0.13, bh: r * 0.1, segs: 4, bottom: false }), disc(r, -h, -h * 0.4, { bevel: 0.01, segs: 1 }));
}
export const jewel = (r, bore = 0.14) => {
  const p = [[r, -0.3], [r, -0.06]]; for (let i = 1; i <= 5; i++) { const a = (i / 5) * 1.2; p.push([r - 0.1 * (1 - Math.cos(a)) , -0.06 + 0.06 * Math.sin(a)]); }
  const rc = r * 0.52; p.push([rc, 0.0]); for (let i = 1; i <= 7; i++) { const t = i / 7; p.push([rc + (bore - rc) * t, -0.17 * Math.sin(t * Math.PI / 2)]); } p.push([bore, -0.4]);
  return lathe(p, 56);
};
export const chaton = (r0, r1) => lathe([[r1, -0.35], [r1, -0.05], [r1 - 0.05, 0], [r0 + 0.07, 0], [r0, -0.07], [r0, -0.35]], 64);
export const arbor = (z0, z1, r, tip = 0.09) => lathe([[tip, z0], [tip, z0 + 0.35], [r, z0 + 0.4], [r, z1 - 0.4], [tip, z1 - 0.35], [tip, z1 - 0.03], [tip - 0.03, z1], [0, z1]], 28);

/* ---------- lettering cut into metal: exact distance field, + inside, in mm ---------- */
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
  for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; const r = q - v[i]; d[q] = r * r + f[v[i]]; }
}
function edt(g, w, h) {
  const m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
}
// lines: [{ text, font (at 100px), size (mm em), y (mm, baseline), track }]. Channel per line (max 2). Returns texture and size in mm.
export function engrave(lines, wmm, hmm, W) {
  const H = Math.round((W * hmm) / wmm), out = new Uint16Array(W * H * 4), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d", { willReadFrequently: true }), widths = [];
  lines.forEach((l, ch) => {
    const s = W / wmm / (l.span ?? 1); // each line has its own scale, so small letters get as many points as large ones
    c.fillStyle = "#000"; c.fillRect(0, 0, W, H); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fontKerning = "normal";
    const op = l.opsz ?? 20, z = (l.size * s) / op; // drawn at its optical size and enlarged, so the thin strokes are thick enough to cut
    c.save(); c.translate(W / 2, H / 2 - l.y * s); c.scale(z, z); c.font = l.font.replace("$", `${op}px`); c.letterSpacing = `${(l.track ?? 0) * op}px`; c.fillText(l.text, ((l.track ?? 0) * op) / 2, 0); widths.push((c.measureText(l.text).width * z) / s); c.restore();
    const px = c.getImageData(0, 0, W, H).data, o = new Float64Array(W * H), n = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) { const a = px[i * 4] / 255; if (a <= 0) { o[i] = 1e20; n[i] = 0; } else if (a >= 1) { o[i] = 0; n[i] = 1e20; } else { const d = 0.5 - a; o[i] = d > 0 ? d * d : 0; n[i] = d < 0 ? d * d : 0; } }
    edt(o, W, H); edt(n, W, H);
    const f = new Float32Array(W * H), t = new Float32Array(W * H); for (let i = 0; i < W * H; i++) f[i] = (Math.sqrt(n[i]) - Math.sqrt(o[i])) / s;
    for (let r = 0; r < (l.soft ?? 5); r++) { for (let i = 2; i < W * H - 2; i++) t[i] = (f[i - 2] + f[i + 2] + 4 * (f[i - 1] + f[i + 1]) + 6 * f[i]) / 16; for (let i = 2 * W; i < W * H - 2 * W; i++) f[i] = (t[i - 2 * W] + t[i + 2 * W] + 4 * (t[i - W] + t[i + W]) + 6 * t[i]) / 16; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, d = f[i]; out[((H - 1 - y) * W + x) * 4 + ch] = THREE.DataUtils.toHalfFloat(Math.max(-1, Math.min(1, d))); }
  });
  if (lines.length < 2) for (let i = 0; i < W * H; i++) out[i * 4 + 1] = THREE.DataUtils.toHalfFloat(-1);
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return { tex: t, w: wmm, h: hmm, widths };
}
