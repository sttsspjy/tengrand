// Every shape in LOUD is the same ribbon of slats laid along a path. A form writes the pose of slats [i0, i1).
import { N, S } from "./rig.js";

const TAU = Math.PI * 2;
export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const smooth = (t) => ((t = clamp01(t)), t * t * (3 - 2 * t));
export const mix = (a, b, t) => a + (b - a) * t;
export const settle = (t) => ((t = clamp01(t)), t * t * t * (t * (6 * t - 15) + 10));

// ---- frames: where a form stands (rotation about its own origin, then scale, then position)
export function frame(x, y, z, yaw, pitch, roll, s = 1) {
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
  // R = Ry(yaw) Rx(pitch) Rz(roll); +z of the form points at the visitor when all are 0; pitch > 0 looks down
  return { x, y, z, s, m: [a * e + b * d * f, -a * f + b * d * e, b * c, c * f, c * e, -d, -b * e + a * d * f, b * f + a * d * e, a * c] };
}
// two frames after one another, and the way back
export const after = (A, B) => { const a = A.m, b = B.m, m = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]); return { x: A.x + A.s * (a[0] * B.x + a[1] * B.y + a[2] * B.z), y: A.y + A.s * (a[3] * B.x + a[4] * B.y + a[5] * B.z), z: A.z + A.s * (a[6] * B.x + a[7] * B.y + a[8] * B.z), s: A.s * B.s, m }; };
export const back = (A) => { const a = A.m, m = [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]], k = -1 / A.s; return { x: k * (m[0] * A.x + m[1] * A.y + m[2] * A.z), y: k * (m[3] * A.x + m[4] * A.y + m[5] * A.z), z: k * (m[6] * A.x + m[7] * A.y + m[8] * A.z), s: 1 / A.s, m }; };
const _q = [0, 0, 0, 1];
function quat(X, Y, Z) {
  const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], t = m00 + m11 + m22;
  let s;
  if (t > 0) { s = 0.5 / Math.sqrt(t + 1); _q[3] = 0.25 / s; _q[0] = (m21 - m12) * s; _q[1] = (m02 - m20) * s; _q[2] = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); _q[3] = (m21 - m12) / s; _q[0] = 0.25 * s; _q[1] = (m01 + m10) / s; _q[2] = (m02 + m20) / s; }
  else if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); _q[3] = (m02 - m20) / s; _q[0] = (m01 + m10) / s; _q[1] = 0.25 * s; _q[2] = (m12 + m21) / s; }
  else { s = 2 * Math.sqrt(1 + m22 - m00 - m11); _q[3] = (m10 - m01) / s; _q[0] = (m02 + m20) / s; _q[1] = (m12 + m21) / s; _q[2] = 0.25 * s; }
  return _q;
}
const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
const cross = (a, b, o) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; return o; };
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
function rotM(m, v) { const x = v[0], y = v[1], z = v[2]; v[0] = m[0] * x + m[1] * y + m[2] * z; v[1] = m[3] * x + m[4] * y + m[5] * z; v[2] = m[6] * x + m[7] * y + m[8] * z; }

// x: along the slat (length). t: along the ribbon. The slat stands across the ribbon, turned about x by pitch.
// (px,py,pz) is the foot of the slat, off moves it along x by a fraction of its length.
function put(o, i, F, px, py, pz, x, t, pitch, off, L, D, T, bend, open, edge, energy, lean = 0, outer = open, curl = 0, taper = 0, wavy = 0) {
  X[0] = x[0]; X[1] = x[1]; X[2] = x[2]; norm(X);
  if (lean) { // blades lying over, like shingles
    const k = t[0] * X[0] + t[1] * X[1] + t[2] * X[2];
    Y[0] = t[0] - X[0] * k; Y[1] = t[1] - X[1] * k; Y[2] = t[2] - X[2] * k; norm(Y);
    const c = Math.cos(lean), s = Math.sin(lean);
    for (let q = 0; q < 3; q++) X[q] = X[q] * c + Y[q] * s;
  }
  const k = t[0] * X[0] + t[1] * X[1] + t[2] * X[2];
  Y[0] = t[0] - X[0] * k; Y[1] = t[1] - X[1] * k; Y[2] = t[2] - X[2] * k; norm(Y);
  cross(X, Y, Z);
  if (pitch) {
    const c = Math.cos(pitch), s = Math.sin(pitch);
    for (let q = 0; q < 3; q++) { const y = Y[q], z = Z[q]; Y[q] = y * c + z * s; Z[q] = z * c - y * s; }
  }
  px += X[0] * off * L; py += X[1] * off * L; pz += X[2] * off * L;
  const m = F.m, s = F.s, a = i * S;
  o[a] = F.x + s * (m[0] * px + m[1] * py + m[2] * pz);
  o[a + 1] = F.y + s * (m[3] * px + m[4] * py + m[5] * pz);
  o[a + 2] = F.z + s * (m[6] * px + m[7] * py + m[8] * pz);
  rotM(m, X); rotM(m, Y); rotM(m, Z);
  const q = quat(X, Y, Z);
  o[a + 3] = q[0]; o[a + 4] = q[1]; o[a + 5] = q[2]; o[a + 6] = q[3];
  o[a + 7] = L * s; o[a + 8] = D * s; o[a + 9] = T * s; o[a + 10] = bend; o[a + 11] = open; o[a + 12] = edge; o[a + 13] = energy; o[a + 14] = outer; o[a + 15] = curl; o[a + 16] = taper; o[a + 17] = wavy;
}

// ---- where each slat sits on its winding: a point on the axis, the frame of the turn, and the angle counted from the first turn.
// Moves between two instruments blend this, so the ribbon stays a coil all the way.
let W = null;
export const winding = (buf, write) => { W = buf; write(); W = null; };
const wX = [0, 0, 0], wY = [0, 0, 0], wZ = [0, 0, 0];
function turn(i, F, cx, cy, cz, e1, e2, th) {
  if (!W) return;
  const m = F.m, s = F.s, k = i * 8;
  for (let q = 0; q < 3; q++) { wX[q] = e1[q]; wY[q] = e2[q]; }
  cross(wX, wY, wZ); rotM(m, wX); rotM(m, wY); rotM(m, wZ);
  W[k] = F.x + s * (m[0] * cx + m[1] * cy + m[2] * cz); W[k + 1] = F.y + s * (m[3] * cx + m[4] * cy + m[5] * cz); W[k + 2] = F.z + s * (m[6] * cx + m[7] * cy + m[8] * cz);
  const q = quat(wX, wY, wZ); W[k + 3] = q[0]; W[k + 4] = q[1]; W[k + 5] = q[2]; W[k + 6] = q[3]; W[k + 7] = th;
}
const E1 = [1, 0, 0], E2 = [0, 1, 0], E3 = [0, 0, 1];
const qmul = (o, a, b) => { const [x, y, z, w] = a, [p, q, r, s] = b; o[0] = w * p + x * s + y * r - z * q; o[1] = w * q - x * r + y * s + z * p; o[2] = w * r + x * q - y * p + z * s; o[3] = w * s - x * p - y * q - z * r; return o; };
const qrot = (o, a, v) => { const [x, y, z, w] = a, [p, q, r] = v, c = y * r - z * q + w * p, d = z * p - x * r + w * q, e = x * q - y * p + w * r; o[0] = p + 2 * (y * e - z * d); o[1] = q + 2 * (z * c - x * e); o[2] = r + 2 * (x * d - y * c); return o; };
const nl = (o, a, b, e) => { const g = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; let l = 0; for (let c = 0; c < 4; c++) { o[c] = a[c] + (g * b[c] - a[c]) * e; l += o[c] * o[c]; } l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) o[c] *= l; return o; };
const side = () => ({ q: [0, 0, 0, 1], l: [0, 0, 0, 1], v: [0, 0, 0], t: 0, r: 0 }), sA = side(), sB = side(), tq = [0, 0, 0, 1], tv = [0, 0, 0], zq = [0, 0, 0, 1];
function local(o, P, WP, i, lead) { // the slat as seen from its own place on the winding
  const k = i * S, w = i * 8;
  tq[0] = -WP[w + 3]; tq[1] = -WP[w + 4]; tq[2] = -WP[w + 5]; tq[3] = WP[w + 6];
  o.q[0] = WP[w + 3]; o.q[1] = WP[w + 4]; o.q[2] = WP[w + 5]; o.q[3] = WP[w + 6];
  tv[0] = P[k] - WP[w]; tv[1] = P[k + 1] - WP[w + 1]; tv[2] = P[k + 2] - WP[w + 2]; qrot(o.v, tq, tv);
  o.r = Math.hypot(o.v[0], o.v[1]); let d = o.r > 1e-3 ? Math.atan2(o.v[1], o.v[0]) - WP[w + 7] : 0; d -= TAU * Math.round(d / TAU); o.t = WP[w + 7] + d;
  const h = -o.t / 2; zq[2] = Math.sin(h); zq[3] = Math.cos(h); zq[0] = zq[1] = 0;
  qmul(o.l, zq, tq); tv[0] = 0; const q = [P[k + 3], P[k + 4], P[k + 5], P[k + 6]]; qmul(o.l, [...o.l], q); o.t += lead;
}
// from: end of the ribbon that starts. spread: how much later the other end follows. belly: the coil opens a little on the way.
// parts: the ribbon is cut in that many equal lengths, each with its own count of turns. each: how far every part has come (0..1).
export function rewind(o, A, WA, B, WB, p, { from = 0, spread = 0.3, belly = 0, lift = 0, parts = 1, order = 1, ease = settle, each = null, rigid = false } = {}) {
  const q = [0, 0, 0, 1], l = [0, 0, 0, 1], n = N / parts; let lead = 0, part = -1;
  for (let i = 0; i < N; i++) {
    const g = Math.floor(i / n), k = i * S, w = i * 8;
    if (g !== part) { part = g; let m = 0, c = 0; for (let j = g * n; j < (g + 1) * n; j += 8, c++) m += WA[j * 8 + 7] - WB[j * 8 + 7]; lead = TAU * Math.round(m / c / TAU); }
    const a = parts > 1 ? (order > 0 ? 1 - g / (parts - 1) : g / (parts - 1)) : Math.abs(i / (N - 1) - from), e = each ? each[g] : ease(clamp01((p - a * spread) / (1 - spread)));
    if (!rigid && e <= 0) { for (let c = 0; c < S; c++) o[k + c] = A[k + c]; continue; }
    if (!rigid && e >= 1) { for (let c = 0; c < S; c++) o[k + c] = B[k + c]; continue; }
    const E = rigid ? ease(p) : e; // rigid: the axis turns as one piece while the ribbon rewinds round it
    local(sA, A, WA, i, 0); local(sB, B, WB, i, lead);
    const up = Math.sin(Math.PI * e), r = mix(sA.r, sB.r, e) + belly * up, t = mix(sA.t, sB.t, e);
    nl(q, sA.q, sB.q, E); nl(l, sA.l, sB.l, e);
    tv[0] = Math.cos(t) * r; tv[1] = Math.sin(t) * r; tv[2] = mix(sA.v[2], sB.v[2], e); qrot(tv, q, tv);
    o[k] = mix(WA[w], WB[w], E) + tv[0]; o[k + 1] = mix(WA[w + 1], WB[w + 1], E) + tv[1]; o[k + 2] = mix(WA[w + 2], WB[w + 2], E) + tv[2] + lift * up;
    zq[0] = zq[1] = 0; zq[2] = Math.sin(t / 2); zq[3] = Math.cos(t / 2); qmul(q, [...q], zq); qmul(q, [...q], l);
    for (let c = 0; c < 4; c++) o[k + 3 + c] = q[c];
    for (let c = 7; c < S; c++) o[k + c] = mix(A[k + c], B[k + c], e);
    const end = Math.min(i - g * n, (g + 1) * n - 1 - i); if (end < 4) { const f = 1 - Math.min(1, 6 * e * (1 - e)) * (1 - end / 4); o[k + 8] *= f; o[k + 9] *= f; } // no blunt ends while it winds
  }
}

// ---- sound: a low standing note plus travelling pulses. a runs 0 (throat) to 1 (lip).
const NONE = [], RE = 0.5; // RE: quieter edges where slats stand as close as in the signal ring
export function wave(pulses, a, w = 0.075) {
  let b = 0;
  for (const p of pulses) { const d = (a - p.a) / w; if (d * d < 12) b += p.k * Math.exp(-d * d); }
  return b;
}

// Turns a blade standing at angle th so that the visitor sees the same width of its face wherever it stands. c: how much, and which face.
export const CAM = 5 / Math.tan((26 * Math.PI) / 360);
const shown = (F, c) => { const m = F.m, d = [-F.x, -F.y, CAM - F.z], v = [0, 1, 2].map((k) => m[k] * d[0] + m[k + 3] * d[1] + m[k + 6] * d[2]); return (th) => c - Math.atan((Math.cos(th) * v[1] - Math.sin(th) * v[0]) / v[2]); };

const x = [0, 0, 0], t = [0, 0, 0];
// ---- the horn. Lip at z = 0 of its frame, throat behind it.
export function horn(o, i0, i1, F, p, time, pulses = NONE) {
  const n = i1 - i0;
  const { turns = 8.4, r0 = 0.5, r1 = 3.2, len = 9, k = 2.5, zk = 1, L0 = 0.3, L1 = 1.45, D0 = 0.26, D1 = 0.72, T = 0.045, pitch = 0, bend = 0, th0 = 0, breath = 0.02, note = 0.22, throat = 0.03, dir = 1, openK = 1.6, back = 0 } = p;
  const mx = p.mx ?? 1, my = p.my ?? 1, tail = p.tail ?? 0, lean = p.lean ?? 0, cup = p.cup ?? 0, wv = p.wv ?? 0, wl = p.wl ?? 26, wr = p.wr ?? 2.4, a0 = p.a0 ?? 0, a1 = p.a1 ?? 1, dens = p.dens ?? 1, flare = p.flare ?? 0.03, edge = p.edge ?? 1, edgeT = p.edgeT ?? edge;
  const prof = p.round ? (a) => mix(Math.pow(a, k), Math.pow(Math.sin(a * Math.PI * 0.5), 1.7), p.round) : (a) => Math.pow(a, k);
  const mp = p.mp ?? 0, md = p.md ?? 0, sh = p.sh ?? 0, show = shown(F, p.sc ?? 0.66), face = shown(F, 0.66), cl = p.cl ?? 0, pitch0 = p.pitch0 ?? pitch, fold = p.fold ?? 0;
  for (let i = i0; i < i1; i++) {
    const j = i - i0, rim = j < mp; // rim: the first mp slats are the ring of the mouthpiece
    const q0 = mix(a0, a1, mp ? Math.max(0, j - mp) / (n - 1 - mp) : j / (n - 1)), a9 = dens === 1 ? q0 : Math.pow(q0, dens), step = rim ? TAU / (mp - md) : (TAU * turns * (a1 - a0) * (dens === 1 ? 1 : dens * Math.pow(Math.max(q0, 1e-3), dens - 1))) / n; let th = th0 + dir * TAU * turns * a9 + (rim ? (dir * TAU * (j - mp)) / (j < 36 ? 36 : j < md ? md - 36 : mp - md) : 0);
    const a = cl > 0 ? mix(a9, Math.min(1, (a9 * turns) / (turns - 1)), cl) : a9; // cl: the last turn closes on itself, so the mouth is one clean round
    const w = Math.sin(TAU * (note * time - a * 1.15)) * (0.25 + 0.75 * a), b = pulses.length ? wave(pulses, a) : 0;
    const e = wv > 0 ? settle((wv - 0.3 * (1 - a)) / 0.7) : 0, g = (a - 0.5) / 0.24, G = e > 0 ? Math.exp(-g * g) : 0;
    const pa = prof(a), r = (mix(r0 + (r1 - r0) * pa, 0.3 + wr * G, e) + cup * Math.exp(-((a / 0.1) ** 2))) * (1 + breath * 0.35 * w + flare * b);
    const dr = mix(((r1 - r0) * (prof(Math.min(1, a + 0.01)) - prof(Math.max(0, a - 0.01)))) / 0.02, (-2 * g / 0.24) * wr * G, e), dz = mix(len * zk * Math.pow(Math.max(a, 1e-3), zk - 1), wl, e);
    const z = mix(-len * (1 - Math.pow(a, zk)), -wl * (1 - a), e) + breath * 1.4 * w * a + 0.28 * b * a;
    const tl = tail > 0 ? 0.02 + 0.98 * settle((i1 - 1 - i) / tail) : 1;
    const open = mix(back || throat + (1 - throat) * Math.pow(a, openK), 0.9, e);
    const pl = p.plug ? mix(1, Math.max(e, smooth((a * turns) / 0.7)), p.plug) : 1; // the first slats close the throat
    let R = r, Z1 = z + (mp ? 0.45 * Math.exp(-((a / 0.05) ** 2)) : 0), sl = -dr / dz, pt = mix(1.45, mix(mix(pitch0, pitch, smooth(a * 1.7 - 0.6)), sh > 0 ? show(th) : 0, sh) * (1 + 0.16 * w * (breath / 0.02) + 0.5 * b), pl), off = mix(0, 0.5, pl), op = open, bd = bend * (1 + 0.5 * w), ln = lean;
    let L = mix(5 * r0, mix(L0 + (L1 - L0) * a, 0.35 + 1.0 * G, e), pl) * (1 + breath * 1.6 * w + 0.16 * b) * tl, D = mix(Math.max(D0, 3 * r0), D0 + (D1 - D0) * a, pl) * tl, Th = Math.min(T, (r + 0.3 * L0) * step * 0.36);
    if (p.iris) { // blades reaching in behind the mouthpiece, so the bore ends in the dark
      const q = Math.exp(-(((a - p.iris) / 0.08) ** 4)), l = r + 0.4;
      if (q > 0.002) { off = mix(off * L, 0.05 - r / 2, q); L = mix(L, l, q); off /= L; D = mix(D, 0.62, q); pt = mix(pt, -1.35, q); op = mix(op, 0.03, q); ln *= 1 - q; }
    }
    if (rim) { // a dark floor of md blades, then the ring itself
      const fl = j < 36; R = fl ? 0 : p.rim; Z1 = -len + (fl ? -0.12 : -0.32); sl = 0; pt = fl ? 0.12 : j < md ? Math.PI / 2 : mix(0.12, shown(F, 0.45)(th), sh); off = 0.5; L = fl ? p.rim * 1.45 : j < md ? 0.56 : p.rimL; D = fl ? 0.42 : j < md ? 0.2 : 0.62; op = j < md ? 0 : 1; bd = j < md ? 0 : 0.16; ln = 0; Th = Math.min(0.034, p.rim * step * 0.8);
    }
    const c = Math.cos(th), s = Math.sin(th), v = R * TAU * turns * dir;
    x[0] = c * mx; x[1] = s * my; x[2] = sl;
    t[0] = -s * v * mx + c * dr; t[1] = c * v * my + s * dr; t[2] = dz;
    let tp = 0;
    if (fold > 0) { // shut, three blades lie together as one leaf: sixteen leaves to a round
      const g = Math.floor(j / 3), h = th0 + dir * (TAU / 16) * (g + 0.5 * Math.floor(g / 16)), q = j % 3, e = h + (q - 1) * 0.012; th = mix(th, e + TAU * Math.round((th - e) / TAU), fold);
      if (q) { R *= 1 - 0.1 * fold; L *= 1 - 0.06 * fold; }
    }
    if (rim && j >= 36 && j < md) { x[0] = x[1] = 0; x[2] = 1; off = 0; } // a dark sleeve, so nothing shows between the blades of the ring
    if (fold > 0) { // shut: the blades lie forward over each other and close to a point
      const ang = fold * (Math.PI / 2 + Math.asin(Math.min(0.9, (R * 0.97) / L))), cf = Math.cos(ang), sf = Math.sin(ang), h = Math.max(0, 1 - fold * 1.2);
      x[0] *= cf; x[1] *= cf; x[2] = sl * h + sf; t[2] *= h; t[0] = mix(t[0], -s * v, fold); t[1] = mix(t[1], c * v, fold);
      tp = -0.9 * fold; bd = mix(bd, p.belly ?? 0.5, fold); ln *= 1 - fold;
    }
    turn(i, F, 0, 0, Z1, E1, E2, th);
    put(o, i, F, c * R * mx, s * R * my, Z1, x, t, pt, off, L, D, Th, bd, op, mix(mix(edgeT, edge, smooth(a * 1.6)) * (rim ? (j < md ? 0 : 1.25) : 1), RE, 0), b * (0.4 + 0.6 * op), ln, p.out === undefined ? op : mix(op, 1, p.out), 0, tp);
  }
}

// ---- a small horn of 144 slats laid as staves, five closed rings from the neck to the lip
const HR = [16, 20, 26, 34, 48], HF = [0, 0.26, 0.5, 0.7, 0.87, 1], HP = HR.flatMap((n, g) => Array.from({ length: n }, (_, j) => ({ g, th: TAU * (g + j / n), n })));
// draw: 1 is the long horn, near 0 the same rings lying flat as a rosette
export function petals(o, i0, F, p, time, pulses = NONE) {
  const len = p.len * (p.draw ?? 1), at = (f, b) => [-len * (1 - Math.pow(f, 0.7)), (0.1 + 0.9 * Math.pow(f, mix(1.15, 2.5, clamp01((p.draw ?? 1) * 1.4)))) * smooth(f * 9 + 0.12) * (1 + 0.05 * b)];
  const ends = HF.map((f) => at(f, wave(pulses, f, 0.16) + p.breath * Math.sin(TAU * (0.2 * time - f)) * f));
  for (let j = 0; j < 144; j++) {
    const { g, th, n } = HP[j], lap = Math.min(0.012, 0.03 * ends[g][1]), A = [ends[g][0], ends[g][1] + lap], B = [ends[g + 1][0], ends[g + 1][1] - (g < 4 ? lap : 0)], // each ring lies over the one behind it
      c = Math.cos(th), s = Math.sin(th), dz = B[0] - A[0], dr = B[1] - A[1], L = Math.hypot(dz, dr), M = at((HF[g] + HF[g + 1]) / 2, 0), sag = ((M[1] - (A[1] + B[1]) / 2) * dz - (M[0] - (A[0] + B[0]) / 2) * dr) / L;
    x[0] = (c * dr) / L; x[1] = (s * dr) / L; x[2] = dz / L; t[0] = -s; t[1] = c; t[2] = 0;
    const zm = (A[0] + B[0]) / 2, rm = (A[1] + B[1]) / 2, tw = p.tw * mix(2.6, 1, clamp01((p.draw ?? 1) * 1.6));
    turn(i0 + j, F, 0, 0, zm, E1, E2, th);
    put(o, i0 + j, F, c * rm, s * rm, zm, x, t, Math.PI / 2 + tw, 0, L * 1.04, (TAU * rm * 1.32) / n, p.T, (4 * sag) / L, [0, 0, 0.02, 0.12, 0.5][g], [0.5, 0.6, 0.75, 0.9, 1][g], wave(pulses, HF[g + 1], 0.12), 0, 0.75, 1 / rm, (B[1] - A[1]) / (B[1] + A[1]));
  }
}

// ---- ear trumpet: one long tube of staves, wide at the ear it holds out to you, narrow at the listener's end; the narrow end runs past a reel.
// Seven lengths of the ribbon: five make the tube (0 is the bell, 4 the tip), two make the reel. Each length can be moved on its own.
const TR = [[72, 72], [36, 36, 36, 36], [36, 36, 36, 36], [36, 36, 36, 36], [36, 36, 36, 36]]; // staves per ring
const TF = [0, 0.085, 0.19, 0.265, 0.335, 0.4, 0.46]; for (let k = 1; k <= 12; k++) TF.push(0.46 + (0.54 * k) / 12);
export function makeTrumpet(P, R1, reel) {
  // a smooth line through the points, walked in even steps, with a frame carried along it
  const pt = (q) => { const n = P.length - 1, i = Math.min(n - 1, Math.floor(q * n)), t = q * n - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); };
  const raw = [], M = 600; let len = 0; for (let i = 0; i <= M; i++) { const q = pt(i / M); if (i) len += Math.hypot(q[0] - raw[i - 1].q[0], q[1] - raw[i - 1].q[1], q[2] - raw[i - 1].q[2]); raw.push({ q, len }); }
  const at = (f) => { const l = clamp01(f) * len; let a = 0, b = M; while (b - a > 1) { const m = (a + b) >> 1; raw[m].len <= l ? (a = m) : (b = m); } const w = (l - raw[a].len) / (raw[b].len - raw[a].len || 1); return [0, 1, 2].map((k) => mix(raw[a].q[k], raw[b].q[k], w)); };
  const rad = (f) => 0.13 + (R1 - 0.13) * Math.pow(Math.max(0, 1 - f / 0.7), 2.7) + 0.16 * smooth((f - 0.93) / 0.07) + 0.012 * smooth((f - 0.3) / 0.3);
  // draw: 1 is the whole tube; near 0 it has slid together like a travelling cup, ring inside ring
  const stations = (draw = 1) => { const st = []; let W0 = null; // stations, twice as many as rings: ends and middles
  for (let k = 0; k <= (TF.length - 1) * 2; k++) {
    const f = k % 2 ? (TF[(k - 1) / 2] + TF[(k + 1) / 2]) / 2 : TF[k / 2], p = at(f * draw), a = at(f * draw - 0.012), b = at(f * draw + 0.012), T = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], U = [0, 0, 0], W2 = [0, 0, 0]; norm(T); // T looks towards the bell
    cross(W0 ?? [0.1, 1, 0.1], T, U); norm(U); cross(T, U, W2); W0 = W2; st.push({ p, T, U, W: W2, r: rad(f), f });
  }
  return st; };
  const seg = []; let ring = 0; // where each length of the tube stands
  TR.forEach((rs, k) => { const f0 = TF[ring], f1 = TF[ring + rs.length]; ring += rs.length; const p = at(k ? (f0 + f1) / 2 : f0), a = at(k ? f0 : 0), b = at(k ? f1 : 0.02), T = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; norm(T); seg.push({ x: p[0], y: p[1], z: p[2], yaw: Math.atan2(T[0], T[2]), pit: -Math.asin(T[1]), s: 1, T }); });
  // the reel touches the tube from below, once
  const q = at(reel.at), d = at(reel.at + 0.01), e = at(reel.at - 0.01), tx = d[0] - e[0], ty = d[1] - e[1], l = Math.hypot(tx, ty), g = reel.r + rad(reel.at) + reel.gap, c = { x: q[0] + (ty / l) * g, y: q[1] - (tx / l) * g, z: q[2] + (reel.dz ?? 0), yaw: reel.yaw ?? 0, pit: reel.pit ?? 0, s: 1 };
  seg.push(c, { ...c }); return { st: stations(), stations, seg, R: reel.r, len };
}
// only: just this length. to: the length of the ribbon it is written into.
export function trumpet(o, G, F, time, pulses = NONE, only = -1, to = only, draw = 1) {
  const st = draw < 1 ? G.stations(draw) : G.st;
  const M = N / 7, sh = only < 0 ? 0 : (to - only) * M;
  let i = 0, ring = 0;
  for (let k = 0; k < 5; k++) for (const n of TR[k]) {
    const r = ring++; if (only >= 0 && only !== k) { i += n; continue; }
    const A = st[r * 2 + 2], C = st[r * 2 + 1], B = st[r * 2], w = 0.012 * Math.sin(TAU * (0.2 * time + C.f * 1.4)) * (1 - C.f), b = pulses.length ? wave(pulses, C.f) : 0, gr = 1 + w + 0.05 * b, lap = Math.min(0.012, C.r * 0.02); // each ring lies over the next one, like roof tiles, and its staves run on from it
    for (let j = 0; j < n; j++, i++) {
      const I = i + sh, th = TAU * (r + j / n), c = Math.cos(th), s = Math.sin(th), e = [0, 0, 0], h = [0, 0, 0], m = [0, 0, 0], y = [0, 0, 0];
      for (let q = 0; q < 3; q++) { const ra = A.U[q] * c + A.W[q] * s, rb = B.U[q] * c + B.W[q] * s, rc = C.U[q] * c + C.W[q] * s; e[q] = A.p[q] + ra * (A.r * gr + lap); h[q] = B.p[q] + rb * (B.r * gr - (r ? lap : 0)); m[q] = C.p[q] + rc * C.r * gr; y[q] = -rc; t[q] = -C.U[q] * s + C.W[q] * c; }
      for (let q = 0; q < 3; q++) x[q] = h[q] - e[q]; const L = Math.hypot(x[0], x[1], x[2]); let sag = 0; for (let q = 0; q < 3; q++) sag += (m[q] - (e[q] + h[q]) / 2) * y[q];
      turn(I, F, C.p[0], C.p[1], C.p[2], C.U, C.W, th);
      const lip = r === 0 ? 1 : 0, inn = [0.42, 0.1, 0.02][r] ?? 0;
      put(o, I, F, (e[0] + h[0]) / 2, (e[1] + h[1]) / 2, (e[2] + h[2]) / 2, x, t, Math.PI / 2 - 0.24, 0, L * 1.09, (TAU * C.r * 1.34) / n, r < 5 ? 0.036 : 0.028, (-4 * sag) / L, inn, lip ? 1 : 0.92, b, 0, 0.82, 1 / C.r, (B.r - A.r) / (B.r + A.r) * 0.96);
    }
  }
  if (only < 0 || only > 4) reelOf(o, G, F, time, pulses, only, sh, draw);
}
function reelOf(o, G, F, time, pulses, only, sh, draw) { // a clean closed rim, the tape wound inside it, three equal spokes, a round hub
  const g0 = G.seg[5], g1 = G.seg[0], q1 = 1 - draw, R = G.R, c0 = { x: mix(g0.x, g1.x - g1.T[0] * 0.9, q1), y: mix(g0.y, g1.y - g1.T[1] * 0.9, q1), z: mix(g0.z, g1.z - g1.T[2] * 0.9, q1), yaw: mix(g0.yaw, g1.yaw, q1), pit: mix(g0.pit, g1.pit, q1) }, spin = -time * 0.24, f = after(F, frame(c0.x, c0.y, c0.z, c0.yaw, c0.pit, 0)), b = pulses.length ? wave(pulses, 1.05, 0.12) : 0;
  const lay = (i, th, r0, r1, z, D, T, pt, open, edge) => { const c = Math.cos(th), s = Math.sin(th); x[0] = c; x[1] = s; x[2] = 0; t[0] = -s; t[1] = c; t[2] = 0; turn(i, f, 0, 0, z, E1, E2, th); put(o, i, f, c * r0, s * r0, z, x, t, pt, 0.5, r1 - r0, D, T, 0, open, edge, b, 0, open); };
  if (only !== 6) for (let j = 0; j < 144; j++) lay(720 + sh + j, spin + (TAU * j) / 144, R * 0.7, R, 0, 0.3, 0.026, 0.62, 0.9, 1);
  if (only !== 5) for (let j = 0; j < 144; j++) {
    const i = 864 + sh + j;
    if (j < 36) { lay(i, spin + (TAU * j) / 36, R * 0.1, R * 0.27, 0.02, 0.26, 0.02, 0.62, 0.8, 1); continue; }
    const q = j - 36, a = spin + (TAU * Math.floor(q / 36)) / 3 + TAU / 4, r = mix(R * 0.27, R * 0.72, (q % 36) / 35), c = Math.cos(a), s = Math.sin(a); // a spoke is a ladder of short blades
    x[0] = -s; x[1] = c; x[2] = 0; t[0] = c; t[1] = s; t[2] = 0; turn(i, f, 0, 0, 0, E1, E2, a);
    put(o, i, f, c * r, s * r, 0, x, t, 0.62, 0, R * 0.15, 0.24, 0.02, 0, 0.8, 1, b, 0, 0.8);
  }
}

// ---- bell: a cord of small plates, a loop, six rings of staves, their lining, a clapper. Origin: where the cord leaves the picture.
const BELL = [[0, 0.02], [0.03, 0.3], [0.09, 0.46], [0.2, 0.56], [0.4, 0.62], [0.6, 0.69], [0.78, 0.81], [0.91, 1.0], [1, 1.2]];
const spline = (z) => { for (let k = 1; k < BELL.length; k++) if (z <= BELL[k][0]) { const A = BELL[Math.max(0, k - 2)], B = BELL[k - 1], C = BELL[k], D = BELL[Math.min(BELL.length - 1, k + 1)], h = C[0] - B[0], q = (z - B[0]) / h, m0 = ((C[1] - A[1]) / (C[0] - A[0] || 1)) * h, m1 = ((D[1] - B[1]) / (D[0] - B[0])) * h; return (2 * q ** 3 - 3 * q * q + 1) * B[1] + (q ** 3 - 2 * q * q + q) * m0 + (3 * q * q - 2 * q ** 3) * C[1] + (q ** 3 - q * q) * m1; } return 1.2; };
const BH = 1.9;
// One blade runs from the shoulder to the lip. Its curve is the best cubic through the outline above.
const STAVE = (() => {
  const z0 = 0.06, A = [z0 * BH, spline(z0)], B = [BH, spline(1)], L = Math.hypot(B[0] - A[0], B[1] - A[1]), dz = (B[0] - A[0]) / L, dr = (B[1] - A[1]) / L; let aa = 0, ab = 0, bb = 0, ay = 0, by = 0;
  for (let i = 0; i <= 60; i++) { const z = mix(z0, 1, i / 60), pz = z * BH - A[0], pr = spline(z) - A[1], k = (pz * dz + pr * dr) / L - 0.5, y = (pr * dz - pz * dr) / L, u = (4 * k * k - 1) / 4, v = (4 * k * k - 1) * k; aa += u * u; ab += u * v; bb += v * v; ay += u * y; by += v * y; } // y: outwards
  const q = aa * bb - ab * ab; return { A, B, L, dz, dr, b2: (ay * bb - by * ab) / q, b3: (by * aa - ay * ab) / q };
})();
const nC = 120, nK = 34, nO = 108, nI = 90, nH = 54, nR = 144, nP = 64, nX = N - nC - nK - nO - nI - nH - nR - nP;
export function bell(o, F, p, time, pulses = NONE) {
  const Lc = p.cord ?? 4.6, y0 = -TAU - nC * 0.12, V = STAVE;
  for (let i = 0; i < N; i++) {
    let j = i;
    if (j < nC) { // cord
      const a = j / (nC - 1), th = y0 + j * 0.12, c = Math.cos(th), s = Math.sin(th), y = mix(0.6, -Lc + 0.34, a);
      x[0] = c; x[1] = 0; x[2] = s; t[0] = 0; t[1] = -1; t[2] = 0;
      turn(i, F, 0, y, 0, E1, E3, th);
      put(o, i, F, 0, y, 0, x, t, 0, 0, 0.11, 0.11, 0.02, 0, 1, 1, 0); continue;
    }
    if ((j -= nC) < nK) { // loop
      const a = j / nK, ph = TAU * (a + 0.25), c = Math.cos(ph), s = Math.sin(ph), R = 0.15;
      x[0] = c; x[1] = s; x[2] = 0; t[0] = -s; t[1] = c; t[2] = 0;
      turn(i, F, 0, -Lc + 0.17 + s * R, 0, E1, E3, -TAU + TAU * a);
      put(o, i, F, c * (R - 0.045), -Lc + 0.17 + s * (R - 0.045), 0, x, t, 0, 0.5, 0.09, 0.12, 0.012, 0, 0.9, 1, 0); continue;
    }
    if ((j -= nK) < nH) { // crown: a small dome over the upper ends of the staves
      const th = TAU * (j / nH), c = Math.cos(th), s = Math.sin(th), z1 = 0.1 * BH, r1 = spline(0.1) - 0.035, r0 = 0.03, dz = z1, dr = r1 - r0, L = Math.hypot(dz, dr);
      x[0] = (c * dr) / L; x[1] = -dz / L; x[2] = (s * dr) / L; t[0] = -s; t[1] = 0; t[2] = c;
      turn(i, F, 0, -Lc - z1 / 2, 0, E1, E3, th);
      put(o, i, F, (c * (r0 + r1)) / 2, -Lc - z1 / 2, (s * (r0 + r1)) / 2, x, t, Math.PI / 2 - 0.1, 0, L, (TAU * (r0 + r1) * 0.5 * 1.25) / nH, 0.014, 0.62, p.sheen, 0.55, 0, 0, p.sheen, 2.4, 0.86); continue;
    }
    if ((j -= nH) < nO + nI + nX) { // staves from shoulder to lip, and the dark lining inside them
      const out = j < nO, n = out ? nO : j < nO + nI ? nI : nX, q = out ? j : j < nO + nI ? j - nO : j - nO - nI, th = TAU * (1 + q / n + (out ? 0 : 1)), c = Math.cos(th), s = Math.sin(th), in_ = out ? 0 : j < nO + nI ? 0.05 : 0.075, b = pulses.length ? wave(pulses, 0.6, 0.3) : 0;
      const zm = (V.A[0] + V.B[0]) / 2, rm = (V.A[1] + V.B[1]) / 2 - in_;
      x[0] = c * V.dr; x[1] = -V.dz; x[2] = s * V.dr; t[0] = -s; t[1] = 0; t[2] = c;
      turn(i, F, 0, -Lc - zm, 0, E1, E3, th);
      put(o, i, F, c * rm * (1 + 0.012 * b), -Lc - zm, s * rm * (1 + 0.012 * b), x, t, out ? Math.PI / 2 - 0.16 : Math.PI / 2, 0, V.L * (out ? 1 : 0.985), (TAU * rm * (out ? 1.3 : 1.25)) / n, out ? 0.024 : 0.01, -V.b2, out ? p.sheen : 0.07, out ? 0.85 : 0, out ? b : 0, 0, out ? p.sheen : 0.07, out ? 1 / rm : 0, (V.B[1] - V.A[1]) / (V.B[1] + V.A[1]), -V.b3); continue;
    }
    if ((j -= nO + nI + nX) < nR) { // the lip: one clean bright round
      const th = TAU * (3 + j / nR), c = Math.cos(th), s = Math.sin(th), r = V.B[1] + 0.012;
      x[0] = c * 0.9; x[1] = -0.44; x[2] = s * 0.9; t[0] = -s; t[1] = 0; t[2] = c;
      turn(i, F, 0, -Lc - BH, 0, E1, E3, th);
      put(o, i, F, c * r, -Lc - BH - 0.015, s * r, x, t, Math.PI / 2, 0, 0.085, (TAU * r * 1.5) / nR, 0.03, 0, 1, 1, 0, 0, 1, 0); continue;
    }
    j -= nR; { // clapper: a small ball of fins on a stem
      const stem = 18, a = (j - stem) / (nP - stem - 1), th = TAU * 3 * (j / nP), c = Math.cos(th), s = Math.sin(th);
      x[0] = c; x[1] = 0; x[2] = s; t[0] = 0; t[1] = -1; t[2] = 0;
      const sw = p.clap ?? 0, y = j < stem ? mix(-0.5, -BH * 0.93, j / stem) : -BH * 0.93 - 0.4 * a, r = j < stem ? 0.04 : 0.03 + 0.2 * Math.sqrt(Math.max(0, 1 - (2 * a - 1) ** 2)), cx = sw * -y * 0.5;
      turn(i, F, cx, -Lc + y, 0, E1, E3, th);
      put(o, i, F, cx, -Lc + y, 0, x, t, 0, 0, 2 * r, 1.7 * r, j < stem ? 0.05 : 0.0075, 0, j < stem ? 0.3 : 0.6, j < stem ? 0.4 : 0.3, 0);
    }
  }
}

// ---- lips: a megaphone whose last turn is a mouth. Every slat spans from the opening to the outline of the lips.
const lipIn = (c, s, op, o) => { const h = Math.pow(Math.abs(s), 0.72); o[0] = 2.02 * c; o[1] = s > 0 ? h * (0.1 + 0.72 * op) * (1 - 0.1 * Math.exp(-((c / 0.2) ** 2))) : -h * (0.12 + 1.06 * op); return o; };
const lipOut = (c, s, op, o) => { // cupid's bow above, one full curve below
  const up = s > 0, a = Math.abs(s), k = Math.abs(c);
  o[0] = 2.62 * c * (1 - 0.04 * a);
  o[1] = up ? Math.pow(a, 0.95) * (0.1 + 0.72 * op) + 0.86 * Math.pow(a, 1.3) * (1 + 0.16 * Math.exp(-(((k - 0.27) / 0.2) ** 2)) - 0.22 * Math.exp(-((c / 0.13) ** 2))) : -(Math.pow(a, 0.8) * (0.12 + 1.06 * op) + 1.06 * Math.pow(a, 1.05));
  return o;
};
const LT = new Float32Array(257);
export function lips(o, F, p, time, pulses = NONE) {
  const op = p.open, T = 1007 / 168, I = [0, 0], O = [0, 0], I2 = [0, 0], O2 = [0, 0];
  // even spacing along the middle of the lips, whatever the mouth is doing
  let l = 0, ox = 0, oy = 0;
  for (let k = 0; k <= 256; k++) { const f = (TAU * k) / 256, c = Math.cos(f), s = Math.sin(f); lipIn(c, s, op, I); lipOut(c, s, op, O); const mx = (I[0] + O[0]) / 2, my = (I[1] + O[1]) / 2; if (k) l += Math.hypot(mx - ox, my - oy); LT[k] = l; ox = mx; oy = my; }
  const even = (th) => { const w = Math.floor(th / TAU), q = (th / TAU - w) * l; let a = 0, b = 256; while (b - a > 1) { const m = (a + b) >> 1; LT[m] <= q ? (a = m) : (b = m); } return TAU * (w + (a + (q - LT[a]) / (LT[b] - LT[a] || 1)) / 256); };
  for (let i = 0; i < N; i++) {
    const a = i / (N - 1), th = p.th0 + TAU * T * (a - 1), d = T * (1 - a), g = clamp01((d - 1) / (T - 1)); // d: turns back from the lip; the first whole turn is the mouth itself
    const m = 1 - smooth((d - 1) / 3.2), last = 1, b = pulses.length ? wave(pulses, a, 0.12) : 0;
    const place = (ang, I, O) => {
      const e = m > 0 ? mix(ang, even(ang), m) : ang, c = Math.cos(e), s = Math.sin(e), r = mix(1.5, -0.3, Math.pow(g, 0.8)), w = 0.97 - 0.55 * g;
      lipIn(c, s, op, I); lipOut(c, s, op, O);
      const c0 = Math.cos(ang), s0 = Math.sin(ang);
      I[0] = mix(r * c0, I[0], m); I[1] = mix(r * s0 * 0.86 - 0.1, I[1], m); if (d > 1) { O[0] *= w; O[1] *= w; } // the funnel behind stays inside the outline of the lips
    };
    place(th, I, O); place(th + 0.02, I2, O2);
    const L = Math.hypot(O[0] - I[0], O[1] - I[1]), corner = mix(1, smooth((L - 0.3) / 0.75), m), z = -2.3 * Math.pow(g, 1.3) - (d > 1.002 ? 0.34 : 0) + 0.22 * b * (1 - g);
    x[0] = O[0] - I[0]; x[1] = O[1] - I[1]; x[2] = -0.34 * L;
    t[0] = I2[0] + O2[0] - I[0] - O[0]; t[1] = I2[1] + O2[1] - I[1] - O[1]; t[2] = 0;
    turn(i, F, 0, 0, z, E1, E2, th);
    const lit = mix(0.72, 1, smooth(0.5 - 0.8 * Math.sin(th))) * mix(0.75, 1, corner); // the upper lip leans out of the light
    put(o, i, F, I[0], I[1], z, x, t, mix(0.25, p.pitch ?? 0.42, corner), 0.5, L * last, mix(0.24, 0.62, corner) * last, 0.029, 0.1, mix(1, 0.01, smooth(d / 2.2)), lit * mix(1, 0.12, d > 1.002 ? 1 : 0), b, 0, mix(1, 0.02, smooth(d / 2.2)));
  }
}

// ---- signal ring: a crown of blades whose lengths follow one moving signal: three broad peaks of unequal height and one fine ripple.
export const signal = (th, t) => {
  const e = th + t * 0.22, p = 0.5 + 0.5 * Math.cos(3 * e), q = 0.5 + 0.5 * Math.cos(e - 1.1 - t * 0.09);
  return 0.1 + (0.32 + 0.68 * q) * p * p * (3 - 2 * p) + 0.035 * Math.sin(17 * th - t * 1.3) * (0.4 + p);
};
// Each layer is one closed round of the ribbon and says the same thing a moment after the layer before it.
export function ring(o, F, p, time, pulses = NONE) {
  const LN = [240, 336, 432]; // blades per round, so that they stand equally close everywhere
  for (let i = 0; i < N; i++) {
    const lay = i < 240 ? 0 : i < 576 ? 1 : 2, a = (i - [0, 240, 576][lay]) / LN[lay], th = p.th0 + TAU * (lay + a), c = Math.cos(th), s = Math.sin(th);
    let v = signal(th - lay * p.delay, time);
    if (p.touch) { const d = ((((th - p.touch.th) % TAU) + TAU * 1.5) % TAU) - Math.PI; v += p.touch.k * Math.exp(-((d / 0.42) ** 2)); }
    const b = pulses.length ? wave(pulses, (lay + 0.5) / 3, 0.2) : 0, r = p.r + p.gap * lay, up = p.rise - p.lean * lay, cu = Math.cos(up), su = Math.sin(up);
    x[0] = c * cu; x[1] = s * cu; x[2] = su; t[0] = -s; t[1] = c; t[2] = 0;
    const L = 0.16 + p.amp * v * (1 + 0.22 * b) * (1 - (p.less ?? 0) * lay);
    turn(i, F, 0, 0, -lay * p.drop, E1, E2, th);
    put(o, i, F, c * r, s * r, -lay * p.drop, x, t, p.pitch, 0.5, L, p.depth, p.T, p.bend ?? 0, p.open ?? 0.8, 1, b, 0, 1);
  }
}
