// Moves everybody who can be seen. A place is a pure function of the story position u plus quiet routines that run on time;
// only the way people step aside for the pointer has memory.
import { clamp, smooth, smoother, lerp } from "../util.js";
const TAU = Math.PI * 2, STRIDE = 0.78;
const mod = (a, n) => a - Math.floor(a / n) * n;
const turn = (a, b, t) => { const d = mod(b - a + Math.PI, TAU) - Math.PI; return a + d * t; };
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const blank = () => ({ x: 0, y: 0, z: 0, yaw: 0, walk: 0, dist: 0, arms: 0, sit: 0, look: 0, lean: 0, head: 0 });

export class Crowd {
  constructor(N, { keys, slot }) {
    this.N = N; this.keys = keys; this.slot = slot; this.slot0 = slot.map((s) => s.slice()); this.march = 0; this.rate = 1; this.was = { a: -1, p: 0 }; const r = rng(77);
    this.r1 = Float32Array.from({ length: N }, r); this.r2 = Float32Array.from({ length: N }, r); this.r3 = Float32Array.from({ length: N }, r);
    this.ox = new Float32Array(N); this.oz = new Float32Array(N); this.od = new Float32Array(N);
    for (const k of ["X", "Y", "Z", "W", "P", "K", "A", "S", "L", "E", "H"]) this[k] = new Float32Array(N); // place, yaw, phase, walk, arms, sit, look, lean, head turn
    this.live = new Int32Array(N); this.count = 0; // who was worked out in this frame
    this.rev = 0; this.lastU = null; this.a = blank(); this.b = blank(); this.o = blank(); this.intro = 99;
  }
  // the blocks of the chart: how high the ground is here
  blockY(k, x, z, t, u) {
    const B = k.bars, co = Math.cos(B.th), si = Math.sin(B.th), dx = x - B.cx, dz = z - B.cz, a = (dx * co - dz * si) / B.p + (B.nx - 1) / 2, b = (dx * si + dz * co) / B.p + (B.nz - 1) / 2, i = Math.round(a), j = Math.round(b); if (i < 0 || j < 0 || i >= B.nx || j >= B.nz) return 0;
    const e = B.w / 2 - Math.max(Math.abs(a - i), Math.abs(b - j)) * B.p; return e < -0.5 ? 0 : this.barHeight(k, j * B.nx + i, t, u) * smooth(1 + e / 0.5);
  }
  // where slot j of key k is at time t
  place(k, j, t, o, u) {
    o.x = k.x[j]; o.z = k.z[j]; o.y = 0; o.yaw = k.yaw[j]; o.walk = 0; o.dist = 0; o.arms = k.arms[j]; o.sit = k.sit[j]; o.look = k.look[j]; o.lean = 0; o.head = 0;
    const a = k.a[j], b = k.b[j], c = k.c[j], d = k.d[j], e = k.e[j];
    switch (k.dyn[j]) {
      case 1: {
        const dx = a - o.x, dz = b - o.z, D = Math.hypot(dx, dz), ux = dx / D, uz = dz / D, L = 2 * D + TAU * c, s = mod(d + e * t, L), nx = -uz, nz = ux;
        if (s < D) { o.x += ux * s + nx * c; o.z += uz * s + nz * c; o.yaw = Math.atan2(ux, uz); }
        else if (s < D + Math.PI * c) { const q = (s - D) / c, cq = Math.cos(q), sq = Math.sin(q); o.x = a + (nx * cq + ux * sq) * c; o.z = b + (nz * cq + uz * sq) * c; o.yaw = Math.atan2(-nx * sq + ux * cq, -nz * sq + uz * cq); }
        else if (s < 2 * D + Math.PI * c) { const q = s - D - Math.PI * c; o.x = a - ux * q - nx * c; o.z = b - uz * q - nz * c; o.yaw = Math.atan2(-ux, -uz); }
        else { const q = (s - 2 * D - Math.PI * c) / c, cq = Math.cos(q), sq = Math.sin(q); o.x += (-nx * cq - ux * sq) * c; o.z += (-nz * cq - uz * sq) * c; o.yaw = Math.atan2(nx * sq - ux * cq, nz * sq - uz * cq); }
        o.walk = 0.9; o.dist = s; break;
      }
      case 3: { const s = mod(d + e * t, c), w = 0.5 * Math.sin(s * 0.16 + d); o.x += a * s - b * w; o.z += b * s + a * w; o.yaw = Math.atan2(a, b) - 0.08 * Math.cos(s * 0.16 + d); o.walk = 1; o.dist = s; break; }
      case 4: {
        const rem = a - this.intro; if (rem <= 0) break;
        const g = c * (rem * rem) / (rem + 0.7), sx = Math.sin(b), sz = Math.cos(b), w = Math.sin(g * 0.25) * 0.5 * smooth(g / 4);
        o.x += sx * g + sz * w; o.z += sz * g - sx * w; o.yaw = turn(o.yaw, b + Math.PI, smooth(rem * 2)); o.walk = smooth(rem * 2.2); o.dist = -g; o.look = 0; o.lean = 0.06 * o.walk; break;
      }
      case 5: { const s = Math.sin(t * 1.5 - a * 0.9 + b); o.yaw += s * 0.6; o.arms = -0.8; break; }
      case 6: { // along a bent way and back again
        const q = k.curves[a], s = mod(d + e * t, b), H = Math.PI * c; let g, side = 1, w = 0; if (s < q.D) g = s / q.D; else if (s < q.D + H) { g = 1; w = (s - q.D) / H; } else if (s < 2 * q.D + H) { g = 1 - (s - q.D - H) / q.D; side = -1; } else { g = 0; side = -1; w = (s - 2 * q.D - H) / H; }
        const h = 1 - g, x = h * h * q.ax + 2 * h * g * q.mx + g * g * q.bx, z = h * h * q.az + 2 * h * g * q.mz + g * g * q.bz, tx = h * (q.mx - q.ax) + g * (q.bx - q.mx), tz = h * (q.mz - q.az) + g * (q.bz - q.mz), l = Math.hypot(tx, tz), ux = tx / l, uz = tz / l, cw = Math.cos(w * Math.PI) * side, sw = Math.sin(w * Math.PI) * side;
        o.x = x + (-uz * cw + ux * sw) * c; o.z = z + (ux * cw + uz * sw) * c; const vx = side * ux * Math.cos(w * Math.PI) + uz * Math.sin(w * Math.PI) * (w ? 1 : 0), vz = side * uz * Math.cos(w * Math.PI) - ux * Math.sin(w * Math.PI) * (w ? 1 : 0); o.yaw = Math.atan2(vx, vz); o.walk = 0.9; o.dist = s; break;
      }
      case 7: { const p = this.team(k.teams, a, t); o.x = p.x + Math.sin(p.yaw) * b + Math.cos(p.yaw) * c; o.z = p.z + Math.cos(p.yaw) * b - Math.sin(p.yaw) * c; o.yaw = p.yaw; o.walk = 0.8; o.dist = p.s + b * 0.1; break; }
      case 9: this.special(k, j, t, o, u, a, b, c, d, e); break;
    }
    if (o.walk < 0.05) { o.yaw += 0.1 * Math.sin(t * 0.31 + j * 1.7); o.x += 0.02 * Math.sin(t * 0.7 + j); }
  }
  // a team with a plank: in from outside, round the pile, out again
  team(q, i, t) {
    const L = 2 * q.up + Math.PI * q.r, s = mod((i / q.n) * L + t * q.v, L), z0 = q.z;
    if (s < q.up) return { x: q.x - q.r, z: z0 - q.up + s, yaw: 0, s }; if (s < q.up + Math.PI * q.r) { const w = (s - q.up) / q.r; return { x: q.x - q.r * Math.cos(w), z: z0 + q.r * Math.sin(w), yaw: w, s }; } return { x: q.x + q.r, z: z0 - (s - q.up - Math.PI * q.r), yaw: Math.PI, s };
  }
  // the one in the middle turns to each group for a few seconds and points
  lead(k, t, o) {
    const J = Object.values(k.jobs), T = 4.2, i = Math.floor(t / T), f = t / T - i, at = (n) => { const p = J[[0, 3, 1, 4, 2, 5][mod(n, 6)] % J.length]; return Math.atan2(p[0] - o.x, p[1] - o.z); };
    o.yaw = turn(at(i - 1), at(i), smooth(f * 3.4)); o.arms = -2 - smooth((f - 0.2) / 0.16) * (1 - smooth((f - 0.82) / 0.14)); o.walk = 0.35 * Math.sin(Math.PI * clamp(f * 3.4)); o.dist = f * 1.2;
  }
  special(k, j, t, o, u, a, b, c, d, e) {
    switch (k.fn) {
      case "lead": this.lead(k, t, o); break;
      case "record": {
        // everybody walks to the left without end; a loose crowd comes in from the right and falls into columns where the one in the coat stands
        const H = lerp(k.x0 + (k.x1 - k.x0) * 0.5, k.x0 + (k.x1 - k.x0) * 0.74, clamp((u - k.u0) / (k.u1 - k.u0)));
        if (k.grp[j] === 9) { o.x = H; o.dist = H; o.yaw = -0.9; break; }
        const x = k.xa + mod(o.x - k.xa - this.march, k.L), w = 12 + c * 9, q = clamp((H + 12 - x) / w), s = smoother(q), ds = (30 * q * q * (1 - q) * (1 - q)) / w, off = (4 + c * 10) * (1 - s), dz = o.z - (k.zc + (d - 0.5) * 22 + 2.5 * Math.sin(a * 0.35 + c * 6));
        o.yaw = Math.atan2(-1 - (4 + c * 10) * ds, dz * ds); o.x = x + off; o.z -= dz * (1 - s); o.walk = 0.85 * this.rate; o.dist = this.march + Math.hypot(4 + c * 10, dz) * s; break;
      }
      case "ticks": {
        const r = k.grp[j] - 1; if (r < 0) break;
        const p = clamp((u - k.u0) / (k.u1 - k.u0)), op = clamp((p * 3.3 - r * 1.02 + (r === 0 ? 1.2 : 0.3)) / 0.85), q = clamp(op * 1.3 - c * 0.3), s = smoother(q), dx = a - o.x, dz = b - o.z;
        o.walk = q > 0 && q < 1 ? smooth(Math.sin(Math.PI * q) * 2.4) : 0; o.yaw = turn(q > 0.5 ? 0.2 * (c - 0.5) : o.yaw, Math.atan2(dx, dz), o.walk); o.dist = Math.hypot(dx, dz) * s; o.x += dx * s; o.z += dz * s + 0.9 * Math.sin(s * Math.PI) * (c - 0.5); break;
      }
      case "bars": { const h = this.barHeight(k, a, t, u); o.y = h; break; }
    }
    if (k.fn === "sort" && k.grp[j] === 1) this.flow(k, j, t, o, u, a, b, c, d, e);
  }
  flow(k, j, t, o, u, a, b, c, d, e) {
    const F = k.flow, s = mod(c * F.L + t * 0.62 + (u - k.u0) * 30, F.L), x = F.x0 + s, z = this.flowZ(k, x, e, a, b, t), x2 = x + 0.3, z2 = this.flowZ(k, x2, e, a, b, t), loose = 1 - smooth((x - F.gx + 9) / 10);
    const jx = loose * (Math.sin(b * 7) * 3.2 + 0.5 * Math.sin(t * 0.25 + b * 3));
    o.x = x + jx; o.z = z; o.yaw = Math.atan2(0.3, z2 - z) + loose * 0.5 * Math.sin(t * 0.2 + b * 5); o.walk = 0.62; o.dist = s * 1.15;
  }
  flowZ(k, x, row, a, b, t) {
    const F = k.flow, q = smooth((x - F.x0 - 2) / (F.gx - F.x0 - 1)), pinch = 1 - 0.89 * q ** 2.6, spread = F.wide * (0.72 + 0.28 * Math.sin((x - F.x0) * 0.085 + 0.4));
    const cloud = F.gz + (a - 0.5) * 2 * spread * pinch * (0.8 + 0.2 * Math.sin(x * 0.21 + b * 2)) + (1 - q) * (1.8 * Math.sin(x * 0.13 + b) + 0.8 * Math.sin(t * 0.21 + b * 4)) + F.lift * (1 - q);
    return lerp(cloud, F.rz + row * F.dz, smoother((x - F.gx) / F.fan));
  }
  barHeight(k, b, t, u) {
    const B = k.bars, i = b % B.nx, j = (b / B.nx) | 0, x = i / (B.nx - 1), z = j / (B.nz - 1), last = b === k.top;
    // the figures are still changing: two other readings first, then the one that stays
    const m = clamp((u - k.u0) / (k.u1 - k.u0)), f = B.h[b], r = 0.5 + 0.5 * Math.sin(b * 7.3 + 1), d1 = (1.3 + 0.3 * f) * (last ? -0.35 : Math.sin(b * 2.4 + 0.6)), d2 = (1.1 + 0.26 * f) * (last ? -0.15 : Math.sin(b * 4.1 + 2.3)), a1 = smoother((m - 0.08 - r * 0.2) / 0.3), a2 = smoother((m - 0.5 - (1 - r) * 0.18) / 0.3), rest = 1 - a2;
    const h = (Math.max(1.05, f + lerp(d1, d2, a1) * rest) + rest * (0.14 + f * 0.03) * Math.sin(t * 0.9 + b * 1.7)) * (1 + 0.45 * smooth((u - k.u1) / 0.14));
    const d = last ? 0.052 : (1 - z) * 0.040 + x * 0.006;
    return (h + (0.06 + h * 0.022) * Math.sin(i * 1.9 + j * 2.7 + t * 0.34) + 0.08 * Math.sin(i * 0.9 - j * 1.6 - t * 0.21)) * smooth(smooth((u - k.u0 + 0.070 - d) / (last ? 0.050 : 0.046)));
  }
  // The band has walked on since places were given out, so whoever stands where somebody was meant to stand takes over that part in all later pictures.
  deal() {
    const k = this.keys[2], s = this.slot0[2], N = this.N, tribe = this.wear.tribe, part = Int32Array.from({ length: N }, (_, i) => i), x = (j) => k.xa + mod(k.a[j] - k.xa - this.march, k.L);
    for (const t of new Set(tribe)) {
      const all = []; for (let i = 1; i < N; i++) if (tribe[i] === t && s[i] < k.n) all.push(i);
      const then = [...all].sort((p, q) => k.a[s[p]] - k.a[s[q]] || k.z[s[p]] - k.z[s[q]]); all.sort((p, q) => x(s[p]) - x(s[q]) || k.z[s[p]] - k.z[s[q]]).forEach((i, r) => (part[i] = then[r]));
    }
    for (let q = 3; q < this.keys.length; q++) { const from = this.slot0[q], to = this.slot[q], who = this.keys[q].who; for (let i = 0; i < N; i++) who[(to[i] = from[part[i]])] = i; }
  }
  segment(u) {
    const K = this.keys; let k = 0; while (k < K.length - 1 && u >= K[k + 1].u0) k++;
    const next = K[k + 1], end = K[k].u1;
    return next && k > 1 && u > end ? { a: k, b: k + 1, p: (u - end) / (next.u0 - end) } : { a: k, b: k, p: 0 };
  }
  update(u, time, dt, ptr, cam, reach, low, reduced) {
    const { keys, N, a: A, b: B } = this, { a, b, p } = this.segment(u), ka = keys[a], kb = keys[b], mer = ka.fn === "bars" ? ka : kb.fn === "bars" ? kb : null, sa = this.slot[a], sb = this.slot[b], still = a === b;
    if (this.lastU != null) { const du = u - this.lastU; if (Math.abs(du) > 1e-5) this.want = du < 0 ? 1 : 0; this.rev += ((this.want ?? 0) - this.rev) * (1 - Math.exp(-dt * 7)); } this.lastU = u;
    // the recording: it walks on while it is looked at and comes to rest when people leave for the next picture
    if (a === 2 && !reduced) { this.rate = 1 - smooth((p - 0.02) / 0.16); this.march += this.rate * 2.1 * dt; }
    if (this.was.a === 2 && !this.was.p && (a !== 2 || p > 0)) this.deal(); this.was.a = a; this.was.p = p;
    // while the camera rests only those in the picture count; everybody else stands outside the frame
    const n = still && !low ? ka.n : N, who = ka.who; this.count = 0; const k1 = 1 - Math.exp(-dt * 5.5), hush = mer ? 0.16 : 1;
    for (let q = 0; q < n; q++) {
      const i = still ? who[q] : q, ja = sa[i]; let o = A;
      if (still) this.place(ka, ja, time, A, u);
      else {
        const jb = sb[i];
        if (ja >= ka.n && jb >= kb.n) { const mx = (ka.x[ja] + kb.x[jb]) / 2 - cam.x, mz = (ka.z[ja] + kb.z[jb]) / 2 - cam.z, hx = Math.abs(ka.x[ja] - kb.x[jb]) / 2, hz = Math.abs(ka.z[ja] - kb.z[jb]) / 2; if (Math.abs(mx) > hx + reach || Math.abs(mz) > hz + reach) continue; } // passes nowhere near the picture
        this.place(ka, ja, time, A, u); this.place(kb, jb, time, B, u); o = this.o;
        const dx = B.x - A.x, dz = B.z - A.z, L = Math.sqrt(dx * dx + dz * dz), del = i === 0 ? 0.05 : 0.3 * (0.35 * this.r1[i] + 0.65 * (0.5 + 0.5 * Math.sin(A.x * 0.09 + A.z * 0.06 + a))), T = clamp((p - del) / (kb.fn === "bars" ? 0.6 : 0.7)), s = lerp(smooth(T), smoother(T), 0.5);
        const bow = Math.sin(Math.PI * s) * Math.min(3.2, L * 0.09) * (this.r2[i] - 0.5) * 2, nx = -dz / (L + 1e-3), nz = dx / (L + 1e-3);
        o.x = A.x + dx * s + nx * bow; o.z = A.z + dz * s + nz * bow;
        const go = smooth(Math.min(T * 9, (1 - T) * 9)) * smooth(L / 0.8), keep = 1 - smooth(T * 6), come = smooth((T - 0.84) / 0.16);
        const way = Math.atan2(dx + nx * bow * 0.2, dz + nz * bow * 0.2) + Math.PI * this.rev;
        o.yaw = turn(T < 0.5 ? A.yaw : B.yaw, way, go); o.walk = Math.max(go, T < 0.5 ? A.walk : B.walk); o.dist = (L > 26 ? 19 + (L - 26) * 0.25 : L > 14 ? L / 1.35 : L) * s + (T < 0.5 ? A.dist : B.dist);
        o.arms = A.arms * keep + B.arms * come; o.sit = A.sit * keep + B.sit * come; o.look = A.look * keep + B.look * come; o.head = B.head * come; o.lean = go * (L > 14 ? 0.13 : 0.05); o.y = A.y * (1 - smooth(T * (i ? 3 : 12))) + B.y * smooth(i ? (T - 0.7) / 0.3 : (T - 0.965) / 0.03);
      }
      if (low && ja >= ka.n) { // people round the chart look at it, and leave a lane for the camera
        const dx = o.x - low.cx, dz = o.z - low.cz, s = dx * low.ax + dz * low.az, w = Math.abs(s), v = 3.4 + w * 0.62; if (dx * low.dx + dz * low.dz < 45 && w < v) { const e = (s < 0 ? -v : v) - s; o.x += low.ax * e; o.z += low.az * e; } o.yaw = Math.atan2(low.cx - o.x, low.cz - o.z) + (this.r2[i] - 0.5) * 0.7;
      }
      let x = o.x, z = o.z, y = o.y, yaw = o.yaw, walk = o.walk, head = o.head, tx = 0, tz = 0;
      // make way for the pointer: an oval of bare stone, and a lane behind it that closes again
      if (ptr.on > 0.01) {
        const R = ptr.r, bx = x - ptr.x, bz = z - ptr.z, b2 = bx * bx + bz * bz;
        if (b2 < 60 * R * R) {
          let best = 0; for (const m of ptr.trail) { const r = R * m.r, ax = x - m.x, az = z - m.z, l2 = ax * ax + az * az; if (l2 < r * r) { const l = Math.sqrt(l2) + 1e-3, f = (r * (0.72 + 0.28 * (l / r) ** 1.6) - l) * m.w; if (f > best) { best = f; tx = (ax / l) * f; tz = (az / l) * f; } } } tx *= ptr.on * hush; tz *= ptr.on * hush;
          // and whoever is close by looks round
          const l = Math.sqrt(b2); if (l < R * 2.1 && walk < 0.4) { const near = smooth((2.1 - l / R) / 0.7) * ptr.on, to = mod(Math.atan2(-bx, -bz) - yaw + Math.PI, TAU) - Math.PI; yaw += to * near * 0.45; head += clamp(to * 0.55, -1.1, 1.1) * near; }
        }
      }
      const ox = this.ox[i], oz = this.oz[i];
      if (tx || tz || ox || oz) {
        const mx = (tx - ox) * k1 * (0.5 + this.r3[i] * 0.5), mz = (tz - oz) * k1 * (0.5 + this.r3[i] * 0.5), step = Math.sqrt(mx * mx + mz * mz), w = smooth(step / Math.max(dt, 1e-3) / 1.2);
        this.ox[i] = Math.abs(ox + mx) < 1e-3 ? 0 : ox + mx; this.oz[i] = Math.abs(oz + mz) < 1e-3 ? 0 : oz + mz; this.od[i] += step;
        x += this.ox[i]; z += this.oz[i]; if (w > 0.02) { yaw = turn(yaw, Math.atan2(mx, mz), w * 0.8); walk = Math.max(walk, w); }
      }
      if (mer) y = this.blockY(mer, x, z, time, u);
      this.X[i] = x; this.H[i] = head; this.Y[i] = y; this.Z[i] = z; this.W[i] = yaw; this.P[i] = ((o.dist + this.od[i]) / STRIDE) * Math.PI + this.r1[i] * TAU; this.K[i] = walk; this.A[i] = o.arms; this.S[i] = o.sit; this.L[i] = o.look; this.E[i] = o.lean;
      this.live[this.count++] = i;
    }
  }
}
