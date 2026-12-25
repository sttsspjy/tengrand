// Offline helpers: fair curves through control points, rope relaxation with self contact, and a tiny previewer.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
export const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len: (a) => Math.hypot(a[0], a[1], a[2]) };

// Curve of least change of curvature near the controls [x,y,z?,weight?]. n samples.
export function fair(ctrl, { n = 400, lambda = 1, rounds = 6 } = {}) {
  const C = ctrl.map((c) => [c[0], c[1], c[2] ?? 1, c[3] ?? 1]);
  let t = [0]; for (let i = 1; i < C.length; i++) t.push(t[i - 1] + V.len(V.sub(C[i], C[i - 1])));
  let P;
  for (let r = 0; r < rounds; r++) {
    const T = t[t.length - 1], idx = t.map((v) => (v / T) * (n - 1)), b = 4, h = T / (n - 1);
    const A = Array.from({ length: n }, () => new Float64Array(b)), rhs = [0, 1, 2].map(() => new Float64Array(n));
    const lam = lambda / h ** 5;
    for (let i = 0; i + 3 < n; i++) { const c = [-1, 3, -3, 1]; for (let p = 0; p < 4; p++) for (let q = 0; q <= p; q++) A[i + p][p - q] += lam * c[p] * c[q]; }
    C.forEach((c, k) => { const f = Math.min(idx[k], n - 1 - 1e-9), i = Math.floor(f), u = f - i, w = c[3]; A[i][0] += w * (1 - u) ** 2; A[i + 1][0] += w * u * u; A[i + 1][1] += w * u * (1 - u);
      for (let d = 0; d < 3; d++) { rhs[d][i] += w * (1 - u) * c[d]; rhs[d][i + 1] += w * u * c[d]; } });
    // banded cholesky
    for (let j = 0; j < n; j++) { for (let k = 0; k < b && j + k < n; k++) { let s = A[j + k][k]; for (let m = 1; m + k < b && j - m >= 0; m++) s -= A[j][m] * A[j + k][m + k]; A[j + k][k] = k === 0 ? Math.sqrt(s) : s / A[j][0]; } }
    const sol = rhs.map((v) => { const y = Float64Array.from(v); for (let i = 0; i < n; i++) { for (let m = 1; m < b && i - m >= 0; m++) y[i] -= A[i][m] * y[i - m]; y[i] /= A[i][0]; } for (let i = n - 1; i >= 0; i--) { for (let m = 1; m < b && i + m < n; m++) y[i] -= A[i + m][m] * y[i + m]; y[i] /= A[i][0]; } return y; });
    P = Array.from({ length: n }, (_, i) => [sol[0][i], sol[1][i], sol[2][i]]);
    const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + V.len(V.sub(P[i], P[i - 1])));
    t = idx.map((f) => { const i = Math.min(n - 2, Math.floor(f)); return L[i] + (L[i + 1] - L[i]) * (f - i); });
  }
  return P;
}
export const length = (P) => P.reduce((s, p, i) => (i ? s + V.len(V.sub(p, P[i - 1])) : 0), 0);
export function resample(P, step) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + V.len(V.sub(P[i], P[i - 1])));
  const T = L.at(-1), n = Math.max(2, Math.round(T / step) + 1), out = []; let j = 0;
  for (let i = 0; i < n; i++) { const s = (T * i) / (n - 1); while (j < P.length - 2 && L[j + 1] < s) j++; const u = (s - L[j]) / (L[j + 1] - L[j] || 1); out.push([0, 1, 2].map((d) => P[j][d] + (P[j + 1][d] - P[j][d]) * u)); }
  return out;
}
// Position-based rope: keeps length, resists bending, cannot pass through itself (radius 1), rests on z >= 1.
export function relax(P0, { iters = 1500, anchor = 0, anchorZ = 0, gravity = 0.004, bend = 0.25, r = 0.98, ground = true, ends = "fixed", pull = null, damp = 0.9, minBend = 1.5, each = null, thick = 2, stretch = 1 } = {}) {
  const P = P0.map((p) => [...p]), n = P.length, Q = P.map((p) => [...p]), rest = [];
  for (let i = 1; i < n; i++) rest.push(V.len(V.sub(P[i], P[i - 1])) * stretch);
  const h = rest.reduce((a, b) => a + b) / rest.length, skip = Math.ceil((Math.PI * 1.05) / h), k2 = Math.max(1, Math.round(1.1 / h));
  const minChord = 2 * minBend * Math.sin(Math.min(1.5, (k2 * h) / minBend));
  let pairs = [];
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) { if ((i === 0 || i === n - 1) && ends === "fixed") continue; for (let d = 0; d < 3; d++) { const v = (P[i][d] - Q[i][d]) * damp; Q[i][d] = P[i][d]; P[i][d] += Math.max(-0.12, Math.min(0.12, v)); } P[i][2] -= gravity; }
    if (pull) pull(P, it / iters);
    if (it % 8 === 0) { pairs = []; for (let i = 0; i < n; i++) for (let j = i + skip; j < n; j++) { const dx = P[i][0] - P[j][0]; if (dx > 3 || dx < -3) continue; const dy = P[i][1] - P[j][1]; if (dy > 3 || dy < -3) continue; const dz = P[i][2] - P[j][2]; if (dx * dx + dy * dy + dz * dz < 9) pairs.push(i, j); } }
    for (let sub = 0; sub < 4; sub++) {
      for (let q = 1; q < n; q++) { const i = sub & 1 ? n - q : q, a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-6, e = ((L - rest[i - 1]) / L) * 0.5, wa = i - 1 === 0 && ends === "fixed" ? 0 : 1, wb = i === n - 1 && ends === "fixed" ? 0 : 1, s = wa + wb ? 2 / (wa + wb) : 0;
        a[0] += dx * e * wa * s; a[1] += dy * e * wa * s; a[2] += dz * e * wa * s; b[0] -= dx * e * wb * s; b[1] -= dy * e * wb * s; b[2] -= dz * e * wb * s; }
      for (let i = 1; i < n - 1; i++) { const a = P[i - 1], b = P[i], c = P[i + 1]; for (let d = 0; d < 3; d++) { const e = (a[d] + c[d]) * 0.5 - b[d]; b[d] += e * bend * 0.5; a[d] -= i > 1 || ends !== "fixed" ? e * bend * 0.25 : 0; c[d] -= i < n - 2 || ends !== "fixed" ? e * bend * 0.25 : 0; } }
      for (let i = k2; i < n - k2; i++) { const a = P[i - k2], c = P[i + k2], dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-6; if (L < minChord) { const e = ((minChord - L) / L) * 0.25; a[0] -= dx * e; a[1] -= dy * e; a[2] -= dz * e; c[0] += dx * e; c[1] += dy * e; c[2] += dz * e; } }
      for (let q = 0; q < pairs.length; q += 2) { const a = P[pairs[q]], b = P[pairs[q + 1]], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-6, m = thick * r; if (L < m) { const e = ((m - L) / L) * 0.4; a[0] -= dx * e; a[1] -= dy * e; a[2] -= dz * e; b[0] += dx * e; b[1] += dy * e; b[2] += dz * e; } }
      if (ground) for (let i = 0; i < n; i++) if (P[i][2] < 1) P[i][2] = 1;
    }
    if (anchor || anchorZ) for (let i = 0; i < n; i++) { P[i][0] += (P0[i][0] - P[i][0]) * anchor; P[i][1] += (P0[i][1] - P[i][1]) * anchor; P[i][2] += (P0[i][2] - P[i][2]) * anchorZ; }
    each?.(P, it);
  }
  return P;
}
export function minGap(P) { const h = V.len(V.sub(P[1], P[0])), skip = Math.ceil(3.6 / h); let m = 9; for (let i = 0; i < P.length; i++) for (let j = i + skip; j < P.length; j++) m = Math.min(m, V.len(V.sub(P[i], P[j]))); return m; }

// Preview: several ropes side by side, depth-buffered discs, tilt in degrees. Writes a jpg.
export function preview(list, file, { W = 1600, H = 900, tilt = 25, box = null, cols = 1, ctrl = null } = {}) {
  const img = new Uint8Array(W * H * 3).fill(226), zb = new Float32Array(W * H).fill(-1e9), sh = new Float32Array(W * H).fill(1);
  const rows = Math.ceil(list.length / cols), cw = W / cols, ch = H / rows, c = Math.cos((tilt * Math.PI) / 180), sn = Math.sin((tilt * Math.PI) / 180);
  const pr = (p) => [p[0], p[1] * c + p[2] * sn, p[2] * c - p[1] * sn];
  list.forEach((P0, k) => {
    const P = resample(P0, 0.12).map(pr); let b = box; if (!b) { b = [1e9, 1e9, -1e9, -1e9]; for (const p of P) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } b = [b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3]; }
    const s = Math.min(cw / (b[2] - b[0]), ch / (b[3] - b[1])), ox = (k % cols) * cw + (cw - s * (b[2] - b[0])) / 2 - b[0] * s, oy = Math.floor(k / cols) * ch + (ch - s * (b[3] - b[1])) / 2 + b[3] * s;
    const R = s;
    P.forEach((p, i) => { const x = ox + p[0] * s, y = oy - p[1] * s; const a = P[Math.max(0, i - 1)], d = P[Math.min(P.length - 1, i + 1)], tx = d[0] - a[0], ty = d[1] - a[1], tl = Math.hypot(tx, ty) || 1;
      for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(H - 1, y + R); j++) for (let q = Math.max(0, Math.floor(x - R)); q <= Math.min(W - 1, x + R); q++) { const nx = (q - x) / R, ny = (y - j) / R, rr = nx * nx + ny * ny; if (rr > 1) continue; const z = p[2] + Math.sqrt(1 - rr), o = j * W + q; if (z > zb[o]) { zb[o] = z; const across = (nx * -ty + ny * tx) / tl; const l = Math.max(0.12, 0.75 * Math.sqrt(1 - rr) + 0.35 * (ny - nx) * 0.7) * (0.82 + 0.18 * Math.cos((i * 0.12 * 2.7) + across * 2.2)), hue = i / P.length; img[o * 3] = (40 + 120 * hue) * l + 20; img[o * 3 + 1] = 90 * l + 25; img[o * 3 + 2] = (220 - 60 * hue) * l + 25; } } });
    if (ctrl?.[k]) ctrl[k].forEach((q) => { const p = pr([q[0], q[1], q[2] ?? 1]), x = Math.round(ox + p[0] * s), y = Math.round(oy - p[1] * s); for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H) img.set([255, 210, 0], ((y + j) * W + x + i) * 3); });
  });
  const ppm = file + ".ppm"; fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), Buffer.from(img)])); execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", ppm, "-q:v", "3", file]); fs.rmSync(ppm);
}
