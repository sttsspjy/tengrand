// The four things under the cloth, their plinths, and one physical material for all of them.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LIGHT } from "./look.js";

export const PL = .25; // plinth height
export const TURN = [0, .42, 0, -.44]; // how far each piece is turned on its plinth
// Meridian: x, z, width, depth, height. The same numbers are in bake/sim.rs.
export const COLS = [[-.36, .22, .12, .12, .22], [-.36, .02, .12, .22, .40], [-.21, .17, .12, .22, .54], [-.21, -.08, .12, .22, .80], [-.05, .21, .14, .14, .70], [-.05, -.02, .14, .26, 1.02], [.11, .13, .12, .26, .88], [.11, -.13, .12, .20, 1.34], [.27, .15, .14, .20, .58], [.27, -.07, .14, .18, 1.10], [.41, .03, .08, .18, .32]];
const DOOR = [.12, .085, .40]; // Home.app: middle, half width, height of the doorway

// kind: 0 plain, 1 woven grille, 2 limestone lit from inside, 3 the glowing room behind the openings, 4 columns, 5 plinth
export function solidMaterial(sh, own, kind = 0) {
  return new THREE.ShaderMaterial({ uniforms: { ...sh, ...own }, defines: { KIND: kind }, vertexShader: `attribute float ao; varying vec3 vW, vN, vO, vO3; varying float vA;
    void main(){ vec4 p = vec4(position, 1.); vec3 n = normal; vO = position; vO3 = normal; vA = ao;
    #ifdef USE_INSTANCING
    p = instanceMatrix*p; n = mat3(instanceMatrix)*n;
    #endif
    vec4 w = modelMatrix*p; vW = w.xyz; vN = normalize(mat3(modelMatrix)*n); gl_Position = projectionMatrix*viewMatrix*w; }`, fragmentShader: LIGHT + /* glsl */`
    uniform vec3 uCol; uniform vec3 uSurf;
    #if KIND == 3
    uniform vec4 uDoor; uniform vec3 uGlowCol;
    #endif
     uniform vec4 uGroundBounce; varying vec3 vW, vN, vO, vO3; varying float vA;
    #if KIND == 4
    uniform vec4 uCol4[11]; uniform float uH[11]; uniform mat4 uInv; float boxAt(vec3 p){ float d = max(p.y, 0.); for (int i = 0; i < 11; i++) { vec3 q = vec3(abs(p.x-uCol4[i].x)-uCol4[i].z, p.y-uH[i], abs(p.z-uCol4[i].y)-uCol4[i].w); d = min(d, length(max(q, 0.))+min(max(q.x, max(q.y, q.z)), 0.)); } return d; }
    #endif
    #if KIND == 2 || KIND == 5
    uniform vec4 uDoor; uniform mat4 uHome; uniform vec3 uGlowCol;
    #endif
    #if KIND == 5
    uniform float uId; uniform vec4 uCol4[11];
    #endif
    void main(){ vec3 N = normalize(vN), V = normalize(uEye-vW); float rough = uSurf.x, metal = uSurf.y; vec3 a = uCol; float ao = vA; vec3 em = vec3(0.), vN2 = normalize(vO3);
    #if KIND == 1
      float an = atan(vO.x, vO.z)*.205; float cap = smoothstep(1.13, 1.23, vO.y); vec2 g = mix(vec2(an, vO.y), vO.xz, cap); g = mat2(.7071, .7071, -.7071, .7071)*g*62.; vec2 f = abs(fract(g)-.5); vec2 w = fwidth(g); float k = 1.-smoothstep(.35, 1.1, max(w.x, w.y));
      vec2 wire = smoothstep(.27+w, .13-w*.2, f); float cover = max(wire.x, wire.y); vec2 cell = floor(g); float over = mod(cell.x+cell.y, 2.);
      vec3 T = normalize(cross(vec3(0., 1., 0.), N)+1e-4), B = cross(N, T); vec2 sl = (fract(g)-.5)*wire*vec2(over > .5 ? 1.2 : .7, over > .5 ? .7 : 1.2)*2.2; N = normalize(N + k*(T*(sl.x-sl.y)*.7071 + B*(sl.x+sl.y)*.7071)); float dark = mix(.72, cover, k); a *= mix(.10, 1., dark); metal *= dark; ao *= mix(.35, 1., dark);
    #elif KIND == 2
      // honed limestone: soft bedding, a few darker grains, a hand-finished surface that is never quite flat
      vec3 o = vO; vec2 fs = mat2(.8, .6, -.6, .8)*(abs(vN2.z) > .6 ? o.xy : abs(vN2.x) > abs(vN2.y) ? o.zy : o.xz); float bed = cn(vec2(o.y*7.+cn(o.xz*2.3)*1.4, (o.x+o.z)*1.1))*.5+cn(fs*5.+4.)*.4, gr = cn(fs*170.)*.55+cn((mat2(.6, .8, -.8, .6)*fs)*310.)*.45, pit = smoothstep(.70, .95, cn(fs*58.+9.));
      a *= 1.+bed*.055+gr*.045; a *= 1.-.16*pit; rough += gr*.05; N = normalize(N+vec3(cn(fs*9.+3.), cn(fs*8.+17.), 0.)*.016+vec3(cn(fs*140.), cn(fs*140.+31.), 0.)*.022);
      // the lamp inside reaches the reveals of the openings and nothing else
      { vec3 L = vec3(uDoor.x, .30, .02)-o; float inside = step(o.z, .3565)*step(abs(o.x), .36); float q = max(dot(vN2, normalize(L)), 0.)/(1.+dot(L, L)*14.); em = a*uGlowCol*(q*1.9+.10*step(.5, float(abs(vN2.z) < .5)))*inside*step(o.y, .47); }
    #elif KIND == 5
      a *= 1.+cn(vO.xz*4.+vO.y*3.)*.03+cn((vO.xy+vO.zx)*150.)*.03;
      if (N.y > .5) { vec3 h = (uHome*vec4(vW, 1.)).xyz; vec2 p = vO.xz; float d, tall = .42; if (uId < .5) { d = length(p)-.30; tall = .22; } else if (uId < 1.5) { vec2 q = abs(h.xz)-vec2(.44, .37); d = length(max(q, 0.)); } else if (uId < 2.5) { d = min(min(length(p-vec2(.26, 0.)), length(p-vec2(.045, .10))), length(p-vec2(-.17, .17)))-.086; d = min(d, length(p-vec2(-.05, -.14))-.10); tall = .30; }
        else { d = 1.; float c = cos(-.44), sn = sin(-.44); vec2 r = vec2(p.x*c-p.y*sn, p.x*sn+p.y*c); for (int i = 0; i < 11; i++) { vec2 q = abs(r-uCol4[i].xy)-uCol4[i].zw; d = min(d, length(max(q, 0.))); } }
        d = max(d, 0.); ao *= (1.-.72*exp(-d/.030))*(1.-tall*exp(-d/.16));
        // light falling out through the doorway
        if (uId > .5 && uId < 1.5 && h.z > .37) { float z0 = .02, k = (.37-z0)/(h.z-z0), x = uDoor.x+(h.x-uDoor.x)*k, w = .010+.10*(h.z-.37); em += a*uGlowCol*smoothstep(uDoor.y+w, uDoor.y-w, abs(x-uDoor.x))*1.35/(1.+pow((h.z-.37)*7.5, 2.)); } }
    #elif KIND == 4
      { vec3 p = (uInv*vec4(vW, 1.)).xyz, n = mat3(uInv)*N; ao = 1.; for (int k = 0; k < 3; k++) { float t = k == 0 ? .03 : k == 1 ? .09 : .22; ao *= mix(1., clamp(boxAt(p+n*t)/t, 0., 1.), k == 0 ? .45 : k == 1 ? .5 : .55); } ao = max(ao, .04);
        // each block was cut and brushed on its own
        float br = cn(vec2((vO.x+vO.z)*260.+vO.y*2., vO.y*5.))*.6+cn(vec2((vO.x+vO.z)*90., vO.y*2.))*.4; rough += br*.045; a *= 1.+br*.03; N = normalize(N+vec3(br*.012, 0., br*.012)); }
    #elif KIND == 3
      { vec2 q = vO.xy-vec2(uDoor.x, .22); em = uGlowCol*mix(1.25, .42, smoothstep(.02, .34, length(q))); a = vec3(0.); metal = 0.; }
    #endif
      // paper-fine tooth keeps large faces from looking computed
      float nv = max(dot(N, V), .02), nl = dot(N, uKeyDir); float sha = nl > 0. ? keyShadow(vW, N) : 0.; float d = max(nl, 0.)*sha*beam(vW); vec3 F0 = mix(vec3(.04), a, metal), dc = a*(1.-metal); vec3 A = aoColour(ao, max(dc, F0*.6));
      vec3 H = normalize(V+uKeyDir); float nh = max(dot(N, H), 0.), hv = max(dot(H, V), 0.), al = widen(N, max(rough*rough, .02)); vec3 F = F0+(1.-F0)*pow(1.-hv, 5.);
      vec3 bounce = uGroundBounce.rgb*max(-N.y*.5+.5, 0.)*uGroundBounce.w;
      vec3 col = dc*(uKeyCol*d*.34 + (irr(N)+bounce)*A) + uKeyCol*d*F*ggx(nh, al)*vis(max(nl, 0.), nv, al)*1.0;
      vec3 R = reflect(-V, N); float so = clamp(nv+ao*ao-.6+ao*.6, 0., 1.); rough = sqrt(al); vec3 env = gear(R, rough)*mix(.62, 1., clamp(beam(vW), 0., 1.)); env = mix(env, uGroundBounce.rgb*1.6*uGroundBounce.w + uLow, smoothstep(.12, -.35, R.y)); vec2 ab = vec2(-1.04, 1.04)*(min((1.-rough)*(1.-rough), exp2(-9.28*nv))*(1.-rough)+rough*-.0275+.0425)+vec2(rough*-.572+1.04-.0, rough*.022-.04+.0); vec3 Fe = F0 + (max(vec3(1.-rough), F0)-F0)*pow(1.-nv, 5.);
      #if KIND == 6
      { // polished brass in a dark room: the turning edge goes to deep bronze, then one hairline catches the light
        float g = 1.-nv; env *= mix(vec3(1.), a*vec3(.34, .24, .20), smoothstep(.40, .78, g)); Fe = mix(Fe, F0*.9, smoothstep(.4, .8, g)); env += uBoxCol*.30*smoothstep(.86, .97, g)*smoothstep(-.1, .7, dot(N, normalize(vec3(.75, .6, -.2)))); }
      #endif
      col += env*Fe*so*mix(.5, 1., ao) + em; gl_FragColor = vec4(min(col, vec3(6.)), 1.); }` });
}

// ambient occlusion per vertex, marched through a distance field
function occlude(geo, sdf, reach = .34) { const p = geo.attributes.position, n = geo.attributes.normal, o = new Float32Array(p.count), dirs = [[0, 0, 1], [.75, 0, .66], [-.75, 0, .66], [0, .75, .66], [0, -.75, .66]], N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { N.fromBufferAttribute(n, i); T.set(Math.abs(N.y) > .9 ? 1 : 0, Math.abs(N.y) > .9 ? 0 : 1, 0).cross(N).normalize(); B.crossVectors(N, T); const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let s = 0;
    for (const d of dirs) { D.set(0, 0, 0).addScaledVector(T, d[0]).addScaledVector(B, d[1]).addScaledVector(N, d[2]); let v = 1; for (const t of [.03, .08, .17, .32]) { if (t > reach) break; const h = sdf(x + D.x * t + N.x * .004, y + D.y * t + N.y * .004, z + D.z * t + N.z * .004); v = Math.min(v, Math.max(0, h) / (t * d[2] * .8) * (1 - t / .5) + t / .5); } s += v; }
    o[i] = Math.min(1, s / dirs.length); }
  geo.setAttribute("ao", new THREE.BufferAttribute(o, 1)); return geo; }
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const one = (g) => { g.setAttribute("ao", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); return g; };
const boxD = (x, y, z, cx, cy, cz, hx, hy, hz) => { const a = Math.abs(x - cx) - hx, b = Math.abs(y - cy) - hy, c = Math.abs(z - cz) - hz; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0); };
const cylD = (x, y, z, cx, cy, cz, r, h) => { const a = Math.hypot(x - cx, z - cz) - r, b = Math.abs(y - cy) - h; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); };
// lathe with rounded corners from [r, y, cornerRadius] points
function turned(pts, seg = 128) { const P = []; for (let i = 0; i < pts.length; i++) { const [r, y, c = 0] = pts[i]; if (!c || !i || i === pts.length - 1) { P.push(new THREE.Vector2(r, y)); continue; } const a = new THREE.Vector2(pts[i - 1][0] - r, pts[i - 1][1] - y).normalize(), b = new THREE.Vector2(pts[i + 1][0] - r, pts[i + 1][1] - y).normalize(); const p0 = [r + a.x * c, y + a.y * c], p2 = [r + b.x * c, y + b.y * c], k = c > .03 ? 14 : 5; for (let j = 0; j <= k; j++) { const t = j / k, q = 1 - t; P.push(new THREE.Vector2(q * q * p0[0] + 2 * q * t * r + t * t * p2[0], q * q * p0[1] + 2 * q * t * y + t * t * p2[1])); } }
  return new THREE.LatheGeometry(P, seg); }

export function makeObjects(sh, pal) {
  const made = [], mats = [], nm = {}; const inv = new THREE.Matrix4().makeRotationY(-TURN[1]).multiply(new THREE.Matrix4().makeTranslation(0, -PL, 0)); const extra = { uDoor: { value: new THREE.Vector4(...DOOR, 0) }, uHome: { value: inv }, uGlowCol: { value: new THREE.Color() }, uCol4: { value: COLS.map(([x, z, w, d]) => new THREE.Vector4(x, z, w / 2, d / 2)) }, uH: { value: COLS.map((c) => c[4]) }, uInv: { value: new THREE.Matrix4() } }; const M = (name, kind = 0) => { if (nm[name]) return nm[name]; const own = { uCol: { value: new THREE.Color() }, uSurf: { value: new THREE.Vector3(.4, 0, 0) }, uGroundBounce: pal.bounce, ...extra };  const m = solidMaterial(sh, own, kind); m.userData.own = own; m.userData.name = name; mats.push(m); return (nm[name] = m); };
  const group = () => { const g = new THREE.Group(); g.position.y = PL; made.push(g); return g; }; const add = (g, geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };

  { // Mirae: a studio microphone
    const g = group(), sdf = (x, y, z) => Math.min(y, cylD(x, y, z, 0, .03, 0, .29, .03), cylD(x, y, z, 0, .2, 0, .045, .2), cylD(x, y, z, 0, .60, 0, .19, .24), cylD(x, y, z, 0, 1.03, 0, .205, .19));
    const base = turned([[0, 0], [.30, 0, .006], [.30, .034, .012], [.262, .06, .012], [.05, .068, .02], [.045, .30, .01], [.075, .315, .008], [.075, .352, .008], [.03, .362], [0, .362]]);
    const body = turned([[0, .352], [.13, .352, .02], [.188, .385, .03], [.188, .735, .004], [.182, .738, .001], [.182, .745, .001], [.188, .748, .004], [.188, .80, .01], [.205, .806, .004], [.205, .836, .006], [.198, .842, .002], [.0, .842]]);
    const band = turned([[.200, 1.0], [.2105, 1.0, .004], [.2105, 1.022, .004], [.200, 1.022]]); const mesh = turned([[0, .842], [.198, .842], [.200, 1.10, .0], [.200, 1.235, .115], [0, 1.24]], 160);
    // more rows so the occlusion has somewhere to live
    add(g, occlude(mergeGeometries([base]), sdf), M("metalDark")); add(g, occlude(mergeGeometries([body, band]), sdf), M("metal")); add(g, occlude(mesh, sdf), M("grille", 1));
    const cap = turned([[0, 0], [.024, 0, .004], [.024, .012, .004], [0, .014]], 48).rotateX(Math.PI / 2).translate(0, .62, .187); add(g, one(cap), M("metalDark")); }
  { // Home.app: one small house, one open door. Walls, then a roof that sits a finger's breadth above them.
    const g = group(); g.rotation.y = TURN[1]; const hw = .42, hd = .355, b = .02, th = .115, gap = .014, eave = .63, top = 1.03, sl = (top - eave) / (hw + .018);
    const roofD = (x, y, z) => Math.max(Math.abs(x) * .681 + (y - top) * .732, -(Math.abs(x) * .681 + (y - top + th) * .732), Math.abs(z) - hd - .014, Math.abs(x) - hw - .018), sdf = (x, y, z) => Math.min(y, Math.max(boxD(x, y, z, 0, .45, 0, hw, .45, hd), Math.abs(x) * .681 + (y - top + th + gap) * .732), roofD(x, y, z));
    const s = new THREE.Shape(), w2 = hw - b, e2 = eave - th - gap - b * .3 + .018 * sl, t2 = top - th - gap - b * 1.36; s.moveTo(-w2, b); s.lineTo(w2, b); s.lineTo(w2, e2); s.lineTo(0, t2); s.lineTo(-w2, e2); s.closePath();
    const d = new THREE.Path(), [dx, dw, dh] = DOOR, r = dw + b; d.moveTo(dx - r, b * 1.02); d.lineTo(dx - r, dh - dw); d.absarc(dx, dh - dw, r, Math.PI, 0, true); d.lineTo(dx + r, b * 1.02); d.closePath(); s.holes.push(d);
    const v = new THREE.Path(), vx = -.17, vy = .375, vh = .052 + b; v.moveTo(vx - vh, vy - vh); v.lineTo(vx - vh, vy + vh); v.lineTo(vx + vh, vy + vh); v.lineTo(vx + vh, vy - vh); v.closePath(); s.holes.push(v);
    const e = new THREE.ExtrudeGeometry(s, { depth: hd * 2 - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 7, curveSegments: 40, steps: 14 }); e.translate(0, 0, -hd + b); add(g, occlude(e, sdf), M("stone", 2));
    const f = new THREE.Shape(), rw = hw + .018 - b, y0 = eave - th + b * .75, y1 = eave - b * .75; f.moveTo(-rw, y0); f.lineTo(0, top - th + b * .75); f.lineTo(rw, y0); f.lineTo(rw, y1); f.lineTo(0, top - b * 1.36); f.lineTo(-rw, y1); f.closePath();
    const q = new THREE.ExtrudeGeometry(f, { depth: hd * 2 + .028 - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 7, steps: 14 }); q.translate(0, 0, -hd - .014 + b); add(g, occlude(q, sdf), M("roof", 2));
    add(g, one(new THREE.PlaneGeometry(.66, .5, 1, 1).translate(0, .26, .03)), M("lamp", 3)); }
  const discs = [];
  { // FlowState: speak into the tube, neat pieces come out
    const g = group(); const curve = new THREE.CatmullRomCurve3([[-.31, 1.0, .19], [-.22, 1.10, .11], [-.06, 1.20, .02], [.12, 1.185, -.02], [.235, 1.06, -.01], [.26, .88, 0], [.26, .66, 0]].map((p) => new THREE.Vector3(...p)));
    const rad = .098, sdf = (x, y, z) => { let m = Math.min(y, cylD(x, y, z, -.05, .5, -.12, .022, .6)); for (let i = 0; i <= 12; i++) { const q = PT[i]; m = Math.min(m, Math.hypot(x - q.x, y - q.y, z - q.z) - rad); } return Math.max(m, -1); }; const PT = Array.from({ length: 13 }, (_, i) => curve.getPoint(i / 12));
    // one piece of metal: the bell opens out of the tube over its first third, turns over its lip and runs back inside
    const t0 = curve.getTangent(0).negate(), mouth = curve.getPoint(0).addScaledVector(t0, .17), run = new THREE.CatmullRomCurve3([mouth, mouth.clone().addScaledVector(t0, -.085), ...curve.points]); run.arcLengthDivisions = 600; const L = run.getLength(), flare = (s) => { const t = clamp01(1 - s / .40); return rad + .165 * t ** 4 + .018 * t * t; };
    { const secs = []; for (let i = 0; i <= 190; i++) { const s = L * (1 - i / 190) ** 1.25; secs.push([s, 0, 1]); } const lip = 10; for (let i = 1; i < lip; i++) secs.push([0, i / lip * Math.PI, 1]); for (let i = 0; i <= 90; i++) secs.push([(i / 90) ** 1.3 * L, Math.PI, .16 + .84 * (1 - clamp01(L * (i / 90) ** 1.3 / .30)) ** 1.6]);
      const m = 120, w = .0055, P = [], A = [], I = [], up = new THREE.Vector3(0, 0, 1), q = new THREE.Vector3(), T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(); secs.forEach(([s, a, ao], i) => { const f = s / L; run.getPointAt(f, q); run.getTangentAt(f, T); X.crossVectors(up, T).normalize(); Y.crossVectors(T, X); const r = flare(s) - w + Math.cos(a) * w, back = Math.sin(a) * w; for (let j = 0; j < m; j++) { const h = j / m * Math.PI * 2, c = Math.cos(h) * r, d = Math.sin(h) * r; P.push(q.x + X.x * c + Y.x * d - T.x * back, q.y + X.y * c + Y.y * d - T.y * back, q.z + X.z * c + Y.z * d - T.z * back); A.push(ao); if (i) { const k = (j + 1) % m, u = (i - 1) * m, v = i * m; I.push(u + j, v + j, u + k, u + k, v + j, v + k); } } });
      const horn = new THREE.BufferGeometry(); horn.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); horn.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); horn.setAttribute("ao", new THREE.Float32BufferAttribute(A, 1)); horn.setIndex(I); horn.computeVertexNormals(); add(g, horn, M("brass", 6)); }
    const ring = (y, r) => turned([[r - .012, y - .014], [r + .012, y - .014, .005], [r + .012, y + .014, .005], [r - .012, y + .014]]).translate(.26, 0, 0); add(g, one(mergeGeometries([ring(.668, rad), ring(.90, rad)])), M("brassDark", 6));
    const post = mergeGeometries([turned([[0, 0], [.10, 0, .004], [.10, .018, .006], [.021, .03, .012], [.021, 1.13], [0, 1.13]], 64).translate(-.05, 0, -.14)]); add(g, occlude(post, sdf), M("brassDark", 6));
    const disc = turned([[0, 0], [.086, 0, .012], [.086, .042, .012], [0, .043]], 80); const spec = []; [[.26, 0, 9], [.045, .10, 6], [-.17, .17, 3]].forEach(([x, z, n], s) => { for (let k = 0; k < n; k++) spec.push({ x: x + Math.sin(k * 7.3 + s) * .0022, z: z + Math.cos(k * 5.1 + s) * .0022, y: k * .0445, s, k, n }); });
    const im = new THREE.InstancedMesh(one(disc), M("ivory"), spec.length); im.frustumCulled = false; g.add(im); discs.push({ im, spec }); }
  const cols = [];
  { // Meridian: a stepped group of blocks; the tallest is the one that was found
    const g = group(); g.rotation.y = TURN[3]; COLS.forEach(([x, z, w, d, h], i) => { const G = new RoundedBoxGeometry(w, 1.7, d, 7, .016); G.translate(0, -.85, 0); const m = add(g, one(G), M(i === 7 ? "columnTop" : "column", 4)); m.position.set(x, h, z); cols.push(m); }); }

  const plinth = (w, h) => { const G = new RoundedBoxGeometry(w, h, w, 9, .034); G.translate(0, h / 2, 0); return one(G); }; const pms = [0, 1, 2, 3].map((i) => { const m = solidMaterial(sh, { uCol: { value: new THREE.Color() }, uSurf: { value: new THREE.Vector3(.7, 0, 0) }, uGroundBounce: pal.bounce, ...extra, uId: { value: i } }, 5); m.userData.own = m.uniforms; m.userData.name = "plinth"; mats.push(m); return m; });
  return { groups: made, mats, discs: discs[0], cols, colH: extra.uH.value, colInv: extra.uInv.value, plinth, pms, setColours(o) { extra.uGlowCol.value.setRGB(...o.glow); for (const m of mats) { const v = o[m.userData.name]; if (!v) continue; m.userData.own.uCol.value.setRGB(...v[0]); m.userData.own.uSurf.value.set(v[1], v[2], v[3] ?? 0); } }, dispose() { for (const g of made) g.traverse((o) => o.geometry?.dispose()); for (const m of mats) m.dispose(); } };
}
