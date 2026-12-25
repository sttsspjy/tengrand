// Drawing tools for the pin screen: HDR pipeline, text raster, wake of the hand.
import * as THREE from "three";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ss5 = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const lin = (hex) => new THREE.Color(hex); // three keeps colours linear internally
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const NOISE = /* glsl */`
float h11(float p){ p = fract(p*.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx+q.yz)*q.zy); }
float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x+p.y)*p.z); }
float vn2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(h12(i), h12(i+vec2(1,0)), f.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), f.x), f.y); }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm2(vec2 p){ return vn2(p)*.5 + vn2(p*2.03+17.)*.25 + vn2(p*4.01+31.)*.125 + vn2(p*8.1+7.)*.0625; }
`;
// GGX with a small-light approximation, metals and dielectrics.
export const BRDF = /* glsl */`
float D_ggx(float nh, float a){ float a2 = a*a, d = nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
float V_sm(float nv, float nl, float a){ float k = a*.5; return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); }
vec3 F_s(vec3 f0, float vh){ return f0 + (1.-f0)*pow(1.-vh, 5.); }
`;

const FSQ = new THREE.BufferGeometry();
FSQ.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export const FSV = `out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;

export function shader(vs, fs, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: `layout(location=0) out vec4 outColor;\n${fs}`, uniforms, ...extra });
}
export class Pass {
  constructor(fs, uniforms, extra = {}) {
    this.mat = shader(FSV, `in vec2 vUv;\n${fs}`, uniforms, { depthTest: false, depthWrite: false, ...extra });
    this.u = uniforms;
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(FSQ, this.mat); m.frustumCulled = false; this.scene.add(m);
    this.cam = new THREE.Camera();
  }
  render(renderer, target) { renderer.setRenderTarget(target); renderer.render(this.scene, this.cam); }
  dispose() { this.mat.dispose(); }
}
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });

// opaque (MSAA, linear HDR) -> lens blur, tone, grade and dither in one pass
export class Pipeline {
  constructor(renderer, { taps, lean, samples }) {
    this.r = renderer; this.samples = samples; this.type = lean ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : {};
    this.grade = new Pass(/* glsl */`
      uniform sampler2D tC; uniform vec2 uPx, uTilt; uniform float uAp, uMax, uMin, uExp, uFilm, uCon, uSat, uVig, uSeed, uGrain, uAspect; uniform vec3 uLift, uGain; uniform vec2 uVigC;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 neutral(vec3 c){ float s = .76, d = .15; float x = min(c.r, min(c.g, c.b)); float o = x < .08 ? x - 6.25*x*x : .04; c -= o;
        float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float e = 1.-s; float n = 1.-e*e/(p+e-s); c *= n/p; float g = 1.-1./(d*(p-n)+1.); return mix(c, vec3(n), g); }
      vec3 film(vec3 c){ return (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); }
      vec3 enc(vec3 c){ return mix(12.92*c, 1.055*pow(max(c, 1e-5), vec3(1./2.4))-.055, step(.0031308, c)); }
      // The bed is flat, so how far a pixel is out of focus follows from its height in the picture alone.
      vec3 lens(){
        float z = uTilt.x/(uTilt.x - uTilt.y*(vUv.y*2.-1.)), r = max(min(abs(uAp*(1. - 1./z)), uMax), uMin); vec3 sum = texture(tC, vUv).rgb;
        float w = 1., turn = 6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); // turned per pixel, or bright edges leave rings
        for (int i = 0; i < ${taps}; i++) { float a = float(i)*2.3999632 + turn; sum += texture(tC, 1. - abs(1. - abs(vUv + vec2(cos(a), sin(a))*sqrt((float(i)+.5)/${taps}.)*r*uPx))).rgb; w++; } // mirrored at the picture edge
        return sum/w; }
      void main(){
        vec3 c = lens()*uExp;
        vec2 q = (vUv-uVigC)*vec2(uAspect, 1.); c *= 1. - uVig*smoothstep(.25, 1.15, length(q));
        c = mix(neutral(c), film(c*.62), uFilm);
        c = enc(clamp(c, 0., 1.));
        float l = dot(c, vec3(.2126,.7152,.0722));
        c = mix(vec3(l), c, uSat); c += uCon*c*(1.-c)*(2.*c-1.); c = c*uGain + uLift*(1.-c)*(1.-c);
        vec2 s = gl_FragCoord.xy + uSeed; float t = h(s) + h(s+57.3) - 1.;
        c += t*uGrain*4.*l*(1.-l) + t/255.;
        outColor = vec4(c, 1.);
      }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uTilt: { value: new THREE.Vector2(1, 0) }, uAp: { value: 0 }, uMax: { value: 10 }, uMin: { value: 0 }, uExp: { value: 1 }, uFilm: { value: 0 }, uCon: { value: .2 }, uSat: { value: 1 }, uVig: { value: 0 }, uVigC: { value: new THREE.Vector2(.5, .5) }, uSeed: { value: 0 }, uGrain: { value: .008 }, uAspect: { value: 1.6 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) } });
  }
  // over: how much larger than the canvas the scene is drawn
  resize(w, h, over = 1) { this.main?.dispose(); this.w = w; this.h = h; this.grade.u.uMin.value = Math.max(0.75, over * 0.5); this.main = rt(w, h, { ...this.type, samples: this.samples, depthBuffer: true }); }
  render(s) {
    const { r, main, grade } = this, L = s.look, g = grade.u;
    r.setRenderTarget(main); r.setClearColor(L.clear ?? 0x000000, 1); r.clear(); r.render(s.scene, s.camera);
    g.tC.value = main.texture; g.uPx.value.set(1 / this.w, 1 / this.h); g.uTilt.value.fromArray(L.tilt); g.uAp.value = L.aperture * this.h; g.uMax.value = Math.min(16, L.maxBlur * this.h);
    g.uExp.value = L.exposure ?? 1; g.uFilm.value = L.film ?? 0; g.uCon.value = L.contrast ?? .2; g.uSat.value = L.sat ?? 1; g.uVig.value = L.vignette ?? 0; g.uGrain.value = L.grain ?? .008; g.uAspect.value = this.w / this.h;
    g.uLift.value.fromArray(L.lift ?? [0, 0, 0]); g.uGain.value.fromArray(L.gain ?? [1, 1, 1]); g.uVigC.value.fromArray(L.vigC ?? [.5, .5]);
    grade.render(r, null);
  }
  dispose() { this.main?.dispose(); this.grade.dispose(); }
}

// The hand: a map over the scene's own plane. rg = direction it was brushed, b = pressure, fading slowly.
export class Wake {
  constructor(w, h, { radius = .06, fade = 1.4, fadeB = null, gain = 1 } = {}) {
    this.a = rt(w, h); this.b = rt(w, h); this.o = { radius, fade, fadeB: fadeB ?? fade, gain };
    this.p = null; this.on = 0; this.clean = false; this.idle = 9;
    this.pass = new Pass(/* glsl */`
      uniform sampler2D tP; uniform vec4 uSeg; uniform vec2 uKeep; uniform float uR, uAsp, uAdd;
      void main(){ vec4 v = texture(tP, vUv); v.rg *= uKeep.x; v.b *= uKeep.y;
        vec2 as = vec2(uAsp, 1.), p = vUv*as, a = uSeg.xy*as, b = uSeg.zw*as, ab = b-a; float L = length(ab);
        float t = clamp(dot(p-a, ab)/max(dot(ab,ab), 1e-8), 0., 1.); float d = length(p-a-ab*t)/uR;
        float k = exp(-d*d*2.2)*smoothstep(0., uR*.16, L)*uAdd;
        vec2 dir = ab/max(L, 1e-6);
        v.rg = mix(v.rg, dir, k*.75); v.b = mix(v.b, 1., k*.6);
        outColor = v; }`, { tP: { value: null }, uSeg: { value: new THREE.Vector4() }, uKeep: { value: new THREE.Vector2() }, uR: { value: radius }, uAsp: { value: w / h }, uAdd: { value: 0 } });
    this.tex = { value: this.a.texture };
  }
  // x, y in map space 0..1, or null when the pointer is away
  step(renderer, x, y, dt) {
    const u = this.pass.u;
    if (!this.clean) { for (const t of [this.a, this.b]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); } this.clean = true; }
    let add = 0;
    if (x == null) { this.p = null; }
    else {
      if (!this.p) this.p = { x, y, sx: x, sy: y };
      const p = this.p; const nx = damp(p.sx, x, 11, dt), ny = damp(p.sy, y, 11, dt);
      u.uSeg.value.set(p.sx, p.sy, nx, ny); if (Math.hypot(nx - p.sx, ny - p.sy) > 1e-5) { add = this.o.gain; this.idle = 0; }
      p.sx = nx; p.sy = ny;
    }
    this.idle += dt; if (this.idle > this.o.fade * 9) return;
    u.uAdd.value = add; u.uR.value = this.o.radius; u.uKeep.value.set(Math.exp(-dt / this.o.fade), Math.exp(-dt / this.o.fadeB)); u.tP.value = this.a.texture;
    this.pass.render(renderer, this.b); [this.a, this.b] = [this.b, this.a]; this.tex.value = this.a.texture;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.pass.dispose(); }
}

// Pointer to a point on the plane y = h of a scene.
const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
export function onPlane(camera, pointer, h = 0) { ndc.set(pointer.x * 2 - 1, 1 - pointer.y * 2); ray.setFromCamera(ndc, camera); pl.constant = -h; return ray.ray.intersectPlane(pl, hit); }

// Sets a sentence in lines of so many words each.
export const setLines = (sentence, counts) => { const w = sentence.split(" "); return counts.map((n, i) => (i === counts.length - 1 ? w.splice(0) : w.splice(0, n)).join(" ")); };

// Lines of text on a canvas. Returns { canvas, ctx, w, h } with the ink box centred.
export function textCanvas(lines, { font, size, leading, track = 0, stretchY = 1, pad = 0, align = "left", stretch = "normal" }) {
  const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
  const set = () => { x.font = font.replace("$", size); x.fontStretch = stretch; x.letterSpacing = `${track * size}px`; }; set();
  const m = lines.map((l) => x.measureText(l)), left = Math.max(...m.map((q) => q.actualBoundingBoxLeft)), W = Math.max(...m.map((q) => q.actualBoundingBoxRight)) + left;
  const asc = m[0].actualBoundingBoxAscent, desc = m.at(-1).actualBoundingBoxDescent, H = asc + desc + (lines.length - 1) * leading * size;
  c.width = Math.ceil(W + pad * 2); c.height = Math.ceil(H * stretchY + pad * 2);
  set(); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#fff";
  x.setTransform(1, 0, 0, stretchY, pad, pad);
  lines.forEach((l, i) => { const w = m[i].actualBoundingBoxRight + m[i].actualBoundingBoxLeft; const ox = align === "center" ? (W - w) / 2 + m[i].actualBoundingBoxLeft : m[i].actualBoundingBoxLeft; x.fillText(l, ox, asc + i * leading * size); });
  return { canvas: c, ctx: x, w: c.width, h: c.height };
}
