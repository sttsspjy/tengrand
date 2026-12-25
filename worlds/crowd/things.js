// Cut stone, boxes, and the side view of a row of plane trees (only their shadow is ever seen).
import * as THREE from "three";
const TAU = Math.PI * 2;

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

// broad steps in an arc
export function stairs({ r0, dep, n, h, a0, a1 }) {
  const f = faces(), N = Math.ceil((a1 - a0) / 0.03), end = r0 + (n + 5) * dep;
  for (let i = 0; i < n; i++) {
    const ra = r0 + i * dep, rb = i === n - 1 ? end : ra + dep, y = h * (i + 1), rm = ra + dep / 2, z = 11 + i;
    for (let k = 0; k < N; k++) {
      const p = a0 + ((a1 - a0) * k) / N, q = a0 + ((a1 - a0) * (k + 1)) / N, c = Math.cos(p), s = Math.sin(p), C = Math.cos(q), S = Math.sin(q);
      f.quad([[c * ra, y, s * ra], [C * ra, y, S * ra], [C * rb, y, S * rb], [c * rb, y, s * rb]], [0, 1, 0], [[p * rm, 0], [q * rm, 0], [q * rm, rb - ra], [p * rm, rb - ra]], i === n - 1 ? 0 : z);
      f.quad([[c * ra, y, s * ra], [C * ra, y, S * ra], [C * ra, y - h, S * ra], [c * ra, y - h, s * ra]], [-c, 0, -s], [[p * rm, 0], [q * rm, 0], [q * rm, h], [p * rm, h]], z, [[-c, 0, -s], [-C, 0, -S], [-C, 0, -S], [-c, 0, -s]]);
    }
    for (const [a, d] of [[a0, -1], [a1, 1]]) { const c = Math.cos(a), s = Math.sin(a); f.quad([[c * ra, y, s * ra], [c * end, y, s * end], [c * end, y - h, s * end], [c * ra, y - h, s * ra]], [-s * d, 0, c * d], [[ra, 0], [end, 0], [end, h], [ra, h]], 31 + i); }
  }
  return f.done();
}

// 46 by 14 metres. White is in the way of the light. In snow the branches are bare.
export function treeTexture(rnd, bare) {
  const S = 44.5, cv = document.createElement("canvas"); cv.width = 2048; cv.height = 624; const g = cv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height); g.setTransform(S, 0, 0, -S, 0, cv.height); g.strokeStyle = g.fillStyle = "#fff"; g.lineCap = "round";
  const j = (a) => (rnd() - 0.5) * 2 * a;
  for (const x0 of [4.8, 13.4, 22, 30.4, 38.8]) {
    const tips = [], cx = x0 + j(0.4), top = 11.2 + j(0.6);
    const grow = (x, y, a, l, w, d) => { const n = 3; for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * (l / n), ny = y + Math.sin(a) * (l / n); g.lineWidth = w * (1 - (0.35 * i) / n); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += j(0.16); if (d < 4) tips.push([x, y, d]); } if (d <= 0 || y > top) return; const k = d > 3 ? 3 : rnd() < 0.4 ? 3 : 2; for (let i = 0; i < k; i++) grow(x, y, a + (k === 2 ? (i ? 0.42 : -0.42) : (i - 1) * 0.52) + j(0.22), l * (0.66 + rnd() * 0.2), w * 0.62, d - 1); };
    grow(cx, 0, Math.PI / 2 + j(0.04), 3.15, 0.40, bare ? 7 : 6);
    if (bare) continue;
    for (const [x, y, d] of tips) { const m = d === 0 ? 5 : 2; for (let i = 0; i < m; i++) { const r = 0.09 + rnd() * 0.17, a = rnd() * TAU, q = Math.sqrt(rnd()) * 0.75, X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q; if (Math.abs(X - cx) > 4.4) continue; g.beginPath(); g.ellipse(X, Y, r, r * (0.55 + rnd() * 0.4), rnd() * TAU, 0, TAU); g.fill(); } }
  }
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t;
}
