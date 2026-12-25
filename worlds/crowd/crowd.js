// Moves everybody. Position is a pure function of the story position u plus quiet routines that run on time;
// only the way people step aside for the pointer has memory.
import { match, clamp, smooth, lerp, rng, screenOf, groundAt, stepY } from "./formations.js";
const TAU = Math.PI * 2, STRIDE = 0.78, keysTall = (k) => k.portrait;
const smoother = (t) => ((t = clamp(t)), t * t * t * (t * (t * 6 - 15) + 10));
const mod = (a, n) => a - Math.floor(a / n) * n;
const turn = (a, b, t) => { let d = mod(b - a + Math.PI, TAU) - Math.PI; return a + d * t; };

export class Crowd {
  constructor(N, tribe) {
    this.N = N; this.tribe = tribe; const r = rng(77);
    this.r1 = Float32Array.from({ length: N }, r); this.r2 = Float32Array.from({ length: N }, r); this.r3 = Float32Array.from({ length: N }, r);
    this.ox = new Float32Array(N); this.oz = new Float32Array(N); this.od = new Float32Array(N);
    for (const k of ["X", "Y", "Z", "W", "P", "K", "A", "S", "L", "E", "H"]) this[k] = new Float32Array(N); // place, yaw, phase, walk, arms, sit, look, lean, head turn
    this.open = new Float32Array(6); this.rev = 0; this.lastU = null; this.shout = -99; this.wave = 0;
    this.a = {}; this.b = {}; for (const o of [this.a, this.b]) Object.assign(o, { x: 0, y: 0, z: 0, yaw: 0, walk: 0, dist: 0, arms: 0, sit: 0, look: 0, lean: 0, head: 0 });
  }
  // Everybody gets a place in every picture. Those in the formation are the ones who were already closest; the rest stay
  // where they are, step out of the frame, or drift ahead to where the next picture will be.
  setKeys(keys) {
    this.keys = keys; this.ready = new Map(); this.rib = new Map(); this.stay = new Set(); this.bear = new Map(); const rnd = rng(5), { N, tribe } = this, asp = keys.aspect, TIE = keys.portrait ? 0.5 : 1;
    const px = new Float32Array(N), pz = new Float32Array(N); this.slot = [];
    const box = (k, ss) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const j of ss) { a = Math.min(a, k.x[j]); b = Math.max(b, k.x[j]); c = Math.min(c, k.z[j]); d = Math.max(d, k.z[j]); } return (x, z) => Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - d)) + 0.15 * Math.hypot(x - (a + b) / 2, z - (c + d) / 2); };
    const inside = (cam, x, z, m) => { const [sx, sy] = screenOf(cam, asp, x, z); return sx > -m && sx < 1 + m && sy > -m && sy < 1 + m; };
    keys.forEach((k, ki) => {
      const s = new Int32Array(N); s[0] = 0; const n0 = k.n, next = keys[ki + 1]; let people = [];
      const pair = (ps, ss) => { const m = match(ps.map((i) => [px[i], pz[i]]), ss.map((j) => [k.x[j], k.z[j]]), rnd, 30); ps.forEach((i, q) => (s[i] = ss[m[q]])); };
      if (!ki) { for (let i = 0; i < n0; i++) s[i] = i; for (let i = n0; i < N; i++) people.push(i); for (let i = n0; i < N; i++) px[i] = 1e6; }
      else {
        people = Array.from({ length: N - 1 }, (_, i) => i + 1); let slots = Array.from({ length: n0 - 1 }, (_, i) => i + 1);
        if (k.name === "skills") { const all = new Map([...this.ready, ...[...this.rib].map(([i, r]) => [i, r.to])]), used = new Set(all.values()); all.forEach((j, i) => (s[i] = j)); people = people.filter((i) => !all.has(i)); slots = slots.filter((j) => !used.has(j)); }
        for (const t of [1, 2, 0]) { // two clothing families where the picture needs them, then everybody else
          const ss = t ? slots.filter((j) => k.tag[j] === t) : slots; if (!ss.length) continue;
          const D = box(k, ss), d = new Map(), pool = t ? people.filter((i) => tribe[i] === t) : people; for (const i of pool) d.set(i, D(px[i], pz[i]));
          const ps = [...pool].sort((a, b) => d.get(a) - d.get(b)).slice(0, ss.length), used = new Set(ps), us = new Set(ss.slice(0, ps.length));
          pair(ps, ss.slice(0, ps.length)); people = people.filter((i) => !used.has(i)); slots = slots.filter((j) => !us.has(j));
        }
      }
      if (next?.name === "skills") this.files(k, next, s, people, inside, rnd, px, pz);
      // who is needed next goes ahead and waits there
      const ahead = new Set();
      if (next && this.ready.size && next.name === "skills") for (const i of this.ready.keys()) ahead.add(i);
      else if (next) {
        const want = next.name === "contact" ? [Math.round(900 * TIE), 0, 0] : [0, 1, 2].map((t) => { let c = 0; for (let j = 1; j < next.n; j++) if (next.tag[j] === t) c++; return Math.round(c * 1.04); });
        for (const t of [1, 2, 0]) { if (!want[t]) continue; const c = next.cam, d = (i) => (px[i] > 1e5 ? rnd() * 10 : (px[i] - c.x) ** 2 + (pz[i] - c.z) ** 2), pool = people.filter((i) => !ahead.has(i) && (!t || tribe[i] === t)), dd = new Map(pool.map((i) => [i, d(i)])); for (const i of pool.sort((a, b) => dd.get(a) - dd.get(b)).slice(0, want[t])) ahead.add(i); }
      }
      const cams = [k.cam, next?.cam]; let free = n0;
      people.forEach((i, q) => {
        const j = (s[i] = free++), seat = next?.name === "skills" ? this.ready.get(i) : null, late = next?.name === "skills" ? this.rib.get(i) : null, near = next && Math.hypot(px[i] - next.cam.x, pz[i] - next.cam.z) < 30 * (keys.portrait ? 0.8 : 1) || (k.name === "skills" && inside(next.cam, px[i], pz[i], 0.35)); let x = px[i], z = pz[i];
        if (x > 1e5 && !ahead.has(i)) { do { x = k.cam.x + (rnd() - 0.5) * 230; z = k.cam.z + (rnd() - 0.5) * 190; } while (inside(k.cam, x, z, 0.12)); }
        else if (k.name === "contact") { const o = k.one, dx = x - o[0], dz = z - o[1], D = Math.hypot(dx, dz); if (D < 95) { const a = q % 3 ? Math.atan2(dz, dx) + (rnd() - 0.5) * 0.9 : rnd() * TAU, R = 40 + rnd() * 30 + Math.max(0, D - 45) * 0.6; x = o[0] + Math.cos(a) * R * 1.3; z = o[1] + Math.sin(a) * R; } }
        else if (ahead.has(i) && !near) { let g = 0; do { const a = rnd() * TAU, r = Math.sqrt(rnd()); [x, z] = groundAt(next.cam, asp, 0.52 + Math.cos(a) * r * 0.62, 0.5 + Math.sin(a) * r * 0.6); } while (inside(k.cam, x, z, 0.06 + rnd() * 0.3) && g++ < 80); }
        if (seat != null || late) { // already sitting on the steps, or about to join one of the files
          if (late) { k.x[j] = late.x; k.z[j] = late.z; k.yaw[j] = 1.5; } else { const st = next.dyn[seat] === 2; k.x[j] = next.x[seat] + (st ? next.a[seat] : 0); k.z[j] = next.z[seat]; k.yaw[j] = next.yaw[seat]; k.sit[j] = next.sit[seat]; k.look[j] = next.look[seat]; }
          return; }
        if (next?.name === "skills" && this.away.has(i)) [x, z] = this.away.get(i);
        if (inside(k.cam, x, z, 0.1)) { // step out of the frame by the nearest side
          const [sx, sy] = screenOf(k.cam, asp, x, z), m = 0.12 + rnd() ** 1.6 * 0.42, e = [sx, 1 - sx, sy, 1 - sy], w = e.indexOf(Math.min(...e)); [x, z] = groundAt(k.cam, asp, w === 0 ? -m : w === 1 ? 1 + m : sx, w === 2 ? -m : w === 3 ? 1 + m : sy);
        }
        k.x[j] = x; k.z[j] = z; k.yaw[j] = rnd() * TAU; k.dyn[j] = 0; k.grp[j] = 0; k.tag[j] = 0; k.sit[j] = k.arms[j] = 0; k.look[j] = rnd() < 0.2 ? -0.2 : 0;
        if (rnd() < 0.3) { const a = rnd() * TAU, r = 5 + rnd() * 9; k.dyn[j] = 1; k.a[j] = x + Math.cos(a) * r; k.b[j] = z + Math.sin(a) * r; k.c[j] = 0.8; k.d[j] = rnd() * 40; k.e[j] = 0.9 + rnd() * 0.4; if (inside(k.cam, k.a[j], k.b[j], 0.05)) k.dyn[j] = 0; }
      });
      for (let i = 0; i < N; i++) { px[i] = k.x[s[i]]; pz[i] = k.z[s[i]]; }
      k.who = new Int32Array(N); for (let i = 0; i < N; i++) k.who[s[i]] = i;
      this.slot.push(s);
    });
    this.steps = keys.find((k) => k.steps)?.steps; this.i1 = keys.findIndex((k) => k.steps);
  }
  // From the jobs to the steps everybody goes in files, one from each job to its own block, two or three abreast.
  files(k, next, s, people, inside, rnd, px, pz) {
    const st = next.steps, jobs = Object.values(k.jobs), order = jobs.map((p, q) => [p[1] - p[0] * 0.25, q]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), who = new Map(); for (let i = 1; i < this.N; i++) who.set(s[i], i);
    const bear = new Set(k.bear.map((b) => b[0])), stay = new Set([...(k.carry ?? [])]); for (let j = 0; j < k.n; j++) if (k.dyn[j] === 7) stay.add(j); for (const [j, end, side] of k.bear) this.bear.set(who.get(j), [end, side]); for (const j of stay) this.stay.add(who.get(j));
    const pool = [...people], taken = new Set(); this.curves = [];
    order.forEach((q, n) => {
      const g = order.length === 6 ? n : [0, 2, 3, 5][n], [px, pz] = jobs[q], block = []; let ax = 0, az = 0; for (let j = 1; j < next.n; j++) if (next.grp[j] === g + 1 && next.dyn[j] === 9 && inside(next.cam, next.x[j], next.z[j], 0)) { block.push(j); ax += next.x[j]; az += next.z[j]; } ax /= block.length; az /= block.length;
      const ang = Math.atan2(az - st.z, ax - st.x), ex = st.x + Math.cos(ang) * (st.r0 - 2.5), ez = st.z + Math.sin(ang) * (st.r0 - 2.5), m = keysTall(this.keys) ? 0.7 : 1;
      const P0 = [px + 5 * m, pz], lane = k.centre[1] - 9 * m + (n - (order.length - 1) / 2) * 9.5 * m, P1 = [px + 34 * m, lane], P2 = [lerp(st.x - 30 * m, ex, 0.45), lerp(lane - 4 * m, ez, 0.4) + 6 * m], P3 = [ex, ez], T = [], M = 48; let L = 0, lx = P0[0], lz = P0[1];
      for (let i = 0; i <= M; i++) { const t = i / M, h = 1 - t, x = h ** 3 * P0[0] + 3 * h * h * t * P1[0] + 3 * h * t * t * P2[0] + t ** 3 * P3[0], z = h ** 3 * P0[1] + 3 * h * h * t * P1[1] + 3 * h * t * t * P2[1] + t ** 3 * P3[1]; L += Math.hypot(x - lx, z - lz); T.push([x, z, L]); lx = x; lz = z; }
      const id = this.curves.push({ T, L, late: jobs[q] === k.jobs.pole ? 0.05 : 0 }) - 1, team = []; for (let j = 1; j < k.n; j++) if (k.grp[j] === q + 2 && !bear.has(j) && !stay.has(j)) team.push([who.get(j), k.x[j], k.z[j]]);
      // the file is made up to a good length by people who were waiting outside the picture
      const want = Math.min(block.length, this.keys.portrait ? 40 : 66); let o = pool.length; while (team.length < want && o--) { const i = pool[o]; if (taken.has(i)) continue; taken.add(i); let r = 0, x, z; do { const a = Math.atan2(pz - k.centre[1], px - k.centre[0]) + (rnd() - 0.5) * 1.6; r += 2; x = px + Math.cos(a) * r; z = pz + Math.sin(a) * r; } while (inside(k.cam, x, z, 0.05 + rnd() * 0.12) && r < 160); team.push([i, x, z, 1]); }
      team.length = Math.min(team.length, block.length); for (let i = block.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [block[i], block[j]] = [block[j], block[i]]; }
      const dir = [T[4][0] - P0[0], T[4][1] - P0[1]]; team.sort((a, b) => b[1] * dir[0] + b[2] * dir[1] + (b[3] ? -1e4 : 0) - (a[1] * dir[0] + a[2] * dir[1] + (a[3] ? -1e4 : 0)));
      team.forEach(([i, x, z, extra], c) => { const wide = 3, row = (c / wide) | 0, D = Math.hypot(x - P0[0], z - P0[1]); this.rib.set(i, { id, x, z, to: block[c], back: row * 1.42 + (rnd() - 0.5) * 0.4, side: ((c % wide) - 1) * 0.92 + (rnd() - 0.5) * 0.24, W: Math.max(9, D * 1.05), out: Math.max(8, 14) }); });
    });
    const gone = new Set(this.rib.keys()); const free = people.filter((i) => !gone.has(i)); let c = 0; const used = new Set([...this.rib.values()].map((r) => r.to));
    for (let j = 1; j < next.n && c < free.length; j++) if (!used.has(j)) this.ready.set(free[c++], j);
    // the rest: those who are needed at the recording go there now, everybody else stays behind where the speech was, so the ground between is empty
    const after = this.keys[this.keys.indexOf(next) + 1], rest = free.slice(c), speech = this.keys.find((q) => q.name === "quote").cam, want = [0, 0, 0]; this.away = new Map(); for (let j = 1; j < after.n; j++) want[after.tag[j]]++;
    for (const i of rest) { const t = this.tribe[i]; let x, z; if (t && want[t] > 0) { want[t] -= 0.96; do { [x, z] = groundAt(after.cam, this.keys.aspect, 0.55 + rnd() * 0.75, 0.05 + rnd() * 1.1); } while (inside(next.cam, x, z, 0.1)); } else { x = px[i]; z = pz[i]; const edge = speech.z - 4 - rnd() * 12; if (z > edge) z = edge - (z - edge) * 0.6; if (Math.hypot(x - speech.x, z - speech.z) > 130) { x = speech.x + (rnd() - 0.5) * 120; z = speech.z - 20 - rnd() * 60; } } this.away.set(i, [x, z]); }
  }
  along(C, s) { const T = C.T; if (s <= 0) { const a = T[0], b = T[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + ((b[0] - a[0]) / l) * s, a[1] + ((b[1] - a[1]) / l) * s, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; } let i = 1; while (i < T.length - 1 && T[i][2] < s) i++; const a = T[i - 1], b = T[i], l = b[2] - a[2], q = (s - a[2]) / l; return [lerp(a[0], b[0], q), lerp(a[1], b[1], q), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
  file(i, p, A, B, o) {
    const r = this.rib.get(i), C = this.curves[r.id], t = clamp((p - 0.015 - C.late) / (0.965 - C.late)), S = lerp(t, smooth(t), 0.8) * (C.L + 46), s = S - r.back, end = C.L + r.out;
    const [cx, cz, tx, tz] = this.along(C, s); let x = cx - tz * r.side, z = cz + tx * r.side, go = 1; o.keep = 0; o.come = 0; o.yaw = Math.atan2(tx, tz);
    if (s < 4) { const q = clamp((s + r.W - 4) / r.W), e = smooth(q); x = lerp(A.x, x, e); z = lerp(A.z, z, e); go = smooth(q * 7); o.keep = 1 - smooth(q * 5); o.yaw = turn(A.yaw, turn(Math.atan2(cx - A.x + tx * 3, cz - A.z + tz * 3), o.yaw, e), go); }
    else if (s > C.L) { const q = clamp((s - C.L) / r.out), e = smooth(q); x = lerp(x, B.x, e); z = lerp(z, B.z, e); go = smooth((1 - q) * 6); o.come = smooth((q - 0.86) / 0.14); o.yaw = turn(B.yaw, turn(o.yaw, Math.atan2(B.x - cx, B.z - cz), smooth(q * 3)), go); }
    o.x = x; o.z = z; o.go = go; o.s = clamp(s, -r.W, end);
  }
  // four people roll the cloth up and carry it away
  clothAt(u) { const q = clamp((u - 2.795) / 0.2), fold = smooth(q / 0.42), go = smooth((q - 0.34) / 0.66); return { open: (0.12 + 0.88 * smooth((u - 2.0) / 0.34)) * (1 - 0.7 * fold), go, fold, dx: 5 * go, dz: 38 * go }; }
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
      case 2: { const g = b + c * t, s = Math.sign(c); o.x += Math.cos(g) * a; o.z += Math.sin(g) * a; o.yaw = Math.atan2(-Math.sin(g) * s, Math.cos(g) * s); o.walk = 0.9; o.dist = Math.abs(c) * a * t; break; }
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
      case "wave": {
        if (k.grp[j] === 1) { o.y = 0.72; o.arms = -1; o.lean = 0.04 * Math.sin(t * 1.9); break; }
        const w = a / 13.5 - t / 2.6 - (u - 1) * 3 + b * 0.05, q = (0.5 + 0.5 * Math.cos(w * TAU)) ** 2.1;
        const sh = Math.exp(-(((a - (t - this.shout) * 26) / 4.5) ** 2)), v = Math.max(q, sh);
        o.arms = smooth((v - 0.42) / 0.4); o.sit = 1 - smooth((v - 0.1) / 0.32); o.y = 0.1 * smooth((v - 0.85) / 0.15); o.look = 0.12 * o.arms; break;
      }
      case "skills": {
        if (k.grp[j] === 7) {
          let x = 0, z = 0, w = 1e-4, m = 0; for (let g = 0; g < 6; g++) { const q = this.open[g] + 1e-5; x += q * COAT[g][0]; z += q * COAT[g][1]; w += q; m = Math.max(m, this.open[g]); }
          o.x = k.stage[0] + (x / w) * k.stage[2]; o.z = k.stage[1] + (z / w) * k.stage[2]; o.walk = smooth((0.985 - m) * 12); o.dist = o.x + o.z; o.yaw = 0.2 + 1.3 * o.walk; break;
        }
        const g = k.grp[j] - 1; if (g < 0) break; const op = this.open[g]; let fx = k.fx[j], fz = k.fz[j], fy = k.fy[j], go = 0;
        if (e) { const p = k.ship.at(mod(c + t * 0.95, k.ship.L), d), f = k.stage[2]; fx = k.stage[0] + p[0] * f; fz = k.stage[1] + p[1] * f; fy = Math.atan2(p[2], p[3]); go = 0.85; }
        const q = clamp(op * 1.4 - b * 0.25 - a * 0.15), s = smoother(q), dx = fx - o.x, dz = fz - o.z, D = Math.hypot(dx, dz), bow = Math.sin(s * Math.PI) * D * 0.07 * (a - 0.5);
        const w = smooth(Math.sin(Math.PI * clamp(q)) * 2.4), l = 1 - s; o.yaw = q < 0.5 ? turn(o.yaw, Math.atan2(dx, dz), w) : turn(fy, Math.atan2(dx, dz), w); o.walk = Math.max(w, s * go); o.sit *= 1 - smooth(q * 9); o.look *= 1 - smooth(q * 5);
        o.x += dx * s + (dz / (D + 1e-3)) * bow; o.z += dz * s - (dx / (D + 1e-3)) * bow; o.dist = D * s + go * t * 0.95; if (k.f[j]) o.arms = -0.78 * smooth((s - 0.9) / 0.1); break;
      }
      case "record": {
        const H = this.head = lerp(k.x0 + (k.x1 - k.x0) * 0.34, k.x1 + 6, smooth((u - k.u0 + 0.03) / (k.u1 - k.u0 + 0.05)));
        if (k.grp[j] === 9) { o.x = Math.min(H, k.x1 - 3); o.walk = 0; o.dist = H; o.yaw = 0.9; break; }
        if (k.tag[j] === 0) break;
        const q = clamp((H - a + 2) / (5 + c * 4)), s = smoother(q), lx = a + 4 + c * 10 + 0.3 * Math.sin(t * 0.2 + c * 50), lz = k.zc + (d - 0.5) * 22 + 2.5 * Math.sin(a * 0.35 + c * 6), dx = o.x - lx, dz = o.z - lz;
        o.walk = q > 0 && q < 1 ? smooth(Math.sin(Math.PI * q) * 2) : 0; o.yaw = turn(q > 0.5 ? o.yaw : c * TAU, Math.atan2(dx, dz), o.walk); o.dist = Math.hypot(dx, dz) * s; o.x = lx + dx * s; o.z = lz + dz * s; break;
      }
      case "ticks": {
        const r = k.grp[j] - 1; if (r < 0) break;
        const p = clamp((u - k.u0) / (k.u1 - k.u0)), op = clamp((p * 3.3 - r * 1.02 + (r === 0 ? 1.2 : 0.3)) / 0.85), q = clamp(op * 1.3 - c * 0.3), s = smoother(q), dx = a - o.x, dz = b - o.z;
        o.walk = q > 0 && q < 1 ? smooth(Math.sin(Math.PI * q) * 2.4) : 0; o.yaw = turn(q > 0.5 ? 0.2 * (c - 0.5) : o.yaw, Math.atan2(dx, dz), o.walk); o.dist = Math.hypot(dx, dz) * s; o.x += dx * s; o.z += dz * s + 0.9 * Math.sin(s * Math.PI) * (c - 0.5); break;
      }
      case "bars": { const h = this.barHeight(k, a, t, u); o.y = h; break; }
      case "one": o.arms = this.wave; o.yaw += (this.gaze ?? 0) * 0.25; o.head = (this.gaze ?? 0) * 0.65; o.lean = -0.05; break;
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
    const B = k.bars, i = b % B.nx, j = (b / B.nx) | 0, x = i / (B.nx - 1), z = j / (B.nz - 1), h = B.h[b];
    const last = b === k.top, d = last ? 0.052 : (1 - z) * 0.040 + x * 0.006;
    return (h + (0.06 + h * 0.022) * Math.sin(i * 1.9 + j * 2.7 + t * 0.34) + 0.08 * Math.sin(i * 0.9 - j * 1.6 - t * 0.21)) * smooth(smooth((u - k.u0 + 0.070 - d) / (last ? 0.050 : 0.046)));
  }
  route(k, A, B) {
    const b = k.bars, co = Math.cos(b.th), si = Math.sin(b.th), at = (u, v) => [A.x + u * co + v * si, A.z - u * si + v * co], end = (b.nx - (k.top % b.nx)) * b.p - 1.2, P = [[A.x, A.z, 0], [...at(0, -3.4), 0], [...at(end * 0.5, -4.4), 0], [...at(end, -4.2), 0], [B.x + (A.x - B.x) * 0.35 + 6, B.z + (A.z - B.z) * 0.35 - 6, 0], [B.x, B.z, 0]]; let L = 0; for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); P[i][2] = L; } return { P, L };
  }
  segment(u) {
    const K = this.keys; let k = 0; while (k < K.length - 1 && u >= K[k + 1].u0) k++;
    const next = K[k + 1], end = K[k].u1 + (K[k].hold2 ?? 0);
    return next && u > end ? { a: k, b: k + 1, p: (u - end) / (next.u0 - end) } : { a: k, b: k, p: 0 };
  }
  update(u, time, dt, ptr) {
    const { keys, N, a: A, b: B } = this, { a, b, p } = this.segment(u), ka = keys[a], kb = keys[b], mer = ka.fn === "bars" ? ka : kb.fn === "bars" ? kb : null, leaving = a !== b && ka.fn === "bars", toSteps = a !== b && ka.name === "about", F = this.f ??= {}, C4 = toSteps ? this.clothAt(u) : null, cl = ka.cloth, sa = this.slot[a], sb = this.slot[b];
    this.seg = { a, b, p };
    if (this.lastU != null) { const du = u - this.lastU; if (Math.abs(du) > 1e-5) this.want = du < 0 ? 1 : 0; this.rev += ((this.want ?? 0) - this.rev) * (1 - Math.exp(-dt * 7)); } this.lastU = u;
    const far = kb.name === "contact", k1 = 1 - Math.exp(-dt * 5.5), disc = a !== b && a < 2 ? keys[1].origin : null, onSteps = this.steps && Math.abs(a - this.i1 + (b - a) * 0.5) < 1;
    for (let i = 0; i < N; i++) {
      let x, y, z, yaw, walk, dist, arms, sit, look, lean, head = 0;
      this.place(ka, sa[i], time, A, u);
      if (a === b) { ({ x, y, z, yaw, walk, dist, arms, sit, look, lean, head } = A); }
      else if (toSteps && (this.stay.has(i) || this.bear.has(i))) { // these go on working, or carry the cloth away
        ({ x, y, z, yaw, walk, dist, arms, sit, look, lean, head } = A); const w = this.bear.get(i);
        if (w) { const ux = Math.cos(cl.th), uz = Math.sin(cl.th), e = w[0] ? C4.open * cl.L - cl.L / 2 : -cl.L / 2, v = w[1] * (cl.w / 2 + 0.36); x = cl.x + ux * e - uz * v + C4.dx; z = cl.z + uz * e + ux * v + C4.dz; walk = Math.max(w[0] ? smooth(C4.fold * 6) * smooth((1 - C4.fold) * 6) : 0, smooth(C4.go * 9)); dist = C4.dz + e; yaw = turn(yaw, C4.go > 0 ? 0.13 : cl.th - Math.PI / 2, walk); arms = -0.8; look = 0; } }
      else if (toSteps && this.rib.has(i)) {
        this.place(kb, sb[i], time, B, u); this.file(i, p, A, B, F); ({ x, z, yaw } = F); const r = this.rev * F.go; yaw += Math.PI * r; walk = Math.max(F.go, F.keep > 0.5 ? A.walk : F.come > 0.5 ? B.walk : 0); dist = F.s + (F.keep > 0.5 ? A.dist : 0); y = 0; arms = A.arms * F.keep + B.arms * F.come; sit = A.sit * F.keep + B.sit * F.come; look = A.look * F.keep + B.look * F.come; lean = 0.05 * F.go;
      }
      else if (leaving && i === 0) { // down behind the tallest block, round the end of the back row and away
        this.place(kb, 0, time, B, u); const W = this.route(ka, A, B), q = smooth((p - 0.02) / 0.86) * W.L; let g = 1; while (g < W.P.length - 1 && W.P[g][2] < q) g++; const m = W.P[g - 1], n = W.P[g], f = (q - m[2]) / (n[2] - m[2]), go = smooth(q / 1.2) * smooth((W.L - q) / 1.5), come = 1 - smooth((W.L - q) / 1.2);
        x = lerp(m[0], n[0], f); z = lerp(m[1], n[1], f); y = 0; const nx = W.P[Math.min(g + 1, W.P.length - 1)], w1 = Math.atan2(n[0] - m[0], n[1] - m[1]), w2 = nx === n ? w1 : Math.atan2(nx[0] - n[0], nx[1] - n[1]); yaw = turn(p < 0.4 ? A.yaw : B.yaw, turn(w1, w2, smooth((f - 0.6) / 0.4) * (n[2] - m[2] < 30 ? 1 : 0)) + Math.PI * this.rev, go); walk = go; dist = q; arms = 0; sit = 0; look = B.look * come; lean = 0.05 * go + B.lean * come; head = B.head * come;
      }
      else if (leaving && ka.dyn[sa[i]] === 9 && ka.bars.h[ka.a[sa[i]]] > 2.7) { ({ x, y, z, yaw, walk, dist, arms, sit, look, lean, head } = A); }
      else {
        this.place(kb, sb[i], time, B, u);
        const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), del = i === 0 ? (toSteps ? 0 : far ? 0.1 : 0.05) : far ? 0.42 * this.r1[i] : 0.3 * (0.35 * this.r1[i] + 0.65 * (0.5 + 0.5 * Math.sin(A.x * 0.09 + A.z * 0.06 + a))), T = clamp((p - del) / (far ? 0.56 : toSteps ? 0.66 : kb.fn === "bars" ? 0.6 : 0.7)), s = far ? T * T * (1.6 - 0.6 * T) : lerp(smooth(T), smoother(T), 0.5);
        const bow = Math.sin(Math.PI * s) * Math.min(3.2, L * 0.09) * (this.r2[i] - 0.5) * 2, nx = -dz / (L + 1e-3), nz = dx / (L + 1e-3);
        x = A.x + dx * s + nx * bow; z = A.z + dz * s + nz * bow;
        const go = smooth(Math.min(T * 9, (1 - T) * 9)) * smooth(L / 0.8), keep = 1 - smooth(T * 6), come = smooth((T - 0.84) / 0.16);
        const way = Math.atan2(dx + nx * bow * 0.2, dz + nz * bow * 0.2) + Math.PI * this.rev;
        yaw = turn(T < 0.5 ? A.yaw : B.yaw, way, go); walk = Math.max(go, T < 0.5 ? A.walk : B.walk); dist = (L > 26 ? 19 + (L - 26) * 0.25 : L > 14 ? L / 1.35 : L) * s + (T < 0.5 ? A.dist : B.dist);
        arms = A.arms * keep + B.arms * come; sit = A.sit * keep + B.sit * come; look = A.look * keep + B.look * come; head = B.head * come; lean = go * (L > 14 ? 0.13 : 0.05); y = A.y * (1 - smooth(T * (i ? 3 : 12))) + B.y * smooth(i ? (T - 0.7) / 0.3 : (T - 0.965) / 0.03);
      }
      if (disc && i) { const ax = x - disc[0], az = z - disc[1], l = Math.hypot(ax, az) + 1e-3; if (l < 4.4) { const f = (2.1 + (l / 4.4) * 2.3) / l; x = disc[0] + ax * f; z = disc[1] + az * f; } } // round the speaker's stand, never through it
      // make way for the pointer: an oval of bare stone, and a lane behind it that closes again
      let tx = 0, tz = 0;
      if (ptr.on > 0.01 && !(i === 0 && (far || ka.name === "contact"))) {
        const R = ptr.r, bx = x - ptr.x, bz = z - ptr.z, b2 = bx * bx + bz * bz;
        if (b2 < 60 * R * R) { let best = 0; for (const m of ptr.trail) { const r = R * m.r, ax = x - m.x, az = z - m.z, l = Math.hypot(ax, az) + 1e-3; if (l < r) { const f = (r * (0.72 + 0.28 * (l / r) ** 1.6) - l) * m.w; if (f > best) { best = f; tx = (ax / l) * f; tz = (az / l) * f; } } } const soft = ka.fn === "bars" || kb.fn === "bars" ? 0.16 : 1; tx *= ptr.on * soft; tz *= ptr.on * soft; }
        // and whoever is close by looks round
        const l = Math.sqrt(b2); if (l < R * 2.1 && walk < 0.4) { const near = smooth((2.1 - l / R) / 0.7) * ptr.on, to = mod(Math.atan2(-bx, -bz) - yaw + Math.PI, TAU) - Math.PI; yaw += to * near * 0.45; head += clamp(to * 0.55, -1.1, 1.1) * near; }
      }
      const ox = this.ox[i], oz = this.oz[i];
      if (tx || tz || ox || oz) {
        const mx = (tx - ox) * k1 * (0.5 + this.r3[i] * 0.5), mz = (tz - oz) * k1 * (0.5 + this.r3[i] * 0.5), sp = Math.hypot(mx, mz) / Math.max(dt, 1e-3), w = smooth(sp / 1.2);
        this.ox[i] = Math.abs(ox + mx) < 1e-3 ? 0 : ox + mx; this.oz[i] = Math.abs(oz + mz) < 1e-3 ? 0 : oz + mz; this.od[i] += Math.hypot(mx, mz);
        x += this.ox[i]; z += this.oz[i]; if (w > 0.02) { yaw = turn(yaw, Math.atan2(mx, mz), w * 0.8); walk = Math.max(walk, w); }
      }
      if (onSteps) y = Math.max(y, stepY(this.steps, x, z)); else if (mer) y = this.blockY(mer, x, z, time, u);
      this.X[i] = x; this.H[i] = head; this.Y[i] = y; this.Z[i] = z; this.W[i] = yaw; this.P[i] = ((dist + this.od[i]) / STRIDE) * Math.PI + this.r1[i] * TAU; this.K[i] = walk; this.A[i] = arms; this.S[i] = sit; this.L[i] = look; this.E[i] = lean;
    }
  }
}
// where the coat stands inside each skill figure
const COAT = [[4.24, 2.1], [0, 0], [0, -16.2], [5.2, -8.8], [0, -10], [-9.2, 3.6]];
