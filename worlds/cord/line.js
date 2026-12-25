// The one line, and everything that moves it. All positions are functions of the story position.
import { raw, at } from "./data.js";
export { at };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const sss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * v * (v * (v * 6 - 15) + 10); };
const dec = (s) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return new Int16Array(b.buffer); };

export function createLine(names = {}) {
  const parts = [], keys = Object.keys(raw).filter((k) => !k.startsWith("_"));
  let n = 0; const src = keys.map((k) => { const [ox, oy, d] = names[k] ?? raw[k], a = dec(d); a.o = [ox, oy]; parts.push({ id: k, a: n, b: n + a.length / 3 }); n += a.length / 3; return a; });
  const P = new Float32Array(n * 3); src.forEach((a, k) => { for (let i = 0, o = parts[k].a * 3; i < a.length; i += 3, o += 3) { P[o] = a[i] / 64 + a.o[0]; P[o + 1] = a[i + 1] / 64 + a.o[1]; P[o + 2] = a[i + 2] / 256; } });
  const S = new Float32Array(n), TH = new Float32Array(n); for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]);
  { // angle between the carried frame and "up", so a window can start anywhere and still agree with the rest
    let nx = 0, ny = 0, nz = 1; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; let x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      let d = nx * x + ny * y + nz * z; nx -= x * d; ny -= y * d; nz -= z * d; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m; let ux = -x * z, uy = -y * z, uz = 1 - z * z; const q = Math.hypot(ux, uy, uz) || 1; ux /= q; uy /= q; uz /= q; const bx = y * uz - z * uy, by = z * ux - x * uz, bz = x * uy - y * ux; TH[i] = Math.atan2(nx * bx + ny * by + nz * bz, nx * ux + ny * uy + nz * uz); } }
  const part = Object.fromEntries(parts.map((p) => [p.id, p])), out = new Float32Array(n * 3), out0 = new Float32Array(n * 3);
  // A picture is laid down from a hand: up to the tip the cord lies where it is drawn; from the tip it rises in one easy arch,
  // comes down again ahead of the picture and runs along the ground to where the picture ends. Because the arch goes up, not
  // sideways, it can never fold flat onto itself, whichever way the tip is heading.
  const deform = ["name", "mic", "house", "bubble", "bars"], slack = {}, loose = new Float32Array(3000), lcum = new Float32Array(1000), LN = 160, HI = { name: 9, mic: 17, house: 17, bubble: 17, bars: 13 };
  const reach = {}; for (const id of deform) { const p = part[id], m = new Float32Array(p.b - p.a); let v = -1e9; for (let i = p.a; i < p.b; i++) { v = Math.max(v, P[i * 3]); m[i - p.a] = v; } reach[id] = m; }
  const herm = (a, b, ma, mb, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b + (t3 - t2) * mb; };
  const put = (id, f, dst, from = 0, to = 1e9) => { // f = how much of it is drawn, from the left
    const p = part[id], N = p.b - 1 - p.a, i0 = Math.max(p.a, from), i1 = Math.min(p.b, to), at = f * N, j = Math.min(p.b - 2, p.a + Math.floor(at)), fr = p.a + at - j, q = (k) => P[j * 3 + k] + (P[j * 3 + 3 + k] - P[j * 3 + k]) * fr;
    if (f >= 1) { for (let i = i0; i < i1; i++) { const o = i * 3; dst[o] = P[o]; dst[o + 1] = P[o + 1]; dst[o + 2] = P[o + 2]; } return; }
    const e = (p.b - 1) * 3, Tx = q(0), Ty = q(1), Tz = Math.max(1, q(2)), Ex = P[e], Ey = P[e + 1], A0 = Math.max(p.a, j - 2) * 3, B0 = Math.min(p.b - 1, j + 3) * 3; let tx = P[B0] - P[A0], ty = P[B0 + 1] - P[A0 + 1]; { const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; }
    let ex = Ex - Tx, ey = Ey - Ty; const D = Math.hypot(ex, ey) || 1e-3; ex /= D; ey /= D; const c = tx * ex + ty * ey, back = 0.5 - 0.5 * c, rem = (1 - f) * N * 0.55, on = ss(0, 26, f * N * 0.55) * ss(0, 40, rem), H = HI[id] * on * (0.34 + 0.66 * back);
    // apex of the arch, and the place where the cord meets the ground again, beyond everything drawn so far
    const fwd = Math.min(D * 0.4, H * (1.15 + 1.1 * (1 - back)) * (1 - back) + 0.01), Ax = Tx + ex * fwd + tx * H * 0.5 * back, Ay = Ty + ey * fwd + ty * H * 0.5 * back, k0 = 1.75 * H + fwd * 0.5 + 0.01, land = Math.min(D, Math.max(H * 3.4, reach[id][j - p.a] - Tx + 12)), G = land / D;
    let L = 0; const arch = H > 0.05 ? 56 : 0; for (let i = 0; i < LN; i++) { let x, y, z; if (i < arch) { const t = i / arch; x = herm(Tx, Ax, tx * k0, ex * k0, t); y = herm(Ty, Ay, ty * k0, ey * k0, t); z = herm(Tz, 1 + H, 0, 0, t); }
      else { const t = (i - arch) / (LN - 1 - arch), dx = Ex - (H > 0.05 ? Ax : Tx), sx = H > 0.05 ? Ax : Tx, sy = H > 0.05 ? Ay : Ty, m = Math.max(4, Math.abs(dx)); x = herm(sx, Ex, ex * Math.min(m, k0 * 3), Math.min(m, 90), t); y = herm(sy, Ey, ey * Math.min(m, k0 * 3), 0, t); const g = clamp((x - sx) / Math.max(land - (sx - Tx), 6)); z = H > 0.05 ? 1 + H * (1 - g) * (1 - g) * (1 + 2 * g) : 1 + (Tz - 1) * (1 - ss(0, 0.1, t)); }
      const o = i * 3; loose[o] = x; loose[o + 1] = y; loose[o + 2] = z; if (i) L += Math.hypot(x - loose[o - 3], y - loose[o - 2], z - loose[o - 1]); lcum[i] = L; }
    const tip = p.a + at, left = p.b - 1 - tip; let s = 0;
    for (let i = i0; i < i1; i++) { const o = i * 3; if (i <= tip) { dst[o] = P[o]; dst[o + 1] = P[o + 1]; dst[o + 2] = P[o + 2]; continue; }
      const d = clamp((i - tip) / left) * L; while (s < LN - 2 && lcum[s + 1] < d) s++; const t = clamp((d - lcum[s]) / (lcum[s + 1] - lcum[s] || 1)), a = s * 3; for (let k = 0; k < 3; k++) dst[o + k] = loose[a + k] + (loose[a + 3 + k] - loose[a + k]) * t; }
    // stiffness: the bend is shared over a few samples on both sides of the tip
    if (f > 0) { const R = 5, g0 = Math.max(i0 + 1, Math.floor(tip) - 14), g1 = Math.min(i1 - 1, Math.ceil(tip) + 60); for (let it = 0; it < R; it++) for (let k = 0; k < 3; k++) { let prev = dst[(g0 - 1) * 3 + k]; for (let i = g0; i < g1; i++) { const o = i * 3 + k, v = dst[o]; dst[o] = v + ((prev + dst[o + 3]) / 2 - v) * 0.6; prev = v; } } } };
  const len = (id, dst) => { const p = part[id]; let L = 0; for (let i = p.a + 1; i < p.b; i++) L += Math.hypot(dst[i * 3] - dst[i * 3 - 3], dst[i * 3 + 1] - dst[i * 3 - 2], dst[i * 3 + 2] - dst[i * 3 - 1]); return L; };
  for (const id of deform) { put(id, 0, out0); slack[id] = len(id, out0) - (S[part[id].b - 1] - S[part[id].a]); }
  // First..last sample within r of the camera target, start snapped so the count changes rarely.
  const window_ = (x, y, rx, ry) => { let a = -1, b = 0; for (let i = 0; i < n; i += 4) if (Math.abs(P[i * 3] - x) < rx && Math.abs(P[i * 3 + 1] - y) < ry) { if (a < 0) a = i; b = i; } if (a < 0) a = b = 0; return [Math.max(0, a - 24), Math.min(n, b + 28)]; };
  return { P, S, TH, n, part, out, window: window_,
    // drawn: { name: 1, mic: 0.3, ... }; returns the points of samples [i0, i1) and the material start values
    build(i0, i1, drawn) {
      let ds = 0, dth = 0; const nf = drawn.name; let shift = 0; if (nf <= 0) shift = slack.name; else if (nf < 1) { put('name', nf, out0); shift = len('name', out0) - (S[part.name.b - 1] - S[part.name.a]); }
      for (const id of deform) { const p = part[id], f = drawn[id]; if (p.a < i0 && p.b > i0) i0 = p.a; if (f < 1 && i1 > p.a && i1 < p.b + 40) i1 = Math.min(n, p.b + 40); if (p.b <= i0 && f < 1) { if (f > 0) { put(id, f, out0); ds += len(id, out0) - (S[p.b - 1] - S[p.a]); } else ds += slack[id]; if (f < 0.5) dth -= TH[p.b - 1] - TH[p.a]; } }
      out.set(P.subarray(i0 * 3, i1 * 3), i0 * 3);
      for (const id of deform) { const p = part[id]; if (p.b > i0 && p.a < i1 && drawn[id] < 1) put(id, drawn[id], out, i0, i1); }
      return { i0, i1, shift, s0: S[i0] + ds, theta0: TH[i0] + dth };
    } };
}

// A real string: ten modes, each with its own pitch and its own damping, carried forward exactly. It is drawn aside, let go and
// rings; the sound settles into one mode whose nodes stand still, and dies away to a small tremor. Every new pluck wakes it again.
export function createString(x0, x1) {
  const N = 10, L = x1 - x0, a = new Float64Array(N), v = new Float64Array(N), W = (k, f) => 2 * Math.PI * f * (k + 1); let held = null, last = null, grip = 0, mine = 0, f1 = 1.3, loud = 0, rise = 1;
  const tri = (x, hx) => { const s = hx - x0, e = x1 - hx, d = x - hx, r = Math.sqrt(d * d + 0.5) - 0.7071; return Math.max(0, 1 - (d < 0 ? r / s : r / e)); };
  const add = (x, h) => { const p = (x - x0) / L; for (let k = 0; k < N; k++) { const n = k + 1; a[k] += (2 * h * Math.sin(n * Math.PI * p)) / (n * n * Math.PI * Math.PI * p * (1 - p)); } };
  const release = (x, h) => { a.fill(0); v.fill(0); add(x, h); loud = Math.max(loud * 0.4, Math.min(1, Math.abs(h) / 9)); rise = 0; };
  return { held: () => held, tempo(f) { f1 = f; }, still() { a.fill(0); v.fill(0); loud = 0; },
    // struck: from a tap, from entering the scene, or a little from scrolling through it
    pluck(x, h) { if (grip > 0.5) { mine = h; return; } add(x, h * 0.5); loud = Math.max(loud, Math.min(1, Math.abs(h) / 9)); rise = Math.min(rise, 0.25); }, stir(e) { loud = Math.min(1, loud + e); },
    // aside: height the story pulls the string to at ax (0 when it is free). px, py: the hand on the plane of the string
    step(dt, aside, ax, px, py, live, reach) {
      if (aside) { grip += (1 - grip) * (1 - Math.exp(-dt * 16)); mine = aside; loud = 0; } else { if (grip > 0.5) release(ax, mine); grip = 0; }
      if (live && last != null && !held && !aside) { const side = Math.sign(last), now = Math.sign(py); if (((side && now && side !== now) || Math.abs(py) < 0.9) && px > x0 + 6 && px < x1 - 6) held = { x: px, y: 0, k: 0 }; }
      if (held) { held.k += (1 - held.k) * (1 - Math.exp(-dt * 14)); const q = 1 - Math.exp(-dt * 60); held.y += (py - held.y) * q; held.x += (Math.max(x0 + 6, Math.min(x1 - 6, px)) - held.x) * q; if (!live || Math.abs(py) > reach || aside) { const h = Math.max(-reach, Math.min(reach, held.y)); if (Math.abs(h) > 0.3) release(held.x, h); held = null; } }
      last = live ? py : null; const h = Math.min(dt, 0.1); loud *= Math.exp(-h / 1.9); rise = Math.min(1, rise + h / 0.22);
      for (let k = 0; k < N; k++) { const w = W(k, f1), d = Math.exp(-(0.75 + 0.3 * k) * h), c = Math.cos(w * h), s = Math.sin(w * h), q = a[k]; a[k] = (q * c + (v[k] / w) * s) * d; v[k] = (v[k] * c - q * w * s) * d; } },
    // one row of 256 heights as the string stood `ago` seconds before now. amb: height of the ringing at its loudest, low: the tremor that stays
    write(out, row, ago, time, amb, low, mode, ax) {
      const c = [], w4 = W(mode - 1, f1), up = rise * rise * (3 - 2 * rise), b = (low + (amb - low) * loud) * up * Math.cos(w4 * (time - ago)), g = held ? 1 - held.k : 1; for (let k = 0; k < N; k++) { const w = W(k, f1); c[k] = a[k] * Math.cos(w * ago) - (v[k] / w) * Math.sin(w * ago); } c[mode - 1] += b;
      for (let i = 0; i < 256; i++) { const t = i / 255, x = x0 + t * L; let y = 0; for (let k = 0; k < N; k++) if (Math.abs(c[k]) > 1e-3) y += c[k] * Math.sin((k + 1) * Math.PI * t); y *= g; if (held) y += held.y * tri(x, held.x); if (grip > 0) y += (mine * tri(x, ax) - y) * grip; out[row * 256 + i] = y; } } };
}
