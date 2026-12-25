// Simulates one silk sheet pulled across the frame and stores it as a small vertex cache.
// Method: XPBD with small steps, after Matthias Mueller's Ten Minute Physics 14/15 (MIT); written for this project.
//   node transitions/silk-sweep/bake/bake.mjs   ->  transitions/silk-sweep/silk.bin (gzip)
import fs from "node:fs"; import zlib from "node:zlib"; import { fileURLToPath } from "node:url";
const out = fileURLToPath(new URL("../silk.bin", import.meta.url));
const P = Object.fromEntries(process.argv.slice(2).map((a) => a.replace("--", "").split("=")).map(([k, v]) => [k, +v]));
const NX = 100, NY = 62, LX = P.lx ?? 6.2, LY = P.ly ?? 3.9, FRAMES = 40, T = P.T ?? 2.95, PRE = 1.6, SUB = 1 / 600;
const n = NX * NY, p = new Float64Array(n * 3), q = new Float64Array(n * 3), v = new Float64Array(n * 3), w = new Float64Array(n).fill(1), N = new Float64Array(n * 3);
let c = 0, seed = P.seed ?? 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// value noise 4D-ish: three octaves of moving sines is smooth enough for a gust
const ph = Array.from({ length: 24 }, () => rnd() * 6.283), sn = (x, y, z, t, k) => Math.sin(1.9 * x + 0.7 * y + ph[k] + 1.7 * t) * Math.sin(1.3 * y - 0.6 * x + ph[k + 1] - 1.1 * t) + 0.55 * Math.sin(3.1 * y + 1.7 * x + 2 * z + ph[k + 2] + 2.9 * t) * Math.sin(2.7 * x - 1.1 * y + ph[k + 3] - 2.2 * t);
const SPEED = P.v ?? 3.55, X0 = -2.35;
// The pulled edge: points along it are carried on slightly different arcs, so it scallops and sends waves down the cloth.
const pins = []; const PINS = 5; for (let k = 0; k < PINS; k++) pins.push(Math.round((k / (PINS - 1)) * (NY - 1)));
const pinPos = (k, t) => {
  const f = k / (PINS - 1), s = t; const top = f;
  const lag = 0.62 * (1 - top) ** 1.4 + 0.12 * Math.sin(k * 2.3);
  return [X0 + SPEED * s - lag + 0.10 * Math.sin(2.1 * s + k * 1.7), -1.42 + 2.95 * f + 0.13 * Math.sin(1.7 * s + k * 1.1) + 0.05 * s, 0.35 + 0.34 * Math.sin(3.6 * s + k * 1.25) + 0.16 * Math.sin(6.3 * s - k * 2.1)];
};
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = (j * NX + i) * 3, f = j / (NY - 1), u = i / (NX - 1); const lead = pinPos(f * (PINS - 1), -PRE);
  p[a] = lead[0] - (1 - u) * LX * 0.93; p[a + 1] = -1.42 + 2.95 * f + (f - 0.5) * (1 - u) * 0.9; p[a + 2] = 0.3 + 0.12 * Math.sin(u * 17 + f * 3) + 0.14 * Math.sin(f * 14 + u * 4) + 0.02 * rnd(); }
const cons = []; const add = (i, j, a, b, L, c) => { if (i + a >= 0 && i + a < NX && j + b < NY) cons.push([(j * NX + i) * 3, ((j + b) * NX + i + a) * 3, L, c]); };
const dx = LX / (NX - 1), dy = LY / (NY - 1), dg = Math.hypot(dx, dy), bend = P.bend ?? 4e-4;
const all = (f) => { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) f(i, j); };
all((i, j) => { add(i, j, 1, 0, dx, 0); add(i, j, 0, 1, dy, 0); }); all((i, j) => { add(i, j, 1, 1, dg, 3e-6); add(i, j, -1, 1, dg, 3e-6); });
all((i, j) => { add(i, j, 3, 0, 3 * dx, bend); add(i, j, 0, 3, 3 * dy, bend); add(i, j, 6, 0, 6 * dx, bend * 3); add(i, j, 0, 6, 6 * dy, bend * 3); });
for (const j of pins) w[j * NX + NX - 1] = 0;
const normals = () => { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = (j * NX + i) * 3, l = (j * NX + Math.max(0, i - 1)) * 3, r = (j * NX + Math.min(NX - 1, i + 1)) * 3, d = (Math.max(0, j - 1) * NX + i) * 3, u = (Math.min(NY - 1, j + 1) * NX + i) * 3;
  const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[u] - p[d], by = p[u + 1] - p[d + 1], bz = p[u + 2] - p[d + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const L = Math.hypot(x, y, z) || 1; N[a] = x / L; N[a + 1] = y / L; N[a + 2] = z / L; } };
const h = SUB, a2 = 1 / (h * h), G = P.g ?? 1.3, KN = P.kn ?? 5.5, KT = 0.35, WIND = P.wind ?? 3.0;
function step(t) {
  for (let i = 0; i < n; i++) { const a = i * 3; q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2]; if (!w[i]) continue;
    const X = p[a], Y = p[a + 1], Z = p[a + 2]; const xr = X - SPEED * t * 0.55;
    const wx = SPEED * 0.72 + WIND * 0.45 * sn(xr, Y, Z, t, 0), wy = 0.35 + WIND * 0.4 * sn(xr, Y, Z, t, 6), wz = WIND * sn(xr * 0.8, Y * 0.9, Z, t, 12) - 1.6 * (Z - 0.35);
    const rx = wx - v[a], ry = wy - v[a + 1], rz = wz - v[a + 2], dn = rx * N[a] + ry * N[a + 1] + rz * N[a + 2];
    v[a] += h * (KN * dn * N[a] + KT * rx); v[a + 1] += h * (KN * dn * N[a + 1] + KT * ry - G); v[a + 2] += h * (KN * dn * N[a + 2] + KT * rz);
    p[a] += v[a] * h; p[a + 1] += v[a + 1] * h; p[a + 2] += v[a + 2] * h;
    if (p[a + 2] < -0.32) { p[a + 2] += (-0.32 - p[a + 2]) * 0.04; } }
  for (let k = 0; k < PINS; k++) { const a = (pins[k] * NX + NX - 1) * 3, s = pinPos(k, t); p[a] = s[0]; p[a + 1] = s[1]; p[a + 2] = s[2]; }
  for (const [A, B, L, c] of cons) { const W = w[A / 3] + w[B / 3]; if (!W) continue; const x = p[A] - p[B], y = p[A + 1] - p[B + 1], z = p[A + 2] - p[B + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    if (c && c >= bend && l > L) continue; const f = (L - l) / (l * (W + c * a2)), fi = f * w[A / 3], fj = f * w[B / 3]; p[A] += x * fi; p[A + 1] += y * fi; p[A + 2] += z * fi; p[B] -= x * fj; p[B + 1] -= y * fj; p[B + 2] -= z * fj; }
  if (c % 3 === 0) apart();
  for (let i = 0; i < n * 3; i++) v[i] = ((p[i] - q[i]) / h) * 0.9995;
}
// Layers of the sheet may not pass through each other: points that are far apart along the cloth keep a small distance.
const R = 0.085, HS = 1 << 15, headH = new Int32Array(HS), nextH = new Int32Array(n), key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & (HS - 1);
function apart() { headH.fill(-1); for (let i = 0; i < n; i++) { const a = i * 3, k = key(Math.floor(p[a] / R), Math.floor(p[a + 1] / R), Math.floor(p[a + 2] / R)); nextH[i] = headH[k]; headH[k] = i; }
  for (let i = 0; i < n; i++) { const a = i * 3, cx = Math.floor(p[a] / R), cy = Math.floor(p[a + 1] / R), cz = Math.floor(p[a + 2] / R), iu = i % NX, iv = (i / NX) | 0;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (let j = headH[key(cx + x, cy + y, cz + z)]; j >= 0; j = nextH[j]) { if (j <= i) continue; if (Math.abs((j % NX) - iu) < 4 && Math.abs(((j / NX) | 0) - iv) < 4) continue;
      const b = j * 3, X = p[a] - p[b], Y = p[a + 1] - p[b + 1], Z = p[a + 2] - p[b + 2], d = Math.sqrt(X * X + Y * Y + Z * Z); if (d >= R || d < 1e-9) continue; const f = ((R - d) / d) * 0.35, wi = w[i], wj = w[j]; p[a] += X * f * wi; p[a + 1] += Y * f * wi; p[a + 2] += Z * f * wi; p[b] -= X * f * wj; p[b + 1] -= Y * f * wj; p[b + 2] -= Z * f * wj; } } }
const frames = []; let t = -PRE, next = 0; 
while (frames.length < FRAMES) { if (c++ % 4 === 0) normals(); if (t >= (next * T) / (FRAMES - 1)) { frames.push(Float64Array.from(p)); next++; } step(t); t += h; }
// Rectangle that is certainly covered, per frame (orthographic, conservative), on a coarse raster.
const RW = 160, RH = 90, HX = 2.6, HY = 1.46; const best = [];
for (const [fi, f] of frames.entries()) { const g = new Uint8Array(RW * RH); const D = 8; // camera distance in the page
  const X = (i) => ((f[i * 3] * D) / (D - f[i * 3 + 2]) / HX * 0.5 + 0.5) * RW, Y = (i) => ((f[i * 3 + 1] * D) / (D - f[i * 3 + 2]) / HY * 0.5 + 0.5) * RH;
  const tri = (a, b, c2) => { const ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c2), cy = Y(c2); const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) return;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(RH - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(RW - 1, Math.max(ax, bx, cx)); x++) { const u = ((by - cy) * (x + .5 - cx) + (cx - bx) * (y + .5 - cy)) / den, v2 = ((cy - ay) * (x + .5 - cx) + (ax - cx) * (y + .5 - cy)) / den; if (u >= -1e-3 && v2 >= -1e-3 && u + v2 <= 1.001) g[y * RW + x] = 1; } };
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i; tri(a, a + 1, a + NX); tri(a + 1, a + NX + 1, a + NX); }
  let s = 0; for (; s < RH / 2; s++) { const hw = Math.min(RW / 2 - 1, Math.round((s + 1) * (16 / 9) * (HX / HY) ** -1 * (RW / RH))); let ok = true; for (let y = RH / 2 - 1 - s; y < RH / 2 + 1 + s && ok; y++) for (let x = RW / 2 - hw; x < RW / 2 + hw; x++) if (!g[y * RW + x]) { ok = false; break; } if (!ok) break; }
  best.push(+((s / (RH / 2)) * HY).toFixed(2)); }
console.log("covered half-height of a 16:9 rectangle per frame", best.join(" "));
let lo = Infinity, hi = -Infinity; for (const f of frames) for (const x of f) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
const S = 32000 / Math.max(-lo, hi), I = frames.map((f) => Int16Array.from(f, (x) => Math.round(x * S)));
const D = new Int16Array(FRAMES * n * 3); // second-order prediction in time, stored per component so it compresses
for (let k = 0; k < FRAMES; k++) for (let cc = 0; cc < 3; cc++) { let prev = 0; for (let i = 0; i < n; i++) { const a = i * 3 + cc, pr = k === 0 ? 0 : k === 1 ? I[0][a] : 2 * I[k - 1][a] - I[k - 2][a], r = I[k][a] - pr; D[k * n * 3 + cc * n + i] = r - prev; prev = r; } }
const bytes = Buffer.from(D.buffer), split = Buffer.alloc(bytes.length); for (let i = 0; i < D.length; i++) { split[i] = bytes[i * 2]; split[i + D.length] = bytes[i * 2 + 1]; }
const head = Buffer.alloc(16); head.writeUInt16LE(NX, 0); head.writeUInt16LE(NY, 2); head.writeUInt16LE(FRAMES, 4); head.writeUInt16LE(best.indexOf(Math.max(...best)), 6); head.writeFloatLE(S, 8); head.writeFloatLE(Math.max(...best), 12);
fs.writeFileSync(out, zlib.gzipSync(Buffer.concat([head, split]), { level: 9 })); console.log("swap frame", best.indexOf(Math.max(...best)), "bytes", fs.statSync(out).size, "x range", lo.toFixed(2), hi.toFixed(2), "last frame minX", Math.min(...Array.from({ length: n }, (_, i) => frames.at(-1)[i * 3])).toFixed(2), "first frame maxX", Math.max(...Array.from({ length: n }, (_, i) => frames[0][i * 3])).toFixed(2));
