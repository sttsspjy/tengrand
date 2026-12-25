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

function mask(w, h, draw, res = 9) {
  const cv = document.createElement("canvas"); cv.width = Math.ceil(w * res); cv.height = Math.ceil(h * res);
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

// One big square, and every chapter has its own place on it. Where the camera stands, metres.
const SITE = {
  wide: { hero: [0, 0], quote: [78, -32], about: [84, 44], skills: [184, 20], mirae: [208, 108], home: [310, 96], flow: [410, 108], meridian: [508, 96], contact: [572, 130] },
  tall: { hero: [0, 0], quote: [42, -54], about: [66, 46], skills: [140, 30], mirae: [170, 142], home: [226, 130], flow: [282, 142], meridian: [338, 126], contact: [384, 158] },
};

export function buildKeys({ N, aspect, portrait, U }) {
  const rnd = rng(20261225), T = (deg) => (deg * Math.PI) / 180, keys = [], site = portrait ? SITE.tall : SITE.wide;
  // what lies on the ground, for the shaders and the props
  const plan = { ways: [], puddles: [], trees: [], lamps: [], ring: [9e3, 9e3, 1] };
  const jit = (s) => (rnd() - 0.5) * 2 * s;
  const mk = (name, V, tilt) => { const cam = { x: site[name][0], z: site[name][1], V, tilt: T(tilt) }, k = new Key(N, name, U[name][0], U[name][1], cam); k.at = (x, y) => groundAt(cam, aspect, x, y); keys.push(k); return k; };
  const fitV = (V, W) => Math.max(V, W / aspect); // wide things must fit narrow windows
  const tallV = (V) => Math.max((V * 0.462) / aspect, V * 0.76); // same picture on a tablet held upright
  const passers = (k, lanes) => { for (const [x0, y0, x1, y1, n, w] of lanes) { const [ax, az] = k.at(x0, y0), [bx, bz] = k.at(x1, y1), L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; for (let i = 0; i < n; i++) { const o = jit(w), dir = rnd() < 0.5, s = ((i + rnd() * 0.9) / n) * L; dir ? k.cross(ax - dz * o, az + dx * o, dx, dz, L, s, 1.05 + rnd() * 0.5) : k.cross(bx - dz * o, bz + dx * o, -dx, -dz, L, s, 1.05 + rnd() * 0.5); } } };
  // worn ways and single tracks: [x0, y0, x1, y1, width in metres, 0 worn way | 1 one person's track]
  const ways = (k, list) => { for (const [x0, y0, x1, y1, w, one = 0, bend = 0] of list) plan.ways.push([...k.at(x0, y0), ...k.at(x1, y1), w, one, bend]); };
  // puddles lie in low spots away from the words: [x, y, long, short, turn]
  const pools = (k, list) => { for (const [x, y, a, b = a * 0.6, r = 0.25] of list) plan.puddles.push([...k.at(x, y), a, b, r]); };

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
    ways(k, portrait ? [[-0.4, 0.1, 1.4, 0.035, 2.2], [0.8, 1.05, 0.72, 0.735, 0.4, 1]] : [[-0.2, 0.135, 2.7, -0.103, 1.7], [0.44, 1.06, 0.5, 0.795, 0.4, 1], [-0.1, 0.71, 0.36, 1.06, 0.4, 1, 1]]);
    pools(k, portrait ? [[0.2, 0.71, 5, 2.4], [0.9, 0.12, 5, 3]] : [[0.36, 0.72, 9.5, 3.2], [0.93, 0.13, 8, 3.4]]);
  }
  // ---------------------------------------------------------------- quote: the horn
  {
    const k = mk("quote", portrait ? 72 : fitV(47.5, 80), portrait ? 31 : 33);
    const [sx, sz] = portrait ? k.at(0.3, 0.9) : k.at(0.3, 0.765), axis = portrait ? T(-68) : T(-15);
    const dir = Math.PI / 2 - axis; k.add(sx, sz, dir, { dyn: 9, grp: 1 }); k.dir = dir;
    k.origin = [sx, sz]; k.axis = axis;
    const far = portrait ? sz - k.at(0.3, 0.262)[1] : 84;
    for (let r = 5, i = 0; r < far; i++) {
      const half = T(lerp(portrait ? 14 : 15, portrait ? 40 : 47, smooth((r - 4) / 34))), sp = Math.min(1.35, 0.92 + r * 0.008), n = Math.max(3, Math.round((2 * half * r) / sp));
      for (let j = 0; j <= n; j++) {
        if (k.n >= N - 60) break;
        const a = axis - half + (2 * half * j) / n + jit(0.12) / r, rr = r + jit(0.13);
        k.add(sx + Math.cos(a) * rr, sz + Math.sin(a) * rr, Math.atan2(-Math.cos(a), -Math.sin(a)) + jit(0.18), { dyn: 9, a: rr, b: rnd() });
      }
      r += Math.min(1.75, 1.16 + r * 0.012);
    }
    k.fn = "wave";
    ways(k, portrait ? [[-0.1, 0.98, 0.29, 0.9, 0.4, 1]] : [[-0.06, 0.62, 0.295, 0.762, 0.4, 1, 1]]);
    pools(k, portrait ? [[0.75, 0.93, 5, 2.4]] : [[0.13, 0.56, 7.5, 3.4], [0.45, 0.93, 4.6, 2]]);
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
    { was = k.n; const [x, z] = P.crates, n = portrait ? 11 : 13, L = (portrait ? 10.4 : 13) * sz; k.chain = { x, z, L, n, at: (q) => [x + (q - 0.5) * L, z + Math.sin(q * 2.6) * 1.5 * sz - 0.9 * sz] }; for (let i = 0; i < n; i++) { const [a, b] = k.chain.at(i / (n - 1)), s = i % 2 ? 1 : -1; k.add(a, b + s * 0.8, s > 0 ? Math.PI : 0, { dyn: 5, a: i, b: 0 }); } for (const [a, b, y] of [[-0.6, 1.5, 2.4], [0.62, 0.8, -1.4], [0.58, -2.3, -0.4]]) k.add(x + a * L, z + b, y, { arms: -0.7 }); mark(order.indexOf("crates"), was); }
    // a long cloth held out by both edges
    { was = k.n; const [x, z] = P.cloth, th = T(portrait ? -14 : -13), L = (portrait ? 12.5 : 16) * sz, w = 4.6 * sz, ux = Math.cos(th), uz = Math.sin(th); k.cloth = { x, z, th, L, w }; const n = Math.round(L / 1.45); for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * L + jit(0.15), b = s * (w / 2 + 0.36); const j = k.add(x + ux * a - uz * b, z + uz * a + ux * b, Math.atan2(uz * s, -ux * s), { arms: -0.8, look: -0.2 }); if (i === 0 || i === n) k.bear.push([j, i ? 1 : 0, s]); } for (let i = 0; i < 4; i++) { const a = L / 2 + 0.9, b = (i / 3 - 0.5) * w * 0.8; k.add(x + ux * a - uz * b, z + uz * a + ux * b, Math.atan2(-ux, -uz), { arms: -0.9, look: -0.25 }); } mark(order.indexOf("cloth"), was); }
    // readers in half circles, papers on their knees
    { was = k.n; const [x, z] = P.read; for (let r = 0; r < 4; r++) { const rr = (2.4 + r * 1.55) * sz, n = Math.round((rr * 3.3) / 1.3); for (let i = 0; i <= n; i++) { if (rnd() < 0.06) continue; const a = Math.PI + T(-6) + (T(192) * i) / n; k.add(x + Math.cos(a) * rr, z + 1.4 * sz + Math.sin(a) * rr, Math.atan2(-Math.cos(a), -Math.sin(a)) + jit(0.12), { sit: 0.94 + rnd() * 0.06, look: -0.45 }); } } k.add(x, z + 1.8 * sz, Math.PI, { look: -0.4 }); mark(order.indexOf("read"), was); }
    // paving laid stone by stone
    if (P.pave) { was = k.n; const [x, z] = P.pave, L = 12 * sz, th = T(portrait ? 14 : 14), ux = Math.cos(th), uz = Math.sin(th), at = (a, b) => [x + ux * a - uz * b, z + uz * a + ux * b]; k.pave = { x, z, L, th, sz, at };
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
    pools(k, portrait ? [[0.52, 0.985, 5, 2]] : [[0.17, 0.72, 7.5, 2.8], [0.47, 0.955, 4.4, 1.7]]);
  }
  // ---------------------------------------------------------------- skills: people wait on the broad steps, one group comes down
  {
    const k = mk("skills", portrait ? tallV(92) : fitV(59, 103), portrait ? 28 : 33);
    const [ox, oz] = portrait ? k.at(0.5, 0.845) : k.at(0.703, 0.668), f = portrait ? 0.78 : 1, forms = figures(rnd);
    k.add(ox, oz + 15.5 * f, Math.PI, { dyn: 9, grp: 7 }); k.stage = [ox, oz, f]; k.ship = forms.ship; k.haul = []; k.stack = [ox + STACK[0] * f, oz + STACK[1] * f, f];
    { const [tx, tz] = portrait ? k.at(-0.1, 0.62) : k.at(-0.005, 0.44), dir = T(-24); plan.trees.push({ x: tx - Math.cos(dir) * 42.5, z: tz - Math.sin(dir) * 42.5, dir, len: 46, s: portrait ? 0.8 : 1.35, key: "skills", from: 0.755 }); }
    k.fx = new Float32Array(N); k.fz = new Float32Array(N); k.fy = new Float32Array(N); k.fm = new Uint8Array(N);
    const st = (k.steps = portrait ? { x: ox, z: oz, r0: 17.2, dep: 1.5, n: 6, h: 0.3, a0: T(-151), a1: T(-29) } : { x: ox, z: oz, r0: 23.6, dep: 1.86, n: 7, h: 0.34, a0: T(-131), a1: T(6) });
    const span = portrait ? [T(-147), T(-33)] : [T(-128), T(-19)], w = (span[1] - span[0]) / 6;
    for (let g = 0; g < 6; g++) {
      const F = forms[g], spots = waiting(g, F.length, st, span[0] + w * (g + 0.5), w * 0.5, rnd, portrait, (a, b) => (portrait ? (a < 0.5 ? k.at(-0.15 - b * 0.4, 0.5 + a) : k.at(1.15 + b * 0.4, a)) : k.at(0.36 + g * 0.1 + a * 0.2, -0.13 - b * 0.22)));
      const pair = match(spots.map((b) => [b.x, b.z]), F.map((q) => [ox + q[0] * f, oz + q[1] * f]), rnd);
      spots.forEach((b, i) => { const q = F[pair[i]], j = k.add(b.x, b.z, b.yaw, { dyn: 9, grp: g + 1, a: rnd(), b: rnd(), sit: b.sit, look: b.look ?? 0, c: q[3] ?? 0, d: q[4] ?? 0, e: q[3] != null ? 1 : 0 }); if (j < 0) return; k.fx[j] = ox + q[0] * f; k.fz[j] = oz + q[1] * f; k.fy[j] = q[2] + jit(0.08); k.fm[j] = 1; if (q[3] != null) { k.haul.push(j); k.f[j] = 1; } });
    }
    // a few strolling along the foot of the steps
    for (let i = 0; i < (portrait ? 7 : 13); i++) k.circle(ox, oz, st.r0 - 1.1 - rnd() * 0.9, T(-128) + rnd() * TAU, (i % 3 ? 1 : -1) * (0.045 + rnd() * 0.012));
    k.fn = "skills";
    pools(k, portrait ? [[0.12, 0.97, 4, 1.8]] : [[0.4, 0.9, 5.4, 2.2], [0.985, 0.93, 5, 2]]);
    ways(k, portrait ? [] : [[0.46, 1.12, 0.35, -0.12, 1.4], [1.05, 0.985, 0.6, 1.12, 0.4, 1]]);
  }
  // ---------------------------------------------------------------- Mirae: a recording
  {
    const k = mk("mirae", portrait ? tallV(92) : fitV(56, 100), portrait ? 28 : 33);
    const [x0, zc] = portrait ? k.at(0.075, 0.37) : k.at(0.068, 0.315), [x1] = portrait ? k.at(1.03, 0.37) : k.at(1.02, 0.315);
    const sp = portrait ? 1.5 : 1.72, n = Math.round((x1 - x0) / sp); k.x0 = x0; k.x1 = x0 + n * sp; k.zc = zc; k.line = zc + (portrait ? 16.2 : 16.4);
    k.add(x0, k.line, Math.PI / 2, { dyn: 9, grp: 9 });
    const parts = portrait ? [[0, 0.3, 1], [0.385, 0.66, 2], [0.75, 1, 1]] : [[0, 0.29, 1], [0.33, 0.6, 2], [0.635, 0.79, 1], [0.825, 1, 2]];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = parts.find((q) => t >= q[0] - 0.001 && t <= q[1] + 0.001); if (!p) { k.add(x0 + i * sp, zc, 0, { dyn: 9, tag: 0, a: x0 + i * sp }); continue; }
      const q = (t - p[0]) / (p[1] - p[0]), env = Math.sin(Math.PI * clamp(q * 0.94 + 0.03)) ** 0.55;
      const syl = 0.32 + 0.68 * Math.abs(Math.sin(i * 0.83 + p[0] * 9)) * (0.55 + 0.45 * Math.sin(i * 0.31 + p[2] * 2)) + 0.2 * Math.sin(i * 2.1);
      const half = Math.max(1.1, (portrait ? 11 : 12.6) * env * clamp(syl, 0.14, 1)), m = Math.max(1, Math.round(half / 0.8));
      for (let j = -m; j <= m; j++) k.add(x0 + i * sp + jit(0.05), zc + j * 0.8, jit(0.25), { dyn: 9, tag: p[2], a: x0 + i * sp, b: j / m, c: rnd(), d: (k.n * 0.61803) % 1 });
    }
    k.fn = "record"; plan.drain = k.line + 0.75;
    plan.ways.push([k.at(-0.12, 0.5)[0], k.line, k.at(1.12, 0.5)[0], k.line, 1.2, 0, 0]);
    pools(k, portrait ? [[0.7, 0.605, 5, 1.8, 0]] : [[0.5, 0.5, 13, 3.0, 0], [0.96, 0.66, 5, 1.7, 0]]);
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
    pools(k, portrait ? [[0.75, 0.62, 4, 2, 0]] : [[0.2, 0.34, 9, 3.6, 0]]);
    ways(k, portrait ? [] : [[-0.06, 0.13, 0.4, 0.5, 0.4, 1, 2]]);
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
    pools(k, portrait ? [[0.25, 0.64, 5, 2, 0]] : [[0.28, 0.44, 11, 3.0, 0], [0.74, 0.1, 6.4, 2, 0]]);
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
    pools(k, portrait ? [[0.12, 0.62, 5, 2.4]] : [[0.645, 0.775, 10.5, 3.2, 0.24], [0.2, 0.3, 9, 3.6]]);
    ways(k, [[1.2, 0.05, -0.3, 0.14, 1.8]]);
  }
  // ---------------------------------------------------------------- contact: one is left
  {
    const k = mk("contact", portrait ? 27 : fitV(22.5, 40), 51);
    const [cx, cz] = portrait ? k.at(0.60, 0.70) : k.at(0.665, 0.535); k.one = [cx, cz];
    k.add(cx, cz, Math.PI + 1.45, { look: 0.62, grp: 1, dyn: 9 });
    k.fn = "one";
    plan.lamps = (portrait ? [[-3.4, -2.4], [24, -20], [-19, 18], [21, 9], [-26, -13]] : [[-5.1, -1.9], [-21.6, -11.2], [31, 7], [-46, -30], [44, -22]]).map(([x, z]) => [cx + x, cz + z]);
    ways(k, portrait ? [[-0.1, 0.42, 0.52, 0.735, 0.4, 1, 0.6]] : [[0.16, -0.12, 0.652, 0.592, 0.4, 1, 0.9], [1.2, 0.02, 0.5, -0.12, 1.5]]);
    pools(k, portrait ? [[0.32, 0.80, 2.6, 1.3, 0.3]] : [[0.545, 0.625, 4.2, 1.9, 0.25], [0.235, 0.40, 3.2, 1.5, 0.2], [0.93, 0.36, 3, 1.4]]);
  }
  // ---- the new terrace: a level field of squared stone with a border, from the recording to the chart
  const cut = (a, b) => (site[a][0] + site[b][0]) / 2;
  plan.terrace = [cut("skills", "mirae") - (portrait ? 14 : 43), portrait ? 84 : 60, site.meridian[0] + (portrait ? 23 : 41), site.mirae[1] + 80]; plan.cuts = [cut("mirae", "home") + (portrait ? 0 : 3), cut("home", "flow"), cut("flow", "meridian") + (portrait ? 0 : 4)];
  plan.stage = keys.find((k) => k.steps).stage; keys.plan = plan; keys.portrait = portrait; keys.aspect = aspect;
  return keys;
}
// heights of the bars in metres, from the far row to the near one
const BARS = [9.4, 5.6, 3.4, 2.6, 4.2, 3.0, 5.2, 3.6, 1.8, 1.9, 3.3, 2.2, 2.9, 2.3, 1.9, 2.8, 2.1, 1.9, 1.9, 1.9, 2.4, 2.0, 1.9, 2.3];
const TALLBARS = [8.6, 5.2, 3.2, 3.9, 2.8, 4.8, 3.2, 1.9, 2.8, 2.0, 2.7, 1.9, 1.9, 2.4, 1.9, 1.9, 2.3, 1.9, 1.9, 2.2];

export function stepY(st, x, z) {
  const dx = x - st.x, dz = z - st.z, r = Math.hypot(dx, dz); if (r < st.r0) return 0; let a = Math.atan2(dz, dx); if (a > 2.2) a -= TAU; if (a < st.a0 || a > st.a1) return 0;
  const t = (r - st.r0) / st.dep; if (t >= st.n + 5) return 0; const i = Math.min(st.n - 1, Math.floor(t)), q = Math.min(1, (t - i) * 5); return st.h * (i + q * q * (3 - 2 * q));
}

// How each group spends its time on the steps, loosely in the spirit of what it will do later.
function waiting(g, M, st, mid, half, rnd, portrait, back) {
  const out = [], j = (s) => (rnd() - 0.5) * 2 * s, polar = (a, r) => [st.x + Math.cos(a) * r, st.z + Math.sin(a) * r], face = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
  const seat = (a, tier, o = {}) => { const [x, z] = polar(a, st.r0 + tier * st.dep + 0.46 + j(0.05)); out.push({ x, z, yaw: face(a) + j(0.3), sit: 0.95, look: 0, ...o }); };
  const stand = (a, r, o = {}) => { const [x, z] = polar(a, r); out.push({ x, z, yaw: rnd() * TAU, sit: 0, look: 0, ...o }); };
  const mr = (t) => st.r0 + t * st.dep, n = st.n, W = half * 0.86, k = portrait ? 1.25 : 1;
  if (g === 0) for (let t = 0; t < n; t++) { const w = W * (0.62 + 0.38 * Math.sin(t * 1.7 + 1)), sp = (0.98 * k) / mr(t); for (let a = -w; a <= w; a += sp) if (rnd() > 0.22) seat(mid + a + j(0.1) / mr(t), t, rnd() < 0.6 ? { look: -0.45 } : {}); }
  if (g === 1) for (const [a, t, r, m] of [[-0.55, 1.2, 1.35, 6], [0.45, 0.7, 1.7, 8], [-0.1, 3.1, 1.6, 8], [0.7, 3.6, 1.2, 6], [-0.65, 4.9, 1.5, 7], [0.25, 5.6, 1.75, 9]]) { const [x, z] = polar(mid + a * W, mr(t) + 0.4), ph = rnd() * 6; for (let i = 0; i < m; i++) { if (rnd() < 0.1) continue; const q = ph + (i / m) * TAU + j(0.12); out.push({ x: x + Math.cos(q) * r * 0.9, z: z + Math.sin(q) * r * 0.9, yaw: Math.atan2(-Math.cos(q), -Math.sin(q)), sit: 0, look: 0 }); } }
  if (g === 2) for (let c = 0; c < 5; c++) for (let i = 0; i < 13; i++) if (i * 1.02 * k < n * st.dep + 2.1 - c * 0.5 && rnd() > 0.24 + c * 0.03) stand(mid + ((c - 2) / 2) * W * 0.86 + (j(0.3) + 0.55 * Math.sin(i * 0.55 + c * 2.1)) / st.r0, st.r0 - 1.6 + i * 1.02 * k + j(0.2), { yaw: face(mid) + j(0.5) });
  if (g === 3) for (let t = 1; t < n; t++) { const sp = (0.98 * k) / mr(t); for (let a = -W * 0.8; a <= W * 0.8; a += sp) if ((t === 1 || t === n - 1 || Math.abs(a) > W * 0.62 || t === 3) && rnd() > 0.1) seat(mid + a, t); }
  if (g === 4) for (const t of [0, 1, 3, 4, 6]) { if (t >= n) continue; const w = W * (t < 2 ? 0.95 : t < 5 ? 0.75 : 0.5), sp = (0.92 * k) / mr(t); for (let a = -w; a <= w; a += sp) if (rnd() > 0.14) seat(mid + a + j(0.08) / mr(t), t, { sit: rnd() < 0.12 ? 0 : 0.95 }); }
  if (g === 5) for (let i = 0; i < 15; i++) for (const t of [0, 2, 5]) if (rnd() > 0.26) { const a = mid + (i / 14 - 0.5) * 2 * W * (t === 2 ? 0.72 : 1.05), r = mr(t) + 0.95; stand(a + j(0.3) / r, r + j(0.28), { yaw: face(a) + 1.35 + j(0.5) }); }
  while (out.length > M) out.splice((rnd() * out.length) | 0, 1);
  // pairs and threes who sat down wherever there was room
  for (let i = 0; i < 7 && out.length < M - 3; i++) { const t = (rnd() * n) | 0, a = mid + j(half); seat(a, t); if (rnd() < 0.8) seat(a + 0.75 / mr(t), t, { yaw: face(a) + 0.5 }); }
  // the others are further back, out of the picture
  while (out.length < M) { const [x, z] = back(rnd(), rnd()); out.push({ x, z, yaw: rnd() * 6, sit: 0, look: 0 }); }
  return out;
}

const STACK = [-5.6, 0.6];
// six clear figures, about 28 metres across, [x, z, yaw] and for people on the move [.., place along the way, lane]
function figures(rnd) {
  const F = [], cap = (a, name) => { if (a.length > 170) console.warn(`crowd: figure ${name} needs ${a.length} people, only 170 are free`); F.push(a); };
  { // rows of people like shelves, one row opened where the answer is
    const a = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 23; c++) { const x = (c - 11) * 1.14, z = (r - 2.5) * 4.2; if (r === 3 && Math.abs(x - 4.24) < 3.5) continue; a.push([x, z, 0]); } cap(a, "rows"); }
  { // closed rings that face inwards
    const a = []; for (const [r, n] of [[4.2, 16], [8.6, 34], [13, 52]]) for (let i = 0; i < n; i++) { const t = (i / n) * TAU; a.push([Math.cos(t) * r, Math.sin(t) * r, Math.atan2(-Math.cos(t), -Math.sin(t))]); } cap(a, "rings"); }
  { // files side by side, all going the same way
    const a = []; for (let c = 0; c < 6; c++) for (let r = 0; r < 21; r++) a.push([(c - 2.5) * 5, (r - 10) * 1.26 - (c % 2 ? 1.4 : 0), Math.PI]); cap(a, "files"); }
  { // a page: frame, bar, column, blocks
    let a = [], s = 0.98; const w = 14.6, h = 11.2, L = (x0, y0, x1, y1) => { a.push(...line(x0, y0, x1, y1, s).map((q) => [q[0], q[1], 0])); };
    do { a = []; s += 0.01; L(-w, -h, w, -h); L(w, -h + s, w, h); L(w - s, h, -w, h); L(-w, h - s, -w, -h + s); L(-w + s, -h + 4.8, w - s, -h + 4.8); L(-w + 8, -h + 4.8 + s, -w + 8, h - s); L(-w + 11.4, -h + 9.4, w - 3.4, -h + 9.4); L(-w + 11.4, -h + 13.6, w - 8, -h + 13.6); L(-w + 11.4, -h + 17.8, w - 5.4, -h + 17.8); } while (a.length > 148); cap(a, "page"); }
  { // three stacked discs, the sign for a store of data
    const a = [], rx = 12.2, rz = 4.3, gap = 6.5, arc = (z, t0, t1, n) => { for (let i = 0; i < n; i++) { const t = t0 + ((t1 - t0) * (i + 0.5)) / n; a.push([Math.cos(t) * rx, z + Math.sin(t) * rz, 0]); } };
    const top = -10; arc(top, 0, TAU, 50); for (let r = 1; r <= 3; r++) arc(top + r * gap, 0, Math.PI, 25); for (const s of [-1, 1]) for (let i = 1; i < 16; i++) a.push([s * rx, top + (i * 3 * gap) / 16, 0]); cap(a, "store"); }
  { // goods leaving: one stack, and one wide file that takes a box each and walks out of the picture. They come round the back of the stack.
    const a = [], L = 47, [bx, bz] = STACK, c0 = Math.cos(0.27), s0 = Math.sin(0.27), pos = (s, d) => { if (s < 3.1) return [bx - 1.1 + s, bz - 2.75]; const q = s - 3.1, w = smooth(q / 7); return [bx + 2 + q * c0 - d * s0 * w, lerp(bz - 2.75, bz + d, w) + q * s0]; }, n = 54;
    const at = (s, d) => { const p = pos(s, d), q = pos(s + 0.3, d), l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0], p[1], (q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    for (let i = 0; i < n; i++) { const s = (i / n) * L, d = [-1.5, 0, 1.5][i % 3], p = at(s, d); a.push([p[0], p[1], 0, s, d]); }
    for (const [x, y, w] of [[-2.6, 0.6, 1.5], [-2.7, -0.9, 1.7], [-0.4, 3.3, 3.0], [0.9, 3.4, 3.3]]) a.push([bx + x, bz + y, w]);
    F.ship = { L, at }; cap(a, "ship"); }
  return F;
}

// ---- who goes where. Halving both crowds the same way gives short walks that do not cross; then neighbours swap where it helps.
export function match(P, Q, rnd, sweeps = 24) {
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
