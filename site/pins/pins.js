// Pin screen. A bed of polished pins; a hand presses up from below; as it sinks, the sentence rises where the finger tips were and spreads.
import * as THREE from "three";
import { BRDF, NOISE, Pass, Wake, clamp, damp, lerp, onPlane, rng, setLines, rt, shader, ss, textCanvas } from "./gfx.js";
import { fieldAside } from "./aside.js";

const PITCH = 27 * Math.PI / 180, FOV = 13, ROW = Math.sqrt(3) / 2; // one unit = distance between pins

// A pin: straight shaft, small rounded shoulder, shallow dome.
function pinGeometry(seg = 8) {
  const prof = [[0.4, -13, 1, 0], [0.4, -0.14, 0.94, 0.34], [0.27, 0.02, 0.48, 0.877], [0, 0.09, 0, 1]], pos = [], nor = [], idx = [];
  prof.forEach(([r, y, nr, ny]) => { for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * r, y, s * r); nor.push(c * nr, ny, s * nr); } });
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) { if (!k && Math.max(Math.sin((i / seg) * Math.PI * 2), Math.sin(((i + 1) / seg) * Math.PI * 2)) < -0.3) continue; /* the back of a shaft is never seen */ const a = k * seg + i, b = k * seg + ((i + 1) % seg), c = a + seg, d = b + seg; idx.push(a, c, b); if (k < prof.length - 2) idx.push(b, c, d); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// The hand that presses up: round bones from joint to joint, melted together. x, y, height, radius. One unit is wrist to finger tip.
const HAND = [
  [[-0.150, 0.050, 0.034, 0.056], [-0.186, 0.250, 0.052, 0.049], [-0.200, 0.362, 0.074, 0.043], [-0.203, 0.452, 0.096, 0.037]],
  [[-0.052, 0.080, 0.038, 0.058], [-0.062, 0.300, 0.054, 0.051], [-0.062, 0.428, 0.080, 0.045], [-0.055, 0.528, 0.104, 0.039]],
  [[0.045, 0.066, 0.034, 0.055], [0.076, 0.272, 0.050, 0.048], [0.092, 0.392, 0.076, 0.042], [0.098, 0.486, 0.098, 0.036]],
  [[0.132, 0.012, 0.028, 0.048], [0.186, 0.170, 0.042, 0.041], [0.214, 0.262, 0.062, 0.036], [0.230, 0.340, 0.082, 0.031]],
  [[-0.105, -0.250, 0.026, 0.086], [-0.215, -0.115, 0.050, 0.068], [-0.306, -0.010, 0.066, 0.051], [-0.362, 0.078, 0.086, 0.041]],
  [[-0.060, -0.310, 0.000, 0.076], [-0.150, 0.050, 0.030, 0.056]], [[-0.020, -0.320, 0.000, 0.076], [-0.052, 0.080, 0.032, 0.056]], [[0.030, -0.320, 0.000, 0.076], [0.045, 0.066, 0.030, 0.054]],
  [[0.000, -0.290, 0.022, 0.080], [0.010, -0.060, 0.018, 0.068]], [[0.080, -0.270, 0.020, 0.078], [0.120, -0.090, 0.028, 0.066], [0.132, 0.012, 0.026, 0.050]], [[-0.045, -0.330, -0.010, 0.080], [-0.050, -1.300, -0.010, 0.100]], [[0.050, -0.330, -0.010, 0.080], [0.070, -1.300, -0.010, 0.100]],
].flatMap((c) => c.slice(1).map((b, i) => [c[i], b]));
const TIPS = [3, 6, 9, 12].map((i) => HAND[i - 1][1]), BOX = [-0.55, -1.3, 0.45, 0.65]; // finger tips; the ground the hand map covers

export function pins({ renderer, reduced, weak }, sentence) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 10, 2000), geo0 = pinGeometry(weak ? 6 : 8);
  const wake = new Wake(320, 320, { radius: 0.07, fade: 1.5, gain: 1 });
  const VM = weak ? rt(384, 384) : rt(640, 640);
  const HM = rt(weak ? 640 : 1024, weak ? 640 : 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  let inside, reach = 1, tall = null, mesh = null, geo = null, W = 1, H = 1, view = 200;
  const map = new THREE.Vector4(0, 0, 1, 1); // centre and size of the height map on the plane
  const HT = rt(400, 780), hand = new Pass(/* glsl */`
    uniform vec4 uA[${HAND.length}], uB[${HAND.length}];
    float bones(vec3 p){ float d = 9.; for (int i = 0; i < ${HAND.length}; i++) { vec3 a = uA[i].xyz, b = uB[i].xyz-a; float t = clamp(dot(p-a, b)/dot(b, b), 0., 1.); float e = length(p-a-b*t) - mix(uA[i].w, uB[i].w, t); float h = max(.034-abs(d-e), 0.)/.034; d = min(d, e) - h*h*.0085; } return d; }
    void main(){ vec2 q = mix(vec2(${BOX[0]}, ${BOX[1]}), vec2(${BOX[2]}, ${BOX[3]}), vUv); float z = .20; for (int i = 0; i < 26; i++) { z -= bones(vec3(q, z))*.85; if (z < -.1) break; } outColor = vec4(max(z, -.02), 0., 0., 1.); }`, { uA: { value: HAND.map(([a]) => new THREE.Vector4(...a)) }, uB: { value: HAND.map(([, b]) => new THREE.Vector4(...b)) } });
  const height = new Pass(/* glsl */`
    uniform sampler2D tText, tWake, tHand; uniform vec4 uMap, uTxt; uniform float uRise, uHand, uTime, uScale, uCalm; uniform vec3 uPtr; uniform float uReach;
    ${NOISE}
    vec2 toHand(vec2 p){ vec2 q = vec2(p.x, -p.y*${Math.sin(PITCH).toFixed(4)})/uScale; float a = -.15; return mat2(cos(a), -sin(a), sin(a), cos(a))*q + vec2(-.02, .12); }
    void main(){
      vec2 p = (vUv-.5)*uMap.zw + uMap.xy;
      float h = 0.;
      // the hand comes up through the bed: finger tips first, then the ball of the thumb and the palm, and sinks the same way
      vec2 q = toHand(p);
      if (uHand > .001) { vec2 k = (q - vec2(-0.55, -1.3))/vec2(1.0, 1.95); float z = k.x > 0. && k.x < 1. && k.y < 1. ? textureLod(tHand, vec2(k.x, max(k.y, .002)), 0.).r : 0.; float e = z - .152*(1.-uHand); h = max(0., e*.5 + .5*sqrt(e*e + .00006) - .0016)*uScale*.96; }
      vec2 tuv = (p - uTxt.xy)/uTxt.zw + .5;
      float sd = -9.; if (tuv.x > 0. && tuv.x < 1. && tuv.y > 0. && tuv.y < 1.) sd = texture(tText, tuv).r;
      // the words start where the finger tips were and spread from there
      float row = clamp((p.y-uTxt.y)/uTxt.w*3.6 + 1., 0., 2.); // 0 is the first line, 2 the last
      float near = 9.; ${TIPS.map((t) => `near = min(near, length(q - vec2(${t[0].toFixed(3)}, ${t[1].toFixed(3)})));`).join(" ")}
      float lag = clamp((near - .05)*.42, 0., .40) + row*.42 + (vn2(p*.05)-.5)*.10;
      float r = smoothstep(0., 1., clamp((uRise*1.72 - .02 - max(lag, 0.))/.48, 0., 1.));
      float swell = sin(p.x*.050 - p.y*.021 - uTime*.55 + 1.2*vn2(p*.02));
      // each stroke is crowned: highest along its middle, so its shoulders turn through the light
      float up = r*(4.4 + 1.5*swell)*(.62 + .38*smoothstep(.1, 1.9, sd));
      // breathing of whatever is underneath
      h += uCalm*(.55*sin(p.x*.028 + uTime*.42)*sin(p.y*.021 - uTime*.33 + 1.) + .35*sin(p.x*.05 - p.y*.03 - uTime*.5));
      // the visitor's hand: a soft push and the wake it leaves
      vec4 wk = texture(tWake, vUv);
      float d = length((p-uPtr.xy)*vec2(1., ${Math.sin(PITCH).toFixed(3)}));
      float hand = 2.7*uPtr.z*exp(-d*d/uReach) + 2.2*smoothstep(0., 1., wk.b);
      float top = h + max(0., up - max(h, 0.)*.75);
      // the visitor lifts letters and ground together, so a word rides over the hand and stays a word
      h += hand; top += hand*mix(1., .86, r);
      outColor = vec4(mix(h, top, smoothstep(-.35, .35, sd)), h, top, 1.);
    }`, { tHand: { value: HT.texture }, tText: { value: null }, tWake: wake.tex, uMap: { value: map }, uTxt: { value: new THREE.Vector4() }, uRise: { value: 0 }, uHand: { value: 0 }, uTime: { value: 0 }, uScale: { value: 100 }, uCalm: { value: 1 }, uPtr: { value: new THREE.Vector3() }, uReach: { value: 300 } });
  const U = { tH: { value: HM.texture }, tV: { value: VM.texture }, uMap: { value: map }, uL: { value: new THREE.Vector4() }, uL2: { value: new THREE.Vector3() }, uKey: { value: new THREE.Color() }, uView: { value: new THREE.Vector4() }, uHpx: { value: 900 }, uBand: { value: new THREE.Vector4(0, 1, .2, 100) } };
  const lampMap = new Pass(/* glsl */`
    uniform sampler2D tH; uniform vec4 uMap, uL;
    float H(vec2 p, float l){ return textureLod(tH, (p-uMap.xy)/uMap.zw+.5, l).r; }
    // how much of the lamp a point at height y sees over its neighbours
    float seen(vec2 p, float y){
      vec3 l = vec3(uL.x-p.x, uL.y-y, uL.z-p.y*.4); vec2 dir = l.xz; float len = length(dir); dir /= len; float slope = max(l.y, 1.)/len, o = 1.;
      float t = 1.2; for (int i = 0; i < 16; i++) { float hh = H(p+dir*t, max(0., log2(t*.55))); o = min(o, .5 + (y + slope*t - hh)/(.16*t + .35)); t *= 1.23; }
      return smoothstep(0., 1., o);
    }
    void main(){ vec2 p = (vUv-.5)*uMap.zw + uMap.xy; float h = H(p, 0.); outColor = vec4(seen(p, h+.1), seen(p, h-1.8), 0., 1.); }`, { tH: U.tH, uMap: U.uMap, uL: U.uL });
  const mat = shader(/* glsl */`
    in vec4 aPos; uniform sampler2D tH, tV; uniform vec4 uMap, uL, uView; uniform float uHpx;
    uniform vec4 uBand; out vec3 vP, vN; out vec4 vA; out vec2 vB; out float vPx, vR;
    float H(vec2 p, float l){ return textureLod(tH, (p-uMap.xy)/uMap.zw+.5, l).r; }
    void main(){
      vec4 hm = textureLod(tH, (aPos.xy-uMap.xy)/uMap.zw+.5, 0.); float h = mix(hm.g, hm.b, aPos.w) + (aPos.z-.5)*.10*smoothstep(-.4, 1.6, hm.g + 3.*aPos.w*step(.4, hm.b)); // a pin is in a letter or it is not
      vec4 c0 = projectionMatrix*viewMatrix*vec4(aPos.x, h, aPos.y, 1.);
      vec3 q = position; if (q.y < -1.) q.y = -1.4 - max(h, 0.); // the shaft only goes as deep as one can see
      q.xz *= 1. + .20*smoothstep(8., 5., uHpx*projectionMatrix[1][1]*.5/c0.w);
      vec3 p = q + vec3(aPos.x, h, aPos.y);
      vec4 c = projectionMatrix*viewMatrix*vec4(p, 1.); gl_Position = c;
      vPx = uHpx*projectionMatrix[1][1]*.5/c.w; vP = p; vN = normal; vR = aPos.z;
      float around = H(aPos.xy, 3.1), wide = H(aPos.xy, 5.);
      vec2 vis = textureLod(tV, (aPos.xy-uMap.xy)/uMap.zw+.5, 0.).rg; float top = vis.x, low = vis.y;
      vA = vec4(position.y > -1. ? top : low, h, around, wide);
      // a narrow lamp: one bright band crosses the bed, the rest stays grey; the far end of the bed is out of the light
      float band = (aPos.x-uBand.x)/uBand.y; vB = vec2(uBand.z + exp(-band*band) + .16*exp(-band*band*.18), mix(1., .10, smoothstep(uBand.w*.25, uBand.w*1.2, -aPos.y)));
    }`, /* glsl */`
    in vec3 vP, vN; in vec4 vA; in vec2 vB; in float vPx, vR;
    uniform vec4 uL; uniform vec3 uL2, uKey;
    ${BRDF}
    // nearest point on a tube lamp lying along z
    vec3 tube(vec3 c, float half_, vec3 r, float off, out float dist){
      vec3 L0 = c - vec3(0,0,half_) - vP, ld = vec3(0,0,2.*half_);
      float t = clamp((dot(r,L0)*dot(r,ld)-dot(L0,ld))/max(dot(ld,ld)-pow(dot(r,ld),2.), 1e-3), 0., 1.);
      vec3 l = L0 + ld*t; dist = length(l); return l/dist; }
    void main(){
      vec3 n = normalize(vN), v = normalize(cameraPosition-vP), r = reflect(-v, n);
      float far = smoothstep(9., 4., vPx);           // pins that are only a few pixels wide get a wider highlight, so nothing sparkles
      float rough = mix(.30, .58, far) + (vR-.5)*.05*smoothstep(.4, 2., vP.y), a = rough*rough, nv = max(dot(n,v), .04);
      vec3 f0 = vec3(.71,.675,.63);
      float d; vec3 l = tube(uL.xyz, uL.w, r, 0., d), h = normalize(l+v);
      float nl = max(dot(n,l),0.);
      vec3 c = min(D_ggx(max(dot(n,h),0.), a)*V_sm(nv, nl, a), 9.)*nl*F_s(f0, max(dot(v,h),0.))*uKey*vB.x*vA.x;
      // the lamp is flagged just above the bed: only what rises enters the light
      float sheet = mix(.05, 1., smoothstep(.4, 4.0, vP.y)); c *= sheet*mix(.26, 1., smoothstep(.1, .5, n.y));
      // second, much weaker lamp on the far right gives the shafts their other edge
      vec3 l2 = normalize(uL2 - vP), h2 = normalize(l2+v); float nl2 = max(dot(n,l2),0.);
      c += D_ggx(max(dot(n,h2),0.), .13)*V_sm(nv, nl2, .13)*nl2*f0*vec3(.36,.50,.74)*mix(1.5, .8, far)*mix(.34, 1., smoothstep(.5, 3., vP.y));
      // the dark room: a dim window behind and above, black everywhere else
      float win = smoothstep(.42, .62, r.y)*smoothstep(.98, .80, r.y)*smoothstep(.75, .35, abs(r.x+.1))*smoothstep(.2, -.2, r.z);
      vec3 room = vec3(.008,.010,.014) + vec3(.050,.062,.085)*smoothstep(-.1, 1., r.y) + vec3(.46,.52,.62)*win*mix(.10, 1., smoothstep(.4, 4., vP.y)); c += room*f0*.62;
      // depth: light does not get down between the pins
      float below = vA.y - vP.y; float shut = max(0., vA.z - vP.y);
      float ao = exp(-shut*.34)*mix(1., .75, smoothstep(.0, .3, below)*step(abs(n.y), .3));
      ao *= mix(.62, 1.25, smoothstep(-1.2, 1.8, vA.y - vA.w));
      outColor = vec4(c*ao*vB.y, 1.);
    }`, U);

  // the sentence as distances to the edge of its strokes, one set for wide and one for upright windows
  const sets = {}, build = (isTall) => (sets[isTall] ??= (async () => {
    const lines = setLines(sentence, [1, 2, 1]), em = isTall ? 20 : 25, K = 5, pad = 30;
    const tx = textCanvas(lines, { font: '700 $px "Archivo Variable"', size: em * K, leading: isTall ? 0.96 : 0.97, track: isTall ? 0.012 : 0.004, stretch: isTall ? "extra-condensed" : "normal", stretchY: (isTall ? 1.5 : 1) / Math.sin(PITCH), pad, align: "center" });
    const { w, h } = tx, o = await fieldAside(tx.ctx.getImageData(0, 0, w, h).data, w, h), half = new Uint16Array(w * h); for (let i = 0; i < o.length; i++) half[i] = THREE.DataUtils.toHalfFloat(clamp((o[i] /= K), -20, 20));
    const sdf = new THREE.DataTexture(half, w, h, THREE.RedFormat, THREE.HalfFloatType); sdf.minFilter = sdf.magFilter = THREE.LinearFilter; sdf.unpackAlignment = 2; sdf.needsUpdate = true;
    return { sdf, tw: (w - pad * 2) / K, tdw: w / K, tdh: h / K, inside: (x, z) => { const i = Math.round((x + w / K / 2) * K), j = Math.round((z + h / K / 2) * K); return i >= 0 && j >= 0 && i < w && j < h && o[j * w + i] > 0 ? 1 : 0; } };
  })());
  const ready = {}, prepare = async (t) => (ready[t] = await build(t));
  let size, dist = 100;
  const look = { exposure: 1, film: 1, contrast: 0.25, sat: 1, vignette: 0.25, clear: 0x050608, aperture: 0.02, tilt: [Math.sin(PITCH), Math.cos(PITCH) * Math.tan((FOV * Math.PI) / 360)], maxBlur: 0.009, grain: 0.012, lift: [0.004, 0.006, 0.01] };
  const place = (u) => { const s = lerp(-1, 1, u); camera.position.set(s * view * 0.045, Math.sin(PITCH) * dist, Math.cos(PITCH) * dist); camera.lookAt(s * view * 0.012, 0, 0); camera.updateMatrixWorld(); };
  function resize(w, h, dpr) {
    W = w; H = h; const t = w / h < 0.8, asp = w / h; if (t !== tall) { if (!ready[t]) return void prepare(t).then(() => W === w && H === h && resize(w, h, dpr)); tall = t; size = ready[t]; inside = size.inside; height.u.tText.value = size.sdf; height.u.uTxt.value.set(0, 0, size.tdw, size.tdh); }
    view = size.tw / (tall ? 0.90 : 0.80); const k = Math.tan((FOV / 2) * Math.PI / 180); dist = view / (2 * k * asp);
    if (tall) dist = Math.max(dist, 1); camera.aspect = asp; camera.near = dist * 0.3; camera.far = dist * 3; camera.updateProjectionMatrix(); U.uHpx.value = h * dpr;
    // only pins the camera can see
    place(0.5); const c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => onPlane(camera, { x, y }, 0).clone()), z0 = c[0].z - 14, z1 = c[2].z + 24, pts = [], R = rng(3);
    const maxX = Math.max(Math.abs(c[0].x), Math.abs(c[2].x)) + view * 0.07;
    for (let j = Math.floor(z1 / ROW); j * ROW > z0; j--) { const z = j * ROW, a = clamp((z - c[0].z) / (c[2].z - c[0].z), -0.1, 1.2), lim = lerp(Math.abs(c[0].x), Math.abs(c[2].x), a) + view * 0.06 + 3; for (let i = Math.ceil(-lim); i <= lim; i++) { const px = i + (j & 1) * 0.5, x = px + (R() - 0.5) * 0.09, y = z + (R() - 0.5) * 0.09; pts.push(x, y, R(), inside(x, y)); } }
    reach = tall ? 2.6 : 1; map.set(0, (z0 + z1) / 2, maxX * 2 + 20, z1 - z0 + 20);
    if (mesh) { scene.remove(mesh); geo.dispose(); }
    geo = new THREE.InstancedBufferGeometry(); geo.index = geo0.index; geo.attributes.position = geo0.attributes.position; geo.attributes.normal = geo0.attributes.normal;
    geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(new Float32Array(pts), 4)); geo.instanceCount = pts.length / 4;
    mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
    height.u.uScale.value = tall ? view * 1.05 : (view / asp) * 1.0; U.uView.value.set(view * 0.42, 0, 0, 0);
  }
  let ptr = null, press = 0, cast = false;
  return {
    scene, camera, look, resize, prepare,
    frame(u, time, dt, pointer) {
      place(ss(0, 1, u));
      const g = height.u;
      if (!cast) { hand.render(renderer, HT); cast = true; }
      g.uHand.value = lerp(0.43, 1, ss(0.02, 0.32, u)) * (1 - ss(0.355, 0.60, u));
      g.uRise.value = clamp((u - 0.35) / 0.29) * (1 - ss(0.93, 1, u) * 0.9); g.uTime.value = time; g.uCalm.value = reduced ? 0.4 : 1;
      const p = pointer.active ? onPlane(camera, pointer, 2) : null;
      if (p) { ptr ??= { x: p.x, z: p.z }; ptr.x = damp(ptr.x, p.x, 7, dt); ptr.z = damp(ptr.z, p.z, 7, dt); }
      press = damp(press, p ? 1 : 0, 3, dt); g.uPtr.value.set(ptr?.x ?? 0, ptr?.z ?? 0, press);
      wake.step(renderer, p ? (p.x - map.x) / map.z + 0.5 : null, p ? (p.z - map.y) / map.w + 0.5 : null, dt);
      // the lamp slides from left to right with the story and drifts a little by itself
      const s = lerp(-0.60, -0.30, ss(0, 1, u)) + (reduced ? 0 : 0.03 * Math.sin(time * 0.21));
      U.uBand.value.set(lerp(-0.30, 0.34, ss(0.02, 0.98, u)) * view + (reduced ? 0 : view * 0.015 * Math.sin(time * 0.3)), view * (tall ? 0.3 : 0.17), lerp(0.13, tall ? 0.5 : 0.30, ss(0.45, 0.7, u)), view * (tall ? 1.7 : 0.62));
      U.uL.value.set(s * view, view * 0.17, -view * (tall ? 0.3 : lerp(0.32, 0.26, ss(0.4, 0.7, u))), view * (tall ? 0.8 : 0.56)); U.uL2.value.set(view * 0.95, view * 0.22 * reach, -view * 0.7 * reach);
      U.uKey.value.setRGB(1, 0.86, 0.70).multiplyScalar(8);
      height.render(renderer, HM); lampMap.render(renderer, VM);
    },
    dispose() { geo.dispose(); geo0.dispose(); mat.dispose(); height.dispose(); hand.dispose(); HT.dispose(); lampMap.dispose(); VM.dispose(); HM.dispose(); for (const s of Object.values(ready)) s.sdf.dispose(); wake.dispose(); },
  };
}
