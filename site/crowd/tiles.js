// The paving, drawn once per tile and kept. Works like a map: tiles for the part in view, a coarse picture of the whole square underneath,
// and tiles for the next places made a few at a time while there is time to spare.
import * as THREE from "three";
import { paveFrag } from "./gl.js";
import { groundAt } from "./formations.js";

const PX = 256, EDGE = 4, IN = PX - 2 * EDGE, MOST = 1200;

export class Paving {
  // tune(x, z, uniforms, far) sets the light and the quiet zones for the place around that point
  constructor(renderer, U, { density, layers, farRect, tune }) {
    this.r = renderer; this.tune = tune; this.layers = Math.min(layers, renderer.capabilities.isWebGL2 ? renderer.getContext().getParameter(renderer.getContext().MAX_ARRAY_TEXTURE_LAYERS) : 256); this.farRect = farRect; this.lists = new Map();
    this.rt = new THREE.WebGLArrayRenderTarget(PX, PX, this.layers, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const [x, z, w, h] = farRect ?? [0, 0, 1, 1]; if (farRect) this.far = new THREE.WebGLRenderTarget(2048, Math.round((2048 * h) / w / 16) * 16, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
    this.u = { uTile: { value: new THREE.Vector4() }, uFrom: { value: new THREE.Vector3(0, 1, 0) }, uPx: { value: 0.05 }, uEye: { value: new THREE.Vector4() }, uFrame: { value: new THREE.Vector3() }, uQuiet: { value: [new THREE.Vector4(), new THREE.Vector4()] } };
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, vertexShader: `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: paveFrag, depthTest: false, depthWrite: false });
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new THREE.Mesh(q, this.mat); m.frustumCulled = false; this.scene.add(m);
    U.tTile = { value: this.rt.texture }; if (farRect) { U.tFar = { value: this.far.texture }; U.uFarR = { value: new THREE.Vector4(x, z, w, h) }; } U.uSpan = { value: 1 }; U.uTex = { value: new THREE.Vector3(IN / PX, EDGE / PX, 0) }; this.uSpan = U.uSpan;
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute("iT", this.inst); g.instanceCount = 0;
    this.reset(density);
  }
  reset(density) { this.span = this.uSpan.value = IN / density; this.at = new Map(); this.key = new Array(this.layers).fill(null); this.used = new Float64Array(this.layers); this.free = this.layers; this.tick = 1; this.lists.clear(); this.idle = null; }
  // the tiles a camera sees, nearest to the middle first
  view(cam, aspect, m = 0.02) {
    const c = [groundAt(cam, aspect, -m, -m), groundAt(cam, aspect, 1 + m, -m), groundAt(cam, aspect, 1 + m, 1 + m), groundAt(cam, aspect, -m, 1 + m)], s = this.span, out = [], z0 = Math.floor(c[0][1] / s), z1 = Math.floor(c[2][1] / s);
    const side = (z, a, b) => { const t = Math.min(1, Math.max(0, (z - a[1]) / (b[1] - a[1]))); return a[0] + (b[0] - a[0]) * t; };
    for (let j = z0; j <= z1; j++) { const l = Math.min(side(j * s, c[0], c[3]), side((j + 1) * s, c[0], c[3])), r = Math.max(side(j * s, c[1], c[2]), side((j + 1) * s, c[1], c[2])); for (let i = Math.floor(l / s); i <= Math.floor(r / s); i++) out.push({ i, j, id: i * 4096 + j, d: ((i + 0.5) * s - cam.x) ** 2 + ((j + 0.5) * s - cam.z) ** 2 }); }
    return out.sort((p, q) => p.d - q.d);
  }
  // the tiles whose middle passes the test, the best first; test(x, z) gives a rank or nothing
  pick(cx, cz, r, most, test) {
    const s = this.span, out = []; for (let j = Math.floor((cz - r) / s); j <= (cz + r) / s; j++) for (let i = Math.floor((cx - r) / s); i <= (cx + r) / s; i++) { const d = test((i + 0.5) * s, (j + 0.5) * s); if (d != null) out.push({ i, j, id: i * 4096 + j, d }); }
    return out.sort((p, q) => p.d - q.d).slice(0, most);
  }
  bake({ i, j, id }) {
    let l = -1; if (this.free > 0) l = this.layers - this.free--; else { l = 0; for (let k = 1; k < this.layers; k++) if (this.used[k] < this.used[l]) l = k; if (this.used[l] >= this.tick) return false; this.at.delete(this.key[l]); this.idle = null; }
    const s = this.span, e = (EDGE / IN) * s; this.key[l] = id; this.at.set(id, l); this.used[l] = this.tick;
    this.tune((i + 0.5) * s, (j + 0.5) * s, this.u); this.u.uTile.value.set(i * s - e, j * s - e, s + 2 * e, s + 2 * e); this.u.uPx.value = s / IN; this.r.setRenderTarget(this.rt, l); this.r.render(this.scene, this.cam); return true;
  }
  bakeFar() { const [x, z, w, h] = this.farRect; this.tune(x + w / 2, z + h / 2, this.u, true); this.u.uTile.value.set(x, z, w, h); this.u.uPx.value = w / 2048; this.r.setRenderTarget(this.far); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); }
  // Makes the missing tiles of a list, at most `budget`; returns what is left of the budget, or -1 when there is no room.
  fill(list, budget) {
    for (const q of list) { const l = this.at.get(q.id); if (l !== undefined) this.used[l] = this.tick; }
    for (const q of list) if (!this.at.has(q.id)) { if (budget <= 0) return 0; if (!this.bake(q)) return -1; budget--; }
    return budget;
  }
  // Sets the instances for this camera. Returns the budget that was not needed.
  show(cam, aspect, budget, list = this.view(cam, aspect)) {
    this.tick++; const a = this.inst.array, left = this.fill(list, budget), n = Math.min(MOST, list.length);
    for (let q = 0; q < n; q++) { const { i, j, id } = list[q]; a[q * 3] = i * this.span; a[q * 3 + 1] = j * this.span; a[q * 3 + 2] = this.at.get(id) ?? -1; }
    this.geo.instanceCount = n; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 3); this.inst.needsUpdate = true; return left;
  }
  // Works ahead on camera positions that come later, the nearest first. stops: [[name, camera]]. True when everything that fits is made.
  later(stops, aspect, budget, fresh) {
    const name = stops[0]?.[0]; if (this.idle === name) return true; if (fresh) this.tick++;
    for (const [id, cam] of stops) { let l = this.lists.get(id); if (!l) this.lists.set(id, (l = Array.isArray(cam) ? cam : this.view(cam, aspect))); budget = this.fill(l, budget); if (budget < 0) break; if (budget === 0) return false; }
    this.idle = name; return true;
  }
  dispose() { this.rt.dispose(); this.far?.dispose(); this.mat.dispose(); this.geo.dispose(); }
}
