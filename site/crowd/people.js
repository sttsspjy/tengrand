// Small clothed figures, modelled as lofted rings. Metres, feet at y = 0, facing +z.
// Plain arrays, so a worker can build them. aPSA: part (0 body, 1/2 legs, 3/4 arms, 5 head, 6 sheet of paper), aSlot (colour slot), aAo.

export const SLOT = { skin: 0, hair: 1, top: 2, bottom: 3, shoes: 4, bag: 5, inner: 6, paper: 7 };

function builder(q) {
  const pos = [], nor = [], part = [], idx = [];
  const add = (rings, seg, { p = 0, slot = 2, ao = 1, ao2 = ao, pow = 2, capTop = true, capBottom = false, front, bend, shade } = {}) => {
    seg = Math.max(4, Math.round(seg * q));
    const base = pos.length / 3, n = rings.length, tmp = [];
    for (let r = 0; r < n; r++) {
      const [y, rx, rz, cx = 0, cz = 0] = rings[r];
      for (let s = 0; s < seg; s++) {
        const a = (s / seg) * Math.PI * 2 + 0.0001, c = Math.cos(a), d = Math.sin(a), k = 2 / pow;
        const P = [cx + rx * Math.sign(c) * Math.abs(c) ** k, y, cz + rz * Math.sign(d) * Math.abs(d) ** k]; if (bend) bend(P, a, r / (n - 1)); tmp.push(...P);
      }
    }
    // smooth normals from neighbours on the ring grid
    const at = (r, s) => { const i = (r * seg + ((s + seg) % seg)) * 3; return [tmp[i], tmp[i + 1], tmp[i + 2]]; };
    for (let r = 0; r < n; r++) for (let s = 0; s < seg; s++) {
      const u0 = at(r, s - 1), u1 = at(r, s + 1), v0 = at(Math.max(0, r - 1), s), v1 = at(Math.min(n - 1, r + 1), s);
      const U = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]], V = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
      let N = [V[1] * U[2] - V[2] * U[1], V[2] * U[0] - V[0] * U[2], V[0] * U[1] - V[1] * U[0]];
      const l = Math.hypot(...N) || 1; N = N.map((x) => x / l);
      const P = at(r, s), sl = front && front(P, r / (n - 1)) != null ? front(P, r / (n - 1)) : slot;
      pos.push(...P); nor.push(...N); part.push(p, sl, (ao + (ao2 - ao) * (r / (n - 1))) * (shade ? shade(P) : 1));
    }
    const up = rings[n - 1][0] > rings[0][0];
    for (let r = 0; r < n - 1; r++) for (let s = 0; s < seg; s++) {
      const a = base + r * seg + s, b = base + r * seg + ((s + 1) % seg), c = a + seg, d = b + seg;
      up ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
    }
    const cap = (r, dir) => {
      const [y, , , cx = 0, cz = 0] = rings[r], c = pos.length / 3;
      pos.push(cx, y, cz); nor.push(0, dir, 0); part.push(p, slot, r ? ao2 : ao);
      for (let s = 0; s < seg; s++) { const a = base + r * seg + s, b = base + r * seg + ((s + 1) % seg); dir > 0 ? idx.push(a, c, b) : idx.push(a, b, c); }
    };
    if (capTop) cap(up ? n - 1 : 0, 1);
    if (capBottom) cap(up ? 0 : n - 1, -1);
  };
  const ball = (cx, cy, cz, rx, ry, rz, seg, rows, o = {}) => {
    const R = [], from = o.from ?? 0, to = o.to ?? 1; rows = Math.max(3, Math.round(rows * (0.5 + q / 2)));
    for (let i = 0; i <= rows; i++) { const t = -Math.PI / 2 + Math.PI * (from + ((to - from) * i) / rows), c = Math.max(0.02, Math.cos(t)); R.push([cy + ry * Math.sin(t), rx * c, rz * c, cx, cz + (o.back ?? 0) * (1 - Math.sin(t)) * 0.5]); }
    add(R, seg, o);
  };
  // a round limb along a bent line: [x, y, z, radius across, radius deep]
  const tube = (path, seg, { p = 0, slot = 2, ao = 1, ao2 = ao, front, shade, cap = true, flat = [1, 0, 0] } = {}) => {
    seg = Math.max(6, Math.round(seg * q)); const base = pos.length / 3, n = path.length, P3 = [];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (let r = 0; r < n; r++) { const d = nrm(sub(path[Math.min(n - 1, r + 1)], path[Math.max(0, r - 1)])), v = nrm(cross(d, flat)), u = nrm(cross(v, d)), [x, y, z, ra, rb = ra] = path[r]; for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), e = Math.sin(a); P3.push([x + u[0] * c * ra + v[0] * e * rb, y + u[1] * c * ra + v[1] * e * rb, z + u[2] * c * ra + v[2] * e * rb]); nor.push(...nrm([u[0] * c / ra + v[0] * e / rb, u[1] * c / ra + v[1] * e / rb, u[2] * c / ra + v[2] * e / rb])); const P = P3.at(-1); pos.push(...P); part.push(p, (front && front(P, r / (n - 1))) ?? slot, (ao + (ao2 - ao) * (r / (n - 1))) * (shade ? shade(P) : 1)); } }
    for (let r = 0; r < n - 1; r++) for (let s = 0; s < seg; s++) { const a = base + r * seg + s, b = base + r * seg + ((s + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    if (cap) for (const r of [0, n - 1]) { const c = pos.length / 3, d = nrm(sub(path[r], path[r ? r - 1 : 1])); pos.push(path[r][0], path[r][1], path[r][2]); nor.push(...d); part.push(p, slot, r ? ao2 : ao); for (let s = 0; s < seg; s++) { const a = base + r * seg + s, b = base + r * seg + ((s + 1) % seg); r ? idx.push(a, b, c) : idx.push(b, a, c); } }
  };
  // a sheet of paper, placed by the shader
  const sheet = () => { for (const y of [0.006, -0.006]) { const b0 = pos.length / 3; for (const [x, z] of [[-0.3, -0.23], [0.3, -0.23], [0.3, 0.23], [-0.3, 0.23]]) { pos.push(x, y, z); nor.push(0, Math.sign(y), 0); part.push(6, SLOT.paper, 1); } y > 0 ? idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2) : idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); } };
  return { add, ball, tube, sheet, done: () => ({ position: new Float32Array(pos), normal: new Float32Array(nor), aPSA: new Float32Array(part), index: new Uint16Array(idx) }) };
}

// kind: jacket | coat | skirt | pack | shirt
export function person(kind, q = 1) {
  const b = builder(q), S = SLOT;
  const long = kind === "coat" || kind === "skirt";
  // legs and shoes
  for (const s of [-1, 1]) {
    const x = s * 0.092, p = s < 0 ? 1 : 2, leg = kind === "skirt" ? S.inner : S.bottom, w = kind === "skirt" ? 0.8 : 1;
    b.add([[0.05, 0.052 * w, 0.058 * w, x, -0.005], [0.26, 0.062 * w, 0.07 * w, x, -0.012], [0.48, 0.068 * w, 0.074 * w, x, 0.004], [0.7, 0.085 * w, 0.092 * w, x, 0.002], [0.9, 0.096, 0.108, x * 0.95, 0]], 7, { p, slot: leg, ao: 0.78, ao2: 0.62, capTop: false });
    b.add([[0.0, 0.05, 0.128, x, 0.045], [0.045, 0.052, 0.132, x, 0.045], [0.085, 0.045, 0.085, x, 0.012], [0.11, 0.04, 0.05, x, -0.008]], 7, { p, slot: S.shoes, ao: 0.6, ao2: 0.75 });
  }
  // body
  const shirt = (P) => (P[2] > 0.06 && Math.abs(P[0]) < 0.062 && P[1] > 1.05 ? S.inner : null);
  if (kind === "coat") b.add([[0.44, 0.215, 0.175], [0.62, 0.2, 0.158], [0.82, 0.186, 0.142], [1.02, 0.172, 0.126], [1.2, 0.188, 0.134], [1.34, 0.208, 0.132], [1.43, 0.182, 0.112], [1.49, 0.092, 0.082]], 11, { slot: S.top, ao: 0.72, ao2: 1, pow: 2.3, front: (P) => (P[2] > 0.06 && Math.abs(P[0]) < 0.05 && P[1] > 1.25 ? S.inner : null) });
  else if (kind === "skirt") {
    b.add([[0.5, 0.235, 0.2], [0.7, 0.205, 0.17], [0.9, 0.17, 0.138], [1.03, 0.142, 0.106]], 11, { slot: S.bottom, ao: 0.75, ao2: 0.92, capTop: false });
    b.add([[0.97, 0.148, 0.11], [1.1, 0.143, 0.108], [1.24, 0.168, 0.126], [1.35, 0.182, 0.118], [1.42, 0.15, 0.096], [1.47, 0.07, 0.066]], 10, { slot: S.top, ao: 0.9, pow: 2.2 });
  } else {
    const fat = kind === "shirt" ? 0.94 : 1.04;
    b.add([[0.8, 0.172 * fat, 0.128 * fat], [0.95, 0.174 * fat, 0.128 * fat], [1.1, 0.172 * fat, 0.124 * fat], [1.25, 0.194 * fat, 0.134 * fat], [1.36, 0.212 * fat, 0.126 * fat], [1.43, 0.18 * fat, 0.106 * fat], [1.485, 0.085, 0.078]], 11, { slot: S.top, ao: 0.82, ao2: 1, pow: 2.35, front: kind === "jacket" ? shirt : null });
  }
  // arms
  const sleeve = kind === "shirt" ? 1.2 : 0.9, r = kind === "shirt" ? 0.88 : 1;
  for (const s of [-1, 1]) {
    const p = s < 0 ? 3 : 4, x = s * (long ? 0.226 : 0.24);
    b.add([[0.86, 0.036 * r, 0.04 * r, x + s * 0.012], [1.0, 0.043 * r, 0.047 * r, x + s * 0.01], [1.15, 0.05 * r, 0.054 * r, x + s * 0.004], [1.3, 0.058 * r, 0.064 * r, x - s * 0.006], [1.4, 0.056 * r, 0.062 * r, x - s * 0.03], [1.445, 0.03, 0.036, x - s * 0.055]], 7, { p, slot: S.top, ao: 0.85, ao2: 1, front: (P) => (P[1] < sleeve - 0.05 ? S.skin : null) });
    b.add([[0.755, 0.018, 0.03, x + s * 0.01, 0.01], [0.8, 0.026, 0.042, x + s * 0.012, 0.008], [0.87, 0.024, 0.032, x + s * 0.012, 0]], 6, { p, slot: S.skin, ao: 0.85, capBottom: true });
  }
  // neck and head
  b.add([[1.45, 0.054, 0.056, 0, -0.004], [1.55, 0.05, 0.054, 0, 0.004]], 7, { p: 5, slot: S.skin, ao: 0.6, capTop: false });
  b.ball(0, 1.645, 0.012, 0.079, 0.118, 0.096, 10, 7, { p: 5, slot: S.skin, ao: 0.8, ao2: 1 });
  if (q > 1.5) b.ball(0, 1.632, 0.108, 0.013, 0.026, 0.02, 6, 4, { p: 5, slot: S.skin });
  // hair: a cap that leaves the face open
  b.ball(0, 1.672, -0.014, 0.093, 0.112, 0.105, 11, 6, { p: 5, slot: S.hair, from: 0.5, to: 1 });
  b.add([[1.555, 0.066, 0.05, 0, -0.05], [1.62, 0.09, 0.07, 0, -0.046], [1.69, 0.092, 0.08, 0, -0.036]], 9, { p: 5, slot: S.hair, ao: 0.8, capTop: false });
  if (long) b.add([[1.33, 0.075, 0.03, 0, -0.118], [1.45, 0.095, 0.045, 0, -0.098], [1.58, 0.1, 0.07, 0, -0.06], [1.69, 0.094, 0.085, 0, -0.03]], 9, { p: 5, slot: S.hair, ao: 0.85, capTop: false, capBottom: true });
  if (kind === "pack") b.add([[1.0, 0.13, 0.07, 0, -0.2], [1.06, 0.15, 0.088, 0, -0.205], [1.3, 0.145, 0.085, 0, -0.2], [1.41, 0.1, 0.055, 0, -0.17]], 9, { slot: S.bag, ao: 0.9, pow: 3 });
  if (kind === "skirt") b.add([[0.74, 0.04, 0.14, 0.29, 0.02], [0.86, 0.05, 0.155, 0.285, 0.02], [1.02, 0.035, 0.13, 0.28, 0.01]], 7, { slot: S.bag, ao: 0.9, pow: 3 });
  b.sheet();
  if (kind === "coat") b.add([[1.41, 0.105, 0.1], [1.47, 0.1, 0.096, 0, 0.006], [1.52, 0.076, 0.076, 0, 0.004]], 9, { slot: S.bag, capTop: false });
  return b.done();
}

export const KINDS = ["jacket", "coat", "skirt", "pack", "shirt"];

const hex = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return Math.round(Math.sqrt(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 255); }); // stored as sqrt of linear
const SKIN = ["#e3b793", "#d9a47c", "#c98f68", "#efcaa9", "#a86f4b", "#7d4f35", "#e8bf9c"];
const HAIR = ["#17130f", "#17130f", "#1e1712", "#2b1e15", "#3d2a1b", "#5a3d24", "#8d6a40", "#8b8680", "#c9c4ba"];
const WARM = ["#8a4a38", "#94593c", "#a57c4c", "#6f3d37", "#b3946c", "#875043"]; // speaker one
const COOL = ["#2f4256", "#435a70", "#25323f", "#5d7384", "#3f585c", "#71828f"]; // speaker two
const CALM = ["#23252a", "#2d2f33", "#3b3d40", "#55565a", "#7c7a76", "#a59f94", "#c8c1b4", "#e6e1d7", "#efece5", "#8f7a60", "#6d5a46", "#5b6150", "#454c3e", "#b4a894", "#9a9ca0", "#6f5a62"];
const LOUD = ["#d9a21b", "#1f6f6b", "#2459a8", "#c65a78", "#2f7a48", "#dfe3e6"];
const LEGS = ["#1d1f24", "#23262d", "#2b3548", "#36455e", "#4b5a70", "#3b3a38", "#5c574f", "#86796a", "#a39682", "#c0b6a6", "#1a1b1e", "#30363a"];
const SHOE = ["#1a1816", "#262220", "#3a2c22", "#e8e5df", "#d8d3ca", "#55504a"];
const BAGS = ["#2a2622", "#6a4a30", "#39424a", "#8c7452", "#b9ac97", "#2f4a45", "#8a3a2c"];

// tribe: 0 anyone, 1 warm, 2 cool
export function wardrobe(N, rng, coat) {
  const data = new Uint8Array(N * 8 * 4), kind = new Uint8Array(N), tribe = new Uint8Array(N), scale = new Float32Array(N);
  let rnd; const pick = (a) => a[(rnd() * a.length) | 0];
  for (let i = 0; i < N; i++) {
    rnd = rng(9001 + i * 131);
    const r = rnd(), k = i === 0 ? 1 : r < 0.3 ? 0 : r < 0.5 ? 1 : r < 0.64 ? 2 : r < 0.85 ? 3 : 4;
    const t = i === 0 ? 0 : rnd(), tr = t < 0.24 ? 1 : t < 0.48 ? 2 : 0;
    kind[i] = k; tribe[i] = i === 0 ? 3 : tr;
    scale[i] = i === 0 ? 1.1 : rnd() < 0.045 ? 0.64 + rnd() * 0.16 : 0.93 + rnd() * 0.13;
    const top = tr === 1 ? pick(WARM) : tr === 2 ? pick(COOL) : rnd() < 0.075 ? pick(LOUD) : pick(CALM);
    const skin = pick(SKIN), put = (s, h, v = 0.12) => { const c = hex(h), m = 1 + (rnd() - 0.5) * v; data.set([c[0] * m, c[1] * m, c[2] * m, 255].map((x) => Math.min(255, x)), (i * 8 + s) * 4); };
    put(0, skin); put(1, pick(HAIR)); put(2, top, 0.2);
    put(3, k === 2 ? pick([...CALM, ...LEGS, "#8c4a3e", "#46607c"]) : pick(LEGS), 0.2); put(4, pick(SHOE)); put(5, pick(BAGS), 0.2);
    put(6, k === 2 ? (rnd() < 0.5 ? skin : "#24252a") : pick(["#ece9e2", "#dcd8cf", "#b9c3cc", "#3a3c42", "#efece6", "#8b9aa8"]));
    put(7, "#f4f0e8", 0.05); // the sheets people read
    if (i === 0) { put(7, "#d8d0c2", 0); put(0, "#e0b08a", 0); put(1, "#2b1d13", 0); put(2, coat, 0); put(3, "#23262d", 0); put(4, "#4a2f20", 0); put(5, coat, 0); put(6, coat, 0); }
  }
  return { data, kind, tribe, scale };
}
