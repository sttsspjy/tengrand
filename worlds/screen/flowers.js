// The narcissus of the middle shelf as real leaves and petals. Every line is traced on the scan (bookcase-niche-narcissus.jpg, 0.3 mm a pixel),
// and every point keeps the paint it has in the picture, so a closed plant is the painting and an open one stands in the shelf.
import * as THREE from "three";
import { surface, caster } from "./glsl.js";
import { PIGMENT } from "./parts.js";

const K = 0.0003, BOX = [284, 100, 548, 424];                    // the part of the scan in tex/narc.webp
export const NARC = { ox: 0.0149, oy: 0.7858, root: [[505, 512], [727, 505]] };
// [x, y, half width] from root to tip reversed: tip first. face 1: the bright inside of the leaf looks at us. lean: how far it comes forward.
const LEAVES = [
  [0, 0, 0.10, [[329, 303, 3], [331, 318, 8.5], [340, 345, 9.5], [356, 377, 10], [376, 400, 11], [397, 420, 12], [432, 457, 13], [465, 487, 12], [492, 510, 10]]],
  [0, 1, 0.42, [[378, 284, 3], [379, 300, 7.5], [385, 330, 9.5], [393, 360, 10.5], [405, 390, 11], [419, 420, 11], [439, 450, 11], [465, 482, 11], [495, 512, 9]]],
  [0, 1, 0.62, [[397, 293, 3], [407, 308, 8], [427, 338, 11], [441, 370, 11.5], [451, 400, 11.5], [461, 430, 11.5], [475, 465, 11], [500, 514, 9]]],
  [0, 0, 0.92, [[467, 258, 4], [466, 272, 10], [469, 320, 12.5], [478, 370, 12.5], [489, 420, 12], [497, 470, 11.5], [505, 516, 9]]],
  [0, 1, 0.36, [[511, 298, 3], [508, 310, 7.5], [504, 342, 11], [502, 380, 12], [503, 420, 11], [507, 465, 10.5], [512, 516, 9]]],
  [0, 0, 0.60, [[513, 228, 4], [513, 245, 9.5], [517, 270, 10], [524, 300, 10], [524, 340, 10.5], [520, 400, 11], [519, 450, 12], [523, 516, 9]]],
  [0, 1, 0.55, [[539, 224, 3], [540, 240, 9], [538, 265, 9], [532, 290, 7], [526, 308, 4]]],
  [1, 1, 0.12, [[580, 260, 3], [583, 278, 8.5], [594, 303, 10], [610, 328, 10], [632, 347, 11], [652, 365, 13], [670, 392, 14], [687, 420, 12], [703, 455, 11], [716, 502, 9]]],
  [1, 0, 0.55, [[620, 253, 4], [619, 270, 9.5], [621, 310, 11.5], [627, 340, 12], [639, 380, 12], [661, 420, 12.5], [683, 452, 12.5], [712, 504, 9]]],
  [1, 0, 0.30, [[655, 238, 4], [657, 251, 9], [671, 290, 10.5], [684, 330, 11.5], [692, 370, 11.5], [701, 410, 11], [711, 455, 11], [722, 506, 9]]],
  [1, 1, 0.72, [[723, 247, 3], [718, 260, 7.5], [709, 290, 10.5], [707, 330, 11], [710, 370, 10.5], [716, 420, 10.5], [723, 465, 11], [729, 508, 9]]],
  [1, 0, 0.98, [[755, 212, 4], [754, 230, 9.5], [745, 270, 12.5], [738, 310, 13], [735, 360, 13], [738, 410, 12], [738, 460, 11.5], [735, 508, 9]]],
  [1, 1, 0.62, [[785, 230, 3], [785, 245, 8.5], [785, 290, 10], [777, 330, 11], [768, 362, 11.5], [760, 395, 11], [753, 432, 10.5], [747, 470, 10], [741, 508, 8]]],
  [1, 0, 0.24, [[808, 284, 4], [807, 300, 8.5], [805, 332, 10.5], [796, 370, 11], [784, 400, 11], [771, 432, 10.5], [760, 470, 9], [748, 508, 7]]],
];
// plant, lean, centre, crown [rx, ry, tilt] or 0, petals [base x, y, tip x, y, half width], stalk
const HEADS = [
  [0, 0.72, [322, 204], [11.5, 14.5, 0.15], [[338, 199, 336, 154, 11.5], [322, 196, 299, 178, 11], [320, 203, 294, 218, 8], [328, 208, 334, 254, 14], [328, 203, 376, 216, 13]], [[340, 212, 6], [362, 226, 7], [388, 245, 5], [420, 290, 3.4], [462, 400, 3.6], [500, 530, 4]]],
  [0, 1.02, [419, 257], [18, 10, -0.2], [[414, 252, 390, 238, 11], [424, 254, 442, 231, 11], [426, 259, 475, 249, 11.5], [421, 260, 431, 298, 13.5], [414, 261, 371, 275, 10.5]], [[436, 278, 6], [441, 296, 7], [449, 320, 5], [462, 370, 3.6], [482, 440, 3.6], [502, 530, 4]]],
  [0, 0.50, [457, 184], 0, [[452, 180, 416, 157, 10.5], [452, 184, 414, 183, 9], [470, 188, 504, 197, 12], [466, 190, 483, 220, 9.5], [440, 178, 478, 182, 12.5]], [[456, 186, 4], [457, 206, 5], [459, 236, 8], [464, 262, 3.6], [474, 360, 3.6], [506, 530, 4]]],
  [1, 0.66, [637, 208], [10.5, 14.5, 0.08], [[641, 202, 609, 175, 9], [650, 202, 653, 161, 11.5], [643, 203, 669, 235, 10.5], [637, 213, 620, 243, 11.5]], [[652, 197, 4], [670, 205, 7], [692, 213, 5], [692, 260, 3.4], [698, 380, 3.6], [720, 524, 4]]],
  [1, 0.62, [706, 123], [12.5, 11, 0], [[711, 126, 752, 111, 10], [711, 128, 756, 127, 9.5], [707, 128, 708, 160, 13], [704, 127, 670, 150, 9.5]], [[709, 150, 5], [713, 168, 8], [716, 188, 6], [708, 230, 3.4], [704, 380, 3.6], [724, 524, 4]]],
  [1, 0.80, [765, 216], [8.5, 11.5, 0.1], [[764, 210, 777, 175, 12.5], [760, 211, 740, 189, 11], [757, 218, 716, 233, 11.5], [763, 222, 782, 217, 11]], [[742, 214, 5], [726, 210, 7], [708, 203, 5], [700, 240, 3.4], [704, 380, 3.6], [726, 524, 4]]],
];
const BUD = [0, 0.4, [493, 245, 481, 300, 11.5]];

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const smooth = (P, sub) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let j = 0; j < sub; j++) out.push(b.map((_, k) => cr(a[k], b[k], c[k], d[k], j / sub))); } out.push(P[P.length - 1]); return out; };

const vPars = /* glsl */ `attribute vec4 aB; varying vec2 vA; varying float vH; uniform vec2 uB0[2]; uniform vec2 uB1[2]; uniform float uOpen, uT, uGrowth;
  vec3 sway(vec3 p, float h){ int k = int(aB.z + .5); vec2 b = mix(uB0[k], uB1[k], fract(aB.y * 3.7)); float a = h * h * .09;
    b.x += (sin(uT * .9 + aB.y * 5.) * .022 + sin(uT * 1.63 + aB.y * 9.) * .011) * uOpen;
    p.x += b.x * a; p.y += h * .09 * uGrowth * uOpen - abs(b.x) * b.x * sign(b.x) * a * .35; p.z = p.z * mix(.03, 1., uOpen) + (aB.w * .62 + b.y) * a * uOpen; return p; }`;
const vNormal = "vec3 objectNormal = normal;", vPos = "vec3 transformed = sway(position, aB.x); vA = uv; vH = aB.x;";

export function buildNarcissus(A, G) {
  const p = [], n = [], t = [], b = [], idx = [], [bx, by, bw, bh] = BOX;
  let plant = 0, ph = 0, lean = 0; const H = (y) => Math.max(0, (NARC.root[plant][1] - y) / 300);
  const v = (x, y, z, nx, ny, nz, u, w, h) => { const m = Math.hypot(nx, ny, nz) || 1; p.push(x * K, -y * K, z * K); n.push(nx / m, ny / m, nz / m); t.push((u - bx) / bw, 1 - (w - by) / bh); b.push(h, ph, plant, lean); return p.length / 3 - 1; };
  const quads = (o, R, C, turn = false) => { for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = o + j * (C + 1) + i, d = a + C + 1; turn ? idx.push(a, d, a + 1, a + 1, d, d + 1) : idx.push(a, a + 1, d, a + 1, d + 1, d); } };
  LEAVES.forEach(([pl, face, ln, pts], k) => { // a folded strip: the middle vein lies deeper on the inside of a leaf, higher on its back
    plant = pl; lean = ln; ph = (k * 0.618) % 1; const last = pts[pts.length - 1], q = smooth(last[1] > 480 ? [...pts, [last[0] + (pl ? 0 : 3), last[1] + 26, last[2]]] : pts, 5), o = p.length / 3, C = 6, base = 4 + ln * 10;
    q.forEach(([x, y, w], j) => { const a = q[Math.max(0, j - 1)], c = q[Math.min(q.length - 1, j + 1)], m = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / m, ty = (c[1] - a[1]) / m, nx = -ty, ny = tx; w = Math.max(0.5, w);
      for (let i = 0; i <= C; i++) { const s = (i / C) * 2 - 1, rib = face ? s * s * 0.5 : -s * s * 0.42; v(x + nx * w * s, y + ny * w * s, base + rib * w, (face ? -s : s) * nx * 0.9, -(face ? -s : s) * ny * 0.9, 1, x + nx * w * s * 0.8, Math.min(y + ny * w * s * 0.8, 488), H(y)); } });
    quads(o, q.length - 1, C); });
  const petal = (x0, y0, x1, y1, w, z0, h, back = 0) => { const L = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / L, ty = (y1 - y0) / L, nx = -ty, ny = tx, R = 12, C = 6, o = p.length / 3;
    for (let j = 0; j <= R; j++) { const f = j / R, wd = w * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(f, 0.8) * 0.93 + 0.07)), 0.72) * (f > 0.985 ? 0.12 : 1), zz = z0 + Math.sin(f * 2.6) * L * 0.17 - f * f * L * back, sl = (Math.cos(f * 2.6) * 2.6 * 0.17 - 2 * f * back);
      for (let i = 0; i <= C; i++) { const s = (i / C) * 2 - 1, x = x0 + tx * L * f + nx * wd * s, y = y0 + ty * L * f + ny * wd * s; v(x, y, zz + s * s * wd * 0.32 - Math.exp(-s * s * 30) * 0.9, -tx * sl - nx * s * 0.62, ty * sl + ny * s * 0.62, 1, x0 + tx * L * (0.04 + f * 0.92) + nx * wd * s * 0.74, y0 + ty * L * (0.04 + f * 0.92) + ny * wd * s * 0.74, h); } }
    quads(o, R, C); };
  const tube = (pts, z, hold) => { const q = smooth(pts, 5), S = 10, o = p.length / 3; q.forEach(([x, y, r], j) => { const a = q[Math.max(0, j - 1)], c = q[Math.min(q.length - 1, j + 1)], m = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / m, ny = (c[0] - a[0]) / m, f = j / (q.length - 1);
    for (let i = 0; i <= S; i++) { const an = (i / S) * Math.PI * 2, co = Math.cos(an), s = Math.sin(an); const green = f > 0.42; // the upper stalk wears its own paint, the stem the plain green of a leaf
      v(x + nx * co * r, y + ny * co * r, z * Math.pow(1 - f, 0.7) - 40 * f * (1 - f) + s * r, nx * co, -ny * co, s, green ? 470 + co * 7 : x + nx * co * r * 0.6, green ? 300 + f * 60 : y + ny * co * r * 0.6, H(y) * (1 - Math.exp(-f * 5)) + hold * Math.exp(-f * 5)); } }); quads(o, q.length - 1, S, true); };
  HEADS.forEach(([pl, ln, [cx, cy], crown, pet, stalk], k) => { plant = pl; lean = ln; ph = (k * 0.618 + 0.3) % 1; const h = H(cy), z = 14 + ln * 10; tube(stalk, z - 7, h);
    pet.forEach((q, i) => petal(...q, z + (i % 2) * 1.6 + (crown ? 0 : i * 1.2), h, crown ? 0.22 : 0.3));
    if (crown) { const [rx, ry, ti] = crown, S = 28, o = p.length / 3, rows = [[0.42, 0, 1, 0.3, 0.45], [0.66, 6, 1, 0.2, 0.7], [0.95, 10.5, 0.7, 0.8, 0.94], [0.88, 11.2, -0.1, 1, 0.86], [0.62, 7, -0.9, 0.5, 0.6], [0.3, 4.4, -0.4, 1, 0.3], [0.02, 4, 0, 1, 0.02]], c = Math.cos(ti), s = Math.sin(ti);
      rows.forEach(([r, zz, nr, nz, ur]) => { for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 2, wv = 1 + (r > 0.8 ? 0.07 : 0) * Math.sin(a * 6), px = Math.cos(a) * rx * r * wv, py = Math.sin(a) * ry * r * wv, x = cx + px * c - py * s, y = cy + px * s + py * c, ux = Math.cos(a) * rx * ur * 0.86, uy = Math.sin(a) * ry * ur * 0.86; v(x, y, z + 2 + zz, Math.cos(a) * nr, -Math.sin(a) * nr, nz, cx + ux * c - uy * s, cy + ux * s + uy * c, h); } }); quads(o, rows.length - 1, S, true); } });
  plant = BUD[0]; lean = BUD[1]; ph = 0.8; petal(BUD[2][2], BUD[2][3], BUD[2][0], BUD[2][1], BUD[2][4], -8, H(270)); tube([[482, 292, 4], [484, 330, 3.4], [496, 420, 3.6], [508, 530, 4]], -9, H(280));

  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2)); g.setAttribute("aB", new THREE.Float32BufferAttribute(b, 4)); g.setIndex(idx);
  const u = { atlas: { value: A.narc }, uB0: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uB1: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uOpen: { value: 0 }, uT: { value: 0 }, uGrowth: { value: 0.05 }, ...G };
  const mat = surface("narc", u, { params: { roughness: 0.68, side: THREE.DoubleSide }, vPars, vNormal, vPos, fPars: PIGMENT + "varying vec2 vA; varying float vH; uniform sampler2D atlas;",
    fColor: "vec3 t = texture2D(atlas, vA).rgb; float gr = clamp((t.g - max(t.r, t.b)) / max(t.g, .01) * 2.5, 0., 1.), bright = clamp(dot(t, vec3(.33)) / .045 - 1., 0., 1.); t = mix(t, t * vec3(1.25, .9, .5), gr * bright * .55); /* the green mineral specks are paint, not glitter */ t.b = mix(min(t.b, (t.r + t.g) * .5), t.b, gr); diffuseColor.rgb = pigment(t) * mix(1.75, 1.12, gr) * mix(.42, 1., smoothstep(.02, .3, vH)); roughAdd = -.14 * gr;" });
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mat.userData.u.uBias = { value: 0.003 };
  mesh.customDepthMaterial = caster("narc", u, { vPars, vPos }); return { mesh, u: { ...u, ...mat.userData.u } };
}
