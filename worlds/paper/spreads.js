// The pop-ups after the hero. Each returns { group, pose(phi, info) } in the frame of its own opening (see fold.js).
import * as THREE from "three";
import { T, V, poly, rect, pathOf, arcPts, sheet, finish, mesh, put, vfold, clamp, lerp, smooth, smoother, span } from "./fold.js";

const PI = Math.PI, P2 = PI * 2, D = PI / 180;
const Zm = V(0, 0, -1), Up = V(0, 1, 0);
const roundRect = (x0, y0, x1, y1, r) => [...arcPts(x1 - r, y1 - r, r, 0, PI / 2, 10), ...arcPts(x0 + r, y1 - r, r, PI / 2, PI, 10), ...arcPts(x0 + r, y0 + r, r, PI, PI * 1.5, 10), ...arcPts(x1 - r, y0 + r, r, PI * 1.5, P2, 10)];
const circ = (x, y, r, n = 72) => arcPts(x, y, r, 0, P2 - P2 / n, n - 1);

// Pieces that lie on the pages, drawn in plan (x to the right, y away from us) and split at the gutter.
const clipX = (pts, sg, g = 0.002) => { const o = [], k = g * sg, ins = (p) => (p[0] - k) * sg >= 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (ins(p)) o.push(p); if (ins(p) !== ins(q)) { const t = (k - p[0]) / (q[0] - p[0]); o.push([k, p[1] + (q[1] - p[1]) * t]); } }); return o; };
function onPages(st, group, outlines, mat, { t = 0.01, y = 0 } = {}) {
  const M = [-1, 1].map((sg) => { const sh = outlines.map((p) => clipX(p, sg)).filter((p) => p.length > 2).map((p) => poly(p)); if (!sh.length) return null; const m = mesh(sheet(sh, { t }), st.mat(mat)); group.add(m); return m; });
  const o = V(); const run = (phi) => { const s = Math.sin(phi / 2), k = Math.cos(phi / 2); M.forEach((m, i) => { if (!m) return; const sg = i ? 1 : -1, n = V(-sg * k, s, 0); put(m, o.copy(n).multiplyScalar(y + t / 2), V(s, sg * k, 0), Zm, n); }); }; run.M = M.filter(Boolean); return run;
}
// A strip along a glue line that leaves the gutter at alpha; tapered ends, like a real glue tab.
const strip = (alpha, z0, sg, a, b, w0, w1, taper = 0) => { const S = Math.sin(alpha) * sg, C = Math.cos(alpha), at = (u, v) => [S * u + C * sg * v, -(z0 + C * u) + Math.sin(alpha) * v]; return [at(a, w0), at(b, w0), at(b - taper, w1), at(a + taper, w1)]; };

// Many equal pieces in one draw.
export class Many {
  constructor(geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); geo.setAttribute("aTint", this.tint); this.M = new THREE.Matrix4(); }
  set(i, o, a, b, c) { this.M.makeBasis(a, b, c).setPosition(o); this.m.setMatrixAt(i, this.M); }
  done() { this.m.instanceMatrix.needsUpdate = true; }
}

// ---- quote: an accordion fan, half glued to each page, that opens into a horn ----
export function buildHorn(st, { scale = 1 } = {}) {
  const N = 40, F = N * 2, S = 22, group = new THREE.Group();
  const L = 1.86 * scale, r0 = 0.05, Rm = 1.13 * scale;
  const vpf = (S + 1) * 4 + 4, pos = new Float32Array(F * vpf * 3), nor = new Float32Array(F * vpf * 3), uv = new Float32Array(F * vpf * 2), side = new Float32Array(F * vpf), idx = [];
  // centre line of the bell: straight throat, then the flare curls over
  const prof = []; for (let i = 0; i <= S; i++) { const s = i / S, a = s ** 1.15; prof.push([r0 + (Rm - r0) * (0.2 * a + 0.8 * a ** 3.5), L * (1 - (1 - a) ** 1.4) * (1 - 0.08 * a ** 7)]); }
  const len = [0]; for (let i = 1; i <= S; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  for (let f = 0; f < F; f++) { const b = f * vpf;
    for (let i = 0; i <= S; i++) for (let e = 0; e < 2; e++) { const a = b + i * 2 + e, c = a + (S + 1) * 2, w = prof[i][0] * (P2 / F) * 1.3; side[a] = 0; side[c] = 1; for (const q of [a, c]) { uv[q * 2] = f * 0.13 + e * w; uv[q * 2 + 1] = len[i]; } }
    for (let i = 0; i < S; i++) { const a = b + i * 2, c = a + (S + 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, c, c + 2, c + 1, c + 1, c + 2, c + 3); }
    const q = b + (S + 1) * 4; for (let k = 0; k < 4; k++) side[q + k] = 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
  }
  const g = new THREE.BufferGeometry(); const A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k)); A("position", pos, 3); A("normal", nor, 3); A("uv", uv, 2); A("aSide", side, 1); g.setIndex(idx);
  g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const m = mesh(g, st.mat("horn", { through: 0.5, tooth: 1.5 })); group.add(m);
  const crease = new Float32Array((F + 1) * (S + 1) * 3);
  const fn = new Float32Array(F * (S + 1) * 3), mt = V(), O = V(), ax = V(), qv = V(), t = V(), acr = V(), al = V(), n = V(), p0 = V(), p1 = V(), p2 = V();
  return { group, pose(phi, { time, hand, still, loud = 1 }) {
    const open = clamp(phi / PI), dw = PI / N; // azimuth of one facet when fully open
    const tilt = lerp(38, 50, open) * D; ax.set(0, Math.cos(tilt), Math.sin(tilt)); qv.set(0, Math.sin(tilt), -Math.cos(tilt)); O.set(0, -0.05, -0.62 * scale);
    // each end of the fan is glued to its page, so the fan opens no further than the pages allow
    const inside = (om) => { for (const q of [S, S >> 1]) { const [r, z] = prof[q]; if (Math.atan2(r * 1.14 * Math.sin(om), ax.y * z + qv.y * r * Math.cos(om) + O.y) > phi / 2 - 0.02) return false; } return true; };
    let lim = 0; const dst = PI / 60; while (lim < PI * open && inside(lim + dst)) lim += dst;
    if (lim < PI * open) { let hi = Math.min(lim + dst, PI * open); for (let i = 0; i < 7; i++) { const mid = (lim + hi) / 2; if (inside(mid) || open > 0.9) lim = mid; else hi = mid; } }
    const e = clamp(lerp(lim / PI, open, smooth((open - 0.5) / 0.2)), 0.004, 1);
    let w = 0; const press = smooth((open - 0.72) / 0.22), kp = Math.cos(phi / 2), sp = Math.sin(phi / 2);
    for (let j = 0; j <= F; j++) { const om = (j - F / 2) * dw * e, co = Math.cos(om), si = Math.sin(om), rg = j & 1 ? -1 : 1;
      for (let i = 0; i <= S; i++) { const [r, z] = prof[i], s = i / S;
        // a pleat keeps its width: what it loses in angle it gains in depth
        const breathe = still ? 0 : 0.055 * s * s * Math.sin(time * 1.15 - s * 5.2) + (hand.x - 0.5) * -0.05 * s * s;
        const half = r * dw, d = Math.sqrt(Math.max(1.72 + breathe * 3 - e * e, 0.05)) * half, R = r * (1 + breathe * 0.35) + rg * d * 0.5, zz = z - rg * d * 0.2 * s;
        let px = ax.x * zz + qv.x * R * co + si * R, py = ax.y * zz + qv.y * R * co, pz = ax.z * zz + qv.z * R * co;
        // the lowest pleats meet the page: they are pressed flat on it and glued, they do not pass through it
        if (press > 0) { const sg = px < 0 ? -1 : 1, d = -kp * px * sg + sp * (py + O.y), m0 = 0.02 + (rg > 0 ? 0.014 : 0), q = (d - m0) / 0.03, up = d < m0 - 0.2 ? m0 - d : q > 6 ? 0 : 0.03 * Math.log(1 + Math.exp(-q)); px -= kp * sg * up * press; py += sp * up * press; }
        crease[w++] = px; crease[w++] = py; crease[w++] = pz; } }
    const at = (o, j, i) => { const k = (j * (S + 1) + i) * 3; return o.set(crease[k] + O.x, crease[k + 1] + O.y, crease[k + 2] + O.z); };
    const pa = pos, na = nor, h = T * 0.42 * clamp(open * 3, 0.1, 1);
    for (let f = 0; f < F; f++) { const b = f * vpf;
      for (let i = 0; i <= S; i++) {
        at(p0, f, i); at(p1, f + 1, i); acr.subVectors(p1, p0); at(p2, f, Math.min(i + 1, S)); al.copy(p2); at(p2, f, Math.max(i - 1, 0)); al.sub(p2); at(p2, f + 1, Math.min(i + 1, S)); al.add(p2); at(p2, f + 1, Math.max(i - 1, 0)); al.sub(p2);
        n.crossVectors(acr, al).normalize(); const fk = (f * (S + 1) + i) * 3; fn[fk] = n.x; fn[fk + 1] = n.y; fn[fk + 2] = n.z;
      } }
    for (let f = 0; f < F; f++) { const b = f * vpf;
      for (let i = 0; i <= S; i++) {
        at(p0, f, i); at(p1, f + 1, i); at(p2, f, Math.min(i + 1, S)); al.copy(p2); at(p2, f, Math.max(i - 1, 0)); al.sub(p2); const fk = (f * (S + 1) + i) * 3; n.set(fn[fk], fn[fk + 1], fn[fk + 2]);
        for (let q = 0; q < 2; q++) { const p = q ? p1 : p0, nk = (((f + (q ? 1 : -1) + F) % F) * (S + 1) + i) * 3; mt.set(n.x + fn[nk], n.y + fn[nk + 1], n.z + fn[nk + 2]); const ml = mt.length(); if (ml < 0.35) mt.copy(n); else mt.multiplyScalar(Math.min(2 / (ml * ml), 2.2)); const a = (b + i * 2 + q) * 3, c = a + (S + 1) * 6;
          pa[a] = p.x + mt.x * h; pa[a + 1] = p.y + mt.y * h; pa[a + 2] = p.z + mt.z * h; na[a] = n.x; na[a + 1] = n.y; na[a + 2] = n.z;
          pa[c] = p.x - mt.x * h; pa[c + 1] = p.y - mt.y * h; pa[c + 2] = p.z - mt.z * h; na[c] = -n.x; na[c + 1] = -n.y; na[c + 2] = -n.z;
          if (i === S) { t.copy(al).normalize(); for (const [o, sg] of [[0, 1], [2, -1]]) { const k = (b + (S + 1) * 4 + q + o) * 3; pa[k] = p.x + mt.x * h * sg; pa[k + 1] = p.y + mt.y * h * sg; pa[k + 2] = p.z + mt.z * h * sg; na[k] = t.x; na[k + 1] = t.y; na[k + 2] = t.z; } } }
      } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  } };
}

// ---- about: two families of slotted planes, the sliceform; opening the page shears them apart ----
export function buildSlices(st, { scale = 1 } = {}) {
  const group = new THREE.Group(), R = 1.02 * scale, m = 11, gap = (2 * R) / m, cy = R * 0.74, q0 = R * 0.72, A = [], B = [], z0 = -q0 * 1.414 + 0.05;
  for (let i = 0; i < m; i++) { const d = (i + 0.5) * gap - R, r = Math.sqrt(R * R - d * d); if (r < 0.1) continue;
    let pts; const yb = -0.01, foot = cy - yb < r;
    if (!foot) pts = circ(0, cy, r, 110);
    else { // cut flat where it stands in the page; the outermost feet are the ones glued to the two pages
      const a0 = -Math.asin((cy - yb) / r); pts = arcPts(0, cy, r, a0, PI - a0, 100); }
    const g = sheet(poly(pts), { t: T * 0.85 }), a = mesh(g, st.mat("slice", { through: 0.8 })), b = mesh(g, st.mat("slice", { through: 0.8 })); group.add(a, b); A.push([a, d + q0]); B.push([b, d + q0]); }
  // a foot that stands up out of the gutter inside the ball and carries it while the pages move
  const post = mesh(sheet(poly(rect(-0.34, -0.01, 0.34, 0.6))), st.mat("slice")); group.add(post);
  const o = V(), X = V(1, 0, 0), Zn = V(0, 0, -1);
  return { group, pose(phi) {
    const f = vfold(phi, PI / 4), nA = f.aL.clone().cross(f.c), nB = f.aR.clone().cross(f.c); put(post, o.set(0, 0, z0 + q0 * 1.414), Zn, Up, X);
    for (const [q, d] of A) { o.set(0, 0, z0).addScaledVector(f.aR, d).addScaledVector(f.aL, q0); put(q, o, f.aL, f.c, nA); }
    for (const [q, d] of B) { o.set(0, 0, z0).addScaledVector(f.aL, d).addScaledVector(f.aR, q0); put(q, o, f.aR, f.c, nB); }
  } };
}
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);

// ---- skills: six rings in steps, one half on each page; the open one rises on two pleated legs that stand on the fold ----
export function buildRings(st) {
  const group = new THREE.Group(), n = 6, R = 1.62, w = 0.258, rings = [], gp = 0.001, LIFT = 0.42, step = 0.185, rest = 0.1, PAN = 6;
  for (let k = 0; k < n; k++) { const ro = R - k * w, ri = k === n - 1 ? 0 : ro - w + 0.036, mat = st.mat("ring" + k, { crease: 1 });
    const half = (sg) => { const a0 = sg > 0 ? -PI / 2 : PI / 2; const out = arcPts(gp * sg, 0, ro, a0, a0 + PI, 96); return poly(ri ? [...out, ...arcPts(gp * sg, 0, ri, a0 + PI, a0, 96)] : out); };
    const Rr = mesh(sheet(half(1), { t: 0.02 }), mat), L = mesh(sheet(half(-1), { t: 0.02 }), mat); group.add(L, Rr);
    // a wall under the rim: two flanges square to the fold line carry each ring at rest
    rings.push({ L, R: Rr, mat, z: ri ? (ro + ri) / 2 : 0.12, w: ri ? ro - ri - 0.05 : 0.2 }); }
  const legs = new Many(finish(new THREE.BoxGeometry(1, 1, 1)), st.mat("spring"), n * 2 * PAN); group.add(legs.m);
  const o = V(), a = V(), b = V(), d = V(), nn = V(), Z = V(0, 0, 1), col = new THREE.Color();
  return { group, rings, pose(phi, { lift, accent, bases }) {
    const s = Math.sin(phi / 2), k = Math.cos(phi / 2), r = V(s, k, 0), nl = V(s, -k, 0), nR = V(-k, s, 0), nL = V(k, s, 0); let q0 = 0;
    rings.forEach((q, i) => { const h0 = rest + i * step, h = h0 + lift[i] * LIFT; o.set(0, h, 0); put(q.R, o, r, Zm, nR); put(q.L, o, nl, Zm, nL);
      if (bases) { col.copy(bases[i]).lerp(accent, smooth(lift[i])); q.mat.uniforms.uFront.value.copy(col); q.mat.uniforms.uBack.value.copy(col); q.mat.uniforms.uCore.value.copy(col).lerp(WHITE, 0.3); }
      // each leg is one strip folded into panels; at rest it is packed flat under its ring
      const hh = h / PAN, pl = ((rest + n * step + LIFT) / PAN) * 1.04, kn = Math.min(Math.sqrt(Math.max(pl * pl - hh * hh, 0)), q.w * 0.42), show = smooth(lift[i] * 3);
      for (let c = 0; c < 2; c++) { const zz = c ? -q.z : q.z;
        for (let j = 0; j < PAN; j++) { a.set(0, j * hh, zz + (j & 1 ? kn : -kn) * 0.5); b.set(0, (j + 1) * hh, zz + (j & 1 ? -kn : kn) * 0.5); d.subVectors(b, a); nn.crossVectors(X1, d).normalize().multiplyScalar(0.012);
          legs.set(q0++, a.add(b).multiplyScalar(0.5), V(show > 0.01 ? 0.1 * show * clamp(s * 1.5) : 1e-4, 0, 0), show > 0.01 ? d.clone() : V(0, 1e-4, 0), nn.clone()); } }
    }); legs.done();
  } };
}
const X1 = V(1, 0, 0), WHITE = new THREE.Color(1, 1, 1);

// ---- Mirae: a reel to reel recorder; its tape runs out as two pleated ribbons, one voice on each page, taking turns ----
export function buildRecorder(st, { reach = 1.52 } = {}) {
  const group = new THREE.Group(), alpha = 78 * D, parts = [], gp = 0.004;
  const add = (sg, shapes, mat, off, spin) => { const m = mesh(sheet(shapes, { seg: 40 }), st.mat(mat)); group.add(m); const p = { m, sg, off, spin }; parts.push(p); return p; };
  const RX = 0.56, RW = 0.36, W = 1.34, H = 1.42, cx = 0.67, cyy = 0.86, rr = 0.5;
  for (const sg of [-1, 1]) {
    const X = (x) => x * sg, flip = (p) => p.map(([x, y]) => [x * sg, y]);
    // body with one large rounded shoulder
    add(sg, poly(flip([[gp, -0.01], [W, -0.01], ...arcPts(W - 0.2, H - 0.2, 0.2, 0, PI / 2, 16), [gp, H]])), "rec.body", 0);
    // raised plate around the reels, the wells cut right through it
    add(sg, poly(flip([[gp, 0.4], [W - 0.07, 0.4], ...arcPts(W - 0.2, H - 0.2, 0.13, 0, PI / 2, 16), [gp, H - 0.07]]), [pathOf(circ(X(cx), cyy, rr + 0.035, 90))]), "rec.plate", 0.055);
    // deck
    const holes = []; if (sg > 0) for (let i = 0; i < 3; i++) holes.push(pathOf(circ(0.86 + i * 0.16, 0.13, 0.045, 32)));
    add(sg, poly(flip([[gp, -0.01], [RX - RW / 2 - 0.03, -0.01], [RX - RW / 2 - 0.03, 0.06], [RX + RW / 2 + 0.03, 0.06], [RX + RW / 2 + 0.03, -0.01], [W + 0.03, -0.01], [W + 0.03, 0.26], [gp, 0.26]]), holes), "rec.deck", 0.15);
    // tape pack and spoked flange, both turning
    const pack = sg < 0 ? 0.4 : 0.29;
    add(sg, poly(circ(0, 0, pack, 90), [pathOf(circ(0, 0, 0.1, 40))]), "rec.tape", 0.085, [X(cx), cyy]);
    const win = []; for (let k = 0; k < 3; k++) { const c = (k * P2) / 3 + PI / 2, h = 0.72; win.push(pathOf([...arcPts(0, 0, rr - 0.055, c - h, c + h, 26), ...arcPts(0, 0, 0.17, c + h * 0.62, c - h * 0.62, 16)])); }
    add(sg, poly(circ(0, 0, rr, 100), [...win, pathOf(circ(0, 0, 0.045, 24))]), "rec.reel", 0.135, [X(cx), cyy]);
    add(sg, poly(circ(0, 0, 0.095, 40), [pathOf(circ(0, 0, 0.045, 24))]), "rec.hub", 0.165, [X(cx), cyy]);
    // guides
    for (const [x, y, r] of [[1.17, 0.33, 0.045], [0.3, 0.33, 0.035]]) add(sg, poly(circ(X(x), y, r, 32)), "rec.hub", 0.16);
  }
  // tape between the reels, a narrow strip standing on edge
  const tape = new Many(finish(new THREE.BoxGeometry(1, 1, 1)), st.mat("rec.tape"), 8); group.add(tape.m);
  const pathR = (pk) => { const g1 = [1.17 + 0.048, 0.34], dx = g1[0] - cx, dy = g1[1] - cyy, l = Math.hypot(dx, dy), an = Math.atan2(dy, dx) + Math.acos(pk / l), a = [cx + Math.cos(an) * pk * 0.99, cyy + Math.sin(an) * pk * 0.99]; return [a, g1, [1.17, 0.282], [0.3, 0.292], [0, 0.292]]; }; // it leaves the outer turn of the pack at a tangent
  // the conversation: while one voice folds high the other stays almost flat
  const say = [[0.025, 0.025, 0.14, 0.27, 0.19, 0.025, 0.025, 0.025, 0.22, 0.28, 0.13, 0.025], [0.05, 0.025, 0.025, 0.025, 0.025, 0.15, 0.3, 0.2, 0.025, 0.025, 0.025, 0.17]], zs = 0.16, z1 = reach, pitch = (z1 - zs) / 12.4;
  const rib = say.map((h, i) => { const m = new Many(finish(new THREE.BoxGeometry(1, 1, 1)), st.mat(i ? "rec.voiceB" : "rec.voiceA", { through: 0.6 }), h.length * 2 + 1); group.add(m.m); return m; });
  const o = V(), a = V(), b = V(), e1 = V(), e2 = V();
  return { group, pose(phi, { time, hand, still, run = 0 }) {
    const f = vfold(phi, alpha), z0 = -0.22, sp = smooth(phi / 1.5); const spin = run * 7 + (still ? 0 : time * 0.35);
    for (const p of parts) { const e = p.sg < 0 ? f.eL : f.aR, n = p.sg < 0 ? f.nL : f.nR; o.set(0, 0, z0).addScaledVector(n, p.off * sp);
      if (p.spin) { const an = -spin * (p.sg < 0 ? 1 : 1.35) + (p.sg < 0 ? 0.4 : 1.1), c = Math.cos(an), s = Math.sin(an); o.addScaledVector(e, p.spin[0]).addScaledVector(f.c, p.spin[1]); e1.copy(e).multiplyScalar(c).addScaledVector(f.c, s); e2.copy(e).multiplyScalar(-s).addScaledVector(f.c, c); put(p.m, o, e1, e2, n); }
      else put(p.m, o, e, f.c, n); }
    let i = 0; for (const sg of [-1, 1]) { const e = sg < 0 ? f.aL : f.aR, n = sg < 0 ? f.nL : f.nR, pt = pathR(sg < 0 ? 0.4 : 0.29);
      for (let k = 0; k < 4; k++) { const A = pt[k], B = pt[k + 1]; a.set(0, 0, z0).addScaledVector(e, A[0]).addScaledVector(f.c, A[1]).addScaledVector(n, 0.103 * sp); b.set(0, 0, z0).addScaledVector(e, B[0]).addScaledVector(f.c, B[1]).addScaledVector(n, 0.103 * sp);
        const d = V().subVectors(b, a), q = V().crossVectors(d, n).normalize().multiplyScalar(-0.013); tape.set(i++, a.add(b).multiplyScalar(0.5), d, q, n.clone().multiplyScalar(0.034)); } }
    tape.done();
    const s = Math.sin(phi / 2), k = Math.cos(phi / 2), up = smoother((phi - 0.5) / 2.4), at = V(), bt = V(), wv = V(), d = V(), n = V();
    rib.forEach((m, v) => { const sg = v ? 1 : -1, dir = V(sg * s, k, 0), nn = V(-sg * k, s, 0), hs = say[v]; let z = z1, i = 0, y = 0.012; wv.copy(dir).multiplyScalar(RW);
      // panels keep their length: as the page shuts the pleats pull flat and the slack runs back into the machine
      const slot = (z, y) => (z > zs ? y : Math.min(y, lerp(0.02, 0.05, smooth(z / zs)))); // under the deck there is only the height of the slot
      const seg = (za, ya, zb, yb) => { if (za < -0.1) { m.set(i++, at.set(0, 0, zs), wv.clone().multiplyScalar(1e-4), d.set(0, 0, 1e-4).clone(), n.set(0, 1e-4, 0).clone()); return; } ya = slot(za, ya); yb = slot(zb, yb);
        at.copy(dir).multiplyScalar(RX).addScaledVector(nn, ya); at.z = za; bt.copy(dir).multiplyScalar(RX).addScaledVector(nn, yb); bt.z = zb; d.subVectors(bt, at); const w = wv.clone().multiplyScalar(sg); n.crossVectors(w, d).normalize().multiplyScalar(0.011); m.set(i++, at.add(bt).multiplyScalar(0.5), w, d.clone(), n.clone()); };
      for (let q = hs.length - 1; q >= 0; q--) { const h = hs[q], L2 = pitch * pitch * 0.25 + h * h, hy = h * up, b = Math.sqrt(L2 - hy * hy); seg(z, y, z - b, y + hy); z -= b; seg(z, y + hy, z - b, y); z -= b; }
      seg(z, y, Math.min(z - 0.001, -0.12), y); m.done(); });
  } };
}

// ---- Home.app: a folding tube of four walls and a hinged roof ----
export function buildHouse(st) {
  const group = new THREE.Group(), w = 1.1, h = 0.78, rise = 0.56, e = T * 0.45, q = (s, m) => { const x = mesh(sheet(s), st.mat(m, { through: 0.5 })); group.add(x); return x; };
  const gable = [[-e, -0.01], [w + e, -0.01], [w + e, h], [w / 2, h + rise], [-e, h]], cx = w / 2, y0 = 0.2, s = 0.37, b = 0.026;
  // four panes; the wall behind is cut wide open, so the sun runs through the house and the window lies in its own shadow
  const panes = []; for (const i of [0, 1]) for (const j of [0, 1]) { const x = cx - s / 2 + i * (s / 2 + b / 2), y = y0 + j * (s / 2 + b / 2), a = s / 2 - b / 2; panes.push(pathOf(rect(x, y, x + a, y + a))); }
  const gF = q(poly(gable, panes), "house.wall"), gB = q(poly(gable, [pathOf([[0.05, 0.05], [w - 0.05, 0.05], [w - 0.05, h - 0.02], [w / 2, h + rise - 0.1], [0.05, h - 0.02]])]), "house.wall");
  const c0 = w / 2 - 0.13, c1 = w / 2 + 0.13, door = 0.5, top = h - 0.022;
  const eF = q(poly([[-e, -0.01], [c0, -0.01], [c0, door], [c1, door], [c1, -0.01], [w + e, -0.01], [w + e, top], [-e, top]]), "house.wall"), eB = q(poly(rect(-e, -0.01, w + e, top)), "house.wall");
  const ov = 0.085, slope = Math.hypot(w / 2, rise), roof = () => q(poly(rect(-ov, -0.1, w + ov, slope + 0.006)), "house.roof"), rF = roof(), rB = roof();
  const z0 = -0.8, tabs = onPages(st, group, [-1, 1].map((sg) => { const p = strip(PI / 4, z0, sg, 0.04, w, 0, 0.11, 0.05); return area(p) < 0 ? p.reverse() : p; }), "house.wall", { t: 0.008 });
  // a low foot in the page colour that stands up out of the gutter and carries the house while the pages move
  const foot = mesh(sheet(poly(rect(-0.32, -0.01, 0.32, 0.15))), st.mat("house.foot")); group.add(foot);
  const o = V(), v = V(), m = V(), n = V(), X = V(1, 0, 0);
  return { group, pose(phi) {
    const f = vfold(phi, PI / 4), G = f.aL, E = f.aR, nG = G.clone().cross(f.c), nE = E.clone().cross(f.c); tabs(phi); put(foot, o.set(0, 0, z0 + w * Math.SQRT1_2), Zm, Up, X); // gables run along G, eaves along E
    o.set(0, 0, z0).addScaledVector(E, w); put(gF, o, G, f.c, nG); o.set(0, 0, z0); put(gB, o, G, f.c, nG);
    o.set(0, 0, z0).addScaledVector(G, w); put(eF, o, E, f.c, nE); o.set(0, 0, z0); put(eB, o, E, f.c, nE);
    // the roof hinges on the eaves and leans in as far as the walls stand apart
    const sinX = V().crossVectors(E, G).length(), lean = Math.asin(clamp((w / 2) * sinX / slope));
    m.copy(G).addScaledVector(E, -G.dot(E)).normalize(); // from the back eave towards the front one, square to both
    for (const [r, off, sg] of [[rB, 0, 1], [rF, w, -1]]) { o.set(0, 0, z0).addScaledVector(G, off).addScaledVector(f.c, h + 0.012); v.copy(f.c).multiplyScalar(Math.cos(lean)).addScaledVector(m, sg * Math.sin(lean)); n.crossVectors(E, v); o.addScaledVector(n, sg * T * 0.6); put(r, o, E, v, n); }
  } };
}

// ---- FlowState: a speech shape with a window cut out of it; the six strips that came out of the window lie in order on the steps ----
export function buildStairs(st) {
  const group = new THREE.Group(), alpha = 84 * D, gp = 0.003, n = 6, wd = 0.52, tr = 0.2, ri = 0.15, h0 = n * ri, r = 0.93, by = 1.12, z0 = -0.72, wy0 = 0.4, wy1 = wy0 + n * tr;
  // the bubble stands across the gutter on a V-fold, its tail glued to the left page
  const tail = [[-0.86, -0.01], [-0.74, -0.01]], a0 = -PI * 0.68, a1 = PI * 1.2, out = [...arcPts(0, by, r, a0, a1, 120), ...tail];
  const half = (sg) => { const o = clipX(out, sg, gp), k = gp * sg, x = (wd / 2 + 0.012) * sg; const win = [[k, wy0], [x, wy0], [x, wy1], [k, wy1]];
    // cut the window out of the half that touches the fold: walk the outline and step round the opening
    const at = o.findIndex((p, i) => { const q = o[(i + 1) % o.length]; return Math.abs(p[0] - k) < 1e-6 && Math.abs(q[0] - k) < 1e-6 && Math.abs(p[1] - q[1]) > 0.5; }); if (at < 0) return poly(o);
    const up = o[(at + 1) % o.length][1] > o[at][1], w2 = up ? win : win.slice().reverse(); return poly([...o.slice(0, at + 1), ...w2, ...o.slice(at + 1)]); };
  const bl = mesh(sheet(half(-1)), st.mat("flow.speech", { through: 0.7 })), br = mesh(sheet(half(1)), st.mat("flow.speech", { through: 0.7 })); group.add(bl, br);
  const strips = [], walls = [];
  for (let i = 0; i < n; i++) for (const sg of [-1, 1]) { const m = mesh(sheet(poly(sg > 0 ? rect(gp, 0, wd / 2 + 0.03, tr + 0.012) : rect(-wd / 2 - 0.03, 0, -gp, tr + 0.012))), st.mat("flow.strip", { crease: 1 })); group.add(m); strips.push({ m, sg, h: h0 - i * ri, z: i * tr }); }
  // two walls cut in steps carry them; they stay square to the bisector, so the whole flight folds flat with the pages
  const prof = [[0, -0.01]]; for (let i = n - 1; i >= 0; i--) { const h = h0 - i * ri - T / 2; prof.push([(i + 1) * tr, i === n - 1 ? -0.01 : h - ri], [(i + 1) * tr, h]); } prof.push([0, h0 - T / 2]);
  for (const sg of [-1, 0, 1]) { const m = mesh(sheet(poly(prof)), st.mat("flow.wall")); group.add(m); walls.push({ m, x: sg * wd * 0.5 }); }
  const o = V(), zf = z0 + 0.09, Zp = V(0, 0, 1), Xm = V(-1, 0, 0);
  return { group, pose(phi) {
    const f = vfold(phi, alpha), s = Math.sin(phi / 2), k = Math.cos(phi / 2), R = V(s, k, 0), Ln = V(s, -k, 0);
    put(bl, V(0, 0, z0), f.eL, f.c, f.nL); put(br, V(0, 0, z0), f.aR, f.c, f.nR);
    for (const q of strips) put(q.m, o.set(0, q.h, zf + q.z + tr + 0.012), q.sg > 0 ? R : Ln, Zm, q.sg > 0 ? V(-k, s, 0) : V(k, s, 0));
    for (const q of walls) { o.set(0, 0, zf).addScaledVector(q.x < 0 ? V(-s, k, 0) : R, Math.abs(q.x)); put(q.m, o, Zp, Up, Xm); }
  } };
}

// ---- Meridian: sixteen contour sheets, one behind another, through one landscape; the pattern is the sheet that is coloured ----
export function buildTerrain(st) {
  const group = new THREE.Group(), n = 16, gap = 0.125, alpha = 71 * D, Lg = 1.24, ext = 0.07, S = 90, back = -0.98, mark = 9, sheets = [];
  const hills = [[-0.2, 0.3, 1.2, 0.3, 0.17], [0.66, 0.2, 0.68, 0.22, 0.15], [-0.8, 0.55, 0.52, 0.19, 0.17], [0.42, 0.62, 0.5, 0.26, 0.13], [-0.35, 0.86, 0.2, 0.3, 0.12], [1.02, 0.74, 0.2, 0.16, 0.2]];
  const H = (x, r) => { let v = 0.055; for (const [cx, cr, h, sx, sr] of hills) v += h * Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((r - cr) ** 2) / (2 * sr * sr)); return lerp(0.05, v, smooth((Lg - Math.abs(x)) / 0.3)) + 0.02 * Math.sin(x * 5 + r * 9) * smooth((Lg - Math.abs(x)) / 0.4); };
  for (let i = 0; i < n; i++) { const r = i / (n - 1), half = (sg) => { const o = [[0.0015 * sg, -ext], [Lg * sg, -ext]]; for (let k = S; k >= 0; k--) { const x = Math.max((k / S) * Lg, 0.0015) * sg; o.push([x, H(x, r)]); } return poly(sg > 0 ? o : o.reverse()); };
    const mat = st.mat(i === mark ? "land.mark" : "land", { through: 0.6, crease: 0.7 }), L = mesh(sheet(half(-1), { t: 0.012 }), mat), R = mesh(sheet(half(1), { t: 0.012 }), mat); group.add(L, R); sheets.push({ L, R, z0: back + i * gap, up: 0 }); }
  // the bed they stand in: one sheet with a centre fold, glued to both pages
  const S0 = Math.sin(alpha), C0 = Math.cos(alpha), E = Lg + 0.08, zb = back - 0.09, zf = back + (n - 1) * gap + 0.09;
  const bed = onPages(st, group, [[[-S0 * E, -(zf + C0 * E)], [0, -zf], [S0 * E, -(zf + C0 * E)], [S0 * E, -(zb + C0 * E)], [0, -zb], [-S0 * E, -(zb + C0 * E)]]], "land.bed", { t: 0.014 });
  const o = V();
  return { group, pose(phi, { time, hand, still }) {
    const f = vfold(phi, alpha), open = smooth((phi - 2.3) / 0.8); bed(phi);
    sheets.forEach((q, i) => { const r = i / (n - 1), sw = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.8 - i * 0.62), near = hand.on * Math.exp(-(((r - hand.y * 1.1 + 0.1) / 0.13) ** 2)) * smooth((hand.x - 0.3) * 5);
      const up = lerp(ext, sw * 0.045 * (1 - near) + near * ext, open); o.set(0, 0, q.z0).addScaledVector(f.c, up); put(q.L, o, f.eL, f.c, f.nL); put(q.R, o, f.aR, f.c, f.nR); });
  } };
}

// ---- contact: an envelope on the back cover; its flap stands open and the letter leans on it ----
export function buildEnvelope(st, { W = 3.02, H = 1.5, FL = 1.24, reach = 0.82, tilt = 50 * D } = {}) {
  const group = new THREE.Group(), hw = W / 2, tip = 0.07, LW = W - 0.32, LL = H * 0.95, add = (s, m) => { const x = mesh(sheet(s, { seg: 20 }), st.mat(m)); group.add(x); return x; };
  // drawn with the middle of the top fold at the origin
  const back = add(poly(rect(-hw, -H, hw, 0)), "env.in");
  const blunt = (a, t, b, r) => { const v = (p, q) => { const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; }, u = v(t, a), w = v(t, b), p = [t[0] + u[0] * r, t[1] + u[1] * r], q = [t[0] + w[0] * r, t[1] + w[1] * r], o = [a, p]; for (let i = 1; i < 10; i++) { const k = i / 10; o.push([(1 - k) ** 2 * p[0] + 2 * k * (1 - k) * t[0] + k * k * q[0], (1 - k) ** 2 * p[1] + 2 * k * (1 - k) * t[1] + k * k * q[1]]); } o.push(q, b); return o; };
  const left = add(poly(blunt([0, -H], [hw * 0.99, -H * 0.42], [0, 0], tip * 2)), "env.flap"), right = add(poly(blunt([0, 0], [-hw * 0.99, -H * 0.42], [0, -H], tip * 2)), "env.flap");
  const bottom = add(poly(blunt([hw, 0], [0, H * 0.72], [-hw, 0], tip * 2.4)), "env.flap"), top = add(poly(blunt([hw, 0], [0, FL], [-hw, 0], tip * 2.4)), "env.top");
  // the letter: flat in the pocket, one soft bend at the mouth, then a plane that faces the reader
  const N = 44, g = new THREE.BufferGeometry(), nv = (N + 1) * 8 + 4, P = new Float32Array(nv * 3), Q = new Float32Array(nv * 3), U = new Float32Array(nv * 2), A = new Float32Array(nv), idx = [];
  for (let i = 0; i <= N; i++) for (let k = 0; k < 8; k++) { const v = i * 8 + k; A[v] = k < 2 ? 0 : k < 4 ? 1 : 2; U[v * 2] = (k & 1 ? 0.5 : -0.5) * LW + 7; U[v * 2 + 1] = (i / N) * LL; }
  for (let i = 0; i < N; i++) { const v = i * 8, w = v + 8; idx.push(v, v + 1, w, v + 1, w + 1, w, v + 2, w + 2, v + 3, v + 3, w + 2, w + 3, v + 4, w + 4, v + 5, v + 5, w + 4, w + 5, v + 6, v + 7, w + 6, v + 7, w + 7, w + 6); }
  { const v = (N + 1) * 8; for (let k = 0; k < 4; k++) A[v + k] = 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  for (const [n, a, k] of [["position", P, 3], ["normal", Q, 3], ["uv", U, 2], ["aSide", A, 1]]) g.setAttribute(n, new THREE.BufferAttribute(a, k)); g.setIndex(idx);
  const letter = mesh(g, st.mat("env.letter", { through: 0.3 })); group.add(letter);
  const o = V(), R = 0.16, y0 = -0.06, zl = 0.031; let frameOf = null;
  // place and slope on the letter at distance s past the mouth
  const curve = (s, th) => { if (s <= 0) return [y0 + s, zl, 0]; const r = R / Math.max(th / tilt, 0.02), a = Math.min(s / r, th), rest = Math.max(s - r * th, 0); return [y0 + r * Math.sin(a) + rest * Math.cos(a), zl + r * (1 - Math.cos(a)) + rest * Math.sin(a), a]; };
  // e1 right, e2 up the page, n out of the page
  return { group, LW, pose(org, e1, e2, n, open, out) {
    frameOf = [org.clone(), e1.clone(), e2.clone(), n.clone()];
    const at = (x, y, z) => o.copy(org).addScaledVector(e1, x).addScaledVector(e2, y).addScaledVector(n, z);
    const hinge = (m, x, y, z, axisX, ang) => { // rotate about one edge by a lift angle
      const c = Math.cos(ang), s = Math.sin(ang); at(x, y, z);
      if (axisX) put(m, o, e1, V().copy(e2).multiplyScalar(c).addScaledVector(n, s), V().copy(n).multiplyScalar(c).addScaledVector(e2, -s));
      else put(m, o, V().copy(e1).multiplyScalar(c).addScaledVector(n, s), e2, V().copy(n).multiplyScalar(c).addScaledVector(e1, -s)); };
    put(back, at(0, 0, 0.016), e1, e2, n);
    letter.matrix.makeBasis(e1, e2, n).setPosition(org); letter.matrixWorldNeedsUpdate = true;
    const slide = lerp(y0 - 0.02 - (y0 + 0.16), reach + R * tilt, out) , th = lerp(88 * D, tilt, smooth((out - 0.25) / 0.75)), h = 0.006; // it comes out upright, in front of the flap, then leans back on it
    for (let i = 0; i <= N; i++) { const [y, z, a] = curve(slide - LL + (i / N) * LL, th), ny = -Math.sin(a), nz = Math.cos(a);
      for (let k = 0; k < 8; k++) { const v = (i * 8 + k) * 3, sx = k < 4 ? (k & 1 ? 1 : -1) : k < 6 ? -1 : 1, up = k < 2 ? 1 : k < 4 ? -1 : k & 1 ? -1 : 1; P[v] = (sx * LW) / 2; P[v + 1] = y + ny * h * up; P[v + 2] = z + nz * h * up; Q[v] = k < 4 ? 0 : sx; Q[v + 1] = k < 4 ? ny * up : 0; Q[v + 2] = k < 4 ? nz * up : 0; }
      if (i === N) for (let k = 0; k < 4; k++) { const v = ((N + 1) * 8 + k) * 3, up = k < 2 ? 1 : -1; P[v] = ((k & 1 ? 1 : -1) * LW) / 2; P[v + 1] = y + ny * h * up; P[v + 2] = z + nz * h * up; Q[v] = 0; Q[v + 1] = nz; Q[v + 2] = -ny; } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    hinge(left, -hw, 0, 0.046, false, 0.105); hinge(right, hw, 0, 0.04, false, -0.05); // folded in turn, right, bottom, left, so every seam has a sheet standing over it
    hinge(bottom, 0, -H, 0.044, true, 0.17);
    hinge(top, 0, 0, lerp(0.21, 0.024, smooth(open * 3)), true, lerp(PI * 0.985, tilt - 7 * D, open));
  }, spot(x, s) { const [y, z] = curve(R * tilt + s, tilt), [org, e1, e2, n] = frameOf; return V().copy(org).addScaledVector(e1, x).addScaledVector(e2, y).addScaledVector(n, z + 0.006); }, reach };
}
