// Where everybody stands. Each "key" gives a place (and maybe a small routine) to all N people.
// x to the right, z towards the viewer, metres.
export const FOV = 15;
const TAN = Math.tan((FOV * Math.PI) / 360), TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// screen (0..1, y down) to ground for a camera { x, z, V (metres of height seen), tilt (rad from vertical) }
export function groundAt(cam, a, sx, sy, y0 = 0) {
  const d = cam.V / 2 / TAN, c = Math.cos(cam.tilt), s = Math.sin(cam.tilt), nx = (sx * 2 - 1) * TAN * a, ny = (1 - sy * 2) * TAN;
  const dy = -c + s * ny, dz = -s - c * ny, k = (d * c - y0) / -dy;
  return [cam.x + nx * k, cam.z + d * s + dz * k];
}

// ground to screen, same conventions
export function screenOf(cam, a, x, z) {
  const d = cam.V / 2 / TAN, c = Math.cos(cam.tilt), s = Math.sin(cam.tilt), dx = x - cam.x, dz = z - cam.z, w = d - dz * s, up = -dz * c;
  return [0.5 + dx / (w * TAN * a) / 2, 0.5 - up / (w * TAN) / 2, w];
}

// a canvas that also works in a worker
export const sheet = (w, h) => { if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h); const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function mask(w, h, draw, res = 9) {
  const cv = sheet(Math.ceil(w * res), Math.ceil(h * res));
  const g = cv.getContext("2d", { willReadFrequently: true }); g.scale(res, res); g.fillStyle = g.strokeStyle = "#fff"; draw(g);
  const d = g.getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height;
  let area = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) area++;
  return { w, h, area: area / res / res, has: (x, y) => { const i = (x * res) | 0, j = (y * res) | 0; return x >= 0 && y >= 0 && i < W && j < H && d[(j * W + i) * 4 + 3] > 127; } };
}
// Even but not regular: seed on a shaken hexagonal grid, then let people make room for each other inside the shape.
function fill(m, sp, rnd, iters = 26) {
  const X = [], Y = [], hy = sp * 0.866;
  for (let y = sp * 0.3, r = 0; y < m.h; y += hy, r++) for (let x = r % 2 ? sp * 0.5 : 0.1; x < m.w; x += sp) { const px = x + (rnd() - 0.5) * sp * 0.7, py = y + (rnd() - 0.5) * sp * 0.7; if (m.has(px, py)) X.push(px), Y.push(py); }
  const n = X.length, R = sp * 1.16, gw = Math.ceil(m.w / R) + 1, gh = Math.ceil(m.h / R) + 1, head = new Int32Array(gw * gh), next = new Int32Array(n);
  for (let k = 0; k < iters; k++) {
    head.fill(-1);
    for (let i = 0; i < n; i++) { const c = ((Y[i] / R) | 0) * gw + ((X[i] / R) | 0); next[i] = head[c]; head[c] = i; }
    for (let i = 0; i < n; i++) {
      let fx = 0, fy = 0; const cx = (X[i] / R) | 0, cy = (Y[i] / R) | 0;
      for (let v = Math.max(0, cy - 1); v <= Math.min(gh - 1, cy + 1); v++) for (let u = Math.max(0, cx - 1); u <= Math.min(gw - 1, cx + 1); u++)
        for (let j = head[v * gw + u]; j >= 0; j = next[j]) if (j !== i) { const dx = X[i] - X[j], dy = Y[i] - Y[j], l = Math.hypot(dx, dy); if (l < R && l > 1e-4) { const f = (R - l) / l; fx += dx * f; fy += dy * f; } }
      const s = 0.32, ax = X[i] + fx * s, ay = Y[i] + fy * s;
      if (m.has(ax, ay)) (X[i] = ax), (Y[i] = ay); else if (m.has(ax, Y[i])) X[i] = ax; else if (m.has(X[i], ay)) Y[i] = ay;
    }
  }
  return X.map((x, i) => [x, Y[i]]);
}
const line = (ax, az, bx, bz, sp) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / sp)); return Array.from({ length: n + 1 }, (_, i) => [lerp(ax, bx, i / n), lerp(az, bz, i / n)]); };

// ---- letters as single strokes of one width, so every stroke is the same few people across
const GLYPH = {
  J: [8, (g, w, h, s) => { const r = (w - s) / 2; g.moveTo(w - s / 2, 0); g.lineTo(w - s / 2, h - s / 2 - r); g.arc(s / 2 + r, h - s / 2 - r, r, 0, Math.PI); g.lineTo(s / 2, h * 0.69); }],
  A: [10.6, (g, w, h, s) => { g.moveTo(s * 0.56, h); g.lineTo(w / 2, s * 0.35); g.lineTo(w - s * 0.56, h); g.moveTo(w * 0.24, h * 0.7); g.lineTo(w * 0.76, h * 0.7); }],
  E: [7.8, (g, w, h, s) => { g.moveTo(w, s / 2); g.lineTo(s / 2, s / 2); g.lineTo(s / 2, h - s / 2); g.lineTo(w, h - s / 2); g.moveTo(s / 2, h * 0.485); g.lineTo(w * 0.92, h * 0.485); }],
  Y: [10.6, (g, w, h, s) => { g.moveTo(s * 0.56, 0); g.lineTo(w / 2, h * 0.52); g.lineTo(w - s * 0.56, 0); g.moveTo(w / 2, h * 0.47); g.lineTo(w / 2, h); }],
  O: [8.9, (g, w, h, s) => g.roundRect(s / 2, s / 2, w - s, h - s, (w - s) / 2)],
  U: [8.7, (g, w, h, s) => { const r = (w - s) / 2; g.moveTo(s / 2, 0); g.lineTo(s / 2, h - s / 2 - r); g.arc(w / 2, h - s / 2 - r, r, Math.PI, 0, true); g.lineTo(w - s / 2, 0); }],
  N: [9.6, (g, w, h, s) => { g.moveTo(s / 2, h); g.lineTo(s / 2, 0); g.moveTo(w - s / 2, h); g.lineTo(w - s / 2, 0); g.moveTo(s * 0.5, s * 0.2); g.lineTo(w - s * 0.5, h - s * 0.2); }],
  G: [9, (g, w, h, s) => { const r = (w - s) / 2; g.moveTo(w - s / 2, h * 0.29); g.lineTo(w - s / 2, s / 2 + r); g.arc(w / 2, s / 2 + r, r, 0, Math.PI, true); g.lineTo(s / 2, h - s / 2 - r); g.arc(w / 2, h - s / 2 - r, r, Math.PI, 0, true); g.lineTo(w - s / 2, h * 0.53); g.lineTo(w * 0.52, h * 0.53); }],
};
const KERN = { JA: 0.2, AE: -0.5, EY: -0.6, YO: -0.4, OU: 0.6, UN: 0.7, NG: 1.0 };
function word(str, h, s, gap) {
  let x = 0; const at = [];
  [...str].forEach((c, i) => { at.push([c, x]); const n = str[i + 1]; x += GLYPH[c][0] * (h / 24) + (n ? gap + (KERN[c + n] ?? 0) * (h / 24) : 0); });
  return mask(x, h, (g) => { g.lineWidth = s; g.lineJoin = "miter"; g.miterLimit = 3; for (const [c, px] of at) { g.save(); g.translate(px, 0); g.beginPath(); GLYPH[c][1](g, GLYPH[c][0] * (h / 24), h, s); g.stroke(); g.restore(); } });
}

export class Key {
  constructor(N, name, u0, u1, cam) {
    Object.assign(this, { N, name, u0, u1, cam, n: 0, fn: null });
    for (const k of ["x", "z", "yaw", "sit", "arms", "look", "a", "b", "c", "d", "e", "f"]) this[k] = new Float32Array(N);
    this.dyn = new Uint8Array(N); this.tag = new Uint8Array(N); this.grp = new Uint8Array(N);
  }
  add(x, z, yaw = 0, o) { const i = this.n; if (i >= this.N) return -1; this.n++; this.x[i] = x; this.z[i] = z; this.yaw[i] = yaw; if (o) for (const k in o) this[k][i] = o[k]; return i; }
  // round and round between two points, keeping to the right
  loop(ax, az, bx, bz, r, s0, v) { return this.add(ax, az, 0, { dyn: 1, a: bx, b: bz, c: r, d: s0, e: v }); }
  circle(cx, cz, r, a0, w) { return this.add(cx, cz, 0, { dyn: 2, a: r, b: a0, c: w }); }
  // straight across and off the frame, starting again far outside it
  cross(ax, az, dx, dz, L, s0, v) { return this.add(ax, az, 0, { dyn: 3, a: dx, b: dz, c: L, d: s0, e: v }); }
}

export const chainAt = (c, q) => [c.x + (q - 0.5) * c.L, c.z + Math.sin(q * 2.6) * 1.5 * c.sz - 0.9 * c.sz];
export const paveAt = (p, a, b) => { const ux = Math.cos(p.th), uz = Math.sin(p.th); return [p.x + ux * a - uz * b, p.z + uz * a + ux * b]; };

// One big square, and every chapter has its own place on it. Where the camera stands, metres.
const SITE = {
  wide: { hero: [0, 0], quote: [78, -32], about: [84, 44], skills: [184, 20], mirae: [208, 108], home: [310, 96], flow: [410, 108], meridian: [508, 96], contact: [572, 130] },
  tall: { hero: [0, 0], quote: [42, -54], about: [66, 46], skills: [140, 30], mirae: [170, 142], home: [226, 130], flow: [282, 142], meridian: [338, 126], contact: [384, 158] },
};

export function buildKeys({ N, aspect, portrait, U }) {
  const rnd = rng(20261225), T = (deg) => (deg * Math.PI) / 180, keys = [], site = portrait ? SITE.tall : SITE.wide;
  // what lies on the ground, for the shaders and the props
  const plan = { ways: [], trees: [], ring: [9e3, 9e3, 1] };
  const jit = (s) => (rnd() - 0.5) * 2 * s;
  const mk = (name, V, tilt) => { const cam = { x: site[name][0], z: site[name][1], V, tilt: T(tilt) }, k = new Key(N, name, U[name][0], U[name][1], cam); k.at = (x, y) => groundAt(cam, aspect, x, y); keys.push(k); return k; };
  const fitV = (V, W) => Math.max(V, W / aspect); // wide things must fit narrow windows
  const tallV = (V) => Math.max((V * 0.462) / aspect, V * 0.76); // same picture on a tablet held upright
  const passers = (k, lanes) => { for (const [x0, y0, x1, y1, n, w] of lanes) { const [ax, az] = k.at(x0, y0), [bx, bz] = k.at(x1, y1), L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; for (let i = 0; i < n; i++) { const o = jit(w), dir = rnd() < 0.5, s = ((i + rnd() * 0.9) / n) * L; dir ? k.cross(ax - dz * o, az + dx * o, dx, dz, L, s, 1.05 + rnd() * 0.5) : k.cross(bx - dz * o, bz + dx * o, -dx, -dz, L, s, 1.05 + rnd() * 0.5); } } };
  // worn ways: [x0, y0, x1, y1, width in metres]
  const ways = (k, list) => { for (const [x0, y0, x1, y1, w] of list) plan.ways.push([...k.at(x0, y0), ...k.at(x1, y1), w]); };

  // ---------------------------------------------------------------- hero
  {
    const k = mk("hero", portrait ? 47 / aspect : fitV(56, 100), portrait ? 30 : 31);
    k.add(...(portrait ? k.at(0.72, 0.735) : k.at(0.5, 0.795)), Math.PI + 0.12); // the coat stands apart and looks at the name
    const rows = portrait ? [["JAE", 24, aspect > 0.6 ? 0.235 : 0.265], ["YOUNG", 24, 0.5]] : [["JAEYOUNG", 25.5, 0.42]];
    let under = -1e9;
    for (let [str, h, sy] of rows) {
      // the word runs from margin to margin, like the text below it
      const S = portrait ? (str === "JAE" ? 2.7 : 1.62) : 2.55; let gap = portrait ? (str === "JAE" ? 2.6 : 1.9) : 2.4; const want = k.at(portrait ? 0.9 : 0.9355, sy)[0] - k.at(portrait ? 0.062 : 0.0645, sy)[0];
      const m0 = word(str, h, S, gap); if (!portrait) gap += (want - m0.w) / (str.length - 1); else h *= (want - (str.length - 1) * gap) / (m0.w - (str.length - 1) * gap); // on a phone each line fills the width
      const m = word(str, h, S, gap), [, cz] = k.at(0.5, sy);
      const [lx] = k.at(portrait ? 0.066 : 0.0645, sy), ox = lx, oz = Math.max(cz - h / 2, under); under = oz + h + 3.6;
      for (const [x, y] of fill(m, portrait ? 0.71 : 0.755, rnd)) {
        const r = rnd(), late = r < 0.74 ? 0 : r < 0.992 ? 0.5 + rnd() * 2.2 : 3 + rnd() * 4, up = y < h / 2 || rnd() < 0.6;
        k.add(ox + x, oz + y, jit(0.75), { dyn: 4, a: late, b: (up ? Math.PI : 0) + jit(0.95), c: 2.3 + rnd() * 1.9, look: rnd() < 0.12 ? rnd() * 0.5 : 0 });
      }
    }
    if (portrait) passers(k, [[-0.3, 0.1, 1.3, 0.04, 16, 3], [-0.3, 0.74, 1.3, 0.69, 9, 1.2]]);
    else passers(k, [[-0.15, 0.13, 1.15, 0.03, 30, 4], [-0.15, 1.09, 1.15, 0.99, 14, 1.6]]);
    ways(k, portrait ? [[-0.4, 0.1, 1.4, 0.035, 2.2]] : [[-0.2, 0.135, 2.7, -0.103, 1.7]]);
  }
  // ---------------------------------------------------------------- about: one in the middle, everyone else at work
  {
    const k = mk("about", portrait ? tallV(80) : fitV(47, 80), portrait ? 28 : 32);
    const [cx, cz] = portrait ? k.at(0.5, 0.7) : k.at(0.69, 0.51), sz = portrait ? 0.74 : 0.94, H = portrait ? 4.7 : 6.5; plan.ring = [cx, cz, H]; k.bear = [];
    const mark = (q, from) => { for (let i = from; i < k.n; i++) k.grp[i] = q + 2; }; let was = k.n;
    k.add(cx, cz, 0.3, { dyn: 9, grp: 1 }); k.centre = [cx, cz]; k.fn = "lead"; k.curves = []; k.carry = [];
    const P = portrait ? { crates: k.at(0.76, 0.515), cloth: k.at(0.75, 0.905), read: k.at(0.25, 0.915), pole: k.at(0.245, 0.535) }
      : { planks: k.at(0.832, 0.225), crates: k.at(0.885, 0.51), cloth: k.at(0.848, 0.815), read: k.at(0.607, 0.885), pave: k.at(0.478, 0.655), pole: k.at(0.6, 0.235) }, order = Object.keys(P);
    k.jobs = P; k.sz = sz;
    // planks: teams of four walk in from outside, round the pile, and out again for more
    if (P.planks) { was = k.n; const [x, z] = P.planks, r = 4.2 * sz, top = portrait ? 0 : z - k.at(0.78, -0.25)[1]; k.teams = portrait ? { x, z, r, up: 5, n: 3, v: 0.8 } : { x, z, r, up: top, n: 6, v: 0.85 }; for (let q = 0; q < k.teams.n; q++) for (const [b, c] of [[-2.3, 0.3], [-0.8, 0.3], [0.8, 0.3], [2.3, 0.3]]) k.add(x, z, 0, { dyn: 7, a: q, b: b * sz, c, arms: -0.55 }); for (let i = 0; i < 5; i++) k.add(x + jit(1.4) * sz, z - 1 + jit(1) * sz + (i - 2) * 1.1, i * 2.1, { arms: i % 2 ? -0.7 : 0 }); mark(order.indexOf("planks"), was); }
    // crates: one chain from hand to hand, bending a little
    { was = k.n; const [x, z] = P.crates, n = portrait ? 11 : 13, L = (portrait ? 10.4 : 13) * sz; k.chain = { x, z, L, n, sz }; for (let i = 0; i < n; i++) { const [a, b] = chainAt(k.chain, i / (n - 1)), s = i % 2 ? 1 : -1; k.add(a, b + s * 0.8, s > 0 ? Math.PI : 0, { dyn: 5, a: i, b: 0 }); } for (const [a, b, y] of [[-0.6, 1.5, 2.4], [0.62, 0.8, -1.4], [0.58, -2.3, -0.4]]) k.add(x + a * L, z + b, y, { arms: -0.7 }); mark(order.indexOf("crates"), was); }
    // a long cloth held out by both edges
    { was = k.n; const [x, z] = P.cloth, th = T(portrait ? -14 : -13), L = (portrait ? 12.5 : 16) * sz, w = 4.6 * sz, ux = Math.cos(th), uz = Math.sin(th); k.cloth = { x, z, th, L, w }; const n = Math.round(L / 1.45); for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * L + jit(0.15), b = s * (w / 2 + 0.36); const j = k.add(x + ux * a - uz * b, z + uz * a + ux * b, Math.atan2(uz * s, -ux * s), { arms: -0.8, look: -0.2 }); if (i === 0 || i === n) k.bear.push([j, i ? 1 : 0, s]); } for (let i = 0; i < 4; i++) { const a = L / 2 + 0.9, b = (i / 3 - 0.5) * w * 0.8; k.add(x + ux * a - uz * b, z + uz * a + ux * b, Math.atan2(-ux, -uz), { arms: -0.9, look: -0.25 }); } mark(order.indexOf("cloth"), was); }
    // readers in half circles, papers on their knees
    { was = k.n; const [x, z] = P.read; for (let r = 0; r < 4; r++) { const rr = (2.4 + r * 1.55) * sz, n = Math.round((rr * 3.3) / 1.3); for (let i = 0; i <= n; i++) { if (rnd() < 0.06) continue; const a = Math.PI + T(-6) + (T(192) * i) / n; k.add(x + Math.cos(a) * rr, z + 1.4 * sz + Math.sin(a) * rr, Math.atan2(-Math.cos(a), -Math.sin(a)) + jit(0.12), { sit: 0.94 + rnd() * 0.06, look: -0.45 }); } } k.add(x, z + 1.8 * sz, Math.PI, { look: -0.4 }); mark(order.indexOf("read"), was); }
    // paving laid stone by stone
    if (P.pave) { was = k.n; const [x, z] = P.pave, L = 12 * sz, th = T(portrait ? 14 : 14), ux = Math.cos(th), uz = Math.sin(th), at = (a, b) => [x + ux * a - uz * b, z + uz * a + ux * b]; k.pave = { x, z, L, th, sz };
      for (const [a, b, y] of [[L * 0.5 + 0.9, -0.7, -1.57], [L * 0.5 + 0.9, 0.8, -1.57], [L * 0.33, 1.9, 3.14], [L * 0.2, -1.8, 0]]) k.add(...at(a, b), y - th, { sit: 0.82, arms: -0.85, look: -0.3 });
      for (const [a, b, y] of [[-L * 0.56, -2.2, 0.7], [-L * 0.1, 2.4, 2.8], [L * 0.62, 2.4, 3.6]]) k.add(...at(a, b), y);
      const A = at(-L * 0.52, -3.1 * sz), B = at(L * 0.5, -3.1 * sz), n = portrait ? 8 : 11, D = Math.hypot(B[0] - A[0], B[1] - A[1]), full = 2 * D + TAU * 0.7; for (let i = 0; i < n; i++) k.carry.push(k.loop(...B, ...A, 0.7, ((i + jit(0.15)) / n) * full, 0.95)); mark(order.indexOf("pave"), was); }
    // a tall pole going up on ropes
    { was = k.n; const [x, z] = P.pole, th = T(portrait ? 188 : 194), len = (portrait ? 11 : 12.5) * sz; k.pole = { x, z, th, len, hands: [] }; for (const f of [-0.5, 0, 0.5]) { const a = th + Math.PI + f, dx = Math.cos(a), dz = Math.sin(a); k.pole.hands.push([x + dx * 5 * sz, z + dz * 5 * sz, x + dx * 9.7 * sz, z + dz * 9.7 * sz]); for (let i = 0; i < 6; i++) { const r = (5 + i * 0.94) * sz, s = i % 2 ? 0.3 : -0.3; k.add(x + dx * r - dz * s, z + dz * r + dx * s, Math.atan2(-dx, -dz), { arms: -0.75, look: 0.25 }); } } for (let i = 0; i < 6; i++) { const r = 0.9 + (i >> 1) * 1.1, s = i % 2 ? 0.55 : -0.55, dx = Math.cos(th), dz = Math.sin(th); k.add(x + dx * r * sz - dz * s, z + dz * r * sz + dx * s, Math.atan2(-dx, -dz) + jit(0.2), { arms: 0.75, look: 0.5 }); } mark(order.indexOf("pole"), was); }
    // people going to the middle with a question and back with an answer
    const stops = portrait ? { crates: 4.4, cloth: 4.4, read: 6, pole: 2.6 } : { planks: 5.6, crates: 7.6, cloth: 4.8, read: 6.4, pave: 5.6, pole: 3 };
    order.map((n) => [P[n], stops[n]]).forEach(([p, stop], i) => { was = k.n; const dx = p[0] - cx, dz = p[1] - cz, D = Math.hypot(dx, dz), ux = dx / D, uz = dz / D, r1 = D - stop, bow = (i % 2 ? 1 : -1) * (r1 - H) * 0.12; if (r1 - H < 2) return; const c = { ax: cx + ux * H, az: cz + uz * H, bx: cx + ux * r1, bz: cz + uz * r1, mx: cx + ux * (H + r1) * 0.5 - uz * bow, mz: cz + uz * (H + r1) * 0.5 + ux * bow }; c.D = Math.hypot(c.mx - c.ax, c.mz - c.az) * 0.5 + Math.hypot(c.bx - c.mx, c.bz - c.mz) * 0.5 + (r1 - H) * 0.5; const id = k.curves.push(c) - 1, L = 2 * c.D + TAU * 0.6, n = Math.max(4, Math.round(L / 2.1)); for (let j = 0; j < n; j++) k.add(c.ax, c.az, 0, { dyn: 6, a: id, b: L, c: 0.6, d: ((j + jit(0.22)) / n) * L, e: 1.2 }); mark(i, was); });
    // the older street that crosses this end of the square, with plane trees beside it
    const [ex, ez] = portrait ? k.at(0, 0.985) : k.at(0, 0.745); plan.strip = [-0.2419 * ex + 0.9703 * ez, portrait ? 1.3 : 1.9, ex - 12, site.about[0] + (portrait ? 30 : 51)];
    const [tx, tz] = portrait ? k.at(-0.02, 0.74) : k.at(-0.012, 0.375); { const dir = T(-29); plan.trees.push({ x: tx - Math.cos(dir) * 42.5, z: tz - Math.sin(dir) * 42.5, dir, len: 46, s: portrait ? 0.8 : 1.05, key: "about" }); }
  }
  // ---------------------------------------------------------------- Mirae: a recording
  {
    const k = mk("mirae", portrait ? tallV(92) : fitV(56, 100), portrait ? 28 : 33);
    const [x0, zc] = portrait ? k.at(0.075, 0.37) : k.at(0.068, 0.315), [x1] = portrait ? k.at(1.03, 0.37) : k.at(1.02, 0.315);
    // the recording is a band that runs past the frame on both sides and comes in again on the right
    const sp = portrait ? 1.5 : 1.72, xa = k.at(-0.02, 0.2)[0] - 5, n = Math.ceil((k.at(1.02, 0.2)[0] + 9 - xa) / sp); k.x0 = x0; k.x1 = x1; k.xa = xa; k.L = n * sp; k.zc = zc; k.line = zc + (portrait ? 16.2 : 16.4);
    k.add(x0, k.line, Math.PI / 2, { dyn: 9, grp: 9 });
    const parts = portrait ? [[0, 0.3, 1], [0.385, 0.66, 2], [0.75, 0.94, 1]] : [[0, 0.28, 1], [0.32, 0.58, 2], [0.615, 0.77, 1], [0.805, 0.965, 2]];
    for (let i = 0; i < n; i++) {
      const t = i / n, p = parts.find((q) => t >= q[0] - 0.001 && t <= q[1] + 0.001); if (!p) { k.add(xa + i * sp, zc, 0, { dyn: 9, a: xa + i * sp, c: rnd(), d: rnd() }); continue; }
      const q = (t - p[0]) / (p[1] - p[0]), env = Math.sin(Math.PI * clamp(q * 0.94 + 0.03)) ** 0.55;
      const syl = 0.32 + 0.68 * Math.abs(Math.sin(i * 0.83 + p[0] * 9)) * (0.55 + 0.45 * Math.sin(i * 0.31 + p[2] * 2)) + 0.2 * Math.sin(i * 2.1);
      const half = Math.max(1.1, (portrait ? 11 : 12.6) * env * clamp(syl, 0.14, 1)), m = Math.max(1, Math.round(half / 0.8));
      for (let j = -m; j <= m; j++) k.add(xa + i * sp + jit(0.05), zc + j * 0.8, jit(0.25), { dyn: 9, tag: p[2], a: xa + i * sp, b: j / m, c: rnd(), d: (k.n * 0.61803) % 1 });
    }
    k.fn = "record"; plan.drain = k.line + 0.75;
    plan.ways.push([k.at(-0.12, 0.5)[0], k.line, k.at(1.12, 0.5)[0], k.line, 1.2]);
  }
  // ---------------------------------------------------------------- Home.app: boxes and lines, ticked off
  {
    const k = mk("home", portrait ? tallV(84) : fitV(51, 87), portrait ? 26 : 30);
    const [lx, tz] = portrait ? k.at(0.09, 0.15) : k.at(0.495, 0.115), s = portrait ? 7 : 7.6, step = portrait ? 9.4 : 11.6;
    const lens = portrait ? [20, 14.5, 22.5, 17] : [26.5, 19.5, 30, 23]; k.add(0, 0);
    for (let r = 0; r < 4; r++) {
      const z = tz + r * step, sq = 0.66;
      for (const l of [line(0, 0, s, 0, sq), line(s, 0, s, s, sq), line(s, s, 0, s, sq), line(0, s, 0, 0, sq)]) for (const p of l.slice(0, -1)) k.add(lx + p[0] + jit(0.05), z + p[1] + jit(0.05), jit(0.3), { tag: 2 });
      const bx = lx + s + (portrait ? 2.4 : 3.6);
      for (let c = 0; c < lens[r] / 0.84; c++) for (let q = 0; q < 3; q++) k.add(bx + c * 0.84 + jit(0.05) + (q % 2) * 0.2, z + s / 2 + (q - 1) * 0.92 + jit(0.05), jit(0.3));
      // the tick waits in a loose knot beside the line until its turn
      const tick = [], P = (x, y) => [s * x, s * y]; for (const w of portrait ? [0] : [-0.36, 0.36]) { const [ax, ay] = P(0.25, 0.5), [bx2, by] = P(0.44, 0.7), [cx2, cy] = P(0.77, 0.28); tick.push(...line(ax + w * 0.7, ay - w * 0.7, bx2 + w * 0.7, by - w * 0.7, 0.7).slice(0, -1), ...line(bx2 - w * 0.75, by - w * 0.65, cx2 - w * 0.75, cy - w * 0.65, 0.7)); }
      const kx = portrait ? bx + lens[r] + 3 : lx - 6.4, used = r < 3 ? tick : [];
      used.forEach((p, i) => { const a = i * 2.4, rr = 0.55 * Math.sqrt(i + 0.6); const j = i === 0 && r === 2 ? 0 : k.add(0, 0); k.dyn[j] = 9; k.grp[j] = r + 1; if (j) k.tag[j] = 1; k.a[j] = lx + p[0]; k.b[j] = z + p[1]; k.x[j] = kx + Math.cos(a) * rr; k.z[j] = z + s / 2 + Math.sin(a) * rr; k.yaw[j] = rnd() * TAU; k.c[j] = rnd(); });
    }
    k.fn = "ticks"; plan.home = [lx - (portrait ? 0 : 0), tz]; // the big squares are set out from the first box
  }
  // ---------------------------------------------------------------- FlowState: a loose cloud becomes straight rows
  {
    const k = mk("flow", portrait ? tallV(94) : fitV(52, 91), portrait ? 28 : 33);
    const rows = 8, [gx, gz] = portrait ? k.at(0.47, 0.375) : k.at(0.455, 0.375), [x0] = k.at(portrait ? -0.25 : -0.12, 0.3), [x1] = k.at(portrait ? 1.3 : 1.12, 0.36), sp = portrait ? 1.02 : 1.05;
    const dz = portrait ? 3.7 : 3.9, M = Math.floor((x1 - x0) / sp) * rows;
    k.flow = { x0, L: x1 - x0, gx, gz, rz: gz + (portrait ? 0 : 0.6), dz, wide: portrait ? 15 : 18, lift: portrait ? 0 : 1, fan: portrait ? 11 : 15 };
    k.add(gx + 0.6, gz - (portrait ? 3.4 : 4.4), 0.2);
    for (let i = 0; i < M; i++) { const r = i % rows; k.add(x0 + (i / M) * (x1 - x0), gz + jit(9), 0, { dyn: 9, grp: 1, a: rnd(), b: rnd() * TAU, c: (Math.floor(i / rows) + (r % 2) * 0.5) / Math.floor(M / rows), e: r - (rows - 1) / 2 }); }
    k.fn = "sort"; plan.lanes = [gx + (portrait ? 4 : 6), k.flow.rz, dz, k.flow.rz + dz * 4 + 1.4];
    const [tx, tz] = portrait ? k.at(0.75, -0.2) : k.at(0.1, -0.2); plan.trees.push({ x: tx, z: tz, dir: T(4), len: 46, s: portrait ? 0.7 : 0.9, key: "flow" });
  }
  // ---------------------------------------------------------------- Meridian: people at the height of the numbers
  {
    const k = mk("meridian", portrait ? tallV(84) : fitV(46, 82), portrait ? 50 : 57);
    const nx = portrait ? 5 : 6, nz = portrait ? 4 : 4, p = portrait ? 5.5 : 6.1, w = 3.75, [cx, cz] = portrait ? k.at(0.54, 0.4) : k.at(0.695, 0.58), th = T(portrait ? -28 : -25), co = Math.cos(th), si = Math.sin(th);
    const R = (u, v) => [cx + u * co + v * si, cz - u * si + v * co];
    k.bars = { nx, nz, w, th, p, cx, cz, x: new Float32Array(nx * nz), z: new Float32Array(nx * nz), h: new Float32Array(nx * nz) };
    k.add(0, 0); const table = portrait ? TALLBARS : BARS; let top = 0; for (let b = 0; b < nx * nz; b++) { k.bars.h[b] = table[b]; if (table[b] > table[top]) top = b; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const b = j * nx + i, bu = (i - (nx - 1) / 2) * p, bv = (j - (nz - 1) / 2) * p; [k.bars.x[b], k.bars.z[b]] = R(bu, bv); if (b === top) continue;
      const crowdK = clamp(0.12 + table[b] / 8.5); // few on the low ones, many on the high ones
      for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { if (rnd() > crowdK) continue; const [x, z] = R(bu + (u - 1.5) * 0.92 + jit(0.12), bv + (v - 1.5) * 0.92 + jit(0.12)); k.add(x, z, jit(0.7), { dyn: 9, a: b, look: rnd() < 0.2 ? 0.3 : 0 }); }
    }
    k.x[0] = k.bars.x[top]; k.z[0] = k.bars.z[top]; k.dyn[0] = 9; k.a[0] = top; k.yaw[0] = -0.3; k.top = top;
    if (!portrait) passers(k, [[1.1, 0.06, -0.2, 0.13, 9, 2]]);
    k.fn = "bars";
    ways(k, [[1.2, 0.05, -0.3, 0.14, 1.8]]);
  }
  // ---- the new terrace: a level field of squared stone with a border, from the recording to the chart
  const cut = (a, b) => (site[a][0] + site[b][0]) / 2;
  plan.terrace = [cut("skills", "mirae") - (portrait ? 14 : 43), portrait ? 84 : 60, site.meridian[0] + (portrait ? 23 : 41), site.mirae[1] + 80]; plan.cuts = [cut("mirae", "home") + (portrait ? 0 : 3), cut("home", "flow"), cut("flow", "meridian") + (portrait ? 0 : 4)];
  for (const k of keys) delete k.at; // a function cannot travel between threads
  return { keys, plan, portrait, aspect };
}
// heights of the bars in metres, from the far row to the near one
const BARS = [9.4, 5.6, 3.4, 2.6, 4.2, 3.0, 5.2, 3.6, 1.8, 1.9, 3.3, 2.2, 2.9, 2.3, 1.9, 2.8, 2.1, 1.9, 1.9, 1.9, 2.4, 2.0, 1.9, 2.3];
const TALLBARS = [8.6, 5.2, 3.2, 3.9, 2.8, 4.8, 3.2, 1.9, 2.8, 2.0, 2.7, 1.9, 1.9, 2.4, 1.9, 1.9, 2.3, 1.9, 1.9, 2.2];
