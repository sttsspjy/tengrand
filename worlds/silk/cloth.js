// Baked cloth played on the GPU: keyframes -> blended control grid -> smooth surface with live displacement -> normals.
import * as THREE from "three";

// Reads one file written by bake/pack.mjs.
export async function loadClip(url) {
  const res = await fetch(url); if (!res.ok) throw new Error(`cloth file ${res.status}`);
  let buf = await res.arrayBuffer(); const m = new Uint8Array(buf, 0, 2);
  if (m[0] === 31 && m[1] === 139) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const dv = new DataView(buf), nx = dv.getUint32(0, true), ny = dv.getUint32(4, true), nf = dv.getUint32(8, true), step = dv.getFloat32(12, true), div = dv.getUint32(16, true) || 1;
  const uv = [0, 1, 2, 3].map((i) => dv.getFloat32(20 + i * 4, true)), N = nx * ny, sx = Math.floor((nx - 1) / div) + 1, sy = Math.floor((ny - 1) / div) + 1, M = sx * sy, u8 = new Uint8Array(buf), head = 36, lo = head + 6 * nf, ls = lo + 3 * nf * N, hi = ls + 3 * nf * M;
  const pos = new Float32Array(N * nf * 4), shade = new Uint8Array(M * nf * 4);
  for (let c = 0; c < 6; c++) { const P = c < 3, w = P ? nx : sx, h = P ? ny : sy, n = w * h; let d = new Int32Array(n), a = new Int32Array(n), a2 = new Int32Array(n), v = new Int32Array(n);
    for (let k = 0; k < nf; k++) { const pl = c * nf + k, mode = u8[head + pl], T = mode % 3, S = (mode / 3) | 0; let l = P ? lo + pl * N : ls + (pl - 3 * nf) * M, g = P ? hi + pl * N : -1;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const L = x ? d[i - 1] : 0, U = y ? d[i - w] : 0, D = x && y ? d[i - w - 1] : 0;
        const p = !x ? U : !y ? L : S === 0 ? L + U - D : S === 1 ? (L + U) >> 1 : x > 1 && y > 1 ? L + U - D + ((L - d[i - 2] - (d[i - w - 1] - d[i - w - 2])) >> 1) : L + U - D;
        const z = u8[l++] | (g >= 0 ? u8[g++] << 8 : 0); d[i] = p + ((z >>> 1) ^ -(z & 1));
        v[i] = T === 0 ? d[i] : T === 1 ? d[i] + a[i] : d[i] + 2 * a[i] - a2[i];
        const o = (k * n + i) * 4 + (c % 3); if (P) pos[o] = v[i] * step; else shade[o] = Math.min(255, Math.max(0, v[i] * 4.25)); }
      const t = a2; a2 = a; a = v; v = t; } }
  return { nx, ny, nf, sx, sy, uv, pos, shade };
}
export function clipTextures(c) {
  const p = new THREE.DataArrayTexture(c.pos, c.nx, c.ny, c.nf); p.type = THREE.FloatType; p.format = THREE.RGBAFormat; p.needsUpdate = true;
  const s = new THREE.DataArrayTexture(c.shade, c.sx, c.sy, c.nf); s.minFilter = s.magFilter = THREE.LinearFilter; s.needsUpdate = true;
  return { p, s, nx: c.nx, ny: c.ny, nf: c.nf, uv: c.uv, dispose() { p.dispose(); s.dispose(); } };
}

const VS = `out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const CLOTH_NOISE = /* glsl */`
float ch(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float cn(vec2 x){ vec2 i = floor(x), f = fract(x), u = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(ch(i),ch(i+vec2(1,0)),u.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),u.x),u.y)*2.-1.; }`;
const splineFor = (name) => /* glsl */`
vec3 ${name}_a(sampler2D s, ivec2 c, ivec2 m){ ivec2 k = clamp(c, ivec2(0), m); vec3 a = texelFetch(s, k, 0).xyz; if (k == c) return a; k = clamp(2*k-c, ivec2(0), m); return 2.*a - texelFetch(s, k, 0).xyz; }
vec3 ${name}(sampler2D s, vec2 st, vec2 n){ vec2 x = st*(n-1.), i = min(floor(x), n-2.), f = x-i; ivec2 b = ivec2(i), m = ivec2(n)-1; vec4 wx = bw(f.x), wy = bw(f.y); vec3 P = vec3(0.);
  for (int r = 0; r < 4; r++) { vec3 R = vec3(0.); for (int c = 0; c < 4; c++) R += wx[c]*${name}_a(s, b+ivec2(c-1, r-1), m); P += wy[r]*R; } return P; }`;
const SPLINE = `vec2 shadeUv(sampler2DArray s, vec2 uv){ vec2 n = vec2(textureSize(s, 0).xy); return (uv*(n-1.)+.5)/n; }
vec4 bw(float f){ float g = 1.-f; return vec4(g*g*g, 3.*f*f*f-6.*f*f+4., 3.*g*g*g-6.*g*g+4., f*f*f)/6.; }` + splineFor("spl2");

const quadGeo = () => new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const mk = (fragmentShader, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, uniforms: u, depthTest: false, depthWrite: false });
const quad = { mesh: null, cam: new THREE.Camera() };
function pass(r, mat, rt) { quad.mesh ??= Object.assign(new THREE.Mesh(quadGeo()), { frustumCulled: false }); quad.mesh.material = mat; r.setRenderTarget(rt); r.render(quad.mesh, quad.cam); }
const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, type: THREE.FloatType, format: THREE.RGBAFormat };

// Blends the keyframes of a clip into one control grid.
export class Blend {
  constructor(renderer, clip) { this.r = renderer; this.clip = clip; this.rt = new THREE.WebGLRenderTarget(clip.nx, clip.ny, NEAR); this.t = -1;
    this.u = { uClip: { value: clip.p }, uK: { value: new THREE.Vector4() }, uW: { value: new THREE.Vector4() } };
    this.mat = mk(`precision highp float; precision highp sampler2DArray; uniform sampler2DArray uClip; uniform vec4 uK, uW; out vec4 o;
      void main(){ ivec2 c = ivec2(gl_FragCoord.xy); o = uW.x*texelFetch(uClip, ivec3(c, int(uK.x)), 0) + uW.y*texelFetch(uClip, ivec3(c, int(uK.y)), 0) + uW.z*texelFetch(uClip, ivec3(c, int(uK.z)), 0) + uW.w*texelFetch(uClip, ivec3(c, int(uK.w)), 0); }`, this.u); }
  // t in keyframes; Catmull-Rom between them
  seek(t) { const n = this.clip.nf - 1; t = Math.min(n, Math.max(0, t)); if (Math.abs(t - this.t) < 1e-5) return; this.t = t; const i = Math.min(Math.floor(t), Math.max(0, n - 1)), f = t - i, f2 = f * f, f3 = f2 * f, c = (k) => Math.min(n, Math.max(0, k));
    this.u.uK.value.set(c(i - 1), i, c(i + 1), c(i + 2)); this.u.uW.value.set((-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2); pass(this.r, this.mat, this.rt); }
  dispose() { this.rt.dispose(); this.mat.dispose(); }
}

// One simulated sheet. `move` is GLSL: void move(vec2 uv, inout vec3 P, inout vec3 S) adding live displacement; S = (front occlusion, back occlusion, light through).
export class Sheet {
  constructor(renderer, clip, { rw = 512, rh = 512, seg = 2, uniforms = {}, move = "" }) {
    this.r = renderer; this.clip = clip; this.blend = new Blend(renderer, clip);
    this.pos = new THREE.WebGLRenderTarget(rw, rh, { ...NEAR, count: 2 }); this.pos.textures[1].type = THREE.UnsignedByteType; this.pos.textures[1].minFilter = this.pos.textures[1].magFilter = THREE.LinearFilter;
    this.nrm = new THREE.WebGLRenderTarget(rw, rh, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RGBAFormat, count: 2 });
    this.u = { uShade: { value: clip.s }, uK: this.blend.u.uK, uW: this.blend.u.uW, uCtl: { value: this.blend.rt.texture }, uN: { value: new THREE.Vector2(clip.nx, clip.ny) }, uRes: { value: new THREE.Vector2(rw, rh) }, uTime: { value: 0 }, ...uniforms };
    this.mPos = mk(`precision highp float; precision highp sampler2DArray; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 o; layout(location=1) out vec4 oS;
      uniform sampler2D uCtl; uniform sampler2DArray uShade; uniform vec4 uK, uW; uniform vec2 uN, uRes; uniform float uTime;
      ${CLOTH_NOISE}${SPLINE}
      vec3 shadeAt(vec2 uv){ vec2 s = shadeUv(uShade, uv); float f = clamp(uW.z + uW.w, 0., 1.); return mix(texture(uShade, vec3(s, uK.y)).rgb, texture(uShade, vec3(s, uK.z)).rgb, f); }
      ${move || "void move(vec2 uv, inout vec3 P, inout vec3 S){}"}
      void main(){ vec2 uv = (gl_FragCoord.xy-.5)/(uRes-1.); vec3 P = spl2(uCtl, uv, uN), S = shadeAt(uv); move(uv, P, S); o = vec4(P, 1.); oS = vec4(S, 1.); }`, this.u);
    this.mNrm = mk(`precision highp float; precision highp sampler2D; uniform sampler2D uPos; uniform vec2 uRes; layout(location=0) out vec4 o; layout(location=1) out vec4 oT;
      vec3 g(ivec2 c){ return texelFetch(uPos, clamp(c, ivec2(0), ivec2(uRes)-1), 0).xyz; }
      void main(){ ivec2 c = ivec2(gl_FragCoord.xy); vec3 U = g(c+ivec2(1,0))-g(c-ivec2(1,0)), V = g(c+ivec2(0,1))-g(c-ivec2(0,1)); vec3 n = cross(V, U); o = vec4(n/max(length(n), 1e-9), 1.); oT = vec4(V/max(length(V), 1e-9), 1.); }`, { uPos: { value: this.pos.texture }, uRes: this.u.uRes });
    // vertices sit on texels
    const sx = Math.floor((rw - 1) / seg), sy = Math.floor((rh - 1) / seg), idx = new Uint32Array(sx * sy * 6), at = new Float32Array((sx + 1) * (sy + 1) * 3);
    for (let j = 0, i = 0; j <= sy; j++) for (let k = 0; k <= sx; k++, i += 3) { at[i] = Math.round(k * (rw - 1) / sx); at[i + 1] = Math.round(j * (rh - 1) / sy); }
    for (let j = 0, q = 0; j < sy; j++) for (let k = 0; k < sx; k++) { const a = j * (sx + 1) + k, b = a + sx + 1; idx[q++] = a; idx[q++] = b; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = b; idx[q++] = b + 1; }
    // the rolled hem: a thin round bead along every edge. rim = (step inwards in texels, angle around the bead)
    const loop = []; for (let k = 0; k <= sx; k++) loop.push([k, 0]); for (let j = 1; j <= sy; j++) loop.push([sx, j]); for (let k = sx - 1; k >= 0; k--) loop.push([k, sy]); for (let j = sy - 1; j >= 0; j--) loop.push([0, j]);
    const an = [-2.9, -2, -1.15, -.4, .4, 1.15, 2, 2.9], base = (sx + 1) * (sy + 1), P = new Float32Array((base + loop.length * an.length) * 3), Q = new Float32Array(P.length), I = new Uint32Array(idx.length + (loop.length - 1) * (an.length - 1) * 6); P.set(at); I.set(idx);
    let p = base * 3, w = idx.length; loop.forEach(([k, j], n) => { const o = (j * (sx + 1) + k) * 3, dx = k === 0 ? 1 : k === sx ? -1 : 0, dy = j === 0 ? 1 : j === sy ? -1 : 0; an.forEach((a, m) => { P[p] = at[o]; P[p + 1] = at[o + 1]; Q[p] = dx; Q[p + 1] = dy; Q[p + 2] = a; p += 3; if (n && m) { const c = base + n * an.length + m, d = c - an.length; I[w++] = d - 1; I[w++] = c - 1; I[w++] = d; I[w++] = d; I[w++] = c - 1; I[w++] = c; } }); });
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); this.geo.setAttribute("rim", new THREE.BufferAttribute(Q, 3)); this.geo.setIndex(new THREE.BufferAttribute(I, 1));
    this.draw = { uPos: { value: this.pos.textures[0] }, uShd: { value: this.pos.textures[1] }, uNrm: { value: this.nrm.textures[0] }, uTan: { value: this.nrm.textures[1] }, uRes: this.u.uRes };
  }
  seek(t) { this.blend.seek(t); }
  update() { pass(this.r, this.mPos, this.pos); pass(this.r, this.mNrm, this.nrm); this.r.setRenderTarget(null); }
  dispose() { this.blend.dispose(); for (const x of [this.pos, this.nrm, this.mPos, this.mNrm, this.geo]) x.dispose(); }
}

// Occlusion maps of the ground, all in one array texture; each map lists its centre, size and first layer.
export async function loadFloors(url) { let buf = await (await fetch(url)).arrayBuffer(); const m = new Uint8Array(buf, 0, 2); if (m[0] === 31 && m[1] === 139) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const dv = new DataView(buf), maps = [], parts = []; let p = 0, layer = 0, res = 0; while (p < buf.byteLength) { res = dv.getUint32(p, true); const n = dv.getUint32(p + 4, true), N = res * res, d = new Uint8Array(buf, p + 20, N * n); maps.push({ x: dv.getFloat32(p + 8, true), z: dv.getFloat32(p + 12, true), size: dv.getFloat32(p + 16, true), n, layer }); const o = new Uint8Array(N * n); for (let i = 0; i < N * n; i++) o[i] = i < N ? d[i] : d[i] + o[i - N]; parts.push(o); p += 20 + N * n; layer += n; }
  const all = new Uint8Array(res * res * layer); let q = 0; for (const o of parts) { all.set(o, q); q += o.length; } const t = new THREE.DataArrayTexture(all, res, res, layer); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { t, maps }; }
