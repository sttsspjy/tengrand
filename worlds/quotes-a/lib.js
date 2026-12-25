import * as THREE from "three";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smoother = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
/** Frame-rate independent easing towards a target. */
export const follow = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

/** Display transform shared by the four scenes: soft shoulder that keeps hue, sRGB, one step of triangular dither. */
export const OUT = /* glsl */ `
  uvec3 pcg(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
  vec3 rnd3(uvec3 s){ return vec3(pcg(s)) / 4294967295.; }
  vec3 shoulder(vec3 c){ float p = max(c.r, max(c.g, c.b)); if (p < .72) return c; float n = 1. - .0784 / (p - .72 + .28); c *= n / p; return mix(vec3(n), c, 1. / (.12*(p - n) + 1.)); }
  vec3 toScreen(vec3 c){ c = shoulder(max(c, 0.)); c = mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4)) - .055, step(.0031308, c));
    vec3 t = rnd3(uvec3(gl_FragCoord.xy, 7u)) + rnd3(uvec3(gl_FragCoord.xy, 19u)) - 1.; return c + t / 255.; }`;

/** h12 after Dave Hoskins' "Hash without Sine" (MIT); value noise built on it. */
export const NOISE2 = /* glsl */ `
  float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); return mix(mix(h12(i), h12(i + vec2(1,0)), f.x), mix(h12(i + vec2(0,1)), h12(i + vec2(1,1)), f.x), f.y); }`;

const tri = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export const FULL = `varying vec2 vUv; void main(){ vUv = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

/** One full-screen pass. */
export class Pass {
  constructor(fragmentShader, uniforms, extra = {}) {
    this.material = new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.uniforms = this.material.uniforms;
    this.mesh = new THREE.Mesh(tri, this.material); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.camera = new THREE.Camera();
  }
  render(renderer, target = null) { renderer.setRenderTarget(target); renderer.render(this.scene, this.camera); renderer.setRenderTarget(null); }
  dispose() { this.material.dispose(); }
}
export const floatTarget = (w, h = w, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...o });
export const halfTarget = (w, h = w, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

export const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
