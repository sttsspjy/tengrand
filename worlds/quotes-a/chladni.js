// Sand on a humming plate. Every grain is one GPU particle that visits each nodal figure in turn and ends in a letter.
import * as THREE from "three";
import "@fontsource-variable/familjen-grotesk";
import { quotes } from "../../player/content.js";
import { Pass, OUT, NOISE2, floatTarget, halfTarget, clamp, lerp, smooth, smoother, follow, h } from "./lib.js";

const SIDE = 600, N = SIDE * SIDE; // 360,000 grains
// Free square plate: cos(n)cos(m) + s cos(m)cos(n). [n, m, s]
const FIGURES = [[2, 4, 1], [2, 8, 1], [5, 9, 1], [6, 8, 1]];
const STRIKES = [[3, 7, 1], [5, 7, 1], [4, 8, 1], [2, 8, -1], [5, 8, 1]], LEAVE = [4, 9, -1];
const A = 0.68, B = 0.94;
// story fraction at which the sand leaves for figure k+1 and arrives there
const MOVES = [[0.03, 0.15], [0.19, 0.31], [0.35, 0.47], [0.50, 0.68]];

const MODE = /* glsl */ `
  float plate(vec2 p, vec3 m){ vec2 q = (p + 1.)*1.5707963; return cos(m.x*q.x)*cos(m.y*q.y) + m.z*cos(m.y*q.x)*cos(m.x*q.y); }
  vec2 slope(vec2 p, vec3 m){ vec2 q = (p + 1.)*1.5707963; return 1.5707963*vec2(-m.x*sin(m.x*q.x)*cos(m.y*q.y) - m.z*m.y*sin(m.y*q.x)*cos(m.x*q.y), -m.y*cos(m.x*q.x)*sin(m.y*q.y) - m.z*m.x*cos(m.y*q.x)*sin(m.x*q.y)); }`;

// Where a grain comes to rest when the plate hums in mode uM: it walks down to the nearest still line and lands somewhere in the heap.
const SETTLE = /* glsl */ `precision highp float; uniform sampler2D tPrev; uniform vec3 uM; uniform uint uSeed; varying vec2 vUv;
  ${MODE}
  uvec3 pcg(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
  vec2 fold(vec2 p){ vec2 a = abs(p); return sign(p)*(a - 2.*max(a - .982, 0.)); } // turned back at the rim, not heaped up there
  void main(){
    vec3 r = vec3(pcg(uvec3(gl_FragCoord.xy, uSeed)))/4294967295., r2 = vec3(pcg(uvec3(gl_FragCoord.yx, uSeed + 9u)))/4294967295.;
    vec2 p = texelFetch(tPrev, ivec2(gl_FragCoord.xy), 0).xy;
    p += (r.xy - .5)*.36; p = clamp(p, -.97, .97);
    for (int i = 0; i < 16; i++) { float a = plate(p, uM); vec2 g = slope(p, uM); vec2 s = a*g/(dot(g, g) + .6); s *= min(1., .06/max(length(s), 1e-5)); p -= s; p = clamp(p, -.975, .975); }
    // even the line out: slide along it a little, then back onto it, or grains gather in single points
    for (int j = 0; j < 3; j++) { vec2 e = slope(p, uM); p += vec2(-e.y, e.x)/max(length(e), .4)*(fract(r2.y*(7. + 13.*float(j)) + r2.z*3.) - .5)*.17; p = fold(p); for (int i = 0; i < 4; i++) { float c = plate(p, uM); vec2 h = slope(p, uM), s = c*h/(dot(h, h) + .6); p -= s*min(1., .06/max(length(s), 1e-5)); } p = fold(p); }
    vec2 g = slope(p, uM); float k = clamp(length(g)/6., .25, 1.);
    float rad = sqrt(-2.*log(max(r.z, 1e-4))), an = 6.2831853*r2.x; p += .0085*min(1., 9./(uM.x + uM.y))/sqrt(k)*rad*vec2(cos(an), sin(an));
    gl_FragColor = vec4(fold(p), r2.yz); }`;

// Shared by the picture and by the height map: where grain gl_VertexID is right now.
const GRAIN = /* glsl */ `
  uniform sampler2D tA, tB, tC0, tC1; uniform vec3 uMode; uniform vec4 uT; /* A->B, energy, struck: caught place->C1, C1->back */ uniform float uTime, uBuzz; uniform vec3 uTouch; uniform float uWrite, uHit;
  ${MODE}
  uvec3 pcg(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
  vec3 r3(uint a, uint b){ return vec3(pcg(uvec3(a, b, 77u)))/4294967295.; }
  // A grain never slides. It crosses in short jumps that scatter, and the last ones are the smallest.
  vec2 hop(vec2 a, vec2 b, float t, vec3 r, float lag, float win, float wide, uint id, out float air){
    float s = clamp((t - lag*(1. - win))/win, 0., 1.), e = 1. - pow(1. - s, 1.8), K = 7. + floor(r.y*6.), j = e*K, i = floor(j), f = j - i;
    float amp = wide + .6*distance(a, b); vec2 o0 = (r3(id, uint(i)).xy - .5)*amp*sin(3.14159*i/K), o1 = (r3(id, uint(i) + 1u).xy - .5)*amp*sin(3.14159*min(i + 1., K)/K);
    air = s > 0. && s < 1. ? 4.*f*(1. - f)*(1. - .7*e) : 0.; return mix(a, b, j/K) + mix(o0, o1, f); }
  // A new figure travels out from the bow as a front: ahead of it the old line lies untouched, behind it only the new one forms.
  const vec2 BOW = vec2(1., .12); const float BAND = .17;
  float front(vec2 a, vec3 r){ return clamp(length(a - BOW)/2.3 + (r.x - .5)*.05, 0., 1.); }
  // The sentence is written from its first word to its last.
  float pen(vec2 b, vec3 r){ return clamp(.34*(b.x*.55 + .5) + .66*(b.y*.80 + .5) + (r.x - .5)*.16, 0., 1.); }
  vec3 grainAt(uint id, out vec3 r, out float moving){
    ivec2 c = ivec2(int(id) % ${SIDE}, int(id) / ${SIDE}); r = r3(id, 1u);
    vec2 a = texelFetch(tA, c, 0).xy, b = texelFetch(tB, c, 0).xy; float air, on;
    float lag = uWrite > .5 ? pen(b, r) : front(a, r), win = uWrite > .5 ? .38 : BAND;
    vec2 p = hop(a, b, uT.x, r, lag, win, .05, id, air); on = smoothstep(0., .1, uT.x - lag*(1. - win));
    if (uHit > .5) { vec2 q = texelFetch(tC1, c, 0).xy; // struck: every grain leaps, a new figure rings alone, then the story is written again
      if (uT.w <= 0.) p = hop(texelFetch(tC0, c, 0).xy, q, uT.z, r.zxy, r.z, .62, .17, id + 3u, air); else p = hop(q, p, uT.w, r.yzx, uWrite > .5 ? pen(b, r) : front(q, r), uWrite > .5 ? .38 : BAND, .05, id + 7u, air); on = 1.; }
    float hum = uT.y*on*min(abs(plate(p, uMode)), 1.);
    vec2 d = p - uTouch.xy; float near = uTouch.z*exp(-dot(d, d)/.0075);
    p += normalize(d + 1e-4)*near*(.018 + .03*r.y);
    float ph = uTime*(5. + 5.*r.z) + r.x*40., up = abs(sin(ph));
    p += (r3(id, uint(floor(ph/3.14159))).xy - .5)*(hum*.02 + near*.02)*uBuzz;
    moving = max(air, hum*uBuzz);
    return vec3(p, max(air*(.012 + .05*r.z*r.z), (hum*(.01 + .07*r.y*r.y*r.y) + near*.03*r.y)*up*uBuzz)); }`;
const CATCH = /* glsl */ `precision highp float; ${GRAIN} void main(){ uvec2 q = uvec2(gl_FragCoord.xy); vec3 r; float m; vec3 g = grainAt(q.x + q.y*${SIDE}u, r, m); gl_FragColor = vec4(g.xy, 0., 1.); }`;

// How high the sand is poured at every point of the plate, in plate units: strokes are ridges whose height grows with the distance to their edge,
// at the slope sand can hold, so thin strokes stay low, joins pile higher and no two strokes are the same. Two corner lines of the first figure stay with the words.
function pour(lines, size, lead) {
  const S = 1200, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d", { willReadFrequently: true });
  const fs = (size / 2) * S; x.font = `560 ${fs}px "Familjen Grotesk Variable"`; x.letterSpacing = `${-0.004 * fs}px`; x.fontKerning = "normal"; x.textBaseline = "alphabetic";
  const w = Math.max(...lines.map((l) => x.measureText(l).width)), L = fs * lead, cap = fs * 0.68, top = (S - (cap + L * (lines.length - 1))) / 2 + cap;
  lines.forEach((l, i) => x.fillText(l, (S - w) / 2 - fs * 0.03, top + i * L));
  const px = x.getImageData(0, 0, S, S).data, d = new Float32Array(S * S), R2 = Math.SQRT2, u = 2 / S;
  for (let i = 0; i < S * S; i++) d[i] = px[i * 4 + 3] > 127 ? 1e4 : 0;
  for (let y = 1; y < S - 1; y++) for (let i = y * S + 1, e = i + S - 2; i < e; i++) if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - S] + 1, d[i - S - 1] + R2, d[i - S + 1] + R2);
  for (let y = S - 2; y > 0; y--) for (let i = y * S + S - 2, e = y * S; i > e; i--) if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + S] + 1, d[i + S + 1] + R2, d[i + S - 1] + R2);
  const G = 64, g = new Float32Array(G * G); let r = 31; for (let i = 0; i < G * G; i++) g[i] = ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
  const no = (a, b) => { const i = Math.floor(a), j = Math.floor(b), f = a - i, k = b - j, p = f * f * (3 - 2 * f), q = k * k * (3 - 2 * k), at = (m, n) => g[((n % G) + G) % G * G + (((m % G) + G) % G)]; return lerp(lerp(at(i, j), at(i + 1, j), p), lerp(at(i, j + 1), at(i + 1, j + 1), p), q); };
  const H = new Float32Array(S * S), [m, n] = FIGURES[0], P = Math.PI / 2; let volume = 0;
  for (let y = 0; y < S; y++) for (let q = 0; q < S; q++) { const i = y * S + q, X = q * u - 1, Y = y * u - 1; let e = d[i] * u;
    if (!e && Math.abs(X) > 0.58 && Math.abs(Y) > 0.58 && Math.abs(X) < 0.982 && Math.abs(Y) < 0.982) { const a = (X + 1) * P, b = (Y + 1) * P, v = Math.cos(m * a) * Math.cos(n * b) + Math.cos(n * a) * Math.cos(m * b), gx = -P * (m * Math.sin(m * a) * Math.cos(n * b) + n * Math.sin(n * a) * Math.cos(m * b)), gy = -P * (n * Math.cos(m * a) * Math.sin(n * b) + m * Math.cos(n * a) * Math.sin(m * b)); e = Math.max(0, 0.022 - Math.abs(v) / Math.max(Math.hypot(gx, gy), 0.5)); }
    if (!e) continue; e = Math.max(0, e - (no(X * 34, Y * 34) * 0.6 + no(X * 90 + 9, Y * 90) * 0.4) * 0.0062); const top = PEAK * (0.86 + 0.3 * no(X * 11 + 40, Y * 11)); H[i] = top * (1 - Math.exp((-e * 0.64) / top)); volume += H[i]; }
  return { H, S, volume, box: volume * u * u };
}
const PEAK = 0.0140;
// Pair two clouds of equal size so that total travel stays short: split both at the median, over and over.
function pair(from, to, n) {
  const ia = new Uint32Array(n), ib = new Uint32Array(n), out = new Uint32Array(n); for (let i = 0; i < n; i++) ia[i] = ib[i] = i;
  const select = (idx, P, ax, lo, hi, k) => { while (lo < hi) { const v = P[idx[(lo + hi) >> 1] * 2 + ax]; let i = lo, j = hi; while (i <= j) { while (P[idx[i] * 2 + ax] < v) i++; while (P[idx[j] * 2 + ax] > v) j--; if (i <= j) { const t = idx[i]; idx[i++] = idx[j]; idx[j--] = t; } } if (k <= j) hi = j; else if (k >= i) lo = i; else return; } };
  const stack = [[0, n, 0]];
  while (stack.length) { const [a, b, ax] = stack.pop(); if (b - a <= 6) { for (let i = a; i < b; i++) out[ia[i]] = ib[i]; continue; } const m = (a + b) >> 1; select(ia, from, ax, a, b - 1, m); select(ib, to, ax, a, b - 1, m); stack.push([a, m, 1 - ax], [m, b, 1 - ax]); }
  return out;
}

const cache = new Map(); // the matching is pure arithmetic, so a second copy of the world reuses it

export default {
  meta: { id: "chladni", name: "Sound plate", len: 3.4, hold: [0.02, B], still: 0.76 },
  theme: { ground: "#0b0a0a", ink: "#ead9bb", accent: "#c98f4e", dark: true },
  maxRatio: 2,
  async create({ renderer, el, reduced, size }) {
    el.append(h("p", "qa-sr", quotes.louder));
    await document.fonts.load('520 100px "Familjen Grotesk Variable"', quotes.louder);
    const rts = [], rt = (t) => (rts.push(t), t);
    const settle = new Pass(SETTLE, { tPrev: { value: null }, uM: { value: new THREE.Vector3() }, uSeed: { value: 1 } }, { blending: THREE.NoBlending });
    const run = (prev, mode, seed, target) => { settle.uniforms.tPrev.value = prev; settle.uniforms.uM.value.fromArray(mode); settle.uniforms.uSeed.value = seed; settle.render(renderer, target); return target; };
    // Even cover first, then figure after figure, each starting from the last.
    const start = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const x = i % SIDE, y = (i / SIDE) | 0, q = Math.sin(i * 12.9898) * 43758.5453, w = Math.sin(i * 78.233) * 12543.123; start[i * 4] = ((x + (q - Math.floor(q))) / SIDE) * 1.95 - 0.975; start[i * 4 + 1] = ((y + (w - Math.floor(w))) / SIDE) * 1.95 - 0.975; }
    const tex = (d) => { const t = new THREE.DataTexture(d, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    const t0 = tex(start); let prev = t0; const stages = FIGURES.map((m, k) => { const t = run(prev, m, k + 1, rt(floatTarget(SIDE))); prev = t.texture; return t; });
    const last = new Float32Array(N * 4); renderer.readRenderTargetPixels(stages.at(-1), 0, 0, SIDE, SIDE, last);

    const words = (portrait) => {
      const key = portrait ? "p" : "l"; if (cache.has(key)) return cache.get(key);
      const all = quotes.louder.split(" "), lines = portrait ? all.map((w) => [w]) : [all.slice(0, 2), all.slice(2, 4), all.slice(4)];
      const { H, S, volume, box } = pour(lines.map((l) => l.join(" ")), portrait ? 0.225 : 0.31, portrait ? 0.98 : 1.02);
      const out = new Float32Array(last), a = new Float32Array(N * 2), b = new Float32Array(N * 2); let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
      let k = 0, sum = H[0]; // as many grains on every spot as the sand is high there
      for (let i = 0; i < N; i++) { a[i * 2] = last[i * 4]; a[i * 2 + 1] = last[i * 4 + 1]; const want = ((i + rnd()) / N) * volume; while (sum < want && k < S * S - 1) sum += H[++k];
        const spill = H[k] < 0.0058 && rnd() < 0.13, w = spill ? Math.min(0.020, -0.0052 * Math.log(rnd() + 1e-6)) : 0.0011, q = rnd() * 6.283; b[i * 2] = ((k % S) + rnd()) / S * 2 - 1 + Math.cos(q) * w; b[i * 2 + 1] = (((k / S) | 0) + rnd()) / S * 2 - 1 + Math.sin(q) * w; }
      const to = pair(a, b, N); for (let i = 0; i < N; i++) { out[i * 4] = b[to[i] * 2]; out[i * 4 + 1] = b[to[i] * 2 + 1]; }
      const res = { out, box }; cache.set(key, res); return res;
    };
    let portrait = size()[0] < size()[1]; const first = words(portrait), text = tex(first.out);
    const depart = run(text, LEAVE, 31, rt(floatTarget(SIDE)));
    const strike = [rt(floatTarget(SIDE)), rt(floatTarget(SIDE))], caught = [rt(floatTarget(SIDE)), rt(floatTarget(SIDE))];

    // --- picture ---
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30), lamp = new THREE.Vector3(-1.75, 0.62, -1.35);
    const grainU = { tA: { value: null }, tB: { value: null }, tC0: { value: caught[0].texture }, tC1: { value: strike[0].texture }, uMode: { value: new THREE.Vector3(1, 3, 1) }, uT: { value: new THREE.Vector4() }, uTime: { value: 0 }, uBuzz: { value: reduced ? 0 : 1 }, uTouch: { value: new THREE.Vector3() }, uWrite: { value: 0 }, uHit: { value: 0 } };
    const grainVolume = (v) => (v / N) * (RES / 2) ** 2; // sand is neither made nor lost: the same volume makes every figure and the words
    const RES = 1024, pile = rt(halfTarget(RES)), pileB = rt(halfTarget(RES)), pileC = rt(halfTarget(RES, RES, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Uint8Array(N), 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); // only gl_VertexID is read
    const splat = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: grainU, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: GRAIN + `varying float vA; void main(){ vec3 r; float m; vec3 g = grainAt(uint(gl_VertexID), r, m); vA = 1. - smoothstep(.002, .012, g.z); gl_PointSize = 2.; gl_Position = vec4(g.x, g.y, 0., 1.); }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vA*.25); }` })); splat.frustumCulled = false;
    const snap = new Pass(CATCH, grainU, { blending: THREE.NoBlending });
    const splatScene = new THREE.Scene(); splatScene.add(splat);
    const blur = new Pass(`uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec4 s = texture2D(t, vUv)*.2042; s += (texture2D(t, vUv + d*1.407) + texture2D(t, vUv - d*1.407))*.3037; s += (texture2D(t, vUv + d*3.294) + texture2D(t, vUv - d*3.294))*.0922; gl_FragColor = s; }`, { t: { value: null }, d: { value: new THREE.Vector2() } }, { blending: THREE.NoBlending });

    const world = { tPile: { value: pileC.texture }, uLamp: { value: lamp }, uPower: { value: 1 }, uEye: { value: camera.position }, uPx: { value: 1 }, uHeap: { value: grainVolume(first.box) } };
    const LIGHT = /* glsl */ `uniform sampler2D tPile; uniform vec3 uLamp, uEye; uniform float uPower, uPx, uHeap;
      const vec3 WARM = vec3(1., .84, .62);
      float heap(vec2 p){ float h = uHeap*textureLod(tPile, p*.5 + .5, 1.).r; return h < .012 ? h : .012 + .0045*(1. - exp((.012 - h)/.0045)); }
      vec2 heapN(vec2 p){ vec2 e = vec2(.0036, 0.); return vec2(heap(p + e) - heap(p - e), heap(p + e.yx) - heap(p - e.yx))/.0072; }
      // light over the heaps towards the lamp; the edge of a shadow softens with the way it has come
      float over(vec2 p, float y, vec2 dir, float ty, float j, float step1){ float s = 1.; for (int i = 0; i < 9; i++) { float t = (float(i) + j)*step1 + .0012, w = .0007 + t*.075; s = min(s, 1. - smoothstep(-w, w, heap(p + dir*t) - y - t*ty)); } return s; }
      const vec3 CREAM = vec3(.93, .85, .70), TAN = vec3(.74, .58, .39), BROWN = vec3(.40, .26, .15);
      float lampFall(vec3 p){ vec3 l = uLamp - p; float d = dot(l, l); return uPower*5.2/(d + .35); }`;
    const plateMat = new THREE.ShaderMaterial({ uniforms: { ...world, uMode: grainU.uMode, uT: grainU.uT, uTime: grainU.uTime, uBuzz: grainU.uBuzz },
      vertexShader: `varying vec3 vP, vN; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = normal; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: LIGHT + MODE + NOISE2 + OUT + /* glsl */ `varying vec3 vP, vN; uniform vec3 uMode; uniform vec4 uT; uniform float uTime, uBuzz;
        float ggx(float nh, float a){ float d = nh*nh*(a*a - 1.) + 1.; return a*a/(3.14159*d*d); }
        void main(){ vec3 N = normalize(vN), V = normalize(uEye - vP), L = uLamp - vP; float dl = length(L); L /= dl; vec2 p = vP.xz; vec3 c;
          float top = step(.5, N.y), lit = 1., px = length(fwidth(p));
          if (top > .5) {
            // the plate itself shivers where it hums
            vec2 g = slope(p, uMode)*uT.y*uBuzz*.0016*sin(uTime*47.); N = normalize(vec3(-g.x, 1., -g.y));
            float scr = vn(p*vec2(420., 5.))*.6 + vn(p*vec2(900., 11.))*.4; N = normalize(N + vec3((scr - .5)*.05*smoothstep(.006, .001, px), 0., 0.));
            float ty = L.y/max(length(L.xz), .05); vec2 dir = normalize(L.xz); lit = over(p, .0003, dir, ty, h12(gl_FragCoord.xy), .0060); }
          vec3 H = normalize(L + V); float nl = max(dot(N, L), 0.), nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.), f = .06 + .94*pow(1. - vh, 5.);
          float sp = ggx(nh, .34)*.55 + ggx(nh, .13)*.10;
          c = WARM*vec3(.99, .95, .98)*lampFall(vP)*(nl*.022 + sp*f*nl*2.1); c *= 1./(1. + max(c.r, c.g)*9.); c *= lit; // the lacquer never outshines the sand
          float fr = .035 + .5*pow(1. - max(dot(N, V), 0.), 5.); vec3 R = reflect(-V, N);
          c += fr*mix(vec3(.010, .011, .013), vec3(.10, .115, .14), smoothstep(-.1, .9, -R.z*.4 + R.y*.5 + .1))*.55;
          if (top > .5) { float w = textureLod(tPile, p*.5 + .5 + vec2(0., -.006), 3.2).r; c += WARM*vec3(1., .9, .78)*lampFall(vP)*w*.0012*(.4 + 6.*fr); 
            // the body of the heap under the loose grains, seen a little displaced because it stands above the plate
            vec2 q = p + V.xz/V.y*heap(p); q = p + V.xz/V.y*heap(q); float hh = heap(q), cover = smoothstep(.0008, .0030, hh);
            if (cover > 0.) { vec2 sl = heapN(q); vec2 cell = floor(q*430.); float k = h12(cell), k2 = h12(cell + 71.); vec3 n = normalize(vec3(-sl.x + (k - .5)*.5, 1., -sl.y + (k2 - .5)*.5)); float ty = L.y/max(length(L.xz), .05), sh = over(q, hh + .0004, normalize(L.xz), ty, h12(gl_FragCoord.xy + 3.), .0050);
              vec3 tint = mix(CREAM, TAN, k*.85); vec3 b = WARM*lampFall(vP)*tint*(max(dot(n, L), 0.)*1.55*sh*(.55 + .45*k2)) + tint*vec3(.018, .020, .025); c = mix(c, b, cover); } }
          gl_FragColor = vec4(toScreen(c), 1.); }` });
    // plate with a small bevel, so its rim takes a line of light
    const sh = new THREE.Shape(), R = 0.018, E = 1 - 0.004; sh.moveTo(-E + R, -E); sh.lineTo(E - R, -E); sh.absarc(E - R, -E + R, R, -Math.PI / 2, 0); sh.lineTo(E, E - R); sh.absarc(E - R, E - R, R, 0, Math.PI / 2); sh.lineTo(-E + R, E); sh.absarc(-E + R, E - R, R, Math.PI / 2, Math.PI); sh.lineTo(-E, -E + R); sh.absarc(-E + R, -E + R, R, Math.PI, Math.PI * 1.5);
    const pg = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 10 }); pg.rotateX(Math.PI / 2); pg.computeBoundingBox(); pg.translate(0, -pg.boundingBox.max.y, 0);
    const plate = new THREE.Mesh(pg, plateMat);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2).translate(0, -0.62, 0), new THREE.ShaderMaterial({ uniforms: world, vertexShader: plateMat.vertexShader,
      fragmentShader: LIGHT + NOISE2 + OUT + /* glsl */ `varying vec3 vP, vN; void main(){ vec3 L = uLamp - vP; float t = (0. - vP.y)/L.y; vec2 q = abs(vP.xz + L.xz*t); float w = .05*t/(1. - t)*2.2 + .01, sh = 1. - (1. - smoothstep(1. - w, 1. + w, q.x))*(1. - smoothstep(1. - w, 1. + w, q.y));
        vec2 a = abs(vP.xz); float ao = smoothstep(.2, 2., length(max(a - .55, 0.)));
        float n = vn(vP.xz*vec2(3., 60.))*.5 + vn(vP.xz*vec2(9., 190.))*.5; vec3 Ln = normalize(L);
        n = vn(vP.xz*1.7 + 3.)*.5 + vn(vP.xz*6.)*.3 + vn(vP.xz*31.)*.2;
        vec3 c = vec3(.0115, .0105, .0100)*(.8 + .4*n)*vec3(1., .84, .64)*uPower*9./(dot(L, L) + .5)*Ln.y*sh*(.35 + .65*ao) + vec3(.0013, .0014, .0017);
        gl_FragColor = vec4(toScreen(c), 1.); }` }));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 32).translate(0, -0.33, 0), plateMat);

    const sand = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { ...grainU, ...world }, alphaToCoverage: true,
      vertexShader: GRAIN + LIGHT + /* glsl */ `varying vec3 vC; varying float vS;
        void main(){ vec3 r; float moving; uint id = uint(gl_VertexID); vec3 g = grainAt(id, r, moving); vec3 k = r3(id, 5u), k2 = r3(id, 6u);
          float hh = heap(g.xy); float deep = step(k.x, .45)*step(.0030, hh)*step(g.z, .0002); vec3 P = vec3(g.x, hh*mix(1., pow(k.x, .35), smoothstep(.0002, .004, hh)) + .0009 + g.z, g.y);
          vec2 s = heapN(g.xy); vec3 N = normalize(vec3(-s.x, 1., -s.y)), Q = normalize(vec3(k.y - .5, .5*k.z + .15, k2.x - .5)), L = uLamp - P; float dl = length(L); L /= dl; vec3 V = normalize(uEye - P);
          float lit = 1., ty = L.y/length(L.xz); vec2 dir = normalize(L.xz);
          lit = over(g.xy, P.y, dir, ty, k.y, .0058);
          float body = max(dot(N, L), 0.), face = max(dot(Q, L), 0.), through = pow(max(dot(-V, L), 0.), 2.);
          float gl = pow(max(dot(normalize(L + V), Q), 0.), 90.);
          vec3 tint = mix(TAN, CREAM, smoothstep(.0, .75, k2.y)); tint = mix(tint, BROWN, step(.90, k2.z)); tint = mix(tint, vec3(1., .97, .92), step(k2.z, .06));
          float sunk = mix(.5, 1., smoothstep(0., .75, k.x)); // grains deep in the heap sit in the dark
          vC = WARM*lampFall(P)*tint*lit*sunk*(body*1.7 + face*.30 + through*.2) + WARM*lampFall(P)*lit*gl*1.1 + tint*vec3(.020, .022, .027)*sunk*(.6 + .4*N.y);
          vec4 v = viewMatrix*vec4(P, 1.); gl_Position = projectionMatrix*v; float d = (.0021 + .0013*k.y)*uPx/-v.z; vS = min(1., d*d/1.2); gl_PointSize = max(d, 1.1); if (deep > .5) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: OUT + `varying vec3 vC; varying float vS; void main(){ vec2 q = gl_PointCoord - .5; float a = 1. - smoothstep(.36, .5, length(q)); gl_FragColor = vec4(toScreen(vC*(1. - .5*(q.y + .1))), a*max(vS, .35)); }` })); sand.frustumCulled = false; sand.renderOrder = 2;
        // The bow: hair against the rim, stick outside it.
    const bow = new THREE.Group(), part = (g, color, gloss, streak = 0) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...world, uCol: { value: new THREE.Color(...color) }, uG: { value: new THREE.Vector2(gloss, streak) } },
      vertexShader: `varying vec3 vP, vN, vO; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vO = position; vP = w.xyz; vN = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: LIGHT + NOISE2 + OUT + `varying vec3 vP, vN, vO; uniform vec3 uCol; uniform vec2 uG; void main(){ vec3 N = normalize(vN), V = normalize(uEye - vP), L = normalize(uLamp - vP); if (dot(N, V) < 0.) N = -N;
        vec3 H = normalize(L + V), c = uCol; vec2 hq = vec2(vO.z*520., vO.y*.8); float k = mix(.5, vn(hq), smoothstep(1.1, .35, fwidth(hq.x))); c *= mix(1., .66 + .62*k, uG.y); c *= .75 + .5*vn(vec2(vO.y*5., vO.x*60.));
        float d = max(dot(N, L), 0.), f = .04 + .96*pow(1. - max(dot(V, H), 0.), 5.), n = mix(18., 160., uG.x); vec3 R = reflect(-V, N);
        vec3 o = WARM*lampFall(vP)*(c*(d*.8 + .12*uG.y*max(dot(-V, L), 0.)) + f*(n + 8.)/25.*pow(max(dot(N, H), 0.), n)*d*uG.x); o += c*vec3(.035, .038, .045)*(.6 + .4*N.y) + uG.x*(.03 + .4*pow(1. - max(dot(N, V), 0.), 5.))*vec3(.05, .055, .07)*smoothstep(-.2, .8, R.y); gl_FragColor = vec4(toScreen(o), 1.); }` })); bow.add(m); return m; };
    const line = (n, fn) => new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => new THREE.Vector3(...fn(i / (n - 1)))));
    const stick = new THREE.TubeGeometry(line(9, (t) => [0.17 - 0.055 * Math.sin(Math.PI * t), -1.75 + 3.5 * t, 0]), 90, 0.021, 14); { const p = stick.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = lerp(1.12, 0.72, (y + 1.75) / 3.5), cx = 0.17 - 0.055 * Math.sin((Math.PI * (y + 1.75)) / 3.5); p.setX(i, cx + (p.getX(i) - cx) * k); p.setZ(i, p.getZ(i) * k); } }
    part(stick, [0.15, 0.042, 0.018], 1); part(new THREE.BoxGeometry(0.004, 3.32, 0.034, 1, 40, 1).translate(0, 0.06, 0), [0.7, 0.66, 0.58], 0.2, 1);
    const carve = (thick, bevel, draw) => { const s = new THREE.Shape(); draw(s); const g = new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 18 }); return g.translate(0, 0, -(thick - bevel * 2) / 2); };
    part(carve(0.052, 0.009, (s) => { s.moveTo(0.142, -1.73); s.lineTo(0.142, -1.44); s.bezierCurveTo(0.09, -1.45, 0.045, -1.50, 0.012, -1.50); s.lineTo(0.012, -1.70); s.quadraticCurveTo(0.02, -1.735, 0.05, -1.735); s.closePath(); }), [0.012, 0.011, 0.011], 0.9); // ebony frog
    part(carve(0.040, 0.006, (s) => { s.moveTo(0.036, -1.50); s.lineTo(0.036, -1.468); s.lineTo(-0.002, -1.468); s.lineTo(-0.002, -1.50); s.closePath(); }), [0.42, 0.40, 0.37], 1); part(new THREE.CylinderGeometry(0.021, 0.019, 0.085, 28).translate(0.172, -1.80, 0), [0.42, 0.40, 0.37], 1); // silver ferrule and screw
    part(carve(0.028, 0.007, (s) => { s.moveTo(0.180, 1.60); s.bezierCurveTo(0.182, 1.70, 0.165, 1.755, 0.10, 1.80); s.quadraticCurveTo(0.05, 1.825, 0.004, 1.830); s.lineTo(0.004, 1.700); s.bezierCurveTo(0.055, 1.705, 0.110, 1.700, 0.152, 1.60); s.closePath(); }), [0.15, 0.042, 0.018], 1); // the head, cut from the same wood as the stick
    const scene = new THREE.Scene(); scene.background = null; scene.add(table, post, plate, sand);
    // The bow has a picture of its own, so that it can fall out of focus when it is laid down.
    const aside = new THREE.Scene(), stand = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ colorWrite: false })), bowT = rt(new THREE.WebGLRenderTarget(4, 4, { samples: 4 })); const ground = new THREE.Mesh(table.geometry, stand.material); stand.renderOrder = ground.renderOrder = -1; aside.add(stand, ground, bow);
    const lens = new Pass(`uniform sampler2D t; uniform vec2 uR; uniform float uDim; varying vec2 vUv; void main(){ vec4 s = texture2D(t, vUv); for (int i = 1; i < 22; i++) { float k = float(i), a = k*2.39996; s += texture2D(t, vUv + vec2(cos(a), sin(a))*uR*sqrt(k/21.)); } s /= 22.; gl_FragColor = vec4(s.rgb*uDim, s.a); }`, { t: { value: bowT.texture }, uR: { value: new THREE.Vector2() }, uDim: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    await renderer.compileAsync(aside, camera); await renderer.compileAsync(lens.scene, lens.camera);
    await renderer.compileAsync(scene, camera); await renderer.compileAsync(splatScene, blur.camera); await renderer.compileAsync(blur.scene, blur.camera);

    let W = 1, H = 1; const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), nd = new THREE.Vector2();
    const touch = new THREE.Vector3(0, 0, 0), aim = new THREE.Vector2(), view = { yaw: 0, lx: 0 };
    const REST = { rx: -0.62, ry: 0, rz: -0.66, slide: -0.62, x: 1.03, y: 0, z: 0.1 }; let lay = 0;
    const hitNow = { on: false, t: 0, k: 0, mode: STRIKES[0], flip: 0 };
    const place = (f) => { // whole plate, low and turned, then up and close on the words
      const k = smoother(0.0, A - 0.03, f), out = smoother(B, 1, f), wide = W / H;
      const el = lerp(wide < 1 ? 44 : 33, wide < 1 ? 80 : 60, k) - out * 14, yaw = lerp(-27, 0, smoother(0.02, A - 0.02, f)) + out * 12 + view.yaw;
      const fit = wide < 1 ? 1.62 / wide : Math.max(1, 1.5 / wide), dist = (lerp(4.4, 3.44, k) - 0.10 * smooth(0.64, B, f)) * fit * (wide < 1 ? lerp(0.66, 0.335, k) : 1);
      const e = (el * Math.PI) / 180, y = (yaw * Math.PI) / 180; camera.position.set(Math.sin(y) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(y) * Math.cos(e) * dist);
      const z = wide < 1 ? 0 : lerp(0, -0.20, k); const x = wide < 1 ? -0.012 * k : 0; camera.position.z += z; camera.position.x += x; camera.lookAt(x, lerp(-0.1, 0, k), lerp(0.02, 0, k) + z); camera.updateMatrixWorld();
    };
    return {
      el,
      resize(w, hh, ratio) {
        W = w; H = hh; camera.aspect = w / hh; camera.updateProjectionMatrix(); bowT.setSize(Math.round(w * ratio), Math.round(hh * ratio)); world.uPx.value = (hh * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
        if (w < hh !== portrait) { portrait = w < hh; const now = words(portrait); text.image.data = now.out; world.uHeap.value = grainVolume(now.box); text.needsUpdate = true; run(text, LEAVE, 31, depart); }
      },
      press() {
        const pick = STRIKES[hitNow.k++ % STRIKES.length]; hitNow.flip ^= 1; snap.render(renderer, caught[hitNow.flip]); // wherever every grain is now, it leaps from there
        run(grainU.tB.value ?? text, pick, 40 + hitNow.k, strike[hitNow.flip]); grainU.tC0.value = caught[hitNow.flip].texture; grainU.tC1.value = strike[hitNow.flip].texture; hitNow.on = true; hitNow.t = 0; hitNow.mode = pick;
      },
      frame(f, time, dt, pointer) {
        const ts = [text]; let a = stages[0].texture, b = a, t = 1, mode = FIGURES[0], hum = 0.0;
        MOVES.forEach(([s, e], k) => { if (f >= s) { a = stages[k].texture; b = k + 1 < stages.length ? stages[k + 1].texture : text; t = clamp((f - s) / (e - s)); mode = FIGURES[Math.min(k + 1, FIGURES.length - 1)]; } });
        if (f > B) { a = text; b = depart.texture; t = ((f - B) / (1 - B)) * 0.85; mode = LEAVE; }
        hum = Math.sin(Math.PI * clamp(t)) ** 0.6 * (b === text ? 1 - 0.6 * t : 1); if (t <= 0 || t >= 1) hum = 0;
        let leap = 0, back = 0;
        if (hitNow.on) { // leap, ring alone, and back to the story
          hitNow.t += dt; const T = hitNow.t; leap = Math.min(1, T / 0.8); back = clamp((T - 1.5) / 1.9); if (back >= 1) hitNow.on = false;
          const ring = Math.exp(-T * 0.9) * (1 - back); if (ring > hum * 0.5) mode = hitNow.mode; hum = Math.max(hum, ring);
        }
        grainU.tA.value = a; grainU.tB.value = b; grainU.uMode.value.fromArray(mode); grainU.uWrite.value = b === text ? 1 : 0; grainU.uHit.value = hitNow.on ? 1 : 0; grainU.uT.value.set(t, reduced ? 0 : hum, leap, back); grainU.uTime.value = time % 1000;
        view.yaw = follow(view.yaw, pointer.active ? (pointer.x - 0.5) * -3.5 : 0, 2.2, dt); view.lx = follow(view.lx, pointer.active ? pointer.x - 0.5 : 0, 1.8, dt); { const k = smooth(0.42, A, f); const go = smooth(0.64, B, f); lamp.set(lerp(-1.75, -1.62, k) + go * 0.75 + view.lx * 1.1, lerp(0.62, 0.5, k), lerp(-1.35, -1.42, k) - go * 0.34); world.uPower.value = lerp(1.15, 1.38, k); }
        place(f);
        { // one stroke for every figure, then the bow is laid against the rim, where it is taken up again when the plate is struck
          let str = 0; MOVES.forEach(([p, q], k) => (str += (k % 2 ? -1 : 1) * smooth(p - 0.015, q + 0.01, f))); const T = hitNow.t; lay = smoother(0.57, 0.71, f);
          const play = hitNow.on ? smooth(0, 0.18, T) * (1 - smooth(0.9, 1.9, T)) : 0, stroke = hitNow.on ? smoother(0, 1.1, T) * (1 - smoother(1.2, 2.4, T)) : 0;
          bow.visible = W > H; bow.rotation.set(lerp(0.2, REST.rx, lay), lerp(0, REST.ry, lay), lerp(-0.24, REST.rz, lay) + play * 0.05);
          bow.position.set(0, lerp(0.1 + (str - 0.5) * 2.1, REST.slide, lay) + stroke * 0.5, 0).applyEuler(bow.rotation).add(hit.set(lerp(1.008, REST.x, lay), lerp(0, REST.y, lay), lerp(0.12, REST.z, lay)));
        }
        nd.set(pointer.x * 2 - 1, 1 - pointer.y * 2); ray.setFromCamera(nd, camera); const on = pointer.active && !reduced && ray.ray.intersectPlane(floor, hit) && Math.abs(hit.x) < 1.05 && Math.abs(hit.z) < 1.05;
        if (on) aim.set(hit.x, hit.z); const speed = Math.min(1, Math.hypot(pointer.dx, pointer.dy) * 14);
        touch.x = follow(touch.x, aim.x, 14, dt); touch.y = follow(touch.y, aim.y, 14, dt); touch.z = follow(touch.z, on ? speed : 0, speed > touch.z ? 9 : 1.6, dt); grainU.uTouch.value.copy(touch);
        const n = renderer; n.setClearColor(0x000000, 0); n.setRenderTarget(pile); n.clear(); n.render(splatScene, blur.camera);
        blur.uniforms.t.value = pile.texture; blur.uniforms.d.value.set(1 / RES, 0); blur.render(n, pileB); blur.uniforms.t.value = pileB.texture; blur.uniforms.d.value.set(0, 1 / RES); blur.render(n, pileC);
        n.setRenderTarget(null); n.clear(); n.render(scene, camera);
        if (bow.visible) { n.setRenderTarget(bowT); n.clear(); n.render(aside, camera); n.setRenderTarget(null); const k = lens.uniforms, b = lay * 5; k.uR.value.set(b / W, b / H).multiplyScalar(H / 900); k.uDim.value = 1 - 0.35 * lay; lens.render(n); }
      },
      dispose() { rts.forEach((r) => r.dispose()); t0.dispose(); text.dispose(); geo.dispose(); lens.dispose(); stand.material.dispose(); aside.traverse((o) => { if (o.isMesh && o !== stand && o !== ground) { o.geometry.dispose(); o.material.dispose(); } }); settle.dispose(); snap.dispose(); blur.dispose(); splat.material.dispose(); sand.material.dispose(); scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
    };
  },
};
