// Everything about the square that can be worked out before it is drawn: places, clothes, figures, textures. No DOM and no WebGL, so it runs in a worker.
import { buildKeys, groundAt, screenOf, rng, sheet } from "./formations.js";
import { person, wardrobe, KINDS } from "./people.js";

// ---- who goes where. Halving both crowds the same way gives short walks that do not cross; then neighbours swap where it helps.
function match(P, Q, rnd, sweeps = 24) {
  const n = P.length, out = new Int32Array(n), A = Array.from({ length: n }, (_, i) => i), B = A.slice();
  const rec = (a, b) => {
    if (a.length <= 1) { if (a.length) out[a[0]] = b[0]; return; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const j of b) { const q = Q[j]; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const ax = x1 - x0 > y1 - y0 ? 0 : 1; a.sort((i, j) => P[i][ax] - P[j][ax]); b.sort((i, j) => Q[i][ax] - Q[j][ax]); const m = a.length >> 1;
    rec(a.slice(0, m), b.slice(0, m)); rec(a.slice(m), b.slice(m));
  };
  rec(A, B);
  const D = (i, j) => (P[i][0] - Q[j][0]) ** 2 + (P[i][1] - Q[j][1]) ** 2, S = Array.from({ length: n }, (_, i) => i).sort((i, j) => P[i][0] - P[j][0]);
  for (let k = 0; k < n * sweeps; k++) { const a = (rnd() * n) | 0, b = Math.min(n - 1, a + 1 + ((rnd() * rnd() * n * 0.5) | 0)), i = S[a], j = S[b]; if (i !== j && D(i, out[j]) + D(j, out[i]) < D(i, out[i]) + D(j, out[j])) { const t = out[i]; out[i] = out[j]; out[j] = t; } }
  return out;
}

// Everybody gets a place in every picture. The first picture of the plaza, the one with the jobs and the first project start from nothing;
// from one project to the next those who were closest move over, and the rest stay, step out of the frame, or go ahead to the next picture.
function assign({ keys, aspect }, N, tribe) {
  const rnd = rng(5), px = new Float32Array(N), pz = new Float32Array(N), slot = [];
  const box = (k, ss) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const j of ss) { a = Math.min(a, k.x[j]); b = Math.max(b, k.x[j]); c = Math.min(c, k.z[j]); d = Math.max(d, k.z[j]); } return (x, z) => Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - d)) + 0.15 * Math.hypot(x - (a + b) / 2, z - (c + d) / 2); };
  const inside = (cam, x, z, m) => { const [sx, sy] = screenOf(cam, aspect, x, z); return sx > -m && sx < 1 + m && sy > -m && sy < 1 + m; };
  keys.forEach((k, ki) => {
    const fresh = ki < 3, next = ki > 1 ? keys[ki + 1] : null, s = new Int32Array(N), n0 = k.n; let people = Array.from({ length: N - 1 }, (_, i) => i + 1), slots = Array.from({ length: n0 - 1 }, (_, i) => i + 1);
    for (const t of [1, 2, 0]) { // two clothing families where the picture needs them, then everybody else
      const ss = t ? slots.filter((j) => k.tag[j] === t) : slots; if (!ss.length) continue; const pool = t ? people.filter((i) => tribe[i] === t) : people; let ps;
      if (fresh) { ps = pool.slice(0, ss.length); ps.forEach((i, q) => (s[i] = ss[q])); }
      else { const D = box(k, ss), d = new Map(); for (const i of pool) d.set(i, D(px[i], pz[i])); ps = [...pool].sort((a, b) => d.get(a) - d.get(b)).slice(0, ss.length); const m = match(ps.map((i) => [px[i], pz[i]]), ss.slice(0, ps.length).map((j) => [k.x[j], k.z[j]]), rnd, 30); ps.forEach((i, q) => (s[i] = ss[m[q]])); }
      const used = new Set(ps), us = new Set(ss.slice(0, ps.length)); people = people.filter((i) => !used.has(i)); slots = slots.filter((j) => !us.has(j));
    }
    if (fresh) for (const i of people) px[i] = 1e6;
    // who is needed next goes ahead and waits there
    const ahead = new Set();
    if (next) { const want = [0, 1, 2].map((t) => { let c = 0; for (let j = 1; j < next.n; j++) if (next.tag[j] === t) c++; return Math.round(c * 1.04); });
      for (const t of [1, 2, 0]) { if (!want[t]) continue; const c = next.cam, pool = people.filter((i) => !ahead.has(i) && (!t || tribe[i] === t)), dd = new Map(pool.map((i) => [i, px[i] > 1e5 ? rnd() * 10 : (px[i] - c.x) ** 2 + (pz[i] - c.z) ** 2])); for (const i of pool.sort((a, b) => dd.get(a) - dd.get(b)).slice(0, want[t])) ahead.add(i); } }
    let free = n0;
    for (const i of people) {
      const j = (s[i] = free++), near = next && Math.hypot(px[i] - next.cam.x, pz[i] - next.cam.z) < 30; let x = px[i], z = pz[i];
      if (x > 1e5 && !ahead.has(i)) { do { x = k.cam.x + (rnd() - 0.5) * 230; z = k.cam.z + (rnd() - 0.5) * 190; } while (inside(k.cam, x, z, 0.12)); }
      else if (ahead.has(i) && !near) { let g = 0; do { const a = rnd() * 6.2832, r = Math.sqrt(rnd()); [x, z] = groundAt(next.cam, aspect, 0.52 + Math.cos(a) * r * 0.62, 0.5 + Math.sin(a) * r * 0.6); } while (inside(k.cam, x, z, 0.06 + rnd() * 0.3) && g++ < 80); }
      if (inside(k.cam, x, z, 0.1)) { // step out of the frame by the nearest side
        const [sx, sy] = screenOf(k.cam, aspect, x, z), m = 0.12 + rnd() ** 1.6 * 0.42, e = [sx, 1 - sx, sy, 1 - sy], w = e.indexOf(Math.min(...e)); [x, z] = groundAt(k.cam, aspect, w === 0 ? -m : w === 1 ? 1 + m : sx, w === 2 ? -m : w === 3 ? 1 + m : sy); }
      k.x[j] = x; k.z[j] = z; k.yaw[j] = rnd() * 6.2832; k.look[j] = rnd() < 0.2 ? -0.2 : 0;
    }
    for (let i = 0; i < N; i++) { px[i] = k.x[s[i]]; pz[i] = k.z[s[i]]; }
    k.who = new Int32Array(N); for (let i = 0; i < N; i++) k.who[s[i]] = i; slot.push(s);
  });
  return slot;
}

// soft tiling cloud noise for stains, puddles and drifts
function clouds(n) {
  const out = new Float32Array(n * n), soft = new Float32Array(n * n), rnd = rng(31); let amp = 1;
  for (let c = 4; c <= 128; c *= 2, amp *= 0.56) {
    const g = Float32Array.from({ length: c * c }, rnd), w = new Float32Array(n), i0 = new Int32Array(n), i1 = new Int32Array(n);
    for (let i = 0; i < n; i++) { const f = (i / n) * c, k = Math.floor(f), t = f - k; i0[i] = k; i1[i] = (k + 1) % c; w[i] = t * t * t * (t * (t * 6 - 15) + 10); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = g[i0[y] * c + i0[x]], b = g[i0[y] * c + i1[x]], d = g[i1[y] * c + i0[x]], e = g[i1[y] * c + i1[x]], p = a + (b - a) * w[x], q = d + (e - d) * w[x]; const v = (p + (q - p) * w[y] - 0.5) * amp; out[y * n + x] += v; if (c <= 16) soft[y * n + x] += v; }
  }
  const px = new Uint8Array(n * n * 2); for (let i = 0; i < n * n; i++) { px[i * 2] = Math.max(0, Math.min(255, (0.5 + out[i] * 0.62 + (rnd() - 0.5) / 255) * 255)); px[i * 2 + 1] = Math.max(0, Math.min(255, (0.5 + soft[i] * 0.7 + (rnd() - 0.5) / 255) * 255)); }
  return { n, data: px };
}

// 46 by 14 metres. White is in the way of the light.
function trees(rnd) {
  const S = 44.5, cv = sheet(2048, 624), TAU = Math.PI * 2; const g = cv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height); g.setTransform(S, 0, 0, -S, 0, cv.height); g.strokeStyle = g.fillStyle = "#fff"; g.lineCap = "round";
  const j = (a) => (rnd() - 0.5) * 2 * a;
  for (const x0 of [4.8, 13.4, 22, 30.4, 38.8]) {
    const tips = [], cx = x0 + j(0.4), top = 11.2 + j(0.6);
    const grow = (x, y, a, l, w, d) => { const n = 3; for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * (l / n), ny = y + Math.sin(a) * (l / n); g.lineWidth = w * (1 - (0.35 * i) / n); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += j(0.16); if (d < 4) tips.push([x, y, d]); } if (d <= 0 || y > top) return; const k = d > 3 ? 3 : rnd() < 0.4 ? 3 : 2; for (let i = 0; i < k; i++) grow(x, y, a + (k === 2 ? (i ? 0.42 : -0.42) : (i - 1) * 0.52) + j(0.22), l * (0.66 + rnd() * 0.2), w * 0.62, d - 1); };
    grow(cx, 0, Math.PI / 2 + j(0.04), 3.15, 0.40, 6);
    for (const [x, y, d] of tips) { const m = d === 0 ? 5 : 2; for (let i = 0; i < m; i++) { const r = 0.09 + rnd() * 0.17, a = rnd() * TAU, q = Math.sqrt(rnd()) * 0.75, X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q; if (Math.abs(X - cx) > 4.4) continue; g.beginPath(); g.ellipse(X, Y, r, r * (0.55 + rnd() * 0.4), rnd() * TAU, 0, TAU); g.fill(); } }
  }
  const d = g.getImageData(0, 0, cv.width, cv.height).data, out = new Uint8Array(cv.width * cv.height); for (let i = 0; i < out.length; i++) out[i] = d[(cv.height - 1 - ((i / cv.width) | 0)) * cv.width * 4 + (i % cv.width) * 4];
  return { w: cv.width, h: cv.height, data: out };
}

export function places({ N, aspect, portrait, U, coat }) {
  const wear = wardrobe(N, rng, coat), plan = buildKeys({ N, aspect, portrait, U }); plan.slot = assign(plan, N, wear.tribe); plan.wear = wear;
  for (const k of plan.keys) { delete k.N; Object.setPrototypeOf(k, Object.prototype); } return plan;
}
export function figures(detail) { return { people: [...KINDS, "one"].map((k) => (k === "one" ? { hi: person("coat", 2.4), lo: person("coat", 1.4) } : { hi: person(k, detail), lo: person(k, 0.6) })), clouds: clouds(512), trees: trees(rng(11)) }; }
