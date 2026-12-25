// Builds the house from the plan: rounded walls with real openings, plus one lightmap chart for every flat run of surface.
import { ShapeUtils, Vector2 } from "three";
import { WALLS, ZONES } from "./plan.js";

const R = 0.011; // edge radius
const PAD = 2;
const toWorld = (n, u, v, d) => (n === 0 ? [d, v, u] : n === 1 ? [u, d, v] : [u, v, d]);

function loopOf(rect, isHole) {
  // points run counter-clockwise for the outer edge and clockwise for a hole; normals point out of the plaster
  const [u0, u1, v0, v1] = rect, c = isHole ? [[u0, v0], [u0, v1], [u1, v1], [u1, v0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const pts = [];
  for (let e = 0; e < 4; e++) {
    const a = c[e], b = c[(e + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], nr = [t[1], -t[0]];
    pts.push({ a, t, nr, L });
  }
  return pts;
}
const flat = (lp, inset) => lp.map((e, i) => { // corner i, moved into the plaster by inset
  const p = lp[(i + 3) % 4]; return [e.a[0] - (e.nr[0] + p.nr[0]) * inset, e.a[1] - (e.nr[1] + p.nr[1]) * inset];
});

export function buildCharts() {
  const zones = ZONES.map((z) => ({ ...z, charts: [], pos: [], nor: [], gn: [], mat: [], lm: [], idx: [], chartOf: [] }));
  WALLS.forEach((w, wi) => {
    const n = w.n, lo = w.min, hi = w.max, un = n === 0 ? 2 : 0, vn = n === 1 ? 2 : 1;
    const outer = loopOf([lo[un], hi[un], lo[vn], hi[vn]], false), clip = (h) => [Math.max(h[0], lo[un] + 0.03), Math.min(h[1], hi[un] - 0.03), Math.max(h[2], lo[vn] + 0.03), Math.min(h[3], hi[vn] - 0.03)], holes = w.holes.map((h) => loopOf(clip(h), true)), d0 = lo[n], d1 = hi[n];
    const addChart = (zi, origin, du, dv, lu, lv, normal) => {
      const Zn = zones[zi], r = Zn.density, nx = Math.max(2, Math.ceil(lu * r) + 1), ny = Math.max(2, Math.ceil(lv * r) + 1);
      const c = { origin, du, dv, lu, lv, normal, nx, ny, wi }; Zn.charts.push(c); return c;
    };
    const vert = (zi, p, nn, g, m, chart, cu, cv) => { const Zn = zones[zi]; Zn.pos.push(...p); Zn.nor.push(...nn); Zn.gn.push(...g); Zn.mat.push(m); Zn.lm.push(cu, cv); Zn.chartOf.push(chart); return Zn.pos.length / 3 - 1; };
    for (const s of [1, -1]) {
      if (w.hide.includes(s > 0 ? "+" : "-")) continue;
      const zi = s > 0 ? w.zf : w.zb, m = s > 0 ? w.mf : w.mb, d = s > 0 ? d1 : d0, N = [0, 0, 0]; N[n] = s;
      const cu0 = lo[un], cv0 = lo[vn], lu = hi[un] - cu0, lv = hi[vn] - cv0, du = [0, 0, 0], dv = [0, 0, 0]; du[un] = 1; dv[vn] = 1;
      const chart = addChart(zi, toWorld(n, cu0, cv0, d), du, dv, lu, lv, N), cc = (p) => [Math.min(1, Math.max(0, (p[0] - cu0) / lu)), Math.min(1, Math.max(0, (p[1] - cv0) / lv))];
      // flat face
      const oc = flat(outer, w.hide.includes("e") ? 0 : R), hc = holes.map((h) => flat(h, R));
      const tri = ShapeUtils.triangulateShape(oc.map((p) => new Vector2(...p)), hc.map((h) => h.map((p) => new Vector2(...p))));
      const all = [...oc, ...hc.flat()], ids = all.map((p) => vert(zi, toWorld(n, p[0], p[1], d), N, N, m, chart, ...cc(p)));
      const handed = n === 2 ? 1 : -1; // (u,v,d) is right-handed only for z walls
      for (const t of tri) { const f = s * handed > 0; zones[zi].idx.push(ids[t[0]], ids[f ? t[1] : t[2]], ids[f ? t[2] : t[1]]); }
      // rounded edge
      for (const lp of w.hide.includes("e") ? holes : [outer, ...holes]) for (let e = 0; e < 4; e++) {
        const E = lp[e], prev = lp[(e + 3) % 4], next = lp[(e + 1) % 4], b = next.a, K = 3; let last = null;
        for (let k = 0; k <= K; k++) {
          const th = (k / K) * Math.PI / 2, ins = R * (1 - Math.cos(th)), dep = d - s * R * (1 - Math.sin(th));
          const A = [E.a[0] - (E.nr[0] + prev.nr[0]) * ins, E.a[1] - (E.nr[1] + prev.nr[1]) * ins], B = [b[0] - (E.nr[0] + next.nr[0]) * ins, b[1] - (E.nr[1] + next.nr[1]) * ins];
          const nn = toWorld(n, E.nr[0] * Math.cos(th), E.nr[1] * Math.cos(th), s * Math.sin(th));
          const row = [vert(zi, toWorld(n, ...A, dep), nn, N, m, chart, ...cc(A)), vert(zi, toWorld(n, ...B, dep), nn, N, m, chart, ...cc(B))];
          if (last) { const f = s * handed > 0, q = [last[0], last[1], row[1], last[0], row[1], row[0]]; if (!f) q.reverse(); zones[zi].idx.push(...q); }
          last = row;
        }
      }
    }
    // edges and reveals
    const loops = w.hide.includes("e") ? holes : [outer, ...holes];
    loops.forEach((lp) => lp.forEach((E, e) => {
      const b = lp[(e + 1) % 4].a, N = toWorld(n, E.nr[0], E.nr[1], 0), du = toWorld(n, E.t[0], E.t[1], 0), dv = [0, 0, 0]; dv[n] = 1;
      const T = d1 - d0, m = w.mat, zi = w.ze, chart = addChart(zi, toWorld(n, E.a[0], E.a[1], d0), du, dv, E.L, T, N);
      const v = [[E.a, d0 + R, 0], [b, d0 + R, 1], [b, d1 - R, 1], [E.a, d1 - R, 0]].map(([p, d, cu]) => vert(zi, toWorld(n, p[0], p[1], d), N, N, m, chart, cu, (d - d0) / T));
      const q = [v[0], v[1], v[2], v[0], v[2], v[3]]; if (n !== 2) q.reverse(); zones[zi].idx.push(...q);
    }));
  });
  // pack each zone
  for (const Zn of zones) {
    const order = [...Zn.charts].sort((a, b) => b.ny - a.ny); let area = 0, wmax = 0;
    for (const c of order) { c.rot = false; area += (c.nx + PAD * 2) * (c.ny + PAD * 2); wmax = Math.max(wmax, c.nx + PAD * 2); }
    const Wd = Math.max(wmax, Math.ceil(Math.sqrt(area * 1.08) / 64) * 64);
    // skyline
    let sky = [{ x: 0, y: 0, w: Wd }], H = 0;
    for (const c of order) {
      const w = c.nx + PAD * 2, h = c.ny + PAD * 2; let best = null;
      for (let i = 0; i < sky.length; i++) { const x = sky[i].x; if (x + w > Wd) break; let y = 0, r = w; for (let j = i; r > 0; j++) { y = Math.max(y, sky[j].y); r -= sky[j].w; } if (!best || y < best.y) best = { x, y }; }
      c.x = best.x + PAD; c.y = best.y + PAD; H = Math.max(H, best.y + h);
      const nx0 = best.x, nx1 = nx0 + w, out = [];
      for (const s of sky) { const a = s.x, b = s.x + s.w; if (b <= nx0 || a >= nx1) { out.push(s); continue; } if (a < nx0) out.push({ x: a, y: s.y, w: nx0 - a }); if (b > nx1) out.push({ x: nx1, y: s.y, w: b - nx1 }); }
      out.push({ x: nx0, y: best.y + h, w }); out.sort((p, q) => p.x - q.x); sky = out;
    }
    Zn.W = Wd; Zn.H = Math.ceil(H / 4) * 4;
    for (let i = 0; i < Zn.chartOf.length; i++) { const c = Zn.chartOf[i]; Zn.lm[i * 2] = (c.x + 0.5 + Zn.lm[i * 2] * (c.nx - 1)) / Zn.W; Zn.lm[i * 2 + 1] = (c.y + 0.5 + Zn.lm[i * 2 + 1] * (c.ny - 1)) / Zn.H; }
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < Zn.pos.length; i++) { const k = i % 3; mn[k] = Math.min(mn[k], Zn.pos[i]); mx[k] = Math.max(mx[k], Zn.pos[i]); }
    Zn.min = mn; Zn.max = mx;
  }
  return zones;
}

// Walls and openings as a float texture the shaders can walk through. `pick` = wall indices.
export function packWalls(pick) {
  const W = 256, H = 5, a = new Float32Array(W * H * 4); let h = 0;
  const put = (x, y, v) => a.set(v, (y * W + x) * 4);
  pick.forEach((wi, i) => {
    const w = WALLS[wi], c = w.min.map((m, k) => (m + w.max[k]) / 2), s = w.min.map((m, k) => (w.max[k] - m) / 2);
    put(i, 0, [...c, h]); put(i, 1, [...s, w.holes.length]); put(i, 2, [w.n, w.cut ? 1 : 0, w.mat, w.mf]); put(i, 3, [w.mb, 0, 0, 0]);
    for (const o of w.holes) put(h++, 4, o);
  });
  if (h > W || pick.length > W) throw new Error("wall texture full");
  return { data: a, width: W, height: H, count: pick.length };
}
