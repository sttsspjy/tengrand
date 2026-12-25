// Fur. Half a million strands on a soft body; an unseen hand combs the sentence into the pile. Letters and ground are the same hair at the same height, only its direction differs, and the light does the rest.
import * as THREE from "three";
import { NOISE, Pass, Wake, clamp, lerp, onPlane, rng, setLines, rt, shader, ss, textCanvas, distanceField } from "../gfx.js";

const PITCH = 58 * Math.PI / 180, FOV = 18, VIEWS = [80, 62]; // one unit is about one strand length

// The body underneath: a low back on the left, one large fold that crosses the lower right corner.
const SURF = /* glsl */`
uniform vec2 uFold; // where the fold runs, how far down it reaches
float ridge(float c){ return c < 0. ? exp(-c*c*.55) : exp(-c*c*1.5); }
float hill(vec2 p){
  float w = p.x + 2.6*sin(p.y*.09 + .8), a = (w*.80 + p.y*.60 - uFold.x)/8.5, b = (w*.62 + p.y*.78 + 2.)/15.;
  return 7.2*ridge(a)*smoothstep(-34., 6., p.x - p.y*.55 + uFold.y) + 1.5*ridge((-p.x*.55 + p.y*.83 - 31.)/9.)*2. + 1.3*sin(p.x*.058 - .5 + .4*sin(p.y*.06))*cos(p.y*.07 + .4) + .20*sin(p.x*.21 + p.y*.13)*sin(p.y*.17 - p.x*.05); }
vec3 hillN(vec2 p){ float e = .35; return normalize(vec3(hill(p-vec2(e,0.))-hill(p+vec2(e,0.)), 2.*e, hill(p-vec2(0.,e))-hill(p+vec2(0.,e)))); }
`;

export default function fur({ renderer, reduced }, sentence) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 10, 1000);
  const map = new THREE.Vector4(0, 0, 1, 1), wake = new Wake(384, 256, { radius: 0.085, fade: 7, fadeB: 2.2 }), CM = rt(1280, 960), PM = rt(640, 480), BM = rt(640, 480), LK = rt(2048, 1536, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const C = { tText: { value: null }, tWake: wake.tex, uMap: { value: map }, uTxt: { value: new THREE.Vector4() }, uHand: { value: new THREE.Vector4() }, uLines: { value: new THREE.Vector3() }, uRows: { value: 3 }, uSoft: { value: 0.34 }, uVary: { value: 1 } };
  const HAND = /* glsl */`
    uniform sampler2D tText, tWake; uniform vec4 uMap, uTxt, uHand; uniform vec3 uLines; uniform float uRows, uSoft, uVary;
    ${NOISE}
    float sdText(vec2 t){ return t.x>0.&&t.x<1.&&t.y>0.&&t.y<1. ? texture(tText, t).r : -9.; }
    // how far the hand has come on this line
    float stroked(vec2 p, vec2 t){ float line = clamp(floor(t.y*uRows), 0., uRows-1.), prog = line < .5 ? uLines.x : line < 1.5 ? uLines.y : uLines.z, front = mix(-.12, 1.12, prog); return smoothstep(front+.01, front-.05, t.x + (vn2(p*.5)-.5)*.02); }
    // the four finger tips lead; x runs backwards from them in units, y across the hand -1..1
    vec2 hand(vec2 p){ vec2 h = p - uHand.xy; float y = h.y/uHand.z; return vec2(1.5*sqrt(abs(cos(y*3.9 + .2))) - 4.2*y*y - h.x, y); }`;
  const comb = new Pass(/* glsl */`${HAND}
    void main(){
      vec2 p = (vUv-.5)*uMap.zw + uMap.xy, t = (p-uTxt.xy)/uTxt.zw + .5; float sd = sdText(t), done = stroked(p, t);
      // a short summer coat: it grows to the left, towards the lamp, and stays dark
      float a = 3.10 + (fbm2(p*.026)-.47)*1.3 + (vn2(p*.10)-.5)*.30 + (vn2(p*.55+3.)-.5)*.16, lift = .17 + (vn2(p*.07+5.)-.5)*.10 + (vn2(p*.6+15.)-.5)*.07;
      // the letters are brushed across it, towards the viewer, and catch the lamp along their whole length; how well they were brushed varies along a stroke
      float ink = smoothstep(-uSoft, uSoft*.6, sd + (vn2(p*2.3)-.5)*.4*uSoft)*done, b = 1.42 + uVary*((vn2((p-uTxt.xy)*.10+40.)-.5)*.56 + (vn2((p-uTxt.xy)*.42+9.)-.5)*.26), ang = mix(a, b, ink);
      vec2 d = vec2(cos(ang), sin(ang)); lift = mix(lift, .15 + (vn2(p*.21+60.)-.5)*.12, ink);
      // under the hand the pile is pressed flat; behind it the coat slowly stands up again
      vec2 h = hand(p); float inside = 1.-smoothstep(.55, 1., abs(h.y) + (vn2(p*.7)-.5)*.16), press = smoothstep(-.7, .7, h.x)*exp(-max(0., h.x-2.)*.062)*inside*uHand.w;
      float groove = .5+.5*cos(h.y*12.6 + .4 + .5*vn2(p*.2));
      d = mix(d, normalize(vec2(1., .42 + .18*h.y)), press*.95); lift = mix(lift, .07 + .10*groove, press);
      // the visitor
      vec4 w = texture(tWake, vUv); vec2 wd = normalize(w.rg*uMap.zw/uMap.w + 1e-4); float fingers = .5+.5*sin(dot(p, vec2(-wd.y, wd.x))*3.1 + 1.3*vn2(p*.12));
      float turn = (fingers-.5)*.9; wd = mat2(cos(turn), sin(turn), -sin(turn), cos(turn))*wd;
      float k = .9*smoothstep(.06, .98, length(w.rg) + (vn2(p*1.1)-.5)*.16*step(.02, length(w.rg))); d = normalize(mix(d, wd, k) + 1e-4); lift = mix(lift, .09 + .09*fingers, k);
      outColor = vec4(d, lift, max(max(ink*.4, press), k*.5));
    }`, C);
  // how deep the body is pressed in
  const press = new Pass(/* glsl */`${HAND}
    void main(){
      vec2 p = (vUv-.5)*uMap.zw + uMap.xy;
      vec2 h = hand(p); float y2 = h.y*h.y, pad = .88 + .12*cos(h.y*12.6 + .4);
      float dent = -1.35*smoothstep(-.8, 3.6, h.x)*exp(-max(0., h.x-6.)*.12)*exp(-y2*1.7)*pad + .8*exp(-pow((h.x+1.5)/1.5, 2.))*exp(-y2*1.6);
      vec4 w = texture(tWake, vUv); float you = smoothstep(0., 1., w.b);
      outColor = vec4(dent*uHand.w - .34*you, 0., 0., 1.);
    }`, C);
  // hair gathers in locks: long ones along the coat, finer ones inside them, neither of them everywhere
  const locks = new Pass(/* glsl */`
    uniform vec4 uMap; ${NOISE}
    vec2 lock(vec2 p, vec2 size, float seed){ mat2 grow = mat2(-.64/size.x, .77/size.y, -.77/size.x, -.64/size.y); vec2 g = grow*p + 1.1*vec2(vn2(p*.55/size.x+seed), vn2(p*.55/size.x+seed+7.)), gi = floor(g), k = vec2(0.); float near = 9.;
      for (int i=0;i<9;i++) { vec2 o = gi+vec2(i%3-1, i/3-1), q = o+.05+.9*h22(o+seed)-g; float dd = dot(q,q); if (dd < near) { near = dd; k = q; } } return inverse(grow)*k; }
    void main(){ vec2 p = (vUv-.5)*uMap.zw + uMap.xy; float where = smoothstep(.30, .72, vn2(p*.16+3.)*.6 + vn2(p*.45)*.4), big = smoothstep(.35, .75, vn2(p*.07+11.));
      outColor = vec4(lock(p, vec2(3.4, .85), 3.)*.22*(.25+.75*big) + lock(p, vec2(1.25, .33), 19.)*.62*(.3+.7*where), 0., 1.); }`, { uMap: { value: map } });
  const U = { tC: { value: CM.texture }, tPr: { value: PM.texture }, tB: { value: BM.texture }, tK: { value: LK.texture }, uMap: { value: map }, uFold: { value: new THREE.Vector2(30, 8) }, uSun: { value: new THREE.Vector3(-0.8, 0.5, 0.1).normalize() }, uTime: { value: 0 }, uHpx: { value: 900 }, uFat: { value: 0.035 }, uLen: { value: 1 }, uPool: { value: new THREE.Vector4(0, 0, 1, 1) },
    uRoot: { value: new THREE.Vector3() }, uTip: { value: new THREE.Vector3() }, uSheen: { value: new THREE.Vector3() }, uSpec: { value: new THREE.Vector3() } };
  // height, slope and shade of the body, worked out once a frame for all strands
  const body = new Pass(/* glsl */`
    uniform sampler2D tPr; uniform vec4 uMap; uniform vec3 uSun; ${SURF}
    float H(vec2 p){ return hill(p) + texture(tPr, (p-uMap.xy)/uMap.zw+.5).r; }
    void main(){ vec2 r = (vUv-.5)*uMap.zw + uMap.xy; float h = H(r), e = .3; vec3 N = normalize(vec3(H(r-vec2(e,0.))-H(r+vec2(e,0.)), 2.*e, H(r-vec2(0.,e))-H(r+vec2(0.,e))));
      float sh = 1.; vec2 d = normalize(uSun.xz); float rise = uSun.y/length(uSun.xz); for (int i=1;i<6;i++){ float q = float(i)*2.7; sh = min(sh, .5 + (h + .5 + rise*q - hill(r + d*q))*.5/(.5+q*.16)); }
      outColor = vec4(h, N.x, N.z, mix(.06, 1., smoothstep(0.,1.,sh))); }`, { tPr: U.tPr, uMap: U.uMap, uSun: U.uSun, uFold: U.uFold });
  const mat = shader(/* glsl */`
    in vec4 aRoot; uniform sampler2D tC, tB, tK; uniform vec4 uMap, uPool; uniform float uTime, uHpx, uFat, uLen; uniform vec3 uSun;
    out vec3 vT, vV, vN; out vec4 vI; out vec2 vShade;
    void main(){
      float s = position.y; vec2 r = aRoot.xy, m = (r-uMap.xy)/uMap.zw+.5; vec4 c = textureLod(tC, m, 0.), B = textureLod(tB, m, 0.);
      // every other strand is enough where the fold keeps the light away
      float dim = 1.-smoothstep(.07, .16, B.w); if (fract(aRoot.w*57.3) < dim*.5) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec3 N = vec3(B.y, sqrt(max(.05, 1.-B.y*B.y-B.z*B.z)), B.z);
      vec2 d = c.rg; float dl = length(d), calm = c.a;
      float ja = (aRoot.w-.5)*mix(.36, .20, calm); d = vec2(d.x*cos(ja)-d.y*sin(ja), d.x*sin(ja)+d.y*cos(ja)); vec2 pull = textureLod(tK, m, 0.).rg;
      float len = uLen*mix(.80, .74, calm)*(.70 + .45*aRoot.z), lift = clamp(c.b + (fract(aRoot.w*31.7)-.5)*mix(.13, .09, calm), .02, 1.);
      // a strand that would reach over the edge of a letter is a little shorter
      len *= 1. - .35*smoothstep(.1, .4, abs(textureLod(tC, m + d*.75*len/uMap.zw, 0.).a - calm));
      float air = .05*sin(uTime*.8 + r.x*.16 + r.y*.11)*(1.-calm); lift += air*.5;
      float th = mix(1.50, .35, lift), st = sin(th)*mix(.35, 1., clamp(dl,0.,1.)), ct = cos(th);
      vec3 D = normalize(vec3(d.x, 0., d.y) - N*dot(vec3(d.x,0.,d.y), N));
      float b = pow(s, 1.45);
      vec3 P = vec3(r.x, B.x, r.y) + len*(D*st*b*1.02 + N*(ct*s*.92 + .30*st*s*(1.-.75*s)));
      P.xz += pull*mix(.34, .20, calm)*s*s*len;
      vec3 T = normalize(D*st*1.45*pow(s+.02, .45) + N*(ct*.92 + .30*st*(1.-1.5*s)) + vec3(pull.x,0.,pull.y)*mix(.36, .20, calm)*s);
      vec4 cp = viewMatrix*vec4(P,1.); vec3 vd = normalize(cameraPosition-P); vec3 sd = normalize(cross(T, vd)+1e-5);
      float px = uHpx*projectionMatrix[1][1]*.5/(-cp.z), want = uFat*(1.+.5*dim)*(1.-.78*s*s), w = max(want, .60/px);
      P += sd*position.x*w; gl_Position = projectionMatrix*viewMatrix*vec4(P,1.);
      vT = T; vV = vd; vN = N; vI = vec4(s, aRoot.z, clamp(want/w, 0., 1.), calm);
      float pool = mix(.05, 1.25, smoothstep(1.45, .10, length((r-uPool.xy)/uPool.zw)));
      vShade = vec2(pool, B.w);
    }`, /* glsl */`
    in vec3 vT, vV, vN; in vec4 vI; in vec2 vShade; uniform vec3 uSun, uRoot, uTip, uSheen, uSpec;
    void main(){
      vec3 T = normalize(vT), V = normalize(vV), L = uSun; float s = clamp(vI.x, 0., 1.);
      float TL = dot(T,L), TV = dot(T,V), sl = sqrt(max(0.,1.-TL*TL)), sv = sqrt(max(0.,1.-TV*TV));
      // light meets a leaning pile: strands that lie away from the lamp show their lit flank, strands that point at it show the dark between them
      float nl = dot(vN, L), form = smoothstep(-.05, .85, nl); float flank = clamp(.70 - TL*.62, 0., 1.5);
      float calm2 = clamp(vI.w*2.5, 0., 1.), lobe = max(0., sl*sv - TL*TV), spec = pow(lobe, 60.), sheen = pow(lobe, 11.);
      float depth = mix(.16, 1., pow(s, 1.1));
      vec3 alb = mix(uRoot, uTip*(.72+.56*vI.y), smoothstep(0.,.85,s)); float key = form*vShade.x*vShade.y;
      vec3 c = alb*(sl*flank*key*vec3(1.,.95,.86)*9.0 + (.25*vShade.x+.04)*vec3(.92,.84,.86)*(.35+.65*s)*(.6+.4*vN.y))*depth;
      c += (uSheen*sheen*mix(.70, 1.05, calm2)*(.6+.8*vI.y) + uSpec*spec*.75*vI.y)*flank*key*depth*smoothstep(.2,.8,s);
      // light seeps through the thin ends along the crest of a fold
      c += uTip*pow(clamp(1.-abs(dot(vN,V)), 0., 1.), 3.)*.9*s*key;
      outColor = vec4(c, vI.z);
    }`, U, { side: THREE.DoubleSide, alphaToCoverage: true });
  const matSkin = shader(`uniform sampler2D tB; uniform vec4 uMap; void main(){ vec3 p = position; p.y = textureLod(tB, (p.xz-uMap.xy)/uMap.zw+.5, 0.).r - .10; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`, `uniform vec3 uRoot; void main(){ outColor = vec4(uRoot, 1.); }`, U);
  // chestnut in the shade, honey where the light runs along it
  U.uRoot.value.set(.030, .0072, .0040); U.uTip.value.set(.232, .088, .036); U.uSheen.value.set(1, .775, .43); U.uSpec.value.set(1, .90, .66);
  const SEG = 3, vp = [], ix = []; for (let k = 0; k < SEG; k++) { const s = k / SEG; vp.push(-1, s, 0, 1, s, 0); if (k < SEG - 1) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } vp.push(0, 1, 0); { const a = (SEG - 1) * 2; ix.push(a, a + 1, a + 2); }
  let combed = 0, VIEW = VIEWS[0], geo, mesh, skin, sdf, tall = null, size, dist, rows = 3;
  const look = { exposure: 1.0, film: 0, contrast: 0.3, sat: 1, vignette: 0.1, clear: 0x050101, aperture: 0.03, focus: 1, maxBlur: 0.007, grain: 0.006 };
  function text(isTall) {
    const lines = setLines(sentence, [1, 2, 1]);
    const em = (VIEW * (isTall ? 0.92 : 0.73)) / (isTall ? 4.35 : 6.15), K = 24, pad = 48; rows = lines.length;
    const tx = textCanvas(lines, { font: '800 $px "Archivo Variable"', size: em * K, leading: isTall ? 0.96 : 1.0, track: isTall ? 0.03 : 0.02, stretch: isTall ? "extra-condensed" : "normal", stretchY: (isTall ? 1.42 : 1.06) / Math.sin(PITCH), pad, align: "left" });
    const st = 2, w = Math.floor(tx.w / st), h = Math.floor(tx.h / st), f = distanceField(tx.ctx, tx.w, tx.h), half = new Uint16Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) half[y * w + x] = THREE.DataUtils.toHalfFloat(clamp(f[y * st * tx.w + x * st] / K, -9, 9));
    sdf?.dispose(); sdf = new THREE.DataTexture(half, w, h, THREE.RedFormat, THREE.HalfFloatType); sdf.minFilter = sdf.magFilter = THREE.LinearFilter; sdf.needsUpdate = true;
    C.tText.value = sdf; C.uTxt.value.set(0, 0, tx.w / K, tx.h / K); C.uRows.value = rows; return { w: tx.w / K, h: tx.h / K };
  }
  const place = (u) => { const s = lerp(-1, 1, u); camera.position.set(s * 1.6, Math.sin(PITCH) * dist, Math.cos(PITCH) * dist); camera.lookAt(s * 0.35, 0, 0); camera.updateMatrixWorld(); };
  function resize(w, h, dpr) {
    const t = w / h < 0.8, asp = w / h; if (t !== tall) { tall = t; VIEW = VIEWS[+t]; size = text(t); U.uFold.value.set(t ? 15 : 31, t ? 46 : 8); C.uSoft.value = t ? 0.2 : 0.34; C.uVary.value = t ? 0.35 : 1; U.uLen.value = t ? 0.88 : 1; C.uTxt.value.x = t ? 0 : -1.6; C.uTxt.value.y = t ? -27 : 0; look.exposure = t ? 1.5 : 1.06; }
    dist = VIEW / (2 * Math.tan((FOV / 2) * Math.PI / 180) * asp); camera.aspect = asp; camera.near = dist * 0.5; camera.far = dist * 2.2; camera.updateProjectionMatrix(); U.uHpx.value = h * dpr;
    place(0.5); const c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => onPlane(camera, { x, y }, 0).clone()), z0 = c[0].z - 4, z1 = c[2].z + 5, R = rng(5);
    const top = Math.abs(c[0].x) + 4, bot = Math.abs(c[2].x) + 4, area = (top + bot) * (z1 - z0), N = Math.min(540000, Math.round(area * 104));
    const rowsN = 160, data = new Float32Array(N * 4); let k = 0; // near rows first, so hidden strands cost little
    for (let j = 0; j < rowsN; j++) { const zb = lerp(z1, z0, (j + 1) / rowsN), za = lerp(z1, z0, j / rowsN), half = lerp(bot, top, (j + 0.5) / rowsN), n = j === rowsN - 1 ? N - k : Math.round((N * half) / (((top + bot) / 2) * rowsN)); for (let i = 0; i < n && k < N; i++, k++) data.set([(R() * 2 - 1) * half, lerp(za, zb, R()), R(), R()], k * 4); }
    if (mesh) { scene.remove(mesh, skin); geo.dispose(); skin.geometry.dispose(); }
    geo = new THREE.InstancedBufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(vp, 3)); geo.setIndex(ix); geo.setAttribute("aRoot", new THREE.InstancedBufferAttribute(data, 4)); geo.instanceCount = k;
    mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 0; scene.add(mesh);
    skin = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(top, bot) * 2 + 10, z1 - z0 + 10, 130, 90).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2), matSkin); skin.frustumCulled = false; skin.renderOrder = 1; scene.add(skin);
    map.set(0, (z0 + z1) / 2, Math.max(top, bot) * 2, z1 - z0);
  }
  return {
    scene, camera, look, resize, fine: 1.2,
    frame(u, time, dt, pointer) {
      place(ss(0, 1, u)); const lh = size.h / rows;
      const a = [0.16 + 0.84 * ss(0, 0.25, u), ss(0.22, 0.40, u), ss(0.37, 0.52, u)]; C.uLines.value.set(...a); U.uTime.value = time;
      // the words stay; at the very end only the light sinks a little
      // the hand is on whichever line is being stroked
      const row = u < 0.235 ? 0 : u < 0.385 ? 1 : 2, p = a[row], on = ss(0, 0.1, p) * (1 - ss(0.86, 1, p));
      C.uHand.value.set(C.uTxt.value.x + lerp(-0.60, 0.60, p) * size.w, C.uTxt.value.y + (row - (rows - 1) / 2) * lh, lh * 0.60, on);
      const s = -2.70 + 0.30 * ss(0, 0.93, u) + 0.22 * ss(0.92, 1, u) + (reduced ? 0 : 0.05 * Math.sin(time * 0.23)); U.uSun.value.set(Math.cos(s) * 0.88, 0.44 - 0.10 * ss(0.92, 1, u), Math.sin(s) * 0.88).normalize(); look.focus = dist * 0.99; look.aperture = 0.032;
      U.uPool.value.set(tall ? 0 : -VIEW * 0.16, tall ? 2 : -4, VIEW * 0.80, VIEW * 0.62 * Math.max(1, 0.95 / camera.aspect));
      const q = pointer.active ? onPlane(camera, pointer, 0.6) : null; wake.step(renderer, q ? (q.x - map.x) / map.z + 0.5 : null, q ? (q.z - map.y) / map.w + 0.5 : null, dt);
      if (combed !== map.z) { locks.render(renderer, LK); combed = map.z; } comb.render(renderer, CM); press.render(renderer, PM); body.render(renderer, BM);
    },
    dispose() { geo.dispose(); skin.geometry.dispose(); mat.dispose(); matSkin.dispose(); comb.dispose(); press.dispose(); body.dispose(); locks.dispose(); BM.dispose(); LK.dispose(); PM.dispose(); CM.dispose(); sdf.dispose(); wake.dispose(); },
  };
}
