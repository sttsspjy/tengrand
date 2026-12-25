// Cut stone and boxes.
import * as THREE from "three";

export function roundShape(w, h, d, b) {
  const s = new THREE.Shape(), x = w / 2 - b, y = d / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 2 }); g.rotateX(-Math.PI / 2); g.translate(0, b, 0); g.deleteAttribute("uv"); return g;
}

function faces() {
  const pos = [], nor = [], uv = [], idx = [];
  return {
    quad(P, n, U, z, ns) { // four corners in order; turned to face along n
      const a = P[0], b = P[1], c = P[2], e1 = b.map((v, i) => v - a[i]), e2 = c.map((v, i) => v - a[i]), cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ok = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0, o = pos.length / 3;
      P.forEach((p, i) => { pos.push(...p); nor.push(...(ns ? ns[i] : n)); uv.push(U[i][0], U[i][1], z); }); idx.push(...(ok ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
    },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aUV", new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx); return g; },
  };
}

// a square block whose top is at 0 and which goes down into the ground
export function plinth(w, h) {
  const f = faces(), r = w / 2; f.quad([[-r, 0, -r], [r, 0, -r], [r, 0, r], [-r, 0, r]], [0, 1, 0], [[0, 0], [w, 0], [w, w], [0, w]], 0);
  [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([nx, nz], i) => { const tx = nz, tz = -nx, a = [nx * r - tx * r, nz * r - tz * r], b = [nx * r + tx * r, nz * r + tz * r]; f.quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], -h, b[1]], [a[0], -h, a[1]]], [nx, 0, nz], [[0, 0], [w, 0], [w, h], [0, h]], i + 1); });
  return f.done();
}
