// Paper geometry: cut sheets with real thickness.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const T = 0.014; // thickness of the heavy stock
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { clamp, lerp, smooth } from "../util.js";

// ---- shapes ----
export function poly(pts, holes = []) { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); for (const h of holes) s.holes.push(h); return s; }
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export function arcPts(cx, cy, r, a0, a1, n = 32, ry = r) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]); } return o; }

// Cut shape -> sheet with real thickness. aSide: 0 front, 1 back, 2 cut edge.
export function sheet(shapes, { t = T, seg = 24, z = 0 } = {}) {
  const g = new THREE.ExtrudeGeometry(shapes, { depth: t, bevelEnabled: false, curveSegments: seg });
  g.translate(0, 0, z - t / 2);
  return finish(g);
}
export function finish(g) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.normal, p = g.attributes.position, s = new Float32Array(n.count), uv = new Float32Array(n.count * 2);
  for (let i = 0; i < n.count; i++) { s[i] = n.getZ(i) > 0.5 ? 0 : n.getZ(i) < -0.5 ? 1 : 2; uv[i * 2] = p.getX(i) + (s[i] === 2 ? p.getZ(i) : 0); uv[i * 2 + 1] = p.getY(i); }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("aSide", new THREE.BufferAttribute(s, 1)); g.clearGroups();
  return g;
}
export const merge = (list) => mergeGeometries(list);
export function box(w, h, d) { const g = new THREE.BoxGeometry(w, h, d); return finish(g); }

export function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; return m; }
export function put(m, o, e1, e2, n) { m.matrix.makeBasis(e1, e2, n).setPosition(o); m.matrixWorldNeedsUpdate = true; }
