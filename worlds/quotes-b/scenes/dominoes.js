// Dominoes. A single tile is tipped; the wave runs round the field, through it, and the faces it turns up are the words.
import * as THREE from "three";
import { BRDF, NOISE, SHADOW, Sun, Wake, clamp, damp, lerp, lin, onPlane, rng, setLines, shader, ss, track } from "../gfx.js";
import { narrow, setTiles, wide } from "../glyphs.js";

const Hh = 4.8, Ww = 2.4, Tt = 0.78, S = 1.9, PX = 2.62; // centimetres: height, width, thickness, spacing in a row, spacing between rows

// Tile angle over time, in units of "time the wave needs per tile". One table row per spacing between tiles.
function solveFall() {
  const N = 256, SPAN = 30, ROWS = 14, S0 = 1.3, S1 = 3.4, out = new Float32Array(N * ROWS);
  for (let r = 0; r < ROWS; r++) {
    const sp = lerp(S0, S1, r / (ROWS - 1)), th0 = Math.asin((sp - Tt) / Hh);
    // tile leaning on a neighbour that stands at angle p: its top edge lies on the neighbour's back face
    const lean = (p) => { const c = Math.cos(p), s = Math.sin(p); let lo = 0, hi = Math.PI / 2; for (let k = 0; k < 36; k++) { const m = (lo + hi) / 2, f = (Hh * Math.sin(m) - sp) * c - Hh * Math.cos(m) * s + Tt; f > 0 ? (hi = m) : (lo = m); } return (lo + hi) / 2; };
    const first = (x) => th0 * (0.42 * x + 0.58 * x * x);
    const at = (x) => { if (x <= 0) return 0; const f = Math.min(N - 1.001, (x / SPAN) * (N - 1)), i = Math.floor(f), a = f - i; return lerp(out[r * N + i], out[r * N + i + 1], a); };
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * SPAN; out[r * N + i] = x < 1 ? first(x) : lean(at(x - 1)); }
  }
  const t = new THREE.DataTexture(out, N, ROWS, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true;
  return { tex: t, SPAN, N, ROWS, row: (sp) => clamp((sp - S0) / (S1 - S0)) * (ROWS - 1) };
}

function tileGeometry() {
  const b = 0.17, h = [Ww / 2, Hh / 2, Tt / 2], pos = [], nor = [], face = [], idx = [], id = {};
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) for (const a of [-1, 1]) for (const c of [-1, 1]) {
    const s = [0, 0, 0]; s[ax] = sg; s[(ax + 1) % 3] = a; s[(ax + 2) % 3] = c;
    const p = s.map((v, k) => v * (h[k] - (k === ax ? 0 : b))); id[ax + ":" + s.join()] = pos.length / 3;
    pos.push(p[0], p[1] + Hh / 2, p[2]); const n = [0, 0, 0]; n[ax] = sg; nor.push(...n); face.push(ax === 2 && sg < 0 ? 1 : 0);
  }
  const v = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1] - Hh / 2, pos[i * 3 + 2]);
  const tri = (a, b2, c) => { const A = v(a), B = v(b2), C = v(c), n = B.clone().sub(A).cross(C.clone().sub(A)); n.dot(A.add(B).add(C)) > 0 ? idx.push(a, b2, c) : idx.push(a, c, b2); };
  const quad = (a, b2, c, d) => { tri(a, b2, c); tri(a, c, d); };
  const g = (ax, s) => id[ax + ":" + s.join()];
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) { const f = (a, c) => { const s = [0, 0, 0]; s[ax] = sg; s[(ax + 1) % 3] = a; s[(ax + 2) % 3] = c; return g(ax, s); }; quad(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)); }
  for (let ax = 0; ax < 3; ax++) { const p = (ax + 1) % 3, q = (ax + 2) % 3; for (const a of [-1, 1]) for (const c of [-1, 1]) { const f = (which, e) => { const s = [0, 0, 0]; s[ax] = e; s[p] = a; s[q] = c; return g(which, s); }; quad(f(p, -1), f(p, 1), f(q, 1), f(q, -1)); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(g(0, [x, y, z]), g(1, [x, y, z]), g(2, [x, y, z]));
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("aFace", new THREE.Float32BufferAttribute(face, 1)); geo.setIndex(idx);
  return geo;
}

export default function dominoes({ renderer, reduced }, sentence) {
  const scene = new THREE.Scene(), shadowScene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 5, 2500);
  const fall = solveFall(), sun = new Sun(4096), wake = new Wake(256, 160, { radius: 0.045, fade: 2.2, fadeB: 1.0 });
  const cGreen = lin("#0c5a45"), cPink = lin("#f3b9b4"), cFloor = lin("#eeb0ab");
  const U = {
    ...sun.u, tFall: { value: fall.tex }, uT: { value: 0 }, uFallK: { value: new THREE.Vector4(fall.SPAN, fall.N, fall.ROWS, 0) }, tWake: wake.tex, uPlane: { value: new THREE.Vector4() }, uPool: { value: new THREE.Vector4(0, 0, 1, 1) }, uHand: { value: new THREE.Vector4(0, 0, 0, 1) }, uBox: { value: 2.3 }, uStrip: { value: 0 }, uRim: { value: new THREE.Vector4(0.82, 0.38, -0.42, 1) },
    uGreen: { value: cGreen }, uPink: { value: cPink }, uFloor: { value: cFloor }, tUnder: { value: null }, uUnder: { value: new THREE.Vector4(0, 0, 1, 1) },
  };
  const VS = /* glsl */`
    in vec4 aPos; in vec4 aInfo; in float aFace;
    uniform sampler2D tFall, tWake; uniform float uT; uniform vec4 uFallK, uPlane, uHand;
    out vec3 vN, vP, vAx, vAy; out vec4 vL, vI;
    void main(){
      float x = uT - aInfo.x;
      float fx = clamp(x/uFallK.x, 0., 1.)*(uFallK.y-1.); ivec2 fi = ivec2(min(floor(vec2(fx, aInfo.y)), uFallK.yz-2.)); vec2 fa = vec2(fx, aInfo.y) - vec2(fi);
      float th = mix(mix(texelFetch(tFall, fi, 0).r, texelFetch(tFall, fi+ivec2(1,0), 0).r, fa.x), mix(texelFetch(tFall, fi+ivec2(0,1), 0).r, texelFetch(tFall, fi+ivec2(1,1), 0).r, fa.x), fa.y);
      th += (aInfo.w - .5)*.075*smoothstep(.7, 1.05, th); // none lies quite like the next
      // the hand: standing tiles lean away from it and rock back, fallen ones are lifted a little along its path
      vec3 wk = texture(tWake, (aPos.xy - uPlane.xy)/uPlane.zw + .5).rgb; float up = 1.-smoothstep(.02, .30, th);
      vec2 ax = vec2(sin(aPos.z), cos(aPos.z)), away = aPos.xy - uHand.xy; float dist = length(away), k = uHand.z*exp(-dist*dist/uHand.w);
      float lean = dot(away/max(dist, .5), ax)*k*min(dist*.25, 1.) + .9*dot(wk.rg, ax)*wk.b*cos((1.-wk.b)*5.5);
      th += up*.27*clamp(lean, -1., 1.) - (1.-up)*smoothstep(.7, 1.05, th)*min(.20, .17*smoothstep(.0, .7, wk.b) + .16*k)*(.75+.5*aInfo.w);
      vec3 q = position; q.z -= ${(Tt / 2).toFixed(3)};
      float c = cos(th), s = sin(th);
      vec3 p = vec3(q.x, q.y*c - q.z*s, q.y*s + q.z*c + ${(Tt / 2).toFixed(3)}), n = vec3(normal.x, normal.y*c - normal.z*s, normal.y*s + normal.z*c);
      float ca = cos(aPos.z), sa = sin(aPos.z);
      p = vec3(p.x*ca + p.z*sa, p.y, -p.x*sa + p.z*ca); n = vec3(n.x*ca + n.z*sa, n.y, -n.x*sa + n.z*ca);
      vAx = vec3(ca, 0., -sa); vAy = vec3(s*sa, c, s*ca);
      vP = p + vec3(aPos.x, 0., aPos.y); vN = n; vL = vec4(position, aFace); vI = vec4(aInfo.z, th, aInfo.w, max((1.-smoothstep(5., 15., x))*step(0., x), .9*max(k*.8, smoothstep(.05, .8, wk.b)*.8)));
      gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
    }`;
  const LIGHT = /* glsl */`
    uniform vec3 uGreen, uPink, uFloor;
    vec3 SUN = vec3(1., .91, .77)*4.6;
    uniform vec4 uPool, uRim; uniform float uBox, uStrip; float still = 0.; // the lamp covers a pool of floor round the crest and falls off towards the lower left
    float pool(vec3 p){ return mix(.20, 1.22, smoothstep(1.40, .06, length((p.xz-uPool.xy)/uPool.zw))); }
    // a studio: one wide soft box high behind the field, one low strip at the left, pale walls
    vec3 room(vec3 d, float r){
      vec3 c = mix(uFloor*.34, vec3(.60,.62,.64), smoothstep(-.12-r, .3+r, d.y));
      if (d.y > 0.) { vec2 q = d.xz/max(d.y, .05); float e = .12 + r*1.6;
        float a = smoothstep(1.5+e, 1.5-e, abs(q.x+.5))*smoothstep(.62+e, .62-e, abs(q.y+1.05)); c += vec3(1.,.98,.95)*uBox*a/(1.+r*1.5); }
      { float w = .085 + r*.10, az = dot(normalize(d.xz+1e-4), vec2(-.72,-.69)); c += vec3(1.,.97,.90)*uStrip*still*exp(-pow((d.y-.10)/w, 2.))*smoothstep(.55, .95, az); } // a strip low behind on the left: only tiles still on their way down can mirror it
      return c;
    }
    vec3 lit(vec3 alb, vec3 n, vec3 v, float rough, float vis, float ao, vec3 bounce, float gloss, float edge){
      float nl = max(dot(n, uSun), 0.), nv = max(dot(n, v), .02); vec3 h = normalize(uSun+v); float nh = max(dot(n,h),0.), vh = max(dot(v,h),0.);
      float a = rough*rough; vec3 f0 = vec3(.045);
      vec3 sky = mix(bounce, vec3(.46,.50,.56), n.y*.5+.5);
      vec3 col = alb*(SUN*nl*vis/3.14159 + sky*ao);
      vec3 F = f0 + (1.-f0)*pow(1.-nv, 5.)*(1.-rough*.7);
      col += min(D_ggx(nh, a)*V_sm(nv, nl, a), 3.)*F_s(f0, vh)*SUN*nl*vis*.15*gloss;
      col += room(reflect(-v, n), rough)*F*ao*.55*gloss;
      // a second, warm lamp low on the far right draws a thin line along every upper edge
      float rl = max(dot(n, uRim.xyz), 0.); vec3 h2 = normalize(uRim.xyz+v); col += (alb*rl*.62 + .05*min(D_ggx(max(dot(n,h2),0.), a)*V_sm(nv, rl, a), 4.)*rl)*vec3(1.,.80,.58)*uRim.w*edge;
      return col;
    }`;
  const matTile = shader(VS, /* glsl */`
    in vec3 vN, vP, vAx, vAy; in vec4 vL, vI;
    ${NOISE}${BRDF}${SHADOW}${LIGHT}
    void main(){
      vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
      float back = smoothstep(.45, .55, vL.w);
      vec3 alb = mix(uGreen, uPink, back*vI.x*smoothstep(.12, .6, vI.y));
      float r1 = fract(vI.z*17.3), r2 = fract(vI.z*41.7); alb *= .93 + .12*vI.z; alb = mix(alb, alb*vec3(1.10,.98,.86), (r1-.5)*.5);
      // hand paint: very slight unevenness, only close up
      float px = fwidth(vL.x) + fwidth(vL.y); float fine = smoothstep(.12, .02, px);
      float gr = vn2(vL.xy*9. + vI.z*90.) - .5; alb *= 1. + gr*.05*fine;
      n = normalize(n + .030*vec3(r1-.5, 0., r2-.5) + fine*.02*vec3(gr, vn2(vL.yx*7.+3.)-.5, 0.));
      // the face of a domino: a cut across the middle, shallow round pips in each half
      float cut = 0.; if (abs(vL.z) > ${(Tt / 2 - 0.02).toFixed(2)} && back*vI.x < .5) {
        vec2 q = vec2(vL.x, abs(vL.y-2.4)-1.17); float half_ = step(2.4, vL.y), num = floor(fract(vI.z*mix(7.9, 23.1, half_))*6.) + 1.; vec2 c = clamp(floor(q/.68+.5), -1., 1.); q -= c*.68; float odd = mod(num, 2.);
        float has = c == vec2(0.) ? odd : c.x*c.y > .5 ? step(1.5, num) : c.x*c.y < -.5 ? step(3.5, num) : c.y == 0. ? step(5.5, num) : 0.;
        float r = length(q), aa = max(px*.6, .02), pip = has*smoothstep(.235+aa, .235-aa, r), bar = smoothstep(.055+aa, .055-aa, abs(vL.y-2.4))*smoothstep(.98, .92, abs(vL.x)); float keep = smoothstep(.30, .10, px);
        cut = max(pip, bar)*mix(.55, 1., keep); vec2 slope = pip > bar ? -q/.235 : vec2(0., -(vL.y-2.4)/.055); n = normalize(n + cut*keep*.85*(vAx*slope.x + vAy*slope.y)); }
      alb *= 1. - .42*cut;
      still = mix(.07, 1., vI.w); float th = vI.y, up = vL.y/${Hh.toFixed(2)};
      // light that cannot get in between neighbours
      float stand = mix(.30, 1., smoothstep(-.1, 1., up)), down = mix(.60, 1., smoothstep(.55, .80, up));
      float side = smoothstep(${(Ww / 2 - 0.12).toFixed(2)}, ${(Ww / 2).toFixed(2)}, abs(vL.x)), cap = smoothstep(${(Hh - 0.2).toFixed(2)}, ${(Hh - 0.05).toFixed(2)}, vL.y);
      float ao = mix(stand, vL.w > .5 ? down : mix(.35, 1., cap), smoothstep(.2, 1.15, th))*mix(1., .95, side);
      if (n.y > .7 && th < .3) ao = 1.;
      float vis = sunVis(vP, n, .006);
      SUN *= pool(vP); outColor = vec4(lit(alb, n, v, .25 + .10*r2 + gr*.05*fine, vis, ao, uFloor*.36, mix(1., .35, back*vI.x*smoothstep(1.02, 1.12, th)), max(cap, smoothstep(.75,1.,up)*(1.-smoothstep(.1,.5,th))*(1.+2.5*vI.w))*pool(vP)), 1.);
    }`, U);
  const matFloor = shader(`out vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`, /* glsl */`
    in vec3 vP; uniform sampler2D tUnder; uniform vec4 uUnder;
    ${NOISE}${BRDF}${SHADOW}${LIGHT}
    void main(){
      vec3 v = normalize(cameraPosition - vP), n = vec3(0,1,0);
      float px = fwidth(vP.x)+fwidth(vP.z), fine = smoothstep(.5, .06, px);
      float g = vn2(vP.xz*3.1)-.5 + (vn2(vP.xz*11.)-.5)*.6; float big = fbm2(vP.xz*.012);
      n = normalize(n + fine*.012*vec3(g, 0., vn2(vP.zx*3.3)-.5));
      float ao = 1.;
      vec3 alb = uFloor*(.97 + .06*big + .02*g*fine);
      SUN *= pool(vP); outColor = vec4(lit(alb, n, v, .52, sunVis(vP, n, .006), ao, uFloor*.3, .6, 0.), 1.);
      // hardly any light reaches the floor in between the rows, and what does has turned green
      outColor.rgb *= mix(vec3(1.), vec3(.10,.31,.24), texture(tUnder, (vP.xz-uUnder.xy)/uUnder.zw).r);
    }`, U);
  const matShadow = shader(VS, `void main(){ outColor = vec4(1.); }`, U, { side: THREE.DoubleSide });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), matFloor); floor.frustumCulled = false; scene.add(floor);
  let mesh = [], geos = [], shMesh = [], plan, tall = null;

  // Where every tile stands and when the wave reaches it. One broad river of rows: it begins with a single tile and widens by one row at a time.
  function build(isTall) {
    const R = rng(7), face = isTall ? narrow : wide, words = setTiles(setLines(sentence, [1, 2, 1]), face, isTall ? 17 : 15);
    // Rows stand close under the words and open up towards both banks, so the outer ones read as single files.
    const tw = words.w * (isTall ? PX : S), td = words.h * (isTall ? S : PX), hx = tw / 2, hz = td / 2, edge = isTall ? 3 : 4, core = (isTall ? words.w : words.h) + 4, lanes = core + edge * 2, half = (lanes - 1) / 2;
    const across = (k) => { const o = Math.max(0, Math.abs(k) - core / 2); return Math.sign(k) * (Math.abs(k) * PX + 0.16 * o * (o + 1)); }, bank = across(half);
    // Level under the words, then bending away on both sides: lower left behind, upper right ahead. Drawn by its curvature so the rows never pinch.
    const run = isTall ? hz : hx, bend = 1 / (bank * 1.95), ramp = 40, most = isTall ? 0.62 : 0.98, before = isTall ? 300 : 280, after = isTall ? 220 : 260;
    const side = (len, flat) => { const o = [[0, 0, 0, 0]]; let x = 0, z = 0, a = 0; for (let q = 1; q * S <= len; q++) { const d = q * S - flat, want = bend * ss(0, ramp, d); a = Math.min(most, a + want * S * (1 - ss(most * 0.72, most * 1.02, a))); x += Math.cos(a) * S; z -= Math.sin(a) * S; o.push([x, z, a, Math.max(0, d)]); } return o; };
    const R1 = side(run + after, isTall ? hz + 4 : hx - 34), L1 = side(run + before, isTall ? hz + 4 : hx - 10).slice(1).reverse(), mid = L1.length;
    // On a phone the same river runs down the page instead of across it.
    const turned = (x, z) => (isTall ? [z, x] : [x, z]);
    const pts = [...L1.map(([x, z]) => turned(-x, -z)), ...R1.map(([x, z]) => turned(x, z))].map(([x, z]) => ({ x, z })), n = pts.length - 1;
    const dirs = [...L1, ...R1].map((q) => turned(Math.cos(q[2]), -Math.sin(q[2]))), past = [...L1, ...R1].map((q) => q[3]);
    const grow = (k) => Math.round(1.55 * k + 0.05 * k * k); // how many tiles after the first one row k begins
    const groups = [], path = [], STEP = 24; let done = 0, begun = 1e9, count = 0;
    for (let i = 0; i <= n; i++) {
      const [dx, dz] = dirs[i], q = dirs[Math.min(n, i + 1)], turn = Math.atan2(q[1] * dx - q[0] * dz, q[0] * dx + q[1] * dz), g = (groups[Math.floor(i / STEP)] ??= []);
      path.push([pts[i].x, pts[i].z]);
      for (let j = lanes - 1; j >= 0; j--) { // nearest row first, so hidden tiles cost nothing
        const k = j - half, ak = Math.abs(k - (half % 1)); if (i < grow(ak)) continue;
        // on the outside of a bend the rows fan out
        const outer = (i > mid ? k > 0 : k < 0) !== isTall, off = across(k) * (1 + (outer ? 0.30 : 0.05) * ss(0, 170, past[i]) * (i < mid ? ss(0, 60, i) : 1)), x = pts[i].x - dz * off, z = pts[i].z + dx * off, gap = S - turn * off;
        const col = i - mid + ((isTall ? words.h : words.w) >> 1), row = j - edge - 2, cov = isTall ? words.on(words.w - 1 - row, col) : words.on(col, row); // the words are set along the rows
        const T = i + 0.3 * Math.min(ak, 6) + (R() - 0.5) * 0.3 + 1.9 * Math.sin(k * 0.27 + i * 0.03) + 1.9; if (cov) { done = Math.max(done, T); begun = Math.min(begun, T); }
        g.push([x, z, Math.atan2(dx, dz) + (R() - 0.5) * 0.055, T, fall.row(gap), cov ? 1 : 0, R()]); count++;
      }
    }
    { // plan view of the ground the tiles stand on
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const g of groups) for (const t of g ?? []) { x0 = Math.min(x0, t[0]); x1 = Math.max(x1, t[0]); z0 = Math.min(z0, t[1]); z1 = Math.max(z1, t[1]); }
      x0 -= 8; z0 -= 8; x1 += 8; z1 += 8; const q = 2048 / Math.max(x1 - x0, z1 - z0), c = document.createElement("canvas"); c.width = Math.ceil((x1 - x0) * q); c.height = Math.ceil((z1 - z0) * q);
      const g2 = c.getContext("2d"); g2.fillStyle = "#000"; g2.fillRect(0, 0, c.width, c.height); g2.fillStyle = "#fff";
      for (const g of groups) for (const t of g ?? []) { const ca = Math.cos(t[2]) * q, sa = Math.sin(t[2]) * q; g2.setTransform(ca, -sa, sa, ca, (t[0] - x0) * q, (t[1] - z0) * q); g2.fillRect(-PX * 0.5, -0.4, PX, S + 0.6); }
      U.tUnder.value?.dispose(); const tex = new THREE.CanvasTexture(c); tex.flipY = false; tex.anisotropy = 8; U.tUnder.value = tex; U.uUnder.value.set(x0, z0, c.width / q, c.height / q);
    }
    for (const m of [...mesh, ...shMesh]) { scene.remove(m); shadowScene.remove(m); } for (const g of geos) g.dispose(); mesh = []; shMesh = []; geos = [];
    for (const tiles of groups) {
      if (!tiles?.length) continue; const geo = tileGeometry(), A = new Float32Array(tiles.length * 4), B = new Float32Array(tiles.length * 4), bb = new THREE.Box3();
      tiles.forEach((t, i) => { A.set([t[0], t[1], t[2], 0], i * 4); B.set([t[3], t[4], t[5], t[6]], i * 4); bb.expandByPoint(new THREE.Vector3(t[0], 0, t[1])); });
      geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute("aInfo", new THREE.InstancedBufferAttribute(B, 4)); geo.instanceCount = tiles.length;
      geo.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); geo.boundingSphere.radius += 6; geos.push(geo);
      const m = new THREE.Mesh(geo, matTile), h = new THREE.Mesh(geo, matShadow); scene.add(m); shadowScene.add(h); mesh.push(m); shMesh.push(h);
    }
    plan = { hx, hz, path, begun, done, total: n, count, wide: bank };
    U.uPlane.value.set(0, 0, hx * 2 + 200, hz * 2 + 200);
  }

  let rig;
  const look = { aperture: 0, focus: 1, exposure: 0.98, contrast: 0.22, sat: 1.03, vignette: 0.1, maxBlur: 0.012, clear: 0xeeb0ab };
  function resize(w, h) {
    const t = w / h < 0.8; if (t !== tall) { tall = t; build(t); }
    camera.aspect = w / h; const fov = 24; camera.fov = fov; look.exposure = tall ? 1.2 : 1; const k = Math.tan((fov / 2) * Math.PI / 180);
    const D = tall ? (plan.hx * 1.14) / (k * camera.aspect) : Math.max(plan.hz * 1.05, (plan.hx * 1.6) / camera.aspect) / k, b = plan.begun, d = plan.done;
    // On a phone the river runs towards the viewer, so the camera starts behind the first tile and swings round while it climbs.
    const open = tall ? 153 : -28;
    // T = wave position; follow = how much the camera travels with the wave
    rig = track([
      { t: 0, T: 0, dist: tall ? 74 : 60, pitch: tall ? 21 : 17, yaw: open, follow: 1, ahead: 0 },
      { t: 0.04, T: 1.2, dist: tall ? 77 : 62, pitch: tall ? 21.5 : 17.5, yaw: open, follow: 1, ahead: 0 },
      { t: 0.11, T: 11, dist: tall ? 110 : 84, pitch: tall ? 27 : 22, yaw: open + (tall ? -5 : 1), follow: 1, ahead: 1 },
      { t: 0.24, T: b * 0.6, dist: D * 0.58, pitch: tall ? 44 : 31, yaw: tall ? 74 : -14, follow: 1, ahead: 10 },
      { t: 0.37, T: lerp(b, d, 0.1), dist: D * 0.80, pitch: tall ? 46 : 36, yaw: tall ? 9 : 2, follow: 0.62, ahead: 6 },
      { t: 0.53, T: lerp(b, d, 0.72), dist: D * 0.93, pitch: tall ? 53 : 42, yaw: tall ? 0 : 7, follow: 0.25, ahead: 0 },
      { t: 0.65, T: d + 5, dist: D, pitch: tall ? 57 : 45, yaw: tall ? 0 : 9, follow: 0, ahead: 0 },
      { t: 0.93, T: d + 17, dist: D * 0.97, pitch: tall ? 56 : 44, yaw: tall ? 0 : 11, follow: 0, ahead: 0 },
      { t: 1, T: d + 32, dist: D * 0.9, pitch: 41, yaw: tall ? 5 : 20, follow: 0.42, ahead: 0 },
    ]);
  }
  let hold = 0, hx = 0, hz = 0;
  const tgt = new THREE.Vector3(), sunDir = new THREE.Vector3(-0.62, 0.62, -0.46).normalize();
  const at = (T) => { const f = clamp(T, 0, plan.path.length - 1.001), i = Math.floor(f), a = f - i, p = plan.path[i], q = plan.path[i + 1]; return [lerp(p[0], q[0], a), lerp(p[1], q[1], a)]; };
  function follow(T) { let x = 0, z = 0; for (let k = -4; k <= 4; k++) { const p = at(T + k * 4); x += p[0]; z += p[1]; } return [x / 9, z / 9]; }
  return {
    scene, camera, look, fine: 1.35, fineTall: 2,
    resize,
    frame(u, time, dt, pointer) {
      const k = rig(u); U.uT.value = k.T;
      const f = follow(k.T + k.ahead), fz = tall ? 0 : -3.5; tgt.set(lerp(tall ? 0 : plan.hx * 0.245, f[0], k.follow), 1.2, lerp(fz, f[1], k.follow));
      const pi = (k.pitch * Math.PI) / 180, ya = (k.yaw * Math.PI) / 180;
      camera.position.set(tgt.x + Math.sin(ya) * Math.cos(pi) * k.dist, tgt.y + Math.sin(pi) * k.dist, tgt.z + Math.cos(ya) * Math.cos(pi) * k.dist);
      camera.near = k.dist * 0.2; camera.far = k.dist * 5; camera.lookAt(tgt); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      { // the lens stays on the first tile until it has gone, then on the crest
        const w = at(Math.max(0, k.T - 1.5)), f0 = [w[0] - camera.position.x, 3 - camera.position.y, w[1] - camera.position.z], fw = [tgt.x - camera.position.x, tgt.y - camera.position.y, tgt.z - camera.position.z];
        look.focus = lerp((f0[0] * fw[0] + f0[1] * fw[1] + f0[2] * fw[2]) / k.dist, k.dist, ss(0.16, 0.34, u)); look.aperture = lerp(0.045, 0, ss(0.1, 0.42, u)); }
      const low = ss(0.10, 0.55, u); sunDir.set(-0.62, lerp(0.62, 0.40, low), tall ? -0.42 : lerp(0.42, -0.42, ss(0.06, 0.42, u))).normalize();
      const crest = follow(k.T - 6), wide = ss(0.3, 0.6, u), aw = Math.max(0.8, camera.aspect / 1.6);
      U.uPool.value.set(lerp(tgt.x - k.dist * 0.1, crest[0] - k.dist * 0.10, wide), lerp(tgt.z - k.dist * 0.06, tall ? crest[1] - k.dist * 0.1 : -plan.hz * 0.35, wide), k.dist * lerp(0.5, 0.40, wide) * aw, k.dist * lerp(0.42, 0.34, wide));
      U.uBox.value = lerp(2.3, 1.0, wide); U.uStrip.value = 10 * ss(0.05, 0.3, u); U.uRim.value.w = lerp(0.9, 2.6, ss(0.25, 0.6, u)); sun.aim(tgt, sunDir, Math.max(60, k.dist * 0.27 * Math.max(1, camera.aspect)), 700, 0.028);
      const p = pointer.active ? onPlane(camera, pointer, 2) : null, P = U.uPlane.value;
      hold = damp(hold, p ? 1 : 0, 3, dt); if (p) { hx += (p.x - hx) * (1 - Math.exp(-dt * 8)); hz += (p.z - hz) * (1 - Math.exp(-dt * 8)); } U.uHand.value.set(hx, hz, hold, Math.pow(Math.max(9, k.dist * 0.055), 2));
      wake.step(renderer, p ? (p.x - P.x) / P.z + 0.5 : null, p ? (p.z - P.y) / P.w + 0.5 : null, dt);
      for (const m of mesh) m.renderOrder = m.geometry.boundingSphere.center.distanceTo(camera.position); floor.renderOrder = 1e5;
      sun.render(renderer, shadowScene);
    },
    dispose() { U.tUnder.value?.dispose(); for (const g of geos) g.dispose(); fall.tex.dispose(); matTile.dispose(); matFloor.dispose(); matShadow.dispose(); floor.geometry.dispose(); sun.dispose(); wake.dispose(); },
  };
}
