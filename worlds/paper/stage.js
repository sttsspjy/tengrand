// Own small renderer for the paper world: sun shadow map, half-size bounce/occlusion pass, paper shader, grade.
// Nothing is patched in three's shared shader chunks, so other worlds on the same page are not affected.
import * as THREE from "three";

const quadVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const geoVS = /* glsl */ `
#include <common>
varying vec3 vN;
void main(){
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  vN = mat3(viewMatrix) * mat3(transpose(inverse(M))) * normal;
  gl_Position = projectionMatrix * viewMatrix * M * vec4(position, 1.);
}`;

const depthVS = /* glsl */ `
void main(){
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  gl_Position = projectionMatrix * viewMatrix * M * vec4(position, 1.);
}`;

const paperVS = /* glsl */ `
attribute float aSide;
varying vec3 vW, vN, vT; varying vec2 vUv; varying float vSide;
varying vec3 vTint;
#ifdef USE_INSTANCING
attribute vec3 aTint;
#endif
void main(){
  mat4 M = modelMatrix; vTint = vec3(1.);
  #ifdef USE_INSTANCING
  M = M * instanceMatrix; vTint = aTint;
  #endif
  vec4 w = M * vec4(position, 1.);
  vW = w.xyz; vN = mat3(transpose(inverse(M))) * normal; vT = mat3(M) * vec3(1., 0., 0.);
  vUv = uv; vSide = aSide;
  #ifdef USE_INSTANCING
  vUv *= vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vUv += instanceMatrix[3].xz;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const paperFS = (tapsB, tapsS) => /* glsl */ `
precision highp float;
varying vec3 vW, vN, vT; varying vec2 vUv; varying float vSide;
varying vec3 vTint;
uniform sampler2D uShadow, uFibre, uTooth, uGi, uGiDepth;
uniform mat4 uSunM;
uniform vec3 uSunDir, uSunCol, uSky, uAround, uBelow, uFill, uFillDir, uFront, uBack, uCore, uCore2;
uniform vec4 uSunSize;      // x: penumbra, y: self skip, z: normal offset, w: texel
uniform vec4 uPool;         // xz centre, inner and outer radius
uniform vec4 uBook;         // footprint of the book on the table: x0, x1, z0, z1
uniform vec2 uRes, uGiRes, uNF;
uniform float uTable, uThrough, uTooth2, uLeak, uTableDim, uClean, uCrease, uStack;
float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
vec2 disk(int i, float n, float phi){ float r = sqrt((float(i) + .5) / n), t = float(i) * 2.3999632 + phi; return r * vec2(cos(t), sin(t)); }
// Contact-hardening shadow, after the PCSS recipe in research/technique.md S1.
float sunlight(vec3 w, float skip){
  vec4 q = uSunM * vec4(w, 1.); vec3 p = q.xyz / q.w;
  if (any(lessThan(p.xy, vec2(.001))) || any(greaterThan(p.xy, vec2(.999))) || p.z > 1.) return 1.;
  vec3 dx = dFdx(p), dy = dFdy(p); float det = dx.x*dy.y - dx.y*dy.x;
  vec2 g = abs(det) > 1e-13 ? vec2(dy.y*dx.z - dx.y*dy.z, dx.x*dy.z - dy.x*dx.z) / det : vec2(0.);
  g = clamp(g, -3., 3.);
  float z = p.z - skip, texel = uSunSize.w;
  float phi = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float search = clamp(uSunSize.x * .55, 2.*texel, .05), sum = 0., n = 0.;
  for (int i = 0; i < ${tapsB}; i++) { vec2 o = disk(i, ${tapsB}., phi) * search;
    float d = textureLod(uShadow, p.xy + o, 0.).r; if (d < z + clamp(dot(g, o), -.02, .02)) { sum += d; n++; } }
  if (n < .5) { // a thin caster can slip between the wide taps: look once more close by before calling it lit
    float c = 0.; for (int i = 0; i < 4; i++) { vec2 o = disk(i, 4., phi) * 1.8 * texel; c += step(z + clamp(dot(g, o), -.02, .02), textureLod(uShadow, p.xy + o, 0.).r); }
    if (c > 3.5) return 1.; sum = z; n = 1.; }
  float r = clamp((z - sum / n) * uSunSize.x, 2.6*texel, .05), s = 0.;
  for (int i = 0; i < ${tapsS}; i++) { vec2 o = disk(i, ${tapsS}., phi) * r;
    s += step(z + clamp(dot(g, o), -.02, .02), textureLod(uShadow, p.xy + o, 0.).r); }
  return s / ${tapsS}.;
}
// The tone curve and the display encoding happen here, before the multisample resolve, so edges are averaged in the space the eye sees.
vec3 neutral(vec3 c){ const float S = .74, D = .15; float p = max(c.r, max(c.g, c.b)); if (p < S) return c;
  float d = 1. - S, np = 1. - d*d / (p + d - S); c *= np / p; float g = 1. - 1. / (D * (p - np) + 1.); return mix(c, vec3(np), g); }
vec3 encode(vec3 c){ c = max(neutral(c), vec3(0.)); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){
  vec3 N = normalize(vN), G = N, V = normalize(cameraPosition - vW);
  float edge = step(1.5, vSide), side = clamp(vSide, 0., 1.);
  vec3 core = mix(uCore, uCore2, step(2.5, vSide));
  vec3 col = mix(uFront, uBack, side);
  col *= vTint;
  // cut edge: the undyed core shows
  col = mix(col, mix(core, mix(vTint, vec3(1.), .3), step(.001, 3. - dot(vTint, vec3(1.)))), edge);
  vec4 fib = texture2D(uFibre, vUv * .42), fib2 = texture2D(uFibre, vUv.yx * .19 + .37);
  float far = 1. - smoothstep(3.5, 9., length(vW.xz - uPool.xy)); fib = mix(vec4(.5), fib, far); fib2 = mix(vec4(.5), fib2, far);
  float fine = 1. - smoothstep(.006, .02, max(length(dFdx(vUv)), length(dFdy(vUv)))); // surface detail ends where a pixel can no longer hold it
  fib = mix(vec4(.5), fib, .25 + .75 * fine);
  if (edge < .5) {
    vec3 T = normalize(vT - N * dot(vT, N)), B = cross(N, T);
    vec2 t = (texture2D(uTooth, vUv * .62).xy + texture2D(uTooth, vUv.yx * 1.7).xy * .7 - .85) * uTooth2 * fine * far;
    N = normalize(N + T * t.x + B * t.y);
    float cx = vUv.x / .02, cr = exp(-cx * cx) * uCrease; N = normalize(N + T * cx * cr * .7); col *= 1. - .1 * cr; // a scored fold: the two sides of the groove take the light differently
    col *= 1. + (fib.r - .5) * .5 + (fib2.g - .5) * .14; col += (fib.r - .5) * .03;
  } else col *= .94 + .12 * fib.r;
  float nl = dot(G, uSunDir), wrapN = dot(N, uSunDir);
  // offset along the normal towards the light side, to keep the plane from shading itself
  vec3 w = vW + G * (nl > 0. ? 1. : -1.) * uSunSize.z * (1.2 - abs(nl));
  float pool = mix(1., uTableDim, smoothstep(uPool.z, uPool.w, length(vW.xz - uPool.xy)));
  vec3 direct = vec3(0.);
  float back = max(-nl, 0.);
  float lit = sunlight(w, nl > 0. ? uSunSize.y * (uStack + edge * step(.1, uStack) * 2.) : uSunSize.y);
  direct = uSunCol * max(wrapN, 0.) * smoothstep(-.02, .06, nl) * lit * col;
  // light arriving from behind comes through the pulp in the paper's own colour
  float cloud = .82 + .36 * fib2.g + (fib.r - .5) * .35;
  direct += uSunCol * back * lit * uThrough * cloud * col * mix(col, vec3(1.), .12) * (1. - edge);
  direct += uSunCol * uLeak * col * (1. - lit) * max(nl, 0.);
  direct *= pool;
  // the table darkens softly where the book rests on it
  vec2 bd = max(max(uBook.xz - vW.xz, vW.xz - uBook.yw), 0.); float rest = 1. - uTable * (.42 * exp(-length(bd) / .07) + .2 * exp(-length(bd) / .32));
  direct *= rest;
  // half-size bounce and occlusion, joined by depth
  vec2 uv = gl_FragCoord.xy / uRes, gs = uGiRes;
  vec2 c = uv * gs - .5, f = fract(c); ivec2 b = ivec2(floor(c)), mx = ivec2(gs) - 1;
  float zc = lin(gl_FragCoord.z); vec4 gi = vec4(0.); float ws = 0.;
  for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1), q = clamp(b + o, ivec2(0), mx);
    vec2 a = mix(1. - f, f, vec2(o)); float dz = abs(lin(texelFetch(uGiDepth, q, 0).r) - zc);
    float ww = (a.x * a.y + .02) / (.002 + dz * dz * 60.); gi += texelFetch(uGi, q, 0) * ww; ws += ww; }
  gi /= ws; gi = mix(vec4(0., 0., 0., 1.), gi, far); // far out the depth is too coarse for that pass, and it would draw lines
  gi = mix(gi, vec4(gi.rgb * .6, .62), edge * step(.1, uStack) * .85); // leaves in the stack are thinner than a cell of that pass
  // light from above, from the table and walls around, and off the page below, each in its own colour
  float wu = N.y * .5 + .5, wd = 1. - wu; wu *= wu; wd *= wd;
  vec3 amb = uSky * wu + uAround * (1. - wu - wd) + uBelow * wd + uFill * max(dot(N, uFillDir), 0.);
  amb *= rest;
  amb *= mix(1., uTableDim * .7 + .3, smoothstep(uPool.z, uPool.w, length(vW.xz - uPool.xy)));
  // one coloured lamp fills only what the sun cannot reach
  float reach = lit * smoothstep(0., .4, nl); amb = mix(amb, vec3(dot(amb, vec3(.42, .36, .22))), uClean * reach); gi.rgb = mix(gi.rgb, vec3(dot(gi.rgb, vec3(.3, .5, .2))), uClean * reach);
  // a crevice between coloured sheets fills with their colour instead of going black
  float ao = gi.a; vec3 aoc = max(vec3(ao), ((ao * (2.0404 * col - .3324) - (4.7951 * col - .6417)) * ao + 2.7552 * col + .6903) * ao);
  vec3 outc = direct + col * (amb * aoc + gi.rgb);
  // faint sheen of calendered stock against the light
  vec3 H = normalize(V + uSunDir);
  outc += uSunCol * .035 * pow(max(dot(N, H), 0.), 14.) * lit * step(0., nl) * pool;
  gl_FragColor = vec4(encode(outc), 1.);
}`;

const giFS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth, tNormal, tColor; uniform mat4 uP, uIP; uniform vec2 uRes; uniform float uRadius, uBounce;
vec3 pos(vec2 uv){ float z = textureLod(tDepth, uv, 0.).r; vec4 p = uIP * vec4(vec3(uv, z) * 2. - 1., 1.); return p.xyz / p.w; }
float arc(float h, float n){ return .25 * (-cos(2.*h - n) + cos(n) + 2.*h*sin(n)); }
void main(){
  if (textureLod(tDepth, vUv, 0.).r >= 1.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  vec3 P = pos(vUv), N = normalize(textureLod(tNormal, vUv, 0.).xyz * 2. - 1.), V = normalize(-P);
  P += N * .003 * -P.z * .3;
  ivec2 ip = ivec2(gl_FragCoord.xy) & 3; float cell = float((ip.x * 5 + ip.y * 7 + (ip.x * ip.y) * 3) & 15) / 16.;
  float jit = float((ip.x * 3 + ip.y * 11 + (ip.x ^ ip.y) * 5) & 15) / 16.;
  float rpx = uRadius * uP[1][1] * .5 / -P.z;               // radius as a fraction of screen height
  float ao = 0.; vec3 gi = vec3(0.); float asp = uRes.x / uRes.y;
  const int SL = 3, ST = 5;
  for (int s = 0; s < SL; s++) {
    float a = (float(s) + cell) / float(SL) * 3.14159265; vec2 d = vec2(cos(a), sin(a));
    vec3 dir = vec3(d, 0.), sn = normalize(cross(dir, V)), tan_ = cross(V, sn);
    vec3 Np = N - sn * dot(N, sn); float nl = max(length(Np), 1e-4);
    float n = sign(dot(Np, tan_)) * acos(clamp(dot(Np, V) / nl, -1., 1.));
    for (int k = 0; k < 2; k++) {
      float sg = k == 0 ? -1. : 1.;
      float lim = n + sg * 1.5707963; lim = clamp(lim, -3.1, 3.1);
      float hc = cos(lim), cur = lim, base = arc(lim, n);
      vec3 acc = vec3(0.);
      for (int i = 0; i < ST; i++) {
        float t = (float(i) + jit) / float(ST); t = t * t + .012;
        vec2 uv = vUv + sg * d * vec2(1. / asp, 1.) * rpx * t;
        if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) break;
        vec3 q = pos(uv) - P; float l = length(q);
        float fall = clamp(1. - l / uRadius, 0., 1.); fall = fall * (2. - fall);
        float c = mix(cos(lim), dot(q / l, V), fall);
        if (c > hc) { hc = c; float h = sg * acos(clamp(c, -1., 1.));
          float w = abs(arc(cur, n) - arc(h, n)); cur = h;
          vec3 qn = textureLod(tNormal, uv, 0.).xyz * 2. - 1.;
          vec3 seen = textureLod(tColor, uv, 0.).rgb; acc += seen * seen * w * smoothstep(-.1, .3, dot(qn, -q / l) + .12); }
      }
      ao += nl * abs(arc(cur, n)) ; gi += nl * acc;
    }
  }
  ao = clamp(ao / float(SL), 0., 1.);
  gl_FragColor = vec4(gi / float(SL) * uBounce, ao);
}`;

const blurFS = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tGi, tDepth, tNormal; uniform vec2 uDir, uNF;
float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
void main(){
  float z0 = lin(textureLod(tDepth, vUv, 0.).r); vec3 n0 = textureLod(tNormal, vUv, 0.).xyz * 2. - 1.;
  vec4 s = vec4(0.); float w = 0.;
  for (int i = -4; i <= 4; i++) { vec2 uv = vUv + uDir * float(i);
    float z = lin(textureLod(tDepth, uv, 0.).r); vec3 n = textureLod(tNormal, uv, 0.).xyz * 2. - 1.;
    float k = exp(-float(i*i) * .09) * exp(-abs(z - z0) * 14. / (1. + abs(float(i)) * .5)) * pow(max(dot(n, n0), 0.), 8.) + 1e-5;
    s += textureLod(tGi, uv, 0.) * k; w += k; }
  gl_FragColor = s / w;
}`;

const gradeFS = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tColor; uniform float uContrast, uSat, uGrain, uScale; uniform vec3 uShadowTint; uniform uint uFrame; uniform vec2 uRes;
uvec3 pcg(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 rnd(uint k){ return vec3(pcg(uvec3(gl_FragCoord.xy, uFrame*2u + k))) / 4294967295.; }
// The scene is drawn larger than the canvas and brought down with a small tent filter.
vec3 fetch(){
  if (uScale < 1.01) return textureLod(tColor, vUv, 0.).rgb;
  vec2 p = gl_FragCoord.xy * uScale; ivec2 b = ivec2(floor(p)), mx = ivec2(uRes) - 1; vec3 s = vec3(0.); float w = 0.;
  for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { ivec2 q = b + ivec2(x, y); vec2 d = abs(vec2(q) + .5 - p) / (uScale * .94); vec2 t = max(1. - d, 0.); float k = t.x * t.y; if (k > 0.) { s += texelFetch(tColor, clamp(q, ivec2(0), mx), 0).rgb * k; w += k; } }
  return s / w; }
void main(){
  vec3 c = fetch();
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, uSat);
  c += uContrast * c * (1. - c) * (2.*c - 1.);
  c *= mix(uShadowTint, vec3(1.), smoothstep(0., .7, l));
  vec3 tri = rnd(0u) + rnd(1u) - 1.;
  c += tri.x * uGrain * 4. * l * (1. - l);
  gl_FragColor = vec4(clamp(c, 0., 1.) + tri / 255., 1.);
}`;

// Pulp: short fibres (red) and the cloudy formation seen against light (green). Drawn once.
function fibreTexture() {
  const n = 1024, cv = document.createElement("canvas"); cv.width = cv.height = n;
  const g = cv.getContext("2d", { willReadFrequently: true });
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#808080"; g.fillRect(0, 0, n, n); g.lineCap = "round";
  for (let i = 0; i < 5200; i++) {
    const x = R() * n, y = R() * n, a = R() * 6.283, l = 8 + R() * R() * 46, b = (R() - 0.5) * 1.6;
    const long = R() < 0.045;
    g.strokeStyle = R() < 0.5 ? `rgba(255,255,255,${long ? 0.5 : 0.1 + R() * 0.16})` : `rgba(0,0,0,${long ? 0.34 : 0.08 + R() * 0.15})`;
    g.lineWidth = long ? 1.1 : 0.6 + R() * 1.2;
    for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) {
      const X = x + ox, Y = y + oy; if (X < -60 || Y < -60 || X > n + 60 || Y > n + 60) continue;
      g.beginPath(); g.moveTo(X, Y);
      g.quadraticCurveTo(X + Math.cos(a + b) * l * 0.5, Y + Math.sin(a + b) * l * 0.5, X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke();
    }
  }
  const im = g.getImageData(0, 0, n, n), d = im.data;
  const oct = [[8, 0.42], [21, 0.3], [55, 0.18], [120, 0.1]].map(([k, w]) => ({ k, w, v: Float32Array.from({ length: k * k }, R) }));
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (const { k, w, v: t } of oct) {
      const fx = (x / n) * k, fy = (y / n) * k, ix = fx | 0, iy = fy | 0, ax = sm(fx - ix), ay = sm(fy - iy), jx = (ix + 1) % k, jy = (iy + 1) % k;
      v += w * ((t[iy * k + ix] * (1 - ax) + t[iy * k + jx] * ax) * (1 - ay) + (t[jy * k + ix] * (1 - ax) + t[jy * k + jx] * ax) * ay);
    }
    d[(y * n + x) * 4 + 1] = v * 255;
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export class Stage {
  constructor(canvas, { light = false } = {}) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" }));
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false; r.setClearColor(0, 1);
    r.info.autoReset = false;
    this.light = light;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(24, 1, 1.5, 160);
    this.sun = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 16);
    this.sunHalf = 3.4; this.softness = 1.1;
    const S = (this.shadowSize = light ? 2048 : 2560);
    this.shadowRT = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.shadowRT.depthTexture = new THREE.DepthTexture(S, S, THREE.UnsignedIntType);
    this.fibre = fibreTexture();
    this.tooth = new THREE.Texture();
    const v3 = () => ({ value: new THREE.Vector3() }), c = () => ({ value: new THREE.Color(0, 0, 0) });
    this.u = {
      uShadow: { value: this.shadowRT.depthTexture }, uFibre: { value: this.fibre }, uTooth: { value: this.tooth }, uGi: { value: null }, uGiDepth: { value: null },
      uSunM: { value: new THREE.Matrix4() }, uSunDir: v3(), uSunCol: c(), uSky: c(), uAround: c(), uBelow: c(), uBook: { value: new THREE.Vector4(-2.4, 2.4, -2.2, 2.2) }, uFill: c(), uFillDir: { value: new THREE.Vector3(0.62, 0.35, 0.7).normalize() },
      uSunSize: { value: new THREE.Vector4() }, uPool: { value: new THREE.Vector4(0, 0, 2.6, 6.5) }, uRes: { value: new THREE.Vector2(1, 1) }, uGiRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(1, 10) },
      uLeak: { value: 0.03 }, uTableDim: { value: 0.42 }, uClean: { value: 0 },
    };
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: depthVS, fragmentShader: `void main(){ gl_FragColor = vec4(1.); }`, side: THREE.DoubleSide });
    this.geoMat = new THREE.ShaderMaterial({ vertexShader: geoVS, fragmentShader: `varying vec3 vN; void main(){ gl_FragColor = vec4(normalize(vN) * .5 + .5, 1.); }` });
    this.quadScene = new THREE.Scene(); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    const q = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.gi = q(giFS, { tDepth: { value: null }, tNormal: { value: null }, tColor: { value: null }, uP: { value: new THREE.Matrix4() }, uIP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uRadius: { value: 0.75 }, uBounce: { value: 0.8 } });
    this.blur = q(blurFS, { tGi: { value: null }, tDepth: { value: null }, tNormal: { value: null }, uDir: { value: new THREE.Vector2() }, uNF: this.u.uNF });
    this.grade = q(gradeFS, { tColor: { value: null }, uScale: { value: 1 }, uContrast: { value: 0.18 }, uSat: { value: 1 }, uGrain: { value: 0.012 }, uShadowTint: { value: new THREE.Color(1, 1, 1) }, uFrame: { value: 0 }, uRes: this.u.uRes });
    this.mats = new Map();
  }
  // One material per named part; the palette fills in the colours.
  mat(name, { through = 0.42, tooth = 2.0, crease = 0, stack = 0.06 } = {}) {
    let m = this.mats.get(name);
    if (!m) {
      m = new THREE.ShaderMaterial({ vertexShader: paperVS, fragmentShader: paperFS(this.light ? 8 : 12, this.light ? 12 : 24),
        uniforms: { ...this.u, uFront: { value: new THREE.Color(1, 1, 1) }, uBack: { value: new THREE.Color(1, 1, 1) }, uCore: { value: new THREE.Color(1, 1, 1) }, uCore2: { value: new THREE.Color(1, 1, 1) }, uTable: { value: name === "table" ? 1 : 0 }, uThrough: { value: through }, uTooth2: { value: tooth }, uCrease: { value: crease }, uStack: { value: stack } } });
      this.mats.set(name, m);
    }
    return m;
  }
  setColours(fn) { const w = new THREE.Color(1, 1, 1);
    for (const [name, m] of this.mats) { const [a, b, c, k, c2] = fn(name), u = m.uniforms; u.uFront.value.set(a); u.uBack.value.set(b ?? a);
      if (c) u.uCore.value.set(c); else u.uCore.value.set(a).lerp(w, k ?? 0.3); if (c2) u.uCore2.value.set(c2).lerp(w, k ?? 0); else u.uCore2.value.copy(u.uCore.value); } }
  // shown: pixels of the canvas per CSS pixel; ratio: pixels the scene is drawn with
  resize(w, h, shown, ratio) {
    const W = Math.round(w * ratio), H = Math.round(h * ratio); if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; const r = this.renderer; r.setPixelRatio(1); r.setSize(Math.round(w * shown), Math.round(h * shown), false); this.grade.uniforms.uScale.value = ratio / shown;
    this.main?.dispose(); this.pre?.dispose(); this.giA?.dispose(); this.giB?.dispose();
    const F = THREE.HalfFloatType, gk = ratio > 1.2 ? 0.4 : 0.5, hw = Math.max(1, Math.round(W * gk)), hh = Math.max(1, Math.round(H * gk));
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedInt2101010RevType, samples: 4, generateMipmaps: false });
    this.pre = new THREE.WebGLRenderTarget(hw, hh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.pre.depthTexture = new THREE.DepthTexture(hw, hh, THREE.UnsignedIntType);
    const o = { type: F, depthBuffer: false, generateMipmaps: false }; this.giA = new THREE.WebGLRenderTarget(hw, hh, o); this.giB = new THREE.WebGLRenderTarget(hw, hh, o);
    this.u.uRes.value.set(W, H); this.u.uGiRes.value.set(hw, hh); this.fresh = true;
  }
  pass(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.quadScene, this.quadCam); }
  // dir: unit vector to the sun; focus: centre of the shadow box
  setSun(dir, focus, half) {
    const s = this.sun; s.left = s.bottom = -half; s.right = s.top = half; s.near = 0.1; s.far = 16; s.updateProjectionMatrix();
    s.position.copy(focus).addScaledVector(dir, 8); s.up.set(0, 1, 0); s.lookAt(focus); s.updateMatrixWorld();
    this.u.uSunDir.value.copy(dir);
    this.u.uSunM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(s.projectionMatrix).multiply(s.matrixWorldInverse);
    const texel = 1 / this.shadowSize;
    this.u.uSunSize.value.set((Math.tan((this.softness * Math.PI) / 180) * 15.9) / (2 * half), 0.05 / 15.9, 2.2 * (2 * half) * texel, texel);
  }
  render() {
    const r = this.renderer, s = this.scene, c = this.camera, u = this.u;
    s.updateMatrixWorld(); c.updateMatrixWorld(); u.uNF.value.set(c.near, c.far);
    r.info.reset();
    s.overrideMaterial = this.depthMat; r.setRenderTarget(this.shadowRT); r.clear(); r.render(s, this.sun);
    const loops = this.fresh ? 4 : 1; this.fresh = false;
    for (let k = 0; k < loops; k++) {
      s.overrideMaterial = this.geoMat; r.setRenderTarget(this.pre); r.clear(); r.render(s, c); s.overrideMaterial = null;
      const g = this.gi.uniforms; g.tDepth.value = this.pre.depthTexture; g.tNormal.value = this.pre.texture; g.tColor.value = this.main.texture;
      g.uP.value.copy(c.projectionMatrix); g.uIP.value.copy(c.projectionMatrixInverse); g.uRes.value.set(this.pre.width, this.pre.height);
      this.pass(this.gi, this.giA);
      const b = this.blur.uniforms; b.tDepth.value = this.pre.depthTexture; b.tNormal.value = this.pre.texture;
      b.tGi.value = this.giA.texture; b.uDir.value.set(1 / this.pre.width, 0); this.pass(this.blur, this.giB);
      b.tGi.value = this.giB.texture; b.uDir.value.set(0, 1 / this.pre.height); this.pass(this.blur, this.giA);
      u.uGi.value = this.giA.texture; u.uGiDepth.value = this.pre.depthTexture;
      r.setRenderTarget(this.main); r.clear(); r.render(s, c);
    }
    this.grade.uniforms.tColor.value = this.main.texture; this.grade.uniforms.uFrame.value++; this.pass(this.grade, null);
  }
  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }); this.quad.geometry.dispose();
    for (const m of [...this.mats.values(), this.depthMat, this.geoMat, this.gi, this.blur, this.grade]) m.dispose();
    for (const t of [this.main, this.pre, this.giA, this.giB, this.shadowRT]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.fibre.dispose(); this.tooth.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
