// The four things on the shelf, built as real forms and dressed in the paint they have in the picture.
// Every number below is measured on the scan, in painting pixels (0.3 mm); see make/unwrap.py.
import * as THREE from "three";
import F from "./forms.js";
import { surface } from "./glsl.js";
import { PIGMENT } from "./parts.js";

const K = 0.0003, [SW, SH] = F.size, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

/** Collects vertices for one object; x and y are painting pixels, z is pixels towards the viewer. */
class Clay {
  constructor(cx, floor) { this.cx = cx; this.fl = floor; this.gl = 0; this.g = []; this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v, tint = 1) { this.p.push((x - this.cx) * K, (this.fl - y) * K, z * K); const m = Math.hypot(nx, ny, nz) || 1; this.n.push(nx / m, ny / m, nz / m); this.t.push(u / SW, 1 - v / SH); this.g.push(this.gl); Array.isArray(tint) ? this.c.push(...tint) : this.c.push(tint, tint, tint); return this.p.length / 3 - 1; }
  grid(rows, cols, at, flip) { const b = this.p.length / 3; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) at(j, i); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = b + j * (cols + 1) + i, d = a + cols + 1; flip ? this.i.push(a, d, a + 1, a + 1, d, d + 1) : this.i.push(a, a + 1, d, a + 1, d + 1, d); } }
  /** Surface of revolution. pts: [r, y, v, tint, u0?]. The painted front wraps the near half and is mirrored on the far half. */
  lathe(cell, axis, pts, seg = 112) {
    const [X, Y, w, h] = cell.at, N = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dr = b[0] - a[0], dy = b[1] - a[1]; const m = Math.hypot(dr, dy) || 1; return [-dy / m, -dr / m]; });
    this.grid(pts.length - 1, seg, (j, i) => { const q = pts[j], a = (i / seg) * TAU, s = Math.sin(a), c = Math.cos(a), ph = Math.asin(Math.max(-1, Math.min(1, s))), u = ph / Math.PI + 0.5; this.v(axis + q[0] * s, q[1], q[0] * c, N[j][0] * s, -N[j][1] * -1, N[j][0] * c, X + 1 + u * (w - 2), Y + 1 + (1 - q[2]) * (h - 2), q[3] ?? 1); });
  }
  /** Tube along points [x, y, r, z = 0]; painted by looking at it from the front. open: hollow far end. */
  tube(box, raw, { seg = 22, sub = 6, hollow = 0, tint = 1, fit = 0.84, uv = null, vmax = 1e9, flat = 1, capA = true, capB = true } = {}) {
    const P = raw.map((q) => new THREE.Vector4(q[0], q[1], q[3] ?? 0, q[2])), pts = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let j = 0; j < sub; j++) { const t = j / sub; pts.push({ x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t), z: cr(a.z, b.z, c.z, d.z, t), r: cr(a.w, b.w, c.w, d.w, t), k: tint }); } }
    const e = P[P.length - 1]; pts.push({ x: e.x, y: e.y, z: e.z, r: e.w, k: tint });
    const T = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], m = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1; return [(b.x - a.x) / m, (b.y - a.y) / m, (b.z - a.z) / m]; });
    const rings = pts.map((q, i) => ({ ...q, T: T[i], nr: 1, nt: 0 }));
    const cap = (q, s) => [0.38, 0.7, 0.92, 1].map((f) => { const c = Math.sqrt(1 - f * f); return { ...q, x: q.x + q.T[0] * s * f * q.r, y: q.y + q.T[1] * s * f * q.r, z: q.z + q.T[2] * s * f * q.r, r: Math.max(0.01, q.r * c), nr: c, nt: s * f }; });
    const first = rings[0], last = rings[rings.length - 1], out = [];
    if (capA) out.push(...cap(first, -1).reverse()); out.push(...rings);
    if (hollow) { const r = last.r; for (const [f, d, k, nr, nt] of [[0.97, 1.2, 1, 0.5, 1], [0.86, 1.6, 1, 0, 1], [0.76, 1.0, 0.8, -0.6, 1], [0.7, -3, 0.42, -1, 0.2], [0.66, -hollow, 0.12, -1, 0.1], [0.01, -hollow, 0.08, 0, 1]]) out.push({ ...last, x: last.x + last.T[0] * d, y: last.y + last.T[1] * d, r: r * f, k: tint * k, nr, nt }); }
    else if (capB) out.push(...cap(last, 1));
    const [bx, by] = box.box, [X, Y] = box.at;
    this.grid(out.length - 1, seg, (j, i) => { const q = out[j], a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a), L = Math.hypot(q.T[0], q.T[1]) || 1, nx = -q.T[1] / L, ny = q.T[0] / L, w = Math.min(q.r, 40) * fit * c;
      const run = uv ? Math.abs((((j * 5) % 120) + 120) % 120 - 60) : 0, U = uv ? uv[0] + c * 26 : q.x + nx * w, V = uv ? uv[1] + run : Math.min(vmax, q.y + ny * w);
      const Bx = -q.T[2] * ny, By = q.T[2] * nx, sf = s * q.r * flat; this.v(q.x + nx * c * q.r + Bx * sf, q.y + ny * c * q.r + By * sf, q.z + L * sf, (nx * c + Bx * s) * q.nr + q.T[0] * q.nt, -((ny * c + By * s) * q.nr + q.T[1] * q.nt), L * s * q.nr + q.T[2] * q.nt, X + U - bx, Y + V - by, q.k); }, true);
  }
  /** Any three geometry already in pixels (y down), painted from the front about its centre, or in one flat colour. */
  add(geo, box, { uv = null, at = [0, 0, 0], fit = 0.9, tint = 1 } = {}) { const g = geo, p = g.attributes.position, n = g.attributes.normal, b = this.p.length / 3, [bx, by] = box.box, [X, Y] = box.at; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); this.v(at[0] + x, at[1] - y, at[2] + z, n.getX(i), n.getY(i), n.getZ(i), X - bx + (uv ? uv[0] : at[0] + x * fit), Y - by + (uv ? uv[1] : at[1] - y * fit), tint); } for (let i = 0; i < g.index.count; i++) this.i.push(b + g.index.getX(i)); geo.dispose(); }
  /** A small five-petalled blossom facing the viewer, dressed in the painted one. */
  blossom(box, x, y, z, r) { const [bx, by] = box.box, [X, Y] = box.at, R = 9, S = 60, ph = x * 0.37, pet = (a) => 0.8 + 0.2 * Math.abs(Math.cos(2.5 * a + ph)) ** 0.6, hh = (q, a) => { const f = Math.min(1, q); return r * 0.6 * Math.sqrt(Math.max(0, 1 - f * f)) * (0.55 + 0.45 * Math.abs(Math.cos(2.5 * a + ph)) ** 0.5 * Math.min(1, f * 1.6)) + r * 0.16 * Math.exp(-((f / 0.2) ** 2)); };
    this.grid(R, S, (j, i) => { const q = Math.sin((j / R) * Math.PI / 2), a = (i / S) * TAU, k = pet(a), e = 0.02, dq = (hh(q + e, a) - hh(q - e, a)) / (2 * e * r), da = (hh(q, a + e) - hh(q, a - e)) / (2 * e * r * Math.max(q, 0.15)), c = Math.cos(a), n = Math.sin(a), sl = Math.max(-3, Math.min(3, dq)); this.v(x + c * q * k * r, y - n * q * k * r, z + hh(q, a) - r * 0.25, -sl * c + da * n * 0.7, -sl * n - da * c * 0.7, 1, X - bx + x + c * q * k * r * 0.95, Y - by + y - n * q * k * r * 0.95, 1); }, true); }
  /** A cut slab with rounded edges. poly: outline in painting pixels. place(x, y, z) may move it. */
  slab(box, poly, th, bev, { z0 = 0, place = null, tint = 1 } = {}) {
    const c = new THREE.CatmullRomCurve3(poly.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal"), M = poly.length * 7, q = c.getPoints(M).slice(0, M); const area = q.reduce((s, a, i) => { const b = q[(i + 1) % M]; return s + a.x * b.y - b.x * a.y; }, 0), sg = area > 0 ? 1 : -1;
    const nn = q.map((_, i) => { const a = q[(i + M - 2) % M], b = q[(i + 2) % M], m = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [(sg * (b.y - a.y)) / m, (-sg * (b.x - a.x)) / m]; });
    const [bx, by] = box.box, [X, Y] = box.at, pl = place ?? ((x, y, z) => [x, y, z]), dir = (nx, ny, nz) => { const a = pl(0, 0, 0), b = pl(nx, ny, nz); return [b[0] - a[0], -(b[1] - a[1]), b[2] - a[2]]; }, S = 5, ring = [];
    for (let k = 0; k <= S; k++) { const f = (k / S) * Math.PI / 2; ring.push([bev * (1 - Math.sin(f)), th / 2 - bev + bev * Math.cos(f), Math.sin(f), Math.cos(f)]); }
    for (let k = S; k >= 0; k--) { const f = (k / S) * Math.PI / 2; ring.push([bev * (1 - Math.sin(f)), -(th / 2 - bev + bev * Math.cos(f)), Math.sin(f), -Math.cos(f)]); }
    this.grid(ring.length - 1, M, (j, i0) => { const i = i0 % M, r = ring[j], x = q[i].x - nn[i][0] * r[0], y = q[i].y - nn[i][1] * r[0], w = pl(x, y, z0 + r[1]), d = dir(nn[i][0] * r[2], nn[i][1] * r[2], r[3]); this.v(...w, ...d, X + q[i].x - nn[i][0] * Math.max(r[0], 3) - bx, Y + q[i].y - nn[i][1] * Math.max(r[0], 3) - by, tint); }, sg < 0);
    for (const side of [1, -1]) { const cap = q.map((a, i) => new THREE.Vector2(a.x - nn[i][0] * bev, a.y - nn[i][1] * bev)), b = this.p.length / 3, d = dir(0, 0, side); cap.forEach((a) => this.v(...pl(a.x, a.y, z0 + (side * th) / 2), ...d, X + a.x - bx, Y + a.y - by, tint)); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(cap, [])) side > 0 ? this.i.push(b + i, b + k, b + j) : this.i.push(b + i, b + j, b + k); }
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute("aG", new THREE.Float32BufferAttribute(this.g, 1)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}

/** Adds foot, rounded lip and inside wall to a measured outline. */
function vessel(prof, { th, depth, lip = 1, vi = 0.7, dark = 0.5, base = 0.6, inner = null }) {
  const a = prof[0], out = [[0, a[1] - 4, 0.01, 0.2], [a[0] - 9, a[1] - 4, 0.01, 0.25], [a[0] - 5, a[1], 0.01, 0.5], [a[0] - 1.5, a[1] + 0.6, 0.012, base]];
  prof.forEach((q) => out.push([q[0], q[1], q[2], 1])); const e = prof[prof.length - 1], r = th / 2;
  for (let k = 1; k <= 6; k++) { const f = (k / 6) * Math.PI; out.push([e[0] - r + r * Math.cos(f), e[1] - r * 0.95 * Math.sin(f), 0.998, lip]); }
  const wall = prof.slice(0, -1).reverse().filter((q) => q[1] < e[1] + depth && q[1] > e[1] + 1);
  wall.forEach((q, i) => { const f = (q[1] - e[1]) / depth, k = lerp(1, dark * 0.25, Math.sqrt(f)); out.push([Math.max(2, q[0] - th), q[1], vi, inner ? inner.map((x) => x * k) : k * 0.8]); });
  const l = out[out.length - 1]; out.push([0, l[1], vi, 0.04]); return out;
}

export function formMaterial(A, G) {
  const u = { ...G, atlas: { value: A.forms }, uBounce: { value: 0 }, cBounce: G.cWall };
  const m = surface("form", u, { params: { roughness: 0.62, vertexColors: true, shadowSide: THREE.DoubleSide }, vPars: "attribute float aG; varying float vG; varying vec2 vA;", vPos: "vec3 transformed = position; vA = uv; vG = aG;",
    fPars: PIGMENT + "varying vec2 vA; varying float vG; uniform sampler2D atlas; uniform float uBounce; uniform vec3 cBounce; float hgt(vec2 q){ vec4 a = texture2D(atlas, q); return (max(a.a * 2. - 1., 0.) * .22 + dot(a.rgb, vec3(.33)) * .35) * .0006; /* gold is a thin line of paint, not a moulding */ }",
    fColor: /* glsl */ `vec4 t = texture2D(atlas, vA); float au = clamp(t.a * 2. - 1.004, 0., 1.); float lum = dot(t.rgb, vec3(.33)); diffuseColor.rgb = pigment(t.rgb) * vColor.rgb * (1. + .35 * au); roughAdd = -.2 * au + (lum - .1) * -.3; `,
    fNormal: /* glsl */ `{ vec2 sx = dFdx(vA), sy = dFdy(vA); vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); float h0 = hgt(vA), hx = hgt(vA + sx) - h0, hy = hgt(vA + sy) - h0; vec3 R1 = cross(dp2, normal), R2 = cross(normal, dp1); float det = dot(dp1, R1); vec3 gr = sign(det) * (hx * R1 + hy * R2) / max(abs(det), 1e-12); gr *= min(1., .5 / max(length(gr), 1e-4)); normal = normalize(normal - gr); }`,
    fOut: /* glsl */ `if (vG > .01) { // glaze: one broad, dim light down the lit side
        vec3 Ve = normalize(vViewPosition), Ll = normalize(spotLights[1].position + vViewPosition), Hg = normalize(Ve + Ll); float lit = clamp(dot(reflectedLight.directDiffuse, vec3(.33)) / max(dot(diffuseColor.rgb, vec3(.33)), .004) * 1.2, 0., 1.);
        float nh = clamp(dot(normal, Hg), 0., 1.); outgoingLight += vG * uLampK * lit * vec3(1., .95, .86) * (.055 * pow(nh, 14.) + .075 * pow(nh, 90.)) * (1. - .6 * au); }
      { vec3 V = normalize(vViewPosition); float f = pow(1. - clamp(dot(normal, V), 0., 1.), 2.5); outgoingLight += uBounce * cBounce * (diffuseColor.rgb * (.5 + .5 * clamp(normal.x * .9 - normal.y * .2, -1., 1.)) * 2.2 + .22 * f * (.6 + .4 * normal.x)); }` });
  const b = m.onBeforeCompile; m.onBeforeCompile = (s) => { b(s); s.fragmentShader = s.fragmentShader.replace("#include <metalnessmap_fragment>", "float metalnessFactor = au * .4;").replace("#include <color_fragment>", ""); };
  return m;
}

export function buildObjects(A, G) {
  const mat = formMaterial(A, G), mesh = (g) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
  // ---------------------------------------------------------------- the chime stone on its coral stand
  const C = F.chime, chime = { g: new THREE.Group(), swing: new THREE.Group(), cx: 351, fl: 1259, pivot: [189, 259] };
  { const c = new Clay(chime.cx, chime.fl);
    const stem = [[1104, 333, 367], [1050, 334, 364], [1000, 331, 362], [975, 330, 361], [950, 334, 365], [925, 339, 372], [900, 339, 373], [875, 335, 370], [850, 328, 362], [825, 329, 358], [800, 329, 357], [775, 327, 359], [750, 331, 363], [725, 338, 370], [700, 340, 371], [680, 338, 376], [650, 335, 369], [625, 332, 364], [600, 331, 360], [575, 330, 358], [540, 326, 357], [520, 331, 361], [500, 337, 365], [475, 343, 374], [450, 346, 374], [425, 347, 377], [400, 341, 374], [385, 330, 363], [368, 322, 352], [350, 324, 354], [325, 334, 363], [300, 336, 369], [280, 333, 365], [263, 319, 348]].map(([y, a, b], i) => [(a + b) / 2, y, (b - a) / 2, Math.sin(i * 0.55) * 7]);
    c.tube(C, [...stem, [327, 241, 15.5, 2], [313, 224, 15, 1], [292, 217, 13.5, 0], [272, 210, 13, 0], [256, 197, 12, 0], [240, 185, 11, 0], [222, 180, 10, 0], [200, 180, 11, 0], [178, 187, 12, 0], [158, 199, 12, 0], [139, 214, 12, 0], [126, 231, 11.5, 0], [124, 249, 10.5, 0], [132, 265, 10, 0], [148, 272, 9.5, 0], [167, 268, 8.5, 0], [187, 259, 7.6, 0], [205, 250, 7, 0], [224, 243, 6.4, 0], [243, 243, 3.4, 0]], { seg: 28, sub: 5 });
    for (const [x, y, r, z] of [[178, 175, 17, 7], [234, 171, 15.5, 6], [253, 189, 14.5, 9], [233, 203, 14.5, 8], [152, 189, 15, 6], [177, 196, 14, 10], [146, 213, 15.5, 9], [118, 234, 15.5, 7]]) c.blossom(C, x, y, z, r);
    // turned foot: ball, dome, disc
    const [X, Y] = C.at, [bx, by] = C.box, rows = [[16, 1096, 0], [22, 1101, 0], [27, 1110, 0], [28, 1118, 0], [26, 1127, 0], [20, 1135, 0], [21, 1138, 0], [33, 1141, 0], [44, 1149, 0], [51, 1160, 0], [55, 1172, 6], [56, 1181, 14], [58, 1183, 17], [68, 1186, 18], [76, 1192, 18], [78.5, 1199, 18], [75, 1206, 17], [62, 1212, 12], [40, 1216, 8], [0, 1218, 4]];
    c.grid(rows.length - 1, 80, (j, i) => { const q = rows[j], a = (i / 80) * TAU, s = Math.sin(a), co = Math.cos(a), p = rows[Math.max(0, j - 1)], n = rows[Math.min(rows.length - 1, j + 1)], dr = n[0] - p[0], dy = n[1] - p[1], m = Math.hypot(dr, dy); c.v(351 + q[0] * s, q[1], q[0] * co, (dy / m) * s, (dr / m) , (dy / m) * co, X - bx + 351 + q[0] * s * 0.94, Y - by + q[1] + q[2] * Math.abs(co), 1); }, true);
    const foot = [[326, 1223], [312, 1211], [297, 1204], [275, 1197], [252, 1195], [235, 1203], [227, 1218], [213, 1231], [199, 1236], [198, 1246], [206, 1254], [221, 1255], [236, 1249], [256, 1249], [270, 1242], [276, 1230], [271, 1223], [284, 1224], [300, 1229], [314, 1234], [327, 1235]];
    for (const a of [200, 320, 82]) { const t = (a / 180) * Math.PI, ca = Math.cos(t), sa = Math.sin(t); c.slab(C, foot, 20, 6.5, { place: (x, y, z) => { const r = 351 - x + 8; return [351 + ca * r + sa * z, y, sa * r - ca * z]; } }); }
    chime.g.add(mesh(c.done()));
    const p = chime.pivot, s = new Clay(p[0], p[1]);
    // the cord goes round the coral hook
    s.add(new THREE.TorusGeometry(12.2, 3.1, 14, 40).rotateY(Math.PI / 2 - 0.42), C, { at: [189, 260, 0], uv: [190, 330] });
    s.tube(C, [[189, 270, 5], [189.5, 330, 5], [189.5, 396, 5]], { seg: 14, sub: 3 }); s.tube(C, [[189.5, 412, 5], [189.5, 432, 5]], { seg: 14, sub: 2 }); s.tube(C, [[188.5, 540, 4.6], [188.5, 558, 4.6]], { seg: 14, sub: 2 }); s.tube(C, [[188.5, 572, 4.6], [188, 620, 4.6], [187.5, 672, 4.6]], { seg: 14, sub: 3 });
    s.add(new THREE.SphereGeometry(19, 32, 20).scale(1, 0.58, 0.9), C, { at: [189.5, 403.5, 0], fit: 0.88 }); s.add(new THREE.SphereGeometry(17, 32, 20).scale(1, 0.56, 0.9), C, { at: [189, 564, 0], fit: 0.86 });
    s.add(new THREE.TorusGeometry(1, 0.075, 14, 72).scale(33, 66, 60), C, { at: [189, 485, -3], uv: [175, 547] });
    s.slab(C, [[103, 443], [113, 429], [126, 420], [139, 422], [150, 428], [165, 429], [177, 441], [184, 455], [187, 472], [185, 494], [178, 515], [165, 539], [150, 552], [130, 564], [106, 577], [86, 591], [73, 605], [61, 611], [51, 604], [50, 590], [53, 575], [57, 555], [56, 530], [58, 506], [64, 485], [74, 468], [87, 455]], 17, 7.5, { z0: 5 });
    s.slab(C, [[194, 480], [193, 461], [201, 446], [213, 437], [226, 428], [240, 418], [255, 415], [267, 421], [275, 433], [281, 448], [291, 460], [298, 480], [300.5, 510], [300, 540], [301, 565], [300, 594], [296, 604], [288, 602], [281, 596], [277, 584], [262, 571], [245, 561], [228, 549], [213, 536], [203, 519], [197, 500]], 17, 7.5, { z0: -1 });
    const T = [[8, 668], [14, 671], [17.5, 677], [18, 684], [16, 692], [15, 698], [20, 702], [27, 710], [30, 720], [30.3, 740], [30.3, 790], [30, 860], [29.6, 895], [28, 907], [23, 914], [12, 917.5], [0, 918]];
    s.grid(T.length - 1, 64, (j, i) => { const q = T[j], a = (i / 64) * TAU, sn = Math.sin(a), co = Math.cos(a), b = T[Math.max(0, j - 1)], n = T[Math.min(T.length - 1, j + 1)], dr = n[0] - b[0], dy = n[1] - b[1], m = Math.hypot(dr, dy), fl = j > 8 && j < 14 ? 1 + 0.022 * Math.cos(a * 26) : 1; s.v(188.5 + q[0] * fl * sn, q[1], q[0] * fl * co, (dy / m) * sn, dr / m, (dy / m) * co, X - bx + 188.5 + q[0] * sn * 0.93, Y - by + q[1], 1); }, true);
    chime.swing.add(mesh(s.done())); chime.swing.position.set((p[0] - chime.cx) * K, (chime.fl - p[1]) * K, 0); chime.g.add(chime.swing); }

  // ---------------------------------------------------------------- teapot and cup
  const tea = { g: new THREE.Group(), pot: new THREE.Group(), cup: new THREE.Group() };
  { const c = new Clay(303.5, 985), body = F.tea.prof, e = body[body.length - 1]; c.gl = 1;
    c.lathe(F.tea, 303.5, [[0, 981, 0, 0.1], [70, 981, 0, 0.15], [76, 985.5, 0.004, 0.5], ...body.map((q) => [q[0], q[1], q[2], 1]), [57, e[1] - 1.5, 1, 0.35], [56, e[1] + 6, 1, 0.12]], 128);
    // lid, a dark hair of a gap, and the lotus bud
    const lid = F.lid.prof; c.lathe(F.lid, 303.5, [[55, 545.5, 0, 0.25], [60, 545, 0.02, 0.6], ...lid.map((q) => [q[0], q[1], q[2], 1]), [0, 514.5, 1, 1]], 96);
    const spot = { at: F.tea.at, box: [0, 0] }, kp = [[9, 515], [12, 511], [17, 507.5], [19.6, 502], [19.4, 497], [16, 492], [10, 488.5], [4, 486], [0, 484.8]];
    const gx = F.tea.at[0] + 330, gy = F.tea.at[1] + 122; // the gold band
    c.grid(kp.length - 1, 48, (j, i) => { const q = kp[j], a = (i / 48) * TAU, s = Math.sin(a), co = Math.cos(a), p = kp[Math.max(0, j - 1)], n = kp[Math.min(kp.length - 1, j + 1)], dr = n[0] - p[0], dy = n[1] - p[1], m = Math.hypot(dr, dy), pet = 1 + 0.045 * Math.cos(a * 4 + 0.7) * (j > 0 && j < 7 ? 1 : 0); c.v(303.5 + q[0] * pet * s, q[1], q[0] * pet * co, (-dy / m) * s, -(dr / m), (-dy / m) * co, gx + ((i * 7) % 48), gy, 0.95 - 0.5 * Math.max(0, -Math.cos(a * 4 + 0.7)) ** 6 * (j < 6 ? 1 : 0)); });
    // spout and handle take plain ochre from the pot's side
    const side = [220, 250]; c.tube({ at: F.tea.at, box: [0, 0] }, [[196, 706, 36], [172, 686, 33], [150, 660, 28.5], [134, 630, 24], [122, 604, 19.5], [113, 580, 16.4, 1], [105.5, 562, 15, 3], [98, 549, 16, 7], [92, 541, 18.6, 12]], { uv: side, hollow: 26, seg: 40, sub: 7, capA: false });
    c.tube({ at: F.tea.at, box: [0, 0] }, [[394, 602, 11.5], [407, 587, 9.6], [420, 571, 8.6], [438, 558.5, 8.2], [460, 553.5, 8], [483, 558, 8], [502, 572, 8], [514, 594, 8], [518.5, 622, 8.2], [515, 652, 8.6], [506, 684, 9], [492, 716, 9.4], [474, 746, 10], [452, 770, 12]], { uv: side, seg: 26, sub: 7, flat: 1.35 });
    tea.pot.add(mesh(c.done())); tea.g.add(tea.pot);
    const d = new Clay(727, 988); d.gl = 1; d.lathe(F.cup, 727, vessel(F.cup.prof, { th: 9, depth: 250, vi: 0.3, dark: 0.55, lip: [1.25, 1.1, 0.95], inner: [1.05, 1.15, 0.9] }), 128); tea.cup.add(mesh(d.done())); tea.g.add(tea.cup);
    tea.pot.position.x = -0.036; tea.cup.position.set(0.094, 0, 0.03); }

  // ---------------------------------------------------------------- brushes in a bamboo pot
  const brush = { g: new THREE.Group(), rods: [] };
  { const c = new Clay(249, 739); c.lathe(F.pot, 249, vessel(F.pot.prof, { th: 17, depth: 262, vi: 0.42, dark: 0.42, lip: [1.12, 1.08, 1] }), 128); brush.g.add(mesh(c.done()));
    const R = F.rods, rod = (pts, o, z, lean) => { const b = pts[0], k = new Clay(b[0], b[1]); k.tube(R, pts, { seg: 28, sub: 3, fit: 0.86, vmax: 462, ...o }); const g = new THREE.Group(); g.add(mesh(k.done())); g.position.set((b[0] - 249) * K, (739 - b[1]) * K, z); g.userData = { x: g.position.x, y: g.position.y, z, lean }; brush.g.add(g); brush.rods.push(g); };
    // bottoms run on down to the floor of the pot; the paint of the lowest visible part is held
    const ext = (a) => { const [p, q] = a, L = (728 - p[1]) / (p[1] - q[1]); return [[p[0] + (p[0] - q[0]) * L * 0.55, 726, p[2]], ...a]; };
    rod(ext([[214, 470, 12.8], [215, 400, 13.2], [215.5, 392, 14], [216, 384, 13.2], [217, 300, 13.4], [217, 194, 13.8]]), { hollow: 40 }, -0.004, -0.02);
    rod(ext([[325, 480, 11], [337, 400, 11.6], [338.5, 392, 12.6], [340, 384, 11.6], [355, 300, 12], [371, 206, 12.6]]), { hollow: 36 }, 0.003, -0.03);
    rod(ext([[252.5, 470, 11], [252.5, 420, 11], [253, 338, 11], [253, 333, 11.4], [253, 330, 9.8], [253, 318, 9.2], [252.6, 304, 6], [252.2, 292, 2.4], [252, 286, 0.6]]), {}, 0.008, 0.02);
    rod(ext([[292, 480, 8.8], [297, 420, 8.8], [309, 301, 9], [309.6, 296, 8.6], [310.6, 284, 8], [312, 268, 4.6], [313, 256, 1.4], [313.4, 251, 0.4]]), {}, -0.008, 0.05);
    rod(ext([[194, 460, 9.6], [186, 392, 10], [181, 354, 10], [180, 349, 11], [179, 344, 10], [170, 262, 10.6], [157.5, 142, 11.2]]), { hollow: 34 }, 0.004, 0.03); }

  // ---------------------------------------------------------------- the vase, a branch of coral, seven feathers
  const VX = 680, VF = 988, pea = { g: new THREE.Group(), feathers: [], cx: VX, fl: VF };
  { const c = new Clay(VX, VF); c.lathe(F.vase, VX, vessel(F.vase.prof, { th: 10, depth: 150, vi: 0.93, dark: 0.35, lip: [1.5, 1.22, 0.92] }), 128);
    const R = F.coral; c.tube(R, [[690, 560, 14, -4], [690, 482, 13.6, 0], [688, 455, 13, 2], [682, 431, 13, 3], [672, 405, 13, 2], [655, 386, 12.6, 0], [632, 372, 12, -2], [611, 362, 11.6, -2], [588, 351, 9, 0], [570, 342, 7, 2], [559, 338, 5, 3]], { seg: 24, vmax: 474 });
    c.tube(R, [[616, 366, 10, -3], [611, 346, 9.6, 0], [607, 328, 9, 3], [606, 316, 6.6, 5]], { seg: 20 }); c.tube(R, [[609, 334, 7.6, 2], [617, 322, 6.6, 0], [625, 313, 5, -2]], { seg: 18 });
    c.tube(R, [[685, 440, 10.6, 2], [697, 422, 9.8, 4], [707, 406, 9, 4], [712, 392, 6.8, 3], [713, 384, 4.4, 3]], { seg: 20 }); c.tube(R, [[709, 405, 7.6, 3], [717, 394, 6.8, 1], [723, 385, 4.8, 0]], { seg: 18 });
    pea.g.add(mesh(c.done())); }
  const fm = featherMaterial(A, G);
  [-3, 3, -2, 2, -1, 1, 0].forEach((k, i) => { const f = new Feather(fm, k); f.mesh.renderOrder = 60 + i; pea.feathers.push(f); pea.g.add(f.mesh); });
  return { mat, fm, chime, tea, brush, pea };
}

function featherMaterial(A, G) {
  const u = { ...G, plume: { value: A.feather }, uBounce: { value: 0 } };
  return surface("plume", u, { params: { transparent: true, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false }, vPars: "varying vec2 vA;", vPos: "vec3 transformed = position; vA = uv;", fPars: "varying vec2 vA; uniform sampler2D plume; uniform float uBounce; uniform vec3 cWall;",
    fColor: "vec4 t = texture2D(plume, vA); if (t.a < .012) discard; diffuseColor = vec4(t.rgb * 1.2, clamp(t.a * 1.22, 0., 1.));", fOut: "outgoingLight += uBounce * diffuseColor.rgb * cWall * 1.6;" });
}
/** One feather: a ribbon bent along its quill. Shape is worked out on the processor, there are only seven. */
class Feather {
  constructor(mat, k) { const N = 44, M = 6; this.N = N; this.M = M; this.k = k; const g = new THREE.PlaneGeometry(1, 1, M, N); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.2, map: mat.userData.u.plume.value }); d.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\n if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > .42 * diffuseColor.a) discard;"); }; d.customProgramCacheKey = () => "screen-plume-shadow"; this.mesh.customDepthMaterial = d; }
  /** x0,y0: foot in the vase; a: angle from upright; len; droop: how much it bends outward; z: depth lean; tw: twist */
  shape(x0, y0, z0, a, len, droop, zl, tw) {
    const { N, M } = this, P = this.mesh.geometry.attributes.position, Q = this.mesh.geometry.attributes.normal, w = (len * 512) / 1408; let x = x0, y = y0, z = z0;
    for (let j = N; j >= 0; j--) { const t = 1 - j / N, th = a + droop * t * t, s = Math.sin(th), c = Math.cos(th), ct = Math.cos(tw * t), st = Math.sin(tw * t);
      for (let i = 0; i <= M; i++) { const e = i / M - 0.5, lx = e * w, cup = 0.16 * w * (1 - 4 * e * e) * t, n = j * (M + 1) + i; P.setXYZ(n, x + c * lx * ct, y - s * lx * ct, z + lx * st + cup); const nx = 0.9 * e * 1.3; Q.setXYZ(n, c * nx - st * c, -s * nx + st * s, 1); }
      x += (s * len) / N; y += (c * len) / N; z += (zl * len * (0.4 + t)) / N; }
    P.needsUpdate = Q.needsUpdate = true;
  }
}
