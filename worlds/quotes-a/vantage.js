// Paint that is only a sentence from one spot. The room is path traced offline into a lightmap; the paint is projected from that spot.
import * as THREE from "three";
import "@fontsource-variable/archivo";
import { quotes } from "../../player/content.js";
import { BOXES, VIEW, layout, corner, normal, drawSheet } from "./vantage-room.js";
import { OUT, NOISE2, clamp, lerp, smooth, smoother, follow, h } from "./lib.js";

const S0 = 0.03, A = 0.54, LEAVE = 0.8, B = 0.94, PAINT = "#0c40d0";
export const FONT = '640 100px "Archivo Variable"';

function build(floorOnly) {
  const { faces, size } = layout(), pos = [], nor = [], uv = [], kind = [], edge = [], idx = [];
  for (const f of faces) { const b = BOXES[f.box], floor = b[7] === 1; if (floor !== floorOnly) continue; const n = normal(b, f), o = pos.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...corner(b, f, u, v)); nor.push(...n); uv.push((f.x + (u * 0.5 + 0.5) * f.w) / size[0], (f.y + (v * 0.5 + 0.5) * f.h) / size[1]); kind.push(b[7]); edge.push(u * b[3 + f.ua], v * b[3 + f.va], b[3 + f.ua], b[3 + f.va]); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1)); g.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 4)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

const VERT = `attribute float aKind; attribute vec4 aEdge; varying vec4 vE; varying vec3 vP, vN; varying vec2 vL; varying float vK; uniform float uFlip; void main(){ vE = aEdge; vP = position; vN = normal; vL = uv; vK = aKind; vec3 p = position; if (uFlip > .5) p.y = -p.y; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
const FRAG = /* glsl */ `varying vec4 vE; varying vec3 vP, vN; varying vec2 vL; varying float vK;
  uniform sampler2D tLight, tWords, tDepth, tMirror, tPlaster, tFloor, tNormal; uniform vec3 uSpot, uPaint, uEye; uniform vec2 uHalf, uAt, uRes, uNF; uniform float uFlip, uExp;
  ${NOISE2} ${OUT}
  float seen(vec2 q, float d, float slope){ // can the spot see this point? a texel of grace, more where the surface runs away from the eye
    vec2 s = 1./vec2(textureSize(tDepth, 0)); float dd = d - .012 - slope*s.x*uHalf.x*2.*2.6; float z = uNF.y*(dd - uNF.x)/(dd*(uNF.y - uNF.x));
    vec2 g = q/s - .5, f = fract(g); vec2 b = (floor(g) + .5)*s; float v[4];
    for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)); float a = 0.; for (int k = 0; k < 5; k++) { vec2 e = k == 0 ? vec2(0.) : k == 1 ? vec2(1., 0.) : k == 2 ? vec2(-1., 0.) : k == 3 ? vec2(0., 1.) : vec2(0., -1.); a = max(a, step(z, texture2D(tDepth, b + (o + e*3.)*s).r)); } v[i] = a; }
    return mix(mix(v[0], v[1], f.x), mix(v[2], v[3], f.x), f.y); }
  const float SUNLIT = 1.75;
  void main(){
    vec3 r = vP - uSpot, N = normalize(vN); float d = -r.z; vec2 q = (r.xy/max(d, .01) - uAt)/(uHalf*2.) + .5;
    vec3 e = texture2D(tLight, vL).rgb; e = e*e*6.; e *= pow(max(dot(e, vec3(.3, .6, .1)), 1e-3)/1.6, -.31); // film holds sun and shade closer together than the eye of a computer does
    vec2 t = abs(N.y) > .5 ? vP.xz : abs(N.x) > abs(N.z) ? vP.zy : vP.xy; bool ground = vK > .5 && vK < 1.5, stone = vK > 1.5;
    vec3 al; float fine = texture2D(tPlaster, t*.62).r/.86, broad = vn(t*.55 + 3.)*.6 + vn(t*1.7)*.4;
    vec2 tro = texture2D(tNormal, t*.21).xy*2. - 1., nap = texture2D(tNormal, t.yx*1.1 + .37).xy*2. - 1.; // trowel marks, roller nap
    float w = 0., bare = 0.; if (d > .3 && dot(N, r) < 0. && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec2 mm = texture2D(tWords, q).rg; float m = mm.r, s = clamp(max(fwidth(m)*.6, .02), .02, .5); w = smoothstep(.5 - s, .5 + s, m); if (mm.g > .01) { float see = seen(q, d, d*d*length(N.xy)/max(abs(dot(N, r)), .02)); w *= see; bare = mm.g*see*(1. - w); } }
    if (ground) { al = vec3(.47, .455, .43)*mix(.88, 1.08, broad)*mix(1., texture2D(tFloor, t*.33).r/.52, .34);
      vec2 j = abs(fract(vec2(t.x/3.2 + .22, t.y/3.4 + .1)) - .5)*vec2(3.2, 3.4), jw = fwidth(t)*.7; vec2 l = smoothstep(vec2(.5)*vec2(3.2, 3.4) - .004 - jw, vec2(.5)*vec2(3.2, 3.4) - .002, j); al *= 1. - .34*max(l.x, l.y); } // saw cuts
    else if (stone) { float pit = texture2D(tFloor, t*.55).r/.51; al = vec3(.60, .585, .555)*mix(1., pit, .55)*mix(.94, 1.05, broad); }
    else al = vec3(.865, .855, .835)*mix(1., fine, .75)*mix(.94, 1.03, broad);
    vec3 paint = uPaint*mix(1., fine, .9)*mix(.92, 1.05, broad); al = mix(al, paint, w); al = mix(al, vec3(.93, .925, .915)*mix(1., fine, .3), bare); // the letters are primed white
    if (bare > 0.) { float l = max(dot(e, vec3(.333)), .05), l2 = mix(l, max(l, SUNLIT), .62); vec3 g = mix(vec3(l), e, mix(.36, 1., smoothstep(.5, .9, l/SUNLIT)))*(l2/l); e = mix(e, g, bare); } // letters in shade are lifted towards the sunlit ones and lose half of the blue bounce if (!ground) e *= 1. + dot(tro, vec2(.6, .8))*.42 + dot(nap, vec2(.6, .8))*mix(.09, .42, w);
    if (!ground && vP.y > .03) { vec2 a = vE.zw - abs(vE.xy); float ed = min(a.x, a.y), wd = max(.009, fwidth(ed)*1.3); e *= 1. + .16*(.009/wd)*(1. - smoothstep(0., wd, ed)); } // softened arrises catch a little light
    vec3 c = al*e*uExp + w*e*uExp*.012; // paint keeps a trace of sheen, so its shade is never a hole
    if (ground && uFlip < .5) { vec3 V = normalize(uEye - vP); float F = (1. - .65*w)*(.03 + .5*pow(1. - max(V.y, 0.), 5.)); vec2 sp = gl_FragCoord.xy/uRes; float dist = length(uEye - vP); vec3 m = vec3(0.); float n = h12(gl_FragCoord.xy); float rough = (.013 + .010*broad)*min(1., 7./dist);
      for (int i = 0; i < 10; i++) { float a = (float(i) + n)*2.39996, k = sqrt((float(i) + .5)/10.); m += texture2D(tMirror, sp + vec2(cos(a)*.7, sin(a)*2.4)*k*rough).rgb; } c = c*(1. - F*.5) + m/10.*F*(.75 + .3*broad); }
    if (uFlip > .5) { gl_FragColor = vec4(c, 1.); return; }
    float pk = max(c.r, max(c.g, c.b)); c *= (1. + pk*.12)/(1. + pk*.52); // film-like roll-off into white, hue kept
    gl_FragColor = vec4(toScreen(c*vec3(.985, .994, 1.035)), 1.); }`;

export default {
  meta: { id: "vantage", name: "One viewpoint", len: 3.6, hold: [0.02, B], still: 0.72 },
  theme: { ground: "#e9e7e2", ink: "#0c40d0", accent: "#0c40d0", dark: false },
  maxRatio: 2,
  async create({ renderer, el, reduced, size }) {
    el.append(h("p", "qa-sr", quotes.motion));
    const load = (u) => new THREE.TextureLoader().loadAsync(u);
    const [light, plaster, floorT, relief] = await Promise.all([load(new URL("./room-light.avif", import.meta.url).href), load(new URL("./plaster.webp", import.meta.url).href), load(new URL("./concrete.webp", import.meta.url).href), load(new URL("./wall-normal.webp", import.meta.url).href), document.fonts.load(FONT, quotes.motion)]);
    light.flipY = false; light.generateMipmaps = false; light.minFilter = THREE.LinearFilter; for (const t of [light, plaster, floorT, relief]) t.colorSpace = THREE.NoColorSpace; for (const t of [plaster, floorT, relief]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } [light, plaster, floorT, relief].forEach((t) => renderer.initTexture(t));
    const lin = new THREE.Color(PAINT), words = new THREE.CanvasTexture(drawSheet(quotes.motion, VIEW.wide)); words.colorSpace = THREE.NoColorSpace; words.anisotropy = 8; words.minFilter = THREE.LinearMipmapLinearFilter;
    const dt3 = new THREE.DepthTexture(2560, 2560, THREE.FloatType); dt3.minFilter = dt3.magFilter = THREE.NearestFilter; const depth = new THREE.WebGLRenderTarget(2560, 2560, { depthTexture: dt3 }), NF = [0.4, 30];
    const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
    const U = { tLight: { value: light }, tWords: { value: words }, tDepth: { value: dt3 }, tMirror: { value: mirror.texture }, tPlaster: { value: plaster }, tFloor: { value: floorT }, tNormal: { value: relief }, uSpot: { value: new THREE.Vector3() }, uPaint: { value: lin }, uEye: { value: new THREE.Vector3() }, uHalf: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(...NF) }, uFlip: { value: 0 }, uExp: { value: 0.62 } };
    const mk = (flip) => new THREE.ShaderMaterial({ uniforms: { ...U, uFlip: { value: flip }, ...(flip ? { tMirror: { value: null } } : {}) }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const mat = mk(0), matFlip = mk(1), room = new THREE.Mesh(build(false), mat), ground = new THREE.Mesh(build(true), mat), scene = new THREE.Scene(); scene.add(room, ground); room.frustumCulled = ground.frustumCulled = false;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.12, 60), eyeCam = new THREE.PerspectiveCamera(); const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    let W = 1, H = 1, view = null; const nudge = new THREE.Vector2(), stand = new THREE.Vector2(), vel = new THREE.Vector2(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
    const sky = new THREE.Color(0.955, 0.972, 0.99);
    function setView(v) { // redraw the sheet of words and what the spot can see
      if (view === v) return; view = v; const c = drawSheet(quotes.motion, v); words.dispose(); words.image = c; words.needsUpdate = true; U.uSpot.value.fromArray(v.eye); U.uHalf.value.fromArray(v.half); U.uAt.value.fromArray(v.at);
      const n = NF[0]; eyeCam.projectionMatrix.makePerspective((v.at[0] - v.half[0]) * n, (v.at[0] + v.half[0]) * n, (v.at[1] + v.half[1]) * n, (v.at[1] - v.half[1]) * n, n, NF[1]); eyeCam.projectionMatrixInverse.copy(eyeCam.projectionMatrix).invert(); eyeCam.position.fromArray(v.eye); eyeCam.updateMatrixWorld();
      scene.overrideMaterial = plain; renderer.setRenderTarget(depth); renderer.clear(); renderer.render(scene, eyeCam); renderer.setRenderTarget(null); scene.overrideMaterial = null;
    }
    await renderer.compileAsync(scene, camera); room.material = matFlip; await renderer.compileAsync(scene, camera); room.material = mat;
    // The walk: positions and the point looked at, each a smooth curve that ends exactly on the spot.
    const V3 = (a) => new THREE.Vector3(...a);
const path = (...p) => new THREE.CatmullRomCurve3(p.map(V3), false, "centripetal");
    const routes = Object.fromEntries(Object.entries(VIEW).map(([key, v]) => { const [x, y, z] = v.eye, far = [x, y, z - 9]; return [key, key === "wide" ? {
      inP: path([-1.5, 4.35, -3.35], [-3.3, 3.9, -2.7], [-4.3, 2.7, -1.2], [-2.6, 1.95, 0.1], v.eye), inL: path([0.75, 0.05, -8.6], [0.5, 0.3, -8.3], [0.1, 0.9, -8.2], [-0.1, 1.5, -8.8], far),
      outP: path(v.eye, [1.6, 2.6, -0.8], [3.0, 4.3, -2.8]), outL: path(far, [-0.3, 1.2, -8.8], [-0.9, 0.2, -8.4]) } : {
      inP: path([-1.5, 4.5, -1.7], [-1.9, 3.7, -0.4], [-1.2, 2.4, 1.6], v.eye), inL: path([0.35, 0.2, -8.2], [0.3, 0.6, -8.4], [0.1, 1.2, -8], far),
      outP: path(v.eye, [1.0, 2.6, 1.8], [2.0, 4.2, 0.2]), outL: path(far, [-0.2, 1.2, -7.5], [-0.4, 0.4, -7.6]) }]; }));
    return {
      el,
      resize(w, hh, ratio) { W = w; H = hh; const key = w < hh ? "tall" : "wide", v = VIEW[key]; setView(v); const asp = w / hh, tan = Math.max(v.tan, v.across / asp); camera.fov = (Math.atan(tan) * 360) / Math.PI; camera.aspect = asp; camera.updateProjectionMatrix(); U.uRes.value.set(w * ratio, hh * ratio); mirror.setSize(Math.round((w * ratio) / 2), Math.round((hh * ratio) / 2)); },
      press() { if (!reduced) { vel.x += 2.2; vel.y += 0.6; } },
      frame(f, time, dt, pointer) {
        const R = routes[W < H ? "tall" : "wide"], k = smoother(S0, A, f), g = reduced || W < H ? 0 : clamp((f - LEAVE) / (B - LEAVE)), o = f < B || !g ? 0.78 * g * g * g * (4 - 3 * g) : lerp(0.78, 1, (f - B) / (1 - B));
        if (o > 0) { R.outP.getPoint(o, camera.position); R.outL.getPoint(o, look); } else if (k < 1) { R.inP.getPoint(k, camera.position); R.inL.getPoint(k, look); } else { camera.position.fromArray(view.eye); look.set(view.eye[0], view.eye[1], view.eye[2] - 9); }
        // Where the hand is, the visitor stands: off the middle he is off the spot, and the letters part along the walls. A press is a step aside that he takes back.
        if (!reduced) { const s = Math.min(dt, 1 / 30), free = pointer.active && W > H ? 1 - 0.7 * smooth(LEAVE, B, f) : 0, off = (v) => Math.sign(v) * clamp((Math.abs(v) - 0.2) / 0.8), tx = off(pointer.x * 2 - 1) * 0.35 * free, ty = off(1 - pointer.y * 2) * 0.15 * free;
          stand.x = follow(stand.x, tx, 4.2, dt); stand.y = follow(stand.y, ty, 4.2, dt); if (!tx && Math.abs(stand.x) < 4e-4) stand.x = 0; if (!ty && Math.abs(stand.y) < 4e-4) stand.y = 0;
          vel.x += (-nudge.x * 26 - vel.x * 9.5) * s; vel.y += (-nudge.y * 26 - vel.y * 9.5) * s; nudge.x = clamp(nudge.x + vel.x * s, -0.8, 0.8); nudge.y = clamp(nudge.y + vel.y * s, -0.45, 0.6); if (Math.abs(nudge.x) + Math.abs(vel.x) < 1e-3) nudge.x = vel.x = 0; if (Math.abs(nudge.y) + Math.abs(vel.y) < 1e-3) nudge.y = vel.y = 0; }
        camera.position.x += nudge.x + stand.x; camera.position.y += nudge.y + stand.y; camera.up.set(0, 1, 0); camera.lookAt(look); camera.updateMatrixWorld(); U.uEye.value.copy(camera.position);
        renderer.setClearColor(sky, 1); ground.visible = false; room.material = matFlip; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, camera); ground.visible = true; room.material = mat;
        renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera);
      },
      dispose() { [light, plaster, floorT, relief, words, dt3].forEach((t) => t.dispose()); depth.dispose(); mirror.dispose(); room.geometry.dispose(); ground.geometry.dispose(); mat.dispose(); matFlip.dispose(); plain.dispose(); },
    };
  },
};
