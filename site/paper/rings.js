// The pop-up on the skills spread. pose(lift) sets how far each ring is raised; the book lies flat open.
import * as THREE from "three";
import { V, poly, arcPts, sheet, finish, mesh, put, clamp, smooth } from "./fold.js";

const PI = Math.PI, Zm = V(0, 0, -1), X1 = V(1, 0, 0), WHITE = new THREE.Color(1, 1, 1);

// Many equal pieces in one draw.
export class Many {
  constructor(geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); geo.setAttribute("aTint", this.tint); this.M = new THREE.Matrix4(); }
  set(i, o, a, b, c) { this.M.makeBasis(a, b, c).setPosition(o); this.m.setMatrixAt(i, this.M); }
  done() { this.m.instanceMatrix.needsUpdate = true; }
}

// Six rings in steps, one half on each page; the open one rises on two pleated legs that stand on the fold ----
export function buildRings(st) {
  const group = new THREE.Group(), n = 6, R = 1.62, w = 0.258, rings = [], gp = 0.001, LIFT = 0.42, step = 0.185, rest = 0.1, PAN = 6;
  for (let k = 0; k < n; k++) { const ro = R - k * w, ri = k === n - 1 ? 0 : ro - w + 0.036, mat = st.mat("ring" + k, { crease: 1 });
    const half = (sg) => { const a0 = sg > 0 ? -PI / 2 : PI / 2; const out = arcPts(gp * sg, 0, ro, a0, a0 + PI, 96); return poly(ri ? [...out, ...arcPts(gp * sg, 0, ri, a0 + PI, a0, 96)] : out); };
    const Rr = mesh(sheet(half(1), { t: 0.02 }), mat), L = mesh(sheet(half(-1), { t: 0.02 }), mat); group.add(L, Rr);
    // a wall under the rim: two flanges square to the fold line carry each ring at rest
    rings.push({ L, R: Rr, mat, z: ri ? (ro + ri) / 2 : 0.12, w: ri ? ro - ri - 0.05 : 0.2 }); }
  const legs = new Many(finish(new THREE.BoxGeometry(1, 1, 1)), st.mat("spring"), n * 2 * PAN); group.add(legs.m);
  const o = V(), a = V(), b = V(), d = V(), nn = V(), Z = V(0, 0, 1), col = new THREE.Color();
  const top = new Float32Array(n);
  return { group, rings, top, pose({ lift, accent, bases }) {
    const r = V(1, 0, 0), up = V(0, 1, 0); let q0 = 0;
    rings.forEach((q, i) => { const h0 = rest + i * step, h = h0 + lift[i] * LIFT; top[i] = h + 0.01; o.set(0, h, 0); put(q.R, o, r, Zm, up); put(q.L, o, r, Zm, up);
      { col.copy(bases[i]).lerp(accent, smooth(lift[i])); q.mat.uniforms.uFront.value.copy(col); q.mat.uniforms.uBack.value.copy(col); q.mat.uniforms.uCore.value.copy(col).lerp(WHITE, 0.3); }
      // each leg is one strip folded into panels; at rest it is packed flat under its ring
      const hh = h / PAN, pl = ((rest + n * step + LIFT) / PAN) * 1.04, kn = Math.min(Math.sqrt(Math.max(pl * pl - hh * hh, 0)), q.w * 0.42), show = smooth(lift[i] * 3);
      for (let c = 0; c < 2; c++) { const zz = c ? -q.z : q.z;
        for (let j = 0; j < PAN; j++) { a.set(0, j * hh, zz + (j & 1 ? kn : -kn) * 0.5); b.set(0, (j + 1) * hh, zz + (j & 1 ? -kn : kn) * 0.5); d.subVectors(b, a); nn.crossVectors(X1, d).normalize().multiplyScalar(0.012);
          legs.set(q0++, a.add(b).multiplyScalar(0.5), V(show > 0.01 ? 0.1 * show : 1e-4, 0, 0), show > 0.01 ? d.clone() : V(0, 1e-4, 0), nn.clone()); } }
    }); legs.done();
  } };
}
