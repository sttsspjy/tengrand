// Six split-granite stones, modelled as distance fields and written as one small mesh file: assets/stones.bin
// Layout: per stone (U x V vertices) int16 x,y,z,occlusion ; int8 nx,ny,nz,crack. Run: node worlds/steppe/tools/bake-stones.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const U = 132, V = 150, SCALE = 2400;
// height, width, depth, lean (tan), seed, how far the top is cut (sign: which side is high)
const STONES = [[6.9, 3.5, 1.7, .105, 11, -.55], [8.6, 2.5, 1.7, -.02, 23, .42], [5.3, 4.5, 2.0, .015, 37, -.20], [10.8, 2.3, 1.7, -.012, 52, .60], [7.3, 3.1, 1.5, -.035, 68, -.45], [8.7, 3.7, 1.9, .03, 83, .30]];
const hash = (x, y, z) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const f = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = f(x - i), v = f(y - j), w = f(z - k); return mix(mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w); };
const fbm = (x, y, z, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; a *= .5; } return s / (1 - Math.pow(.5, n)); };
function stone([h, w, d, lean, seed, cut]) {
  let q = seed * 7919 + 17; const r = () => ((q = (q * 48271) % 2147483647) / 2147483647), S = seed * 3.7;
  const planes = [], add = (az, up, o, ledge) => { const n = [Math.cos(az) * Math.cos(up), Math.sin(up), Math.sin(az) * Math.cos(up)]; planes.push({ n, o, ledge, s: planes.length * 5.3 + S }); };
  const j = (v) => (r() - .5) * v;
  // two broad split faces, two narrow ones, and one or two corners broken off; each slopes in a little towards the top
  const T = .045; for (const [a, half, l] of [[Math.PI / 2, d / 2, .13], [-Math.PI / 2, d / 2, .15], [0, w / 2, .10], [Math.PI, w / 2, .10]]) { const up = T + r() * .05; add(a + j(.20), up, half + Math.sin(up) * h * .42, l); }
  for (const k of [0, 1, 2]) { const a = [.62, 2.45, -2.3][k] + j(.5), up = .05 + r() * .12; add(a, up, Math.hypot(Math.cos(a) * w / 2, Math.sin(a) * d / 2) * (.90 + r() * .10) + Math.sin(up) * h * .45, .05); }
  // the broken top
  const tn = (az, up, y) => { const n = [Math.cos(az) * Math.cos(up), Math.sin(up), Math.sin(az) * Math.cos(up)]; planes.push({ n, o: n[1] * y, ledge: .10, s: planes.length * 5.3 + S }); };
  tn(cut > 0 ? 0 : Math.PI, Math.PI / 2 - Math.abs(cut), h * .90); tn(cut > 0 ? Math.PI : 0, .75 + r() * .3, h * (.97 + r() * .05)); tn(Math.PI / 2 + j(.8), .85 + r() * .3, h * (.99 + r() * .04));
  const base = (x, y, z) => { let m = -1e9; for (const p of planes) { let e = x * p.n[0] + y * p.n[1] + z * p.n[2] - p.o; if (e > m - .5) { // sheets that came away leave flat steps with ragged edges
          const a = Math.atan2(p.n[2], p.n[0]), u = -Math.sin(a) * x + Math.cos(a) * z; const c = fbm(u * .42 + p.s, y * .26, p.s * 1.7, 4); const L = p.ledge * (sm(.47, .485, c) + .8 * sm(.60, .615, c)); e += L + (noise(u * .9 + p.s, y * .7, 3.1) - .5) * .05; m = Math.max(m, e); } } return m; };
  // shell-shaped chips along the arrises and the top edge
  const chips = []; for (let i = 0; i < 15; i++) { const y = i < 5 ? h * (.80 + r() * .22) : h * r() * .95, a = r() * 6.283, R = .6 + r() * 1.7; let t = 4.5; const cx = Math.cos(a), cz = Math.sin(a) * d / w * 1.25; for (let k = 0; k < 60; k++) { const e = base(cx * t, y, cz * t); if (e < .002) break; t -= e * .8; } const bite = .05 + r() * .10; const l = Math.hypot(cx, cz); chips.push([cx * t + cx / l * (R - bite), y + (r() - .3) * .3, cz * t + cz / l * (R - bite), R]); }
  const cracks = []; for (let i = 0; i < 3; i++) { const a = r() * 3.14, n = [Math.cos(a), j(.35), Math.sin(a)]; cracks.push({ n, o: j(w * .55) * Math.abs(n[0]) + n[1] * h * .5, s: r() * 50, y0: h * (r() * .3 - .1), y1: h * (.55 + r() * .6), w: .025 + r() * .03 }); }
  const eps = .02; let crackHit = 0;
  const sdf = (x, y, z) => { x -= lean * y; let m = base(x, y, z); if (m > .8) return m; for (const c of chips) { const e = c[3] - Math.hypot(x - c[0], y - c[1], z - c[2]); if (e > m) m = e; }
    m += (noise(x * 5.1 + S, y * 4.3, z * 5.1) - .5) * .035 + (noise(x * 12 + S, y * 11, z * 12) - .5) * .014; crackHit = 0;
    for (const c of cracks) { const g = Math.abs(x * c.n[0] + y * c.n[1] + z * c.n[2] - c.o + (fbm(c.s, y * .55, c.s, 3) - .5) * .9 + (noise(c.s, y * 4, 1) - .5) * .07); const k = c.w * sm(c.y0, c.y0 + 1.5, y) * (1 - sm(c.y1 - 1.5, c.y1, y)); const e = Math.min(k - g, m + .22); if (e > m) { m = e; crackHit = 1; } } return m; };
  const P = new Int16Array(U * V * 4), N = new Int8Array(U * V * 4); const ys = h * .70;
  for (let b = 0; b < V; b++) for (let a = 0; a < U; a++) { const v = b / (V - 1), th = a / U * 6.283185307, k = v < .76 ? 0 : (v - .76) / .24, el = k * Math.PI / 2, y0 = v < .76 ? -.9 + (ys + .9) * v / .76 : ys;
    // evenly spaced on the outline, not on the angle, so the broad faces get their share
    const p4 = Math.pow(Math.pow(Math.abs(Math.cos(th)), 2.6) + Math.pow(Math.abs(Math.sin(th)), 2.6), -1 / 2.6); let dx = Math.cos(th) * p4 * w, dz = Math.sin(th) * p4 * d; const l = Math.hypot(dx, dz); dx /= l; dz /= l; const cl = Math.cos(el), sl = Math.sin(el); const D = [dx * cl, sl, dz * cl]; const ox = lean * y0; let t = 5.5;
    for (let i = 0; i < 90; i++) { const e = sdf(ox + D[0] * t, y0 + D[1] * t, D[2] * t); if (Math.abs(e) < .0015) break; t -= e * .62; if (t < .05) { t = .05; break; } }
    const x = ox + D[0] * t, y = y0 + D[1] * t, z = D[2] * t; const g = (e) => { const n = [sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)]; const q = Math.hypot(...n) || 1; return n.map((c) => c / q); }; const n = g(eps); sdf(x, y, z); const inCrack = crackHit;
    let oc = 0; for (const s of [.08, .2, .45]) oc += Math.min(1, Math.max(0, sdf(x + n[0] * s, y + n[1] * s, z + n[2] * s) / s)); oc /= 3; const i = (b * U + a) * 4; P.set([x * SCALE, y * SCALE, z * SCALE, oc * 32767], i); N.set([n[0] * 127, n[1] * 127, n[2] * 127, inCrack * 127], i); }
  return [P, N];
}
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/stones.bin"); const t0 = Date.now(); const parts = STONES.flatMap((s) => stone(s).map((a) => Buffer.from(a.buffer))); fs.writeFileSync(out, Buffer.concat(parts)); console.log(out, fs.statSync(out).size, Date.now() - t0, "ms");
