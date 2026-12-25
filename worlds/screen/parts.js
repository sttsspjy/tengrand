// Builds the folding screen, its niches and the four things on the blue ledge.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { surface, caster } from "./glsl.js";
import L from "./layers.json";

export const K = L.K, H = 1.95, T = 0.017, FOOT = 0.0126;
const PX = [322 * K, ...Array(9).fill(0.001)];                          // where the painting starts on each panel
export const W = L.NW.map((n, i) => PX[i] + n * K + (i === 9 ? 318 * K : 0.001));
export const PY0 = 1448 * K;                                            // foot of the painting above the foot of the panel

const url = {
  paintL: new URL("./tex/paintL.webp", import.meta.url).href, paintR: new URL("./tex/paintR.webp", import.meta.url).href,
  cutA: new URL("./tex/cutA.webp", import.meta.url).href, cutB: new URL("./tex/cutB.webp", import.meta.url).href,
  plates: new URL("./tex/plates.webp", import.meta.url).href, damask: new URL("./tex/damask.webp", import.meta.url).href,
  blue: new URL("./tex/blue.webp", import.meta.url).href, forms: new URL("./tex/forms.webp", import.meta.url).href, feather: new URL("./tex/feather.webp", import.meta.url).href, shelf: new URL("./tex/shelf.webp", import.meta.url).href, narc: new URL("./tex/narc.webp", import.meta.url).href, relief: new URL("./tex/relief.bin", import.meta.url).href,
};
export async function loadAssets(renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const one = async (k, srgb, wrap) => {
    const img = await new THREE.ImageLoader().loadAsync(url[k]); await img.decode?.().catch(() => {});
    const t = new THREE.Texture(img); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; renderer.initTexture(t); return t;
  };
  const [paintL, paintR, cutA, cutB, plates, damask, blue, forms, feather, shelf, narc, relief] = await Promise.all([one("paintL", 1), one("paintR", 1), one("cutA", 1), one("cutB", 1), one("plates", 1), one("damask", 0, 1), one("blue", 1, 1), one("forms", 1), one("feather", 1), one("shelf", 1, 1), one("narc", 1), fetch(url.relief).then((r) => r.arrayBuffer())]);
  return { paintL, paintR, cutA, cutB, plates, damask, blue, forms, feather, shelf, narc, relief: new Uint16Array(relief) };
}

export const PIGMENT = /* glsl */ `
uniform float uSat, uGain, uBlue;
vec3 pigment(vec3 c){ float l = dot(c, vec3(.2126,.7152,.0722)); float b = clamp((c.b - max(c.r, c.g)) / max(c.b, .004) * 2.4, 0., 1.); c = max(mix(vec3(l), c, uSat), 0.) * uGain; return c * mix(vec3(1.), vec3(1.05, 1.45, 2.1) * uBlue, b); }`;

export function buildScreen(A, G) {
  const root = new THREE.Group(), panels = [];
  for (let i = 0; i < 10; i++) {
    const w = W[i], half = i < 5 ? 0 : 1, first = half * 5;
    const sum = (n) => L.NW.slice(first, n).reduce((a, b) => a + b, 0), tot = sum(first + 5);
    const u = {
      paint: { value: half ? A.paintR : A.paintL }, damask: { value: A.damask },
      uUv: { value: new THREE.Vector4(sum(i) / tot, 0, L.NW[i] / tot, 1) }, uP: { value: new THREE.Vector4(PX[i], PY0, L.NW[i] * K, L.NH * K) },
      uW: { value: w }, uOuter: { value: new THREE.Vector2(i === 0 ? 1 : 0, i === 9 ? 1 : 0) },
      uHoleA: { value: new THREE.Vector4(9, 9, 9, 9) }, uHoleB: { value: new THREE.Vector4(9, 9, 9, 9) }, uFold: { value: new THREE.Vector2() }, ...G,
    };
    const vPars = "varying vec3 vL, vNl;", vNormal = "vec3 objectNormal = normal; vNl = normal;", vPos = "vec3 transformed = position; vL = position;";
    const holes = /* glsl */ `uniform vec4 uHoleA, uHoleB; varying vec3 vL, vNl;
      bool inHole(){ return (vL.x > uHoleA.x && vL.y > uHoleA.y && vL.x < uHoleA.z && vL.y < uHoleA.w) || (vL.x > uHoleB.x && vL.y > uHoleB.y && vL.x < uHoleB.z && vL.y < uHoleB.w); }`;
    const mat = surface("panel", u, {
      vPars, vNormal, vPos,
      fPars: holes + PIGMENT + /* glsl */ `
        uniform sampler2D paint, damask; uniform vec4 uUv, uP; uniform float uW, uGold, uDam; uniform vec2 uOuter, uFold; uniform vec3 cSilk, cPlum, cLine, cPipe, cEdge, cBack;
        uniform float uSheen, uCalm, uSlit; float aaw, silkK = 0., motifK = 0.; vec2 dTex; float band(float d, float lo, float hi){ return smoothstep(lo - aaw, lo + aaw, d) * (1. - smoothstep(hi - aaw, hi + aaw, d)); }`,
      fColor: /* glsl */ `
        if (inHole()) discard;
        vec2 p = vL.xy / ${K.toFixed(9)}; float front = step(.6, vNl.z), back = step(.6, -vNl.z), metalAdd = 0.; dTex = vec2(0.);
        aaw = max(length(vec2(dFdx(p.x), dFdy(p.y))) * .75, .4);
        if (front > .5) {
          vec2 q = (vL.xy - uP.xy) / uP.zw; vec2 px = q * uP.zw / ${K.toFixed(9)}, sz = uP.zw / ${K.toFixed(9)};
          vec4 e = vec4(px, sz - px);                                        // distance inside the painting, native px
          float inP = min(e.y, e.w); if (uOuter.x > .5) inP = min(inP, e.x); if (uOuter.y > .5) inP = min(inP, e.z);
          vec2 quv = clamp(q, vec2(.0015, .0005), vec2(.9985, .9995));
          vec3 paintC = pigment(texture2D(paint, uUv.xy + quv * uUv.zw).rgb);
          vec2 tp = p / vec2(214.4, 269.5); float quiet = 1. - uCalm * .62 * (1. - smoothstep(-.02, .02, vL.y - uP.y + .03)); float far = 1. - smoothstep(2.4, 6.5, aaw * 1.333); quiet *= mix(.25, 1., far); float dm = (texture2D(damask, tp).r - .5) * quiet;
          dTex = (vec2(texture2D(damask, tp + vec2(.006, 0.)).r, texture2D(damask, tp + vec2(0., .005)).r) - .5) * quiet - dm;
          float top = ${(H / K).toFixed(2)} - p.y, d = min(p.y, top); if (uOuter.x > .5) d = min(d, p.x); if (uOuter.y > .5) d = min(d, uW / ${K.toFixed(9)} - p.x);
          vec3 silk = cSilk * (1. + dm * 1.25 * uDam), plum = cPlum * (1. + dm * 1.3);
          float raw = texture2D(damask, tp).r - .5, wd = clamp(fwidth(raw) * .7, .035, .12), motif = mix(smoothstep(-.03, -.2, dm), (1. - smoothstep(wd * .5, wd * 1.5, abs(raw + .10))) * mix(.3, 1., quiet) * smoothstep(.34, .5, texture2D(damask, tp * .37 + .21).r), uGold); motif = mix(uGold > .5 ? .06 : .3, motif, far); silk = mix(silk, cLine * .10, uGold * motif);
          metalAdd = uGold * motif; roughAdd = -.22 - dm * .5;
          vec3 c = silk; float s = 0.;
          c = mix(c, cEdge * (1. + dm), 1. - smoothstep(17. - aaw, 17. + aaw, d));
          c = mix(c, cPipe, band(d, 17., 25.)); c = mix(c, plum, band(d, 25., 74.)); c = mix(c, cLine, band(d, 74., 80.));
          c = mix(c, cLine, 1. - smoothstep(10. - aaw, 10. + aaw, -inP));
          float inside = smoothstep(-aaw, aaw, inP), cord = clamp(1. - smoothstep(10. - aaw, 10. + aaw, -inP) + band(d, 17., 25.) + band(d, 74., 80.), 0., 1.); silkK = (1. - inside) * (1. - cord); dTex *= 1. - cord; motifK = motif * clamp(uDam, 0., 1.); c = mix(c, paintC, inside); dTex *= 1. - inside; roughAdd *= 1. - inside; metalAdd *= 1. - inside;
          float seam = min(uOuter.x > .5 ? 99. : p.x, uOuter.y > .5 ? 99. : uW / ${K.toFixed(9)} - p.x); c *= mix(.35, 1., smoothstep(0., 5. + aaw, seam));
          diffuseColor.rgb = c;
        } else if (back > .5) {
          vec2 w = vL.xy * 900.; float f = 1. - smoothstep(.25, .9, fwidth(w.x));
          float th = (sin(w.x * 6.2832) * .5 + sin(w.y * 6.2832) * .5) * .12 * f + (vn(vec2(vL.x * 700., vL.y * 40.)) + vn(vec2(vL.x * 40., vL.y * 700.)) - 1.) * .16 + (fbm(vL.xy * 7.) - .5) * .16 + ((vn(vec2(vL.x * 26., vL.y * 330.)) + vn(vec2(vL.x * 330., vL.y * 26.)) - 1.) * .34 + (vn(vec2(vL.x * 9., vL.y * 150.)) + vn(vec2(vL.x * 150., vL.y * 9.)) - 1.) * .2) * (1. - smoothstep(.002, .006, fwidth(vL.y)));
          float d = min(min(p.y, ${(H / K).toFixed(2)} - p.y), min(p.x, uW / ${K.toFixed(9)} - p.x));
          float worn = (1. - smoothstep(0., 90., d - 26.)) * smoothstep(.35, .75, fbm(vL.xy * 22.)); // the cloth has been handled along its edges
          diffuseColor.rgb = mix(cEdge, cBack * (1. + th) * (1. + .4 * worn), smoothstep(30. - aaw, 30. + aaw, d));
        } else { diffuseColor.rgb = uSlit * cEdge * (.85 + .3 * vn(vL.yy * vec2(90., 30.) + vL.xz * 400.)); }`,
      fNormal: /* glsl */ `if (vNl.z > .6) { normal = normalize(normal - (dTex.x * normalize(dFdx(vViewPosition) + 1e-9) * 0. ) ); vec3 tx = normalize(mat3(viewMatrix) * vTx), ty = normalize(mat3(viewMatrix) * vTy); normal = normalize(normal - (tx * dTex.x + ty * dTex.y) * .9); }`,
      fAo: /* glsl */ `if (vNl.z > .6) { ao *= 1. - uFold.x * .62 * exp(-vL.x / .06) - uFold.y * .62 * exp(-(uW - vL.x) / .06); } ao *= mix(.55, 1., smoothstep(-.012, .16, vL.y));`,
      fOut: /* glsl */ `if (vNl.z > .6 && silkK > .01) { vec3 V = normalize(vViewPosition), Lp = normalize(spotLights[0].position + vViewPosition), Hh = normalize(V + Lp), ty = normalize(mat3(viewMatrix) * vTy), tx = normalize(mat3(viewMatrix) * vTx);
          float nh = clamp(dot(normal, Hh), 0., 1.), a = dot(ty, Hh), b = dot(tx, Hh), sy = pow(sqrt(max(0., 1. - a * a)), 26.) * pow(nh, 5.), sx = pow(sqrt(max(0., 1. - b * b)), 60.) * pow(nh, 4.);
          vec3 irr = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.004)); float ir = dot(irr, vec3(.33)); outgoingLight += silkK * ir * uSheen * (diffuseColor.rgb * 1.1 + vec3(.0015, .004, .012)) * (sy * (1. - motifK * .7) + sx * motifK * mix(2.2, 5., uGold)) * 1.5; }`,
    });
    // silk: warp and weft shine in different directions, so ground and pattern take turns to catch the light as a panel turns
    // tangents for the damask relief
    const base = mat.onBeforeCompile;
    mat.onBeforeCompile = (s) => { base(s);
      s.vertexShader = s.vertexShader.replace("varying vec3 vL, vNl;", "varying vec3 vL, vNl, vTx, vTy;").replace("vL = position;", "vL = position; vTx = mat3(modelMatrix) * vec3(1.,0.,0.); vTy = mat3(modelMatrix) * vec3(0.,1.,0.);");
      s.fragmentShader = s.fragmentShader.replace("varying vec3 vL, vNl;", "varying vec3 vL, vNl, vTx, vTy;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalAdd;").replace("float roughAdd = 0.;", "float roughAdd = 0., metalAdd = 0.;").replace(", metalAdd = 0.; dTex", "; dTex");
    };
    const geo = new RoundedBoxGeometry(w, H, T, 3, 0.0035); geo.translate(w / 2, H / 2, -T / 2);
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = caster("panel", u, { vPars, vNormal: "vNl = normal;", vPos, fPars: holes, fCut: "if (inHole()) discard;" });
    const g = new THREE.Group(); g.add(mesh); root.add(g); panels.push({ g, mesh, u, w });
  }
  // brass corners and red lacquer feet
  // each corner is one solid cap folded round the whole thickness of the panel, with a soft rolled edge
  const s = 0.033, bev = 0.0016, sh = new THREE.Shape(); sh.moveTo(bev, bev); sh.lineTo(s, bev); sh.quadraticCurveTo(s * 0.98, s * 0.42, s * 0.62, s * 0.46); sh.quadraticCurveTo(s * 0.46, s * 0.5, s * 0.46, s * 0.62); sh.quadraticCurveTo(s * 0.42, s * 0.98, bev, s); sh.closePath();
  const cg = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 12 }); cg.translate(0, 0, -T);
  const brass = surface("brass", { ...G }, { params: { metalness: 1, roughness: 0.36, side: THREE.DoubleSide, color: 0xffffff }, vPars: "varying vec3 vB;", vPos: "vec3 transformed = position; vB = position;", fPars: "uniform vec3 cBrass; varying vec3 vB;",
    fColor: `diffuseColor.rgb = cBrass * (.88 + .2 * fbm(vB.xy * 90.)); roughAdd = (fbm(vB.xy * 140.) - .5) * .12;`,
    fNormal: "if (dot(normal, vViewPosition) < 0.) normal = -normal; // half of the caps are mirrored\n" });
  const corners = new THREE.InstancedMesh(cg, brass, 40); corners.frustumCulled = false; corners.receiveShadow = true;
  const fg = new RoundedBoxGeometry(0.03, FOOT, T * 0.9, 2, 0.0022); fg.translate(0, FOOT / 2, -T / 2);
  const lacq = surface("foot", { ...G }, { params: { roughness: 0.38 }, fPars: "uniform vec3 cFoot;", fColor: "diffuseColor.rgb = cFoot;" });
  const feet = new THREE.InstancedMesh(fg, lacq, 20); feet.frustumCulled = false; feet.castShadow = feet.receiveShadow = true;
  root.add(corners, feet);
  const m = new THREE.Matrix4(), n = new THREE.Matrix4();
  function hardware() {
    panels.forEach(({ g, w }, i) => { g.updateMatrix(); let c = 0;
      for (const x of [0, 1]) for (const y of [0, 1]) { n.makeScale(x ? -1 : 1, y ? -1 : 1, 1).setPosition(x ? w + 0.0009 : -0.0009, y ? H + 0.0009 : -0.0009, 0); corners.setMatrixAt(i * 4 + c++, m.multiplyMatrices(g.matrix, n)); }
      for (const x of [0, 1]) { n.makeTranslation(x ? w - 0.0165 : 0.0165, -FOOT, 0); feet.setMatrixAt(i * 2 + x, m.multiplyMatrices(g.matrix, n)); }
    });
    corners.instanceMatrix.needsUpdate = feet.instanceMatrix.needsUpdate = true;
  }
  /** angles in radians, all positive; alternate panels fold the other way. anchor: 0 centre .. 1 keeps the right-hand end still. */
  function fold(ang, anchor = 0) {
    let ax = 0, az = 0; const pts = [];
    for (let i = 0; i < 10; i++) {
      const th = (i % 2 ? -1 : 1) * ang[i], c = Math.cos(th), s = Math.sin(th), nx = s, nz = c, w = W[i];
      let fx = ax, fz = az; if (i && i % 2 === 0) { fx += T * nx; fz += T * nz; }               // hinge sits on the back edge
      panels[i].g.position.set(fx, FOOT, fz); panels[i].g.rotation.y = th; pts.push([fx, fz]);
      const rx = fx + c * w, rz = fz - s * w;
      if (i % 2 === 0) { ax = rx; az = rz; } else { ax = rx - T * nx; az = rz - T * nz; }
      if (i === 9) pts.push([rx, rz]);
      panels[i].u.uFold.value.set(i && i % 2 ? s * -1 : 0, i % 2 === 0 ? s : 0);
      if (i < 9 && i % 2 === 0) panels[i].u.uFold.value.y = Math.abs(Math.sin((ang[i] + ang[i + 1]) / 2)); if (i % 2) panels[i].u.uFold.value.x = Math.abs(Math.sin((ang[i] + ang[i - 1]) / 2));
    }
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = zs.reduce((a, b) => a + b, 0) / zs.length, ex = pts[10][0] - 1.746, ez = pts[10][1];
    const ox = cx + (ex - cx) * anchor, oz = cz + (ez - cz) * anchor;
    for (const p of panels) { p.g.position.x -= ox; p.g.position.z -= oz; }
    hardware();
  }
  return { root, panels, fold, corners, feet, paintUv: (i) => panels[i].u };
}

// ---------------------------------------------------------------- cut-out layers
const vLayer = /* glsl */ `
uniform vec3 uE, uOff; uniform float uOpen, uZb, uRel, uRot, uYaw, uLen; uniform vec2 uPivot, uBend; varying vec2 vA; varying float vH;
void place(inout vec3 P, inout vec3 N, vec2 A){
  vec3 q = position; float k = max(0., (q.y - uPivot.y) / uLen); k *= k; q.x += uBend.x * k * uLen;
  vec2 d = q.xy - uPivot; float c = cos(uRot), s = sin(uRot); d = vec2(d.x*c - d.y*s, d.x*s + d.y*c);
  float cy = cos(uYaw), sy = sin(uYaw), rz = q.z * uRel; float zr = -d.x*sy + rz*cy + uBend.y * k * uLen; d.x = d.x*cy + rz*sy;
  float z = uOpen * (uZb + zr); vec2 Q = uPivot + d;
  P = vec3(uE.xy + (Q - uE.xy) * (uE.z - z) / uE.z, z + .0016 * (1. - uOpen)) + uOff;
  vec3 n = normalize(vec3(normal.xy * uRel * uOpen, normal.z)); n.xy = vec2(n.x*c - n.y*s, n.x*s + n.y*c); N = normalize(vec3(n.x*cy + n.z*sy, n.y, -n.x*sy + n.z*cy));
  vA = A; vH = q.z;
}
attribute vec2 aUv;`;
const vN = "vec3 P_, objectNormal; place(P_, objectNormal, aUv);", vP = "vec3 transformed = P_;";
const fLayer = "varying vec2 vA; varying float vH; uniform sampler2D atlas; uniform float uSharp, uFade;";
export function makeLayer(A, G, niche, name, order) {
  const l = L[niche].layers.find((q) => q.n === name), [nx, ny] = l.grid, [x0, y0, x1, y1] = l.rect, S = L["atlas" + l.atlas];
  const N = (nx + 1) * (ny + 1), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = [];
  const h = (i, j) => (l.h == null ? 0 : (A.relief[l.h + Math.min(ny, Math.max(0, j)) * (nx + 1) + Math.min(nx, Math.max(0, i))] / 65535) * l.hmax);
  const dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, v = new THREE.Vector3();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i; pos.set([x0 + dx * i, y1 - dy * j, h(i, j)], k * 3);
    v.set(-(h(i + 1, j) - h(i - 1, j)) / (2 * dx), (h(i, j + 1) - h(i, j - 1)) / (2 * dy), 1); const m = Math.hypot(v.x, v.y); if (m > 2.2) v.set((v.x / m) * 2.2, (v.y / m) * 2.2, 1); nor.set([v.x, v.y, 1], k * 3);
    uv.set([(l.at[0] + (l.at[2] * i) / nx) / S[0], 1 - (l.at[1] + (l.at[3] * j) / ny) / S[1]], k * 2);
    if (i < nx && j < ny) idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("aUv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const u = { uE: { value: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 1e4) }, uOff: { value: new THREE.Vector3() }, uOpen: { value: 1 }, uZb: { value: 0 }, uRel: { value: 0.6 }, uRot: { value: 0 }, uYaw: { value: 0 }, uLen: { value: 1 }, uPivot: { value: new THREE.Vector2((x0 + x1) / 2, y0) }, uBend: { value: new THREE.Vector2() }, atlas: { value: A["cut" + l.atlas] }, uSharp: { value: 1 }, uFade: { value: 1 }, ...G };
  const mat = surface("layer", u, { params: { transparent: true, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -30 }, vPars: vLayer, vNormal: vN, vPos: vP, fPars: fLayer + PIGMENT,
    fColor: `vec4 t = texture2D(atlas, vA); float al = uSharp > .5 ? clamp((t.a - .5) / max(fwidth(t.a) * .9, .08) + .5, 0., 1.) : t.a; al *= uFade; if (al < .02) discard; diffuseColor = vec4(pigment(t.rgb), al);` });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = order; mat.shadowSide = THREE.DoubleSide;
  mesh.customDepthMaterial = caster("layer", u, { vPars: vLayer, vNormal: vN, vPos: vP, fPars: fLayer, fCut: "if (texture2D(atlas, vA).a * uFade < .5) discard;" });
  return { mesh, mat, u: { ...u, ...mat.userData.u }, rect: l.rect, name };
}

// ---------------------------------------------------------------- the box behind a painted niche; it can also widen into the blue room
export function makeBox(A, G, niche) {
  const n = L[niche], [bx0, by0, bx1, by1] = n.back, F = n.open, P = n.plate, S = L.plates;
  const pos = [], nor = [], face = [], idx = [], R = 10;
  const quad = (f, N, fn) => { const b = pos.length / 3; for (let j = 0; j <= R; j++) for (let i = 0; i <= R; i++) { pos.push(...fn(i / R, j / R)); nor.push(...N); face.push(f); if (i < R && j < R) { const k = b + j * (R + 1) + i; idx.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1); } } };
  quad(0, [0, 0, 1], (a, b) => [a, b, 1]); quad(1, [1, 0, 0], (a, b) => [0, b, a]); quad(2, [-1, 0, 0], (a, b) => [1, b, 1 - a]); quad(3, [0, 1, 0], (a, b) => [a, 0, b]); quad(4, [0, -1, 0], (a, b) => [a, 1, 1 - b]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("face", new THREE.Float32BufferAttribute(face, 1)); geo.setIndex(idx);
  const u = { uF: { value: new THREE.Vector4(...F) }, uB: { value: new THREE.Vector4(bx0, by0, bx1, by1) }, uE: { value: new THREE.Vector3(0, 0, 2) }, uD: { value: 0.16 }, uOpen: { value: 0 }, uGrow: { value: 0 },
    uS: { value: new THREE.Vector4(-3, 0, 8, 3) }, uSz: { value: new THREE.Vector2(0, -2) }, uO: { value: new THREE.Vector3() }, uFeet: { value: Array.from({ length: 8 }, () => new THREE.Vector4(99, 99, 1, 0)) }, shelf: { value: A.shelf }, plates: { value: A.plates }, blue: { value: A.blue }, uPl: { value: new THREE.Vector4(P[0] / S[0], 1 - (P[1] + P[3]) / S[1], P[2] / S[0], P[3] / S[1]) },
    uReal: { value: new THREE.Vector4(n.side === "L" ? 1 : 0, n.side === "R" ? 1 : 0, n.floor, n.ceil) }, ...G };
  const vPars = /* glsl */ `attribute float face; varying float vF; varying vec3 vP, vC; uniform vec4 uF, uB, uS; uniform vec3 uE; uniform vec2 uSz; uniform float uD, uOpen, uGrow;`;
  const mat = surface("box", u, { params: { roughness: 0.92 }, vPars,
    vNormal: "vec3 objectNormal = normalize(mix(vec3(0.,0.,1.), normal, smoothstep(0., .6, uOpen)));",
    vPos: /* glsl */ `vec3 c = position; float D = uD * uOpen; vec2 fp = mix(uF.xy, uF.zw, c.xy), qb = mix(uB.xy, uB.zw, c.xy), bp = uE.xy + (qb - uE.xy) * (uE.z + D) / uE.z;
      vec3 Pn = vec3(mix(fp, bp, c.z), -D * c.z), Ps = vec3(mix(uS.xy, uS.zw, c.xy), mix(uSz.x, uSz.y, c.z));
      vec3 transformed = mix(Pn, Ps, uGrow); vP = transformed; vC = c; vF = face;`,
    fPars: PIGMENT + /* glsl */ `varying float vF; varying vec3 vP, vC; uniform sampler2D plates, blue, shelf; uniform vec4 uFeet[8]; uniform vec2 uSz; uniform vec4 uF, uB, uPl, uReal; uniform vec3 uE, uO, cWall, cLedge; uniform float uGrow, uOpen, uD; float foot, joinN;
      vec3 plateAt(vec2 Q){ vec2 q = clamp((Q - uF.xy) / (uF.zw - uF.xy), .006, .994); return texture2D(plates, uPl.xy + q * uPl.zw).rgb; }`,
    fColor: /* glsl */ `
      foot = 1.; joinN = 0.; vec2 Q = uE.xy + (vP.xy - uE.xy) * uE.z / (uE.z - vP.z); float t = vC.z, dim = 1.; int f = int(vF + .5);
      if (f == 0) Q = mix(uB.xy, uB.zw, vC.xy);
      if (f == 1 && uReal.x < .5) { Q = vec2(mix(uF.z, uB.z, t), Q.y); }
      if (f == 2 && uReal.y < .5) { Q = vec2(mix(uF.x, uB.x, t), Q.y); }
      if (f == 3 && uReal.z < .5) { Q = vec2(Q.x, mix(uF.w, uB.w, t)); }
      if (f == 4 && uReal.w < .5) { Q = vec2(Q.x, mix(uF.y, uB.y, t)); dim = .6; }
      vec3 c = pigment(plateAt(Q)) * dim; if (f == 1 || f == 2) c = mix(c, max(c, pigment(vec3(.062, .025, .018)) * (.8 + .4 * fbm(vP.yz * 30.))), uOpen);
      vec3 o = vP - uO; vec2 w = f == 3 ? o.xz : (f == 1 || f == 2) ? o.zy : o.xy;
        vec3 b = texture2D(blue, w * 1.15 + .13).rgb, b2 = texture2D(blue, w * .37 + .41).rgb; float l = min(dot(mix(b, b2, .45), vec3(.33)) / .034, 1.5); b = min(b, vec3(.05, .055, .085));
        vec3 wall = mix(vec3(1.), (b / .036), .35) * l * cWall * (.86 + .28 * fbm(w * vec2(1.7, 1.1)));
      // one blue for the small shelf and the long one: the painted back wall takes the wall colour as the shelf opens
      { vec2 qr = clamp((Q - uF.xy) / (uF.zw - uF.xy), .02, .98); vec3 raw = textureLod(plates, uPl.xy + qr * uPl.zw, 3.5).rgb; if (f == 0) c = mix(c, wall, max(smoothstep(-.02, .2, (raw.b - max(raw.r, raw.g)) / max(raw.b, .004)), smoothstep(0., .05, uGrow)) * smoothstep(.1, 1., uOpen) * .9); }
      if (uGrow > .001) {
        vec2 lw = o.xz * vec2(2.2, 4.4); vec3 sh = texture2D(shelf, lw + .31).rgb, s2 = texture2D(shelf, lw * .31 + vec2(.17, .6)).rgb; float wear = dot(sh * .65 + s2 * .35, vec3(.33)) / .062;
        float fine = vn(o.xz * vec2(150., 520.)) * .6 + vn(o.xz * vec2(420., 1500.)) * .4, ff = 1. - smoothstep(.0012, .004, fwidth(o.x)); vec3 led = (1. + .34 * (fine - .5) * ff) * cLedge * mix(vec3(1.), sh / max(dot(sh, vec3(.33)), .01), .8) * mix(1., wear, .85) * (.84 + .32 * fbm(w * vec2(2.3, 7.)));
        // the join is a small cove: both sides turn towards each other
        float zw = mix(-uD * uOpen, uSz.y, uGrow), dj = f == 3 ? vP.z - zw : vP.y - mix(uF.y, uO.y, 1.); joinN = f == 3 || f == 0 ? uGrow * (1. - smoothstep(0., .035, dj)) : 0.;
        vec3 mid = (led + wall) * .5; float jm = .5 * (1. - smoothstep(0., .011, dj)); if (f == 3) led = mix(led, mid, jm); else if (f == 0) wall = mix(wall, mid, jm);
        c = mix(c, f == 3 ? led : wall, smoothstep(.02, .5, uGrow));
        if (f == 3) { for (int i = 0; i < 8; i++) { vec2 q = (vP.xz - uFeet[i].xy) / uFeet[i].z; float r = length(q); foot *= 1. - uFeet[i].w * uGrow * .9 * exp(-pow(max(r - .72, 0.) * 2.4, .8)); } foot *= 1. - .5 * uGrow * exp(-dj / .07); }
        else if (f == 0) foot *= 1. - .5 * uGrow * exp(-max(dj, 0.) / .055);
      }
      diffuseColor.rgb = c;`,
    fNormal: "if (joinN > 0.) { vec3 mn = normalize(mat3(viewMatrix) * vec3(0., .72, .69)); normal = normalize(mix(normal, mn, joinN * joinN)); }",
    fAo: /* glsl */ `ao *= foot; if (uGrow < .5) { float D = max(uD * uOpen, .001); vec2 e = min(vC.xy, 1. - vC.xy); if (int(vF + .5) == 0) ao *= 1. - uOpen * .38 * (exp(-e.x * 9.) + exp(-e.y * 9.)); else ao *= 1. - uOpen * .3 * smoothstep(.3, 1., vC.z); }`,
    // light that has bounced round the box: keeps the shaded side wall red-brown, never black
    fOut: "{ int f = int(vF + .5); if (f == 1 || f == 2) outgoingLight = max(outgoingLight, vec3(.030, .0115, .0085) * uOpen * (1. - uGrow) * (1. - .45 * vC.z)); }" });
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;
  return { mesh, mat, u: mat.userData.u, open: F, back: n.back };
}

/** One niche with depth: box + layers. Depth of each thing comes from where it stands on the painted floor. */
export function makeNiche(A, G, key, only) {
  const n = L[key], g = new THREE.Group(), box = makeBox(A, G, key), layers = {}; g.add(box.mesh);
  n.layers.forEach((l, i) => { if (only && !only.includes(l.n)) return; const y = makeLayer(A, G, key, l.n, 10 + i); layers[l.n] = y; g.add(y.mesh); });
  const rim = makeRim(G, n.open); g.add(rim); g.visible = false; g.position.x = PX[n.panel];
  const all = Object.values(layers), order = (b) => [...all.filter((l) => typeof b[l.name] !== "string"), ...all.filter((l) => typeof b[l.name] === "string")];
  return { key, panel: n.panel, g, box, layers, rim: rim.material.userData.u, rect: [n.open[0] + PX[n.panel], n.open[1], n.open[2] + PX[n.panel], n.open[3]], ox: PX[n.panel], base: {},
    /** depth (0 front, 1 back) at which something with its foot at height b stands on the painted floor */
    floorT(E, D, b) { const F = n.open, fy = E.y + (n.back[1] - E.y) * (E.z + D) / E.z; let lo = 0, hi = 1; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, y = F[1] + (fy - F[1]) * m, z = -D * m, q = E.y + ((y - E.y) * E.z) / (E.z - z); q < b ? (lo = m) : (hi = m); } return lo; },
    set(E, D, open) {
      rim.position.z = -0.0052 + 0.0052 * Math.min(1, open * 6); box.u.uE.value.copy(E); box.u.uD.value = D; box.u.uOpen.value = open;
      const F = n.open, by = n.back[1], floorY = E.y + (by - E.y) * (E.z + D) / E.z;
      for (const l of order(this.base)) { l.u.uE.value.copy(E); l.u.uOpen.value = open;
        let t = this.base[l.name]; if (typeof t === "string") { const [o, d] = t.split(" "); t = layers[o].t + (+d || 0); }
        if (t == null) { // where does the painted floor meet the foot of this thing?
          const b = l.rect[1] + 0.0016; let lo = 0, hi = 1; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, y = F[1] + (floorY - F[1]) * m, z = -D * m, q = E.y + ((y - E.y) * E.z) / (E.z - z); q < b ? (lo = m) : (hi = m); } t = lo; }
        l.t = t; l.u.uZb.value = -D * t - 0.004; }
    } };
}
/** A thin gilt moulding that sits just inside the painted gold line and gives the opening a straight, solid edge. */
function makeRim(G, [x0, y0, x1, y1]) {
  const t = 0.0027, d = 0.005, bars = [[x0 - t * 0.7, y0 - t * 0.7, x1 + t * 0.7, y0 + t * 0.3], [x0 - t * 0.7, y1 - t * 0.3, x1 + t * 0.7, y1 + t * 0.7], [x0 - t * 0.7, y0, x0 + t * 0.3, y1], [x1 - t * 0.3, y0, x1 + t * 0.7, y1]], pos = [], nor = [], idx = [];
  for (const [a, b, c, e] of bars) { const q = new RoundedBoxGeometry(c - a, e - b, d, 2, 0.0008), k = pos.length / 3; q.translate((a + c) / 2, (b + e) / 2, -d / 2 + 0.0012); const m = q.index ? q : q; pos.push(...m.attributes.position.array); nor.push(...m.attributes.normal.array); if (m.index) for (const i of m.index.array) idx.push(k + i); else for (let i = 0; i < m.attributes.position.count; i++) idx.push(k + i); q.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const mat = surface("rim", { ...G }, { params: { roughness: 0.55, metalness: 0.25 }, vPars: "varying vec3 vL;", vPos: "vec3 transformed = position; vL = position;", fPars: "varying vec3 vL;", fColor: "float wr = vn(vL.xy * 90.) * .65 + vn(vL.xy * 420.) * .35; diffuseColor.rgb = mix(vec3(.40, .22, .055), vec3(.23, .12, .045), smoothstep(.35, .85, wr)); roughAdd = wr * .2;" });
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}
export const DATA = L;

/** The niche of six book cases. Opened, it is a real recess with six cloth cases in it, each a folded cover round six thin books that never lie quite flush. */
export function makeDrawers(A, G, paintU) {
  const n = L.grid, [x0, y0, x1, y1] = n.open, g = new THREE.Group(), items = [], w = x1 - x0, h = y1 - y0, D = 0.142, X = (px) => x0 + (px / 1424) * w, Y = (py) => y1 - (py / 1236) * h;
  // read off the scan, two texels a unit: outside of each case and the books inside it
  const OUT = [[0, 712, 845, 1236], [712, 1424, 845, 1236], [0, 712, 424, 845], [712, 1424, 424, 845], [0, 712, 0, 424], [712, 1424, 0, 424]], INN = [[30, 700, 870, 1230], [742, 1400, 880, 1232], [30, 702, 462, 822], [744, 1402, 464, 828], [34, 706, 55, 402], [750, 1404, 62, 408]];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const u = { paint: paintU.paint, uUv: paintU.uUv, uP: paintU.uP, ...G };
  const mat = surface("books", u, { params: { roughness: 0.86 }, vPars: "attribute vec2 aK; varying vec3 vL, vNl; varying vec2 vK;", vNormal: "vec3 objectNormal = normal; vNl = normal;", vPos: "vec3 transformed = position; vL = position; vK = aK;",
    fPars: PIGMENT + "varying vec3 vL, vNl; varying vec2 vK; uniform sampler2D paint; uniform vec4 uUv, uP; vec3 pic(vec2 p){ return pigment(texture2D(paint, uUv.xy + (p - uP.xy) / uP.zw * uUv.zw).rgb); }",
    fColor: /* glsl */ `if (vK.x > .5) { diffuseColor.rgb = pic(vec2(vL.x, vNl.z > .5 ? vL.y : vK.y)) * (vNl.z > .5 ? 1. : .8); if (abs(vNl.x) > .6) diffuseColor.rgb *= .8 + .3 * vn(vec2(vL.y * 5200., vL.z * 30.)); }
      else if (vNl.z > .75) diffuseColor.rgb = pic(vL.xy);
      else { float s = abs(vNl.x) > .5 ? vL.y : vL.x; vec2 t = vec2(vL.z, s) * 900.; float f = 1. - smoothstep(.3, 1., fwidth(t.x)); diffuseColor.rgb = pigment(vec3(.052, .058, .078)) * (.8 + .25 * vn(t) * f + .3 * fbm(vec2(vL.z, s) * 40.)); }` });
  for (let k = 0; k < 6; k++) {
    const [ox0, ox1, oy0, oy1] = OUT[k], [ix0, ix1, iy0, iy1] = INN[k], pos = [], nor = [], kk = [], idx = [], a = X(ox0) + 0.0005, b = X(ox1) - 0.0005, lo = Y(oy1) + 0.0004, hi = Y(oy0) - 0.0004, l = X(ix0), r = X(ix1), bo = Y(iy1), to = Y(iy0);
    const box = (xa, xb, ya, yb, z, d, rad, kind, turn = 0) => { const q = new RoundedBoxGeometry(xb - xa, yb - ya, d, 3, rad); if (turn) q.rotateY(turn); q.translate((xa + xb) / 2, (ya + yb) / 2, z - d / 2); const o = pos.length / 3, c = q.attributes.position.count; pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); for (let i = 0; i < c; i++) { kk.push(kind, (ya + yb) / 2); idx.push(q.index ? 0 : o + i); } if (q.index) { idx.length -= c; for (const i of q.index.array) idx.push(o + i); } q.dispose(); };
    // the cover: one board folded round the books, open at the front
    box(a, b, to - 0.0006, hi, 0, D, 0.0016, 0); box(a, b, lo, bo + 0.0006, 0, D, 0.0016, 0); box(a, l + 0.0004, lo, hi, -0.0003, D - 0.001, 0.0016, 0); box(r - 0.0004, b, lo, hi, -0.0003, D - 0.001, 0.0016, 0);
    for (let i = 0; i < 6; i++) { const e = (to - bo) / 6, out = k === 3 && i === 3 ? 0.022 : 0; box(l + rnd() * 0.0010, r - rnd() * 0.0010, bo + e * i + 0.0001, bo + e * (i + 1) - 0.0001, -0.0012 - rnd() * 0.0034 + out, D - 0.012, 0.0021, 1, out ? 0 : (rnd() - 0.5) * 0.012); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("aK", new THREE.Float32BufferAttribute(kk, 2)); geo.setIndex(idx);
    const cx = (a + b) / 2; geo.translate(0, 0, 0); const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; const piv = new THREE.Group(); m.position.set(-cx, -lo, 0); piv.add(m); g.add(piv); items.push({ mesh: piv, u: mat.userData.u, cx, lo });
  }
  // the recess: blue back, red-brown sides, grey shelf
  const bg = new THREE.BoxGeometry(w, h, 0.19); bg.translate((x0 + x1) / 2, (y0 + y1) / 2, -0.0952);
  const bm = surface("recess", { blue: { value: A.blue }, shelf: { value: A.shelf }, uB: { value: new THREE.Vector4(x0, y0, x1, y1) }, ...G }, { params: { roughness: 0.92, side: THREE.BackSide }, vPars: "varying vec3 vL, vNl;", vNormal: "vec3 objectNormal = normal; vNl = normal;", vPos: "vec3 transformed = position; vL = position;",
    fPars: PIGMENT + "varying vec3 vL, vNl; uniform sampler2D blue, shelf; uniform vec4 uB; uniform vec3 cWall;",
    fColor: /* glsl */ `vec3 b = texture2D(blue, vL.xy * 1.3 + vec2(.0, .31)).rgb; if (abs(vNl.z) > .5) diffuseColor.rgb = b * 60. * cWall; else if (abs(vNl.x) > .5) diffuseColor.rgb = pigment(vec3(.062, .025, .018)) * (.8 + .4 * fbm(vL.yz * 30.)); else diffuseColor.rgb = pigment(texture2D(shelf, vL.xz * vec2(2.2, 4.4)).rgb);`,
    fAo: "vec2 e = min(vL.xy - uB.xy, uB.zw - vL.xy); ao *= .35 + .65 * smoothstep(.19, .02, -vL.z) ; ao *= .6 + .4 * smoothstep(0., .03, min(e.x + (abs(vNl.x) > .5 ? 1. : 0.), e.y + (abs(vNl.y) > .5 ? 1. : 0.)));" });
  const box = new THREE.Mesh(bg, bm); box.receiveShadow = true; g.add(box); const rim = makeRim(G, n.open); g.add(rim);
  g.visible = false;
  const Z = [-0.020, -0.012, -0.010, -0.026, -0.030, -0.006], TURN = [0.035, -0.03, -0.045, 0.03, 0.06, -0.05], DX = [0.004, -0.003, 0.0, -0.005, 0.007, 0.001];
  return { key: "grid", panel: n.panel, g, items, rect: n.open, lampU: [bm.userData.u, rim.material.userData.u],
    /** a closed niche is the painting; an open one lets each case settle on the one below, a little back and a little askew */
    set(open, slide) { rim.position.z = -0.0052 + 0.0052 * Math.min(1, open * 6); const sx = 1 - 0.075 * open, sy = 1 - 0.13 * open; for (const [i, q] of items.entries()) { q.mesh.scale.set(sx, sy, 1); q.mesh.position.set(q.cx + DX[i] * open, y0 + 0.0004 + (q.lo - y0) * sy, 0.0004 * (1 - open) + Z[i] * slide - 0.0006); q.mesh.rotation.y = TURN[i] * slide; } } };
}

/** Front edge of the shelf in the blue room: the painted timber and gold line under a niche, repeated along the board. */
export function makeBoard(G, paintU, niche) {
  const o = L[niche].open, u = { paint: paintU.paint, uUv: paintU.uUv, uP: paintU.uP, uX: { value: new THREE.Vector4(o[0] + 0.012, o[2] - 0.012, o[1], 0) }, uWide: { value: 0 }, ...G };
  const mat = surface("board", u, { params: { roughness: 0.8 }, vPars: "varying vec3 vL;", vPos: "vec3 transformed = position; vL = position;", fPars: PIGMENT + "varying vec3 vL; uniform sampler2D paint; uniform vec4 uUv, uP, uX; uniform float uWide;",
    fColor: /* glsl */ `float w = uX.y - uX.x, s = (vL.x - uX.x) / w, m = abs(mod(s, 2.) - 1.); m = 1. - m; float dn = -vL.y; vec2 q = (vec2(mix(uX.x, uX.y, m), uX.z - min(dn, .034)) - uP.xy) / uP.zw;
      vec3 c = pigment(texture2D(paint, uUv.xy + q * uUv.zw).rgb); vec3 wood = pigment(vec3(.060, .034, .026)) * (.8 + .4 * fbm(vL.xy * vec2(9., 60.))); c = mix(c, wood, smoothstep(.024, .034, dn)); diffuseColor.rgb = c * mix(1., .10, smoothstep(.02, .16, dn));` });
  const g = new THREE.PlaneGeometry(1, 0.6, 1, 1); g.translate(0, -0.3, 0); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false;
  return { mesh, u: mat.userData.u, set(x0, x1, y, z, k) { const p = g.attributes.position; p.setX(0, x0 - k); p.setX(1, x1 - k); p.setX(2, x0 - k); p.setX(3, x1 - k); p.needsUpdate = true; mesh.position.set(k, y, z); } };
}
