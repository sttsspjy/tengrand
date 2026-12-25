import * as THREE from "three";
import { T, V, poly, rect, pathOf, arcPts, archPts, sheet, mesh, put, vfold } from "./fold.js";

// Capitals drawn for the cutter: straight stems and half circles only, the same arch the arcade uses.
export function letter(ch, w, h, s) {
  const r = w / 2, ri = r - s, P = Math.PI, b = s * 0.94; // bars a little lighter than stems
  switch (ch) {
    case "J": return [poly([[w, h], [w - s, h], [w - s, r], ...arcPts(r, r, ri, 0, -P), [s, r + s * 0.9], [0, r + s * 0.9], ...arcPts(r, r, r, -P, 0)])];
    case "A": { const y = h * 0.3; return [poly([[0, 0], [s, 0], [s, y], [w - s, y], [w - s, 0], [w, 0], ...arcPts(r, h - r, r, 0, P), [0, h - r]], [pathOf([[s, y + b], ...arcPts(r, h - r, ri, P, 0), [w - s, y + b]])])]; }
    case "E": { const m = h * 0.515; return [poly([[0, 0], [w * 0.94, 0], [w * 0.94, b], [s, b], [s, m - b / 2], [w * 0.86, m - b / 2], [w * 0.86, m + b / 2], [s, m + b / 2], [s, h - b], [w * 0.94, h - b], [w * 0.94, h], [0, h]])]; }
    case "Y": { const y = h * 0.44, cy = y + r; return [poly([[r - s / 2, 0], [r + s / 2, 0], [r + s / 2, cy - Math.sqrt(r * r - s * s / 4)], ...arcPts(r, cy, r, -P / 2 + Math.asin(s / 2 / r), 0), [w, h], [w - s, h], ...arcPts(r, cy, ri, 0, -P), [s, h], [0, h], ...arcPts(r, cy, r, -P, -P / 2 - Math.asin(s / 2 / r))])]; }
    case "O": return [poly([...arcPts(r, h - r, r, 0, P), ...arcPts(r, r, r, P, 2 * P)], [pathOf([...arcPts(r, h - r, ri, 0, P), ...arcPts(r, r, ri, P, 2 * P)])])];
    case "U": return [poly([[0, h], ...arcPts(r, r, r, P, 2 * P), [w, h], [w - s, h], ...arcPts(r, r, ri, 0, -P), [s, h]])];
    case "N": { const k = h * 0.4; return [poly([[0, 0], [s, 0], [s, h - k], [w - s, 0], [w, 0], [w, h], [w - s, h], [w - s, k], [s, h], [0, h]])]; }
    case "G": { const y = h * 0.47; return [poly([[w, h - r - s * 0.5], ...arcPts(r, h - r, r, 0, P), ...arcPts(r, r, r, P, 2 * P), [w, y], [r * 0.96, y], [r * 0.96, y - b], [w - s, y - b], ...arcPts(r, r, ri, 0, -P), ...arcPts(r, h - r, ri, P, 0), [w - s, h - r - s * 0.5]])]; }
  }
}
// Keep the part of a closed outline on one side of the crease (x = 0).
function clipX(pts, sg) { const out = [], g = 0.004 * sg, inside = (p) => (p[0] - g) * sg >= 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (inside(p)) out.push(p); if (inside(p) !== inside(q)) { const t = (g - p[0]) / (q[0] - p[0]); out.push([g, p[1] + (q[1] - p[1]) * t]); } }); return out; }
const moved = (shapes, dx, dy) => shapes.map((s) => { const m = (p) => p.getPoints(1).map((q) => [q.x + dx, q.y + dy]); return poly(m(s), s.holes.map((h) => pathOf(m(h)))); });

export function buildHero(st, { tall = 1, eye = 9.5 } = {}) {
  const group = new THREE.Group(), alpha = (66 * Math.PI) / 180, items = [];
  const z = tall > 1 ? 1 : 1.13, pitch = 0.412 * z, w = 0.315 * z, H = 0.96 * tall * z, s = 0.102 * z, foot = 0.045 * z;
  const word = "JAEYOUNG", cx = (i) => (i - 3.5) * pitch;
  const add = (shapesL, shapesR, mat, z0, opt) => { const L = mesh(sheet(shapesL, opt), mat), R = mesh(sheet(shapesR, opt), mat); group.add(L, R); items.push({ L, R, z0 }); };
  const g = 0.004; // the scored crease stays a hair open
  // name
  const L = [], R = [], end = 4 * pitch;
  for (let i = 0; i < 8; i++) (i < 4 ? L : R).push(...moved(letter(word[i], w, H, s), cx(i) - w / 2, foot - 0.002));
  L.push(poly(rect(-end, -0.01, -g, foot))); R.push(poly(rect(g, -0.01, end, foot)));
  add(L, R, st.mat("hero.name"), 0.2);
  // arcade: three screens of slender arches, one behind another like a nave. From the reader's seat every screen lines up with the first,
  // so each letter stands in one clear opening and the layers only show above the word.
  const zn = 0.2, screen = (name, dz, band, base, boost) => {
    const k = 1 + (zn - dz) / eye, bay = pitch * k, bw = band * z * k, cs = []; for (let i = 0; i < 8; i++) cs.push(cx(i) * k);
    const reach = 4 * bay, top = (x) => (base * z + boost * Math.cos((x / reach) * Math.PI / 2) ** 1.2) * tall * k;
    const half = (sg) => { const out = [];
      for (const x of cs) { if (x * sg < 0) continue;
        const o = bay / 2 + bw / 2, i = bay / 2 - bw / 2, h = top(x), full = [[x - o, -0.01], ...arcPts(x, h - o, o, Math.PI, 0, 44), [x + o, -0.01], [x + i, -0.01], ...arcPts(x, h - o, i, 0, Math.PI, 44), [x - i, -0.01]];
        const cut = clipX(full, sg); if (cut.length > 2) out.push(poly(cut));
      } return out; };
    add(half(-1), half(1), st.mat(name), dz);
  };
  screen("hero.wall1", -0.12, 0.07, 1.1, 0.1);
  screen("hero.wall2", -0.5, 0.07, 1.23, tall > 1 ? 0.2 : 0.2);
  screen("hero.wall3", -0.88, 0.07, 1.35, tall > 1 ? 0.34 : 0.31);
  return { group, pose(phi) {
    const f = vfold(phi, alpha);
    for (const { L, R, z0 } of items) { const o = V(0, 0, z0); put(L, o, f.eL, f.c, f.nL); put(R, o, f.aR, f.c, f.nR); }
  } };
}
