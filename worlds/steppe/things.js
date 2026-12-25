// Everything built by people on the steppe: the name, six stones, and the four project structures.
import * as THREE from "three";
import { mergeGeometries, mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { COMMON, HASH } from "./glsl.js";
import letters from "./letters.json";

const rad = Math.PI / 180;
// Heading: 0 looks south (-z), positive turns west (+x). A thing "facing" heading h shows its front (+z in its own space) to a camera looking along h.
const place = (o, x, y, z, heading) => { o.position.set(x, y, z); o.rotation.y = -heading * rad; return o; };

const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const bare = (g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal") q.deleteAttribute(k); return q; };
const merge = (l) => mergeGeometries(l.map(bare));

export function lettersGeometry(cap = 15, depth = 4, from = 0, to = 8) {
  const glyphs = letters.glyphs.slice(from, to), space = [0.13, 0.13, 0.09, 0.10, 0.20, 0.21, 0.19].slice(from); const parts = [], spans = []; let pen = 0;
  glyphs.forEach((g, i) => { const area = (c) => c.reduce((s, p, j) => { const q = c[(j + 1) % c.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2; const sorted = [...g.cont].sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
    const clean = (c) => c.filter((p, j) => { const q = c[(j + 1) % c.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > .002; }); const v = (c) => clean(c).map((p) => new THREE.Vector2(p[0] * cap, p[1] * cap));
    const sh = new THREE.Shape(v(sorted[0])); sh.holes = sorted.slice(1).map((c) => new THREE.Path(v(c)));
    let geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: .13, bevelSize: .11, bevelOffset: -.11, bevelSegments: 2, steps: 1 }); geo = toCreasedNormals(bare(geo), .5);
    geo.computeBoundingBox(); const b = geo.boundingBox; geo.translate(pen - b.min.x, 0, -depth / 2); spans.push([pen, b.max.x - b.min.x]); pen += b.max.x - b.min.x + (space[i] ?? 0) * cap * 1.25; parts.push(geo); });
  const w = spans.at(-1)[0] + spans.at(-1)[1]; const g = mergeGeometries(parts); g.translate(-w / 2, 0, 0); g.userData.width = w; return g;
}

// The six stones come from tools/bake-stones.mjs: split faces, ledges, chips and cracks from a distance field.
export async function loadStones() {
  const buf = await (await fetch(new URL("./assets/stones.bin", import.meta.url).href)).arrayBuffer(); const A = 132, B = 150, n = A * B * 4, idx = new Uint32Array(A * (B - 1) * 6); let k = 0;
  for (let b = 0; b < B - 1; b++) for (let a = 0; a < A; a++) { const p = b * A + a, q = b * A + (a + 1) % A; idx.set([p, p + A, q, q, p + A, q + A], k); k += 6; } const index = new THREE.BufferAttribute(idx, 1);
  return Array.from({ length: 6 }, (_, i) => { const at = i * n * 3, P = new Int16Array(buf.slice(at, at + n * 2)), N = new Int8Array(buf.slice(at + n * 2, at + n * 3)); const g = new THREE.BufferGeometry(); const pos = new Float32Array(A * B * 3), ex = new Float32Array(A * B * 2); for (let v = 0; v < A * B; v++) { for (let c = 0; c < 3; c++) pos[v * 3 + c] = P[v * 4 + c] / 2400; ex[v * 2] = P[v * 4 + 3] / 32767; ex[v * 2 + 1] = N[v * 4 + 3] / 127; }
    const nb = new THREE.InterleavedBuffer(N, 4); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute("aX", new THREE.BufferAttribute(ex, 2)); g.setIndex(index); let top = 0; for (let v = 1; v < pos.length; v += 3) top = Math.max(top, pos[v]); g.userData.top = top; return g; });
}
const smooth = (t) => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));

// A concrete sound mirror: a thick slab, cast in lifts, with a deep bowl that gathers sound at a listening post.
export function mirrorGeometry() {
  const R = 7.6, cy = 6.6, r = 6.0, dp = 2.75, th = 3.2; const s = new THREE.Shape(); s.moveTo(-R - .25, -2.5); s.lineTo(R + .25, -2.5); s.lineTo(R, cy); s.absarc(0, cy, R, 0, Math.PI, false); s.lineTo(-R - .25, -2.5);
  const hole = new THREE.Path(); hole.absarc(0, cy, r, 0, Math.PI * 2, true); s.holes.push(hole);
  const slab = toCreasedNormals(bare(new THREE.ExtrudeGeometry(s, { depth: th - .2, bevelEnabled: true, bevelThickness: .10, bevelSize: .10, bevelOffset: -.10, bevelSegments: 2, curveSegments: 128 })), .6); slab.translate(0, 0, -th + .10);
  const rs = (r * r + dp * dp) / (2 * dp), pts = []; for (let i = 64; i >= 0; i--) { const q = (r + .02) * i / 64; pts.push(new THREE.Vector2(q, rs - Math.sqrt(rs * rs - q * q) - dp)); }
  const bowl = new THREE.LatheGeometry(pts, 160); bowl.rotateX(Math.PI / 2); bowl.translate(0, cy, -.02);
  const back = [-4.6, 0, 4.6].map((x) => box(.9, 10, 3.4, x, 2.1, -4.4));
  const g = merge([slab, bowl, ...back]); g.rotateX(-4 * rad); return g;
}
// The listening horn in the focus of the bowl: a thin flare with a rolled lip, held in a yoke, its cable tied down the post.
export function hornGeometry() {
  const n = 40, L = 1.75, r = (t) => .055 + .10 * t + .50 * Math.pow(t, 3.1), out = [], T = .028; for (let i = 0; i <= n; i++) out.push(new THREE.Vector2(r(i / n) + T, L * i / n));
  for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; out.push(new THREE.Vector2(r(1) + T / 2 + Math.cos(a) * T * 1.1, L + Math.sin(a) * T * 1.1)); } for (let i = n; i >= 0; i--) out.push(new THREE.Vector2(r(i / n), L * i / n));
  const g = new THREE.LatheGeometry(out, 72); const cap = new THREE.CylinderGeometry(.10, .10, .34, 24); cap.translate(0, -.14, 0); const q = merge([g, cap]); q.rotateX(-Math.PI / 2); q.translate(0, 6.6, 14.7); return q;
}
export function postGeometry() {
  const p = new THREE.CylinderGeometry(.06, .085, 7.0, 16); p.translate(0, 2.75, 14.55); const ring = new THREE.TorusGeometry(.17, .022, 8, 32); ring.translate(0, 6.6, 14.3); const neck = new THREE.CylinderGeometry(.03, .045, .24, 10); neck.translate(0, 6.35, 14.42);
  const cable = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 6.6, 15.0], [0, 6.42, 15.22], [.02, 5.9, 15.05], [.03, 5.2, 14.68], [.03, 3.2, 14.67], [.03, .2, 14.69]].map((a) => new THREE.Vector3(...a))), 60, .016, 7); return merge([p, ring, neck, cable]);
}

export function houseGeometry() {
  const W = 9.4, D = 6, H = 3, Rf = 2.75, sh = new THREE.Shape(); sh.moveTo(-D / 2, -1.6); sh.lineTo(D / 2, -1.6); sh.lineTo(D / 2, H); sh.lineTo(0, H + Rf); sh.lineTo(-D / 2, H); sh.closePath();
  const body = bare(new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false })); body.rotateY(Math.PI / 2); body.translate(-W / 2, 0, 0);
  const L = Math.hypot(D / 2 + .5, Rf * (D / 2 + .5) / (D / 2)), a = Math.atan2(Rf, D / 2), roofs = [1, -1].map((s) => { const r = new THREE.BoxGeometry(W + .9, .17, L); r.translate(0, .1, L / 2 - .02); r.rotateX(a); if (s < 0) r.rotateY(Math.PI); r.translate(0, H + Rf, 0); return r; });
  const chim = box(.75, 1.7, .75, 2.6, H + Rf + .2, -.5), cap = box(.95, .14, .95, 2.6, H + Rf + 1.1, -.5);
  const zf = D / 2, fr = (x, y, w, h) => [box(w + .24, .12, .12, x, y + h / 2 + .06, zf + .03), box(w + .34, .1, .2, x, y - h / 2 - .05, zf + .05), box(.12, h, .12, x - w / 2 - .06, y, zf + .03), box(.12, h, .12, x + w / 2 + .06, y, zf + .03), box(.055, h, .06, x, y, zf + .04), box(w, .055, .06, x, y + h * .12, zf + .04)];
  const wins = [[2.35, 1.55, 1.35, 1.3], [-2.75, 1.55, 1.1, 1.3]]; const glass = wins.map(([x, y, w, h]) => box(w, h, .03, x, y, zf + .015));
  const back = [box(1.35, 1.3, .03, -1.6, 1.55, -zf - .015)], bt = fr(-1.6, 1.55, 1.35, 1.3).map((g) => { g.translate(0, 0, -zf); g.scale(1, 1, -1); g.translate(0, 0, -zf); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } g.computeVertexNormals(); return g; });
  const door = box(1.0, 2.1, .08, -.35, 1.0, zf + .03); const step = box(1.6, .3, .9, -.35, -.12, zf + .5);
  return { walls: merge([body, chim, step]), roof: merge([...roofs, cap]), trim: merge([...wins.flatMap((w) => fr(...w)), ...bt]), dark: merge([door, glass[1]]), lit: merge([glass[0], ...back]) };
}

export function wireLine() {
  const n = 7, gap = 25, poles = [], wires = [], levels = [[8.55, -1.05], [8.55, 1.05], [7.45, -1.05], [7.45, 1.05]], at = (lv, s) => { const [y, z] = levels[lv]; const u = s / gap + (n - 1) / 2, f = u - Math.floor(u); return new THREE.Vector3(s, y + .22 - 4 * .52 * f * (1 - f), z); };
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap; const p = new THREE.CylinderGeometry(.105, .16, 11, 14); p.translate(x, 3.9, 0); poles.push(p); for (const y of [8.45, 7.35]) { poles.push(box(.12, .14, 2.5, x + .13, y, 0)); for (const z of [-1.05, 1.05]) { const c = new THREE.CylinderGeometry(.045, .06, .2, 8); c.translate(x + .13, y + .15, z); poles.push(c); } } }
  for (let l = 0; l < 4; l++) { const pts = []; const half = gap * (n - 1) / 2; for (let i = 0; i <= (n - 1) * 14; i++) pts.push(at(l, -half + i * gap / 14)); wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, .021, 5)); }
  return { poles: merge(poles), wires: merge(wires), at };
}

// Wind masts. Each head points its own way: some carry a vane, some a second pair of arms lower down, some only cups.
export function mastGeometry(h, kind, turn, turn2) {
  const pole = new THREE.CylinderGeometry(.07, .17, h + 2.5, 14); pole.translate(0, h / 2 - 1.25, 0); const l = [pole];
  const arm = (y, len, a, end) => { const b = new THREE.CylinderGeometry(.028, .028, len, 8); b.rotateZ(Math.PI / 2); b.translate(len / 2, y, 0); const g = [b, ...end(len, y)]; for (const q of g) { q.rotateY(a); l.push(q); } };
  const vane = (len, y) => { const up = new THREE.CylinderGeometry(.025, .025, .62, 6); up.translate(len - .05, y + .3, 0); return [up, box(.70, .32, .03, len + .42, y + .60, 0), box(.62, .045, .045, len - .20, y + .60, 0)]; };
  const pot = (len, y) => { const p = new THREE.CylinderGeometry(.10, .10, .42, 12); p.translate(len, y + .16, 0); return [p]; };
  if (kind !== 1) arm(h - 1.35, 1.35, turn, vane); else { arm(h - 1.6, .95, turn2, pot); arm(h - 1.6, .95, turn2 + Math.PI, pot); }
  return merge(l);
}
export function cupsGeometry() { const l = []; const hub = new THREE.CylinderGeometry(.07, .07, .36, 10); hub.translate(0, .1, 0); l.push(hub); for (let i = 0; i < 3; i++) { const a = new THREE.CylinderGeometry(.022, .022, .72, 6); a.rotateZ(Math.PI / 2); a.translate(.36, .16, 0); const c = new THREE.SphereGeometry(.24, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2); c.rotateX(Math.PI / 2); c.translate(.78, .16, 0); for (const g of [a, c]) { g.rotateY(i * Math.PI * 2 / 3); l.push(g); } } return merge(l); }
// A sheep fence beside the track: split posts, no two alike, and two wires.
export function fenceGeometry(at, n, gap) {
  const posts = [], wires = []; let s = 5; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647); const top = [];
  for (let i = 0; i < n; i++) { const [x, y, z] = at(i * gap); const h = 1.25 + r() * .3; const p = new THREE.CylinderGeometry(.045 + r() * .03, .075 + r() * .02, h + .5, 6); p.translate(0, h / 2 - .25, 0); p.rotateX((r() - .5) * .16); p.rotateZ((r() - .5) * .16); p.rotateY(r() * 3); p.translate(x, y, z); posts.push(p); top.push([x, y, z]); }
  for (const h of [.55, 1.05]) { const pts = []; for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const f = k / 4, a = top[i], b = top[i + 1]; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + h - f * (1 - f) * .22, a[2] + (b[2] - a[2]) * f)); } wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, .010, 4)); }
  return { posts: merge(posts), wires: merge(wires) };
}

export function birdGeometry() { // rook, wingspan about 1 m. part: 0 body, 1 wing (x sign), used by the vertex shader
  const body = mergeVertices(bare(new THREE.SphereGeometry(1, 12, 9))); const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); const t = (z + 1) / 2; const w = .075 * (1 - Math.pow(Math.abs(z) , 2.4) * .55); let y = p.getY(i) * w * 1.1, x = p.getX(i) * w; if (z > .72) { x *= .55; y = y * .5 + .02; } p.setXYZ(i, x, y, z * .25); } body.computeVertexNormals();
  const beak = new THREE.ConeGeometry(.02, .09, 6); beak.rotateX(-Math.PI / 2); beak.rotateY(Math.PI); beak.translate(0, .015, .28); const tail = new THREE.BufferGeometry(); tail.setAttribute("position", new THREE.Float32BufferAttribute([-.03, 0, -.2, .03, 0, -.2, -.075, 0, -.42, .03, 0, -.2, .075, 0, -.42, -.075, 0, -.42], 3)); tail.computeVertexNormals();
  const prof = [[0, .11, -.10], [.17, .125, -.12], [.32, .09, -.13], [.44, .02, -.13], [.52, -.06, -.125]]; const wing = []; for (const s of [-1, 1]) for (let i = 0; i < prof.length - 1; i++) { const [x0, a0, b0] = prof[i], [x1, a1, b1] = prof[i + 1]; wing.push(s * x0, .03, a0, s * x1, .03, a1, s * x0, .03, b0, s * x1, .03, a1, s * x1, .03, b1, s * x0, .03, b0); } const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(wing, 3)); wg.computeVertexNormals();
  const parts = [body, beak, tail].map(bare), w = bare(wg); const g = mergeGeometries([...parts, w]); const n = g.attributes.position.count, m = w.attributes.position.count; const f = new Float32Array(n); f.fill(1, n - m); g.setAttribute("aW", new THREE.BufferAttribute(f, 1)); return g; }

export function objectMaterial(U, tex, o) {
  return new THREE.ShaderMaterial({ side: o.side ?? THREE.FrontSide, uniforms: { ...U, uCap: { value: o.cap ?? 0 }, uTex: { value: tex }, uCol: { value: new THREE.Color(o.color) }, uKind: { value: o.kind ?? 0 }, uGloss: { value: o.gloss ?? 0 }, uGlow2: { value: new THREE.Color(0, 0, 0) }, uSnow2: { value: o.snow ?? 1 }, uFill: { value: o.fill ?? .05 } },
    vertexShader: `#include <common>\nattribute vec2 aX; centroid varying vec3 vP,vN,vO,vON; centroid varying vec2 vX; void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vX=aX;
      #ifdef USE_INSTANCING\n p=instanceMatrix*p; n=mat3(instanceMatrix)*n;\n #endif\n vO=position; vON=normal; vec4 w=modelMatrix*p; vP=w.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + /* glsl */`uniform sampler2D uTex; uniform vec3 uCol,uGlow2; uniform float uKind,uGloss,uSnow2,uFill,uCap; centroid varying vec3 vP,vN,vO,vON; centroid varying vec2 vX;
      vec4 tri(sampler2D t,vec3 p,vec3 w){ return texture(t,p.zy)*w.x+texture(t,p.xz)*w.y+texture(t,p.xy)*w.z; }
      // slope of a noise picture laid on the three planes, as a push on the normal
      vec3 grain(vec3 p,vec3 w){ vec2 a=texture(uNoise,p.zy).zw,b=texture(uNoise,p.xz).zw,c=texture(uNoise,p.xy).zw; return vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z; }
      void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=cameraPosition-vP; float D=length(V); V/=D; vec3 w=pow(abs(normalize(vON)),vec3(4.)); w/=w.x+w.y+w.z; vec3 alb=uCol; float ao=1.; vec3 push=vec3(0.);
        float fade=1.-smoothstep(60.,420.,D), side=1.-w.y;
        if(uKind>1.5&&uKind<2.5){ // split granite: crystals, weathered skin, rain marks, a little lichen away from the sun
          float sp=tri(uNoise,vO/.62,w).g, sp2=tri(uNoise,vO/1.7+.21,w).g, big=tri(uNoise,vO/9.+.3,w).r, mid=tri(uNoise,vO/2.7,w).r; float run=texture(uNoise,vec2((vO.x*.8+vO.z)*.31,vO.y*.035)).r;
          alb*=(.66+.62*sp*.55+.40*(sp2-.4))*(.72+.56*big); alb=mix(alb,alb*vec3(1.10,.99,.86),smoothstep(.45,.70,mid)*.6); alb*=1.-.34*side*smoothstep(.50,.72,run);
          float up=smoothstep(1.5,6.,vO.y)*.35+max(N.y,0.)*.5+smoothstep(.2,-.5,dot(N,uSun))*.30; float li=smoothstep(.60,.68,tri(uNoise,vO/1.05+.6,w).r*.6+tri(uNoise,vO/.37,w).g*.25+up*.22); alb=mix(alb,mix(vec3(.46,.49,.40),vec3(.52,.44,.22),smoothstep(.5,.6,tri(uNoise,vO/3.3+.8,w).r)),li*.62);
          alb*=mix(1.,.30,vX.y); ao*=.25+.75*smoothstep(.05,.95,vX.x); push=(grain(vO/.31,w)*1.5+grain(vO/1.3,w)*.8+grain(vO/4.1+.4,w)*.9)*(1.-smoothstep(70.,260.,D)); }
        else if(uKind>2.5&&uKind<3.5){ float n=tri(uNoise,vO/7.,w).r; alb*=.86+.28*n; } // painted wood and iron
        else if((uKind>.5&&uKind<1.5)||(uKind>3.5&&uKind<4.5)){ // board-marked concrete, cast in lifts; the letters and the sound mirror
          bool mir=uKind>2.; vec2 q=w.z>.5?vO.xy:vec2(vO.z*.9+vO.x*.4,vO.y); float bh=mir?.31:.42, lh=mir?1.25:2.5; float bn=floor(q.y/bh), lift=floor(q.y/lh), ro=fract(q.y/bh), tone=fract(sin(bn*12.9898)*43758.5453), jx=q.x+fract(tone*7.3)*3.1; float bx=fract(jx/3.6);
          vec3 c=tri(uTex,vO/2.1,w).rgb; float g=dot(c,vec3(.33)); float big=tri(uNoise,vO/23.,w).r, mid=tri(uNoise,vO/6.1+.2,w).r, fine=tri(uNoise,vO/1.7,w).r;
          float seam=(1.-smoothstep(.0,.08,ro))*.8+smoothstep(.94,1.,ro)*.5, lf=1.-smoothstep(.0,.05/lh,abs(fract(q.y/lh+.5)-.5)); float joint=1.-smoothstep(.0,.006,min(bx,1.-bx));
          alb*=mix(1.,g/.52,.55)*(.66+.42*big+.24*mid)*(.94+.12*tone)*(.92+.16*fine); alb*=1.-side*fade*(.06*seam+.17*lf*smoothstep(.35,.6,mid)+.08*joint);
          vec2 th=(fract(vec2(q.x/1.8+.5*mod(lift,2.),q.y/lh+.25))-.5)*vec2(1.8,lh); float hole=1.-smoothstep(.040,.070,length(th)); alb*=1.-.70*hole*w.z*fade;
          float rim=length(vec2(vO.x,vO.y-6.6)), top=mir?(rim<6.05?6.6+sqrt(max(36.-vO.x*vO.x,0.)):6.6+sqrt(max(57.8-vO.x*vO.x,0.))):uCap; float run=texture(uNoise,vec2(q.x*.21,q.y*.012+.1)).r*.6+texture(uNoise,vec2(q.x*.67,q.y*.03)).r*.4; 
          alb*=1.-side*.46*smoothstep(.45,.66,run)*exp(-max(top-vO.y,0.)*(mir?.62:.30)); alb=mix(alb,alb*vec3(.70,.71,.62),smoothstep(2.6,-.2,vO.y+mid*2.4)*.7);
          float edge=!mir?9.:w.z<.5?min(abs(vO.z),abs(vO.z+3.1)):min(abs(rim-6.03),vO.y>6.6?abs(rim-7.55):abs(abs(vO.x)-7.62)); float worn=tri(uNoise,vO/1.9,w).r*.6+fine*.4; float chip=(1.-smoothstep(.0,.16,edge))*smoothstep(.53,.59,worn), rub=(1.-smoothstep(.0,.34,edge))*.16; alb=mix(alb*(1.+rub),alb*.66,chip*.8);
          push=grain(vO/1.5,w)*(mir?.42:.60)*fade; push.xy+=vec2(chip*.30)*w.z; push.y+=(smoothstep(.08,.0,ro)-smoothstep(.92,1.,ro))*.035*fade*side; }
        else if(uKind>4.5){ // weatherboard, limewashed
          float r=fract(vO.y/.19), bn=floor(vO.y/.19), tone=fract(sin(bn*12.9898)*43758.5453); float n=tri(uNoise,vec3(vO.x/5.,vO.y/.9,vO.z/5.),w).r, big=tri(uNoise,vO/9.,w).r; alb*=(.88+.13*tone)*(.70+.42*n+.18*big)*(1.-side*.42*smoothstep(.80,1.,r)); alb*=mix(.70,1.,smoothstep(-.2,1.1,vO.y+n)); push.y-=side*.22; }
        N=normalize(N+push);
        if(uGrass.w>.5&&uSnow2>.5){ float s=smoothstep(.55,.85,N.y+(tri(uNoise,vO/3.7,w).r-.5)*.5); if(uKind>1.5&&uKind<2.5){ float up=vP.y-hgt(vP.xz)+(tri(uNoise,vO/2.9,w).r-.5)*2.4; s=max(s,1.-smoothstep(.15,.55,up)); } alb=mix(alb,vec3(.86,.89,.93),s); }
        float gy=vP.y-hgt(vP.xz); ao*=mix(.42,1.,smoothstep(-.2,3.4,gy)); alb*=mix(.62,1.,smoothstep(.2,1.6,gy));
        float vis=min(ceilVis(vP),objVis(vP+normalize(vN)*.16,gl_FragCoord.xy)); vis*=cloudVis(vP.xz,vP.y); float nl=max(dot(N,uSun),0.); if(uCap>0.) nl*=1.9;
        vec3 a=mix(uBounce,uAmb,clamp(N.y*.5+.72,0.,1.)); if(uCap>0.) a=uAmb*vec3(1.5,1.7,1.9); float sky=.62+.38*max(dot(N,normalize(vec3(uSun.x,.3,uSun.z))),0.); float sp=spotAt(vP.xz);
        vec3 c=alb*(uSunCol*vis*nl*(1.-.08*sp)+a*sky*1.35*ao*(1.+.75*sp)+uSunCol*vec3(.9,.8,.6)*uFill*ao*max(-N.y*.5+.6,0.)+lampAt(vP,N,.016));
        vec3 H=normalize(V+uSun); c+=uGloss*uSunCol*vis*nl*pow(max(dot(N,H),0.),60.)*.6; c+=uGloss*skyBase(reflect(-V,N))*.35*pow(1.-max(dot(N,V),0.),4.);
        c+=uGlow2; gl_FragColor=vec4(clamp(air(c,vP),0.,60.),1.); }` });
}

// Smoke from the chimney: one thin column that widens, leans with the wind and thins out.
export function smoke(U) {
  const g = new THREE.PlaneGeometry(1, 1, 1, 24); g.translate(0, .5, 0);
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uAmt: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: COMMON + /* glsl */`varying vec2 vU; varying vec3 vP; void main(){ vU=uv; float t=uv.y, h=38.; vec3 b=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-b));
      float lean=t*t*17.+t*2.+(sin(t*7.-uWind.x*.42)*.9+sin(t*17.-uWind.x*.8)*.30)*t; vP=b+vec3(0.,t*h*(1.-.12*t),0.)+r*(lean+position.x*(.34+3.4*pow(t,.85))); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: COMMON + /* glsl */`uniform float uAmt; varying vec2 vU; varying vec3 vP; void main(){ float t=vU.y, x=vU.x*2.-1.; vec2 q=vec2(vU.x*.09+t*.05,t*.80-uWind.x*.022); float n=nz(q).r*.6+nz(q*2.7+.3).r*.4; float e=smoothstep(1.,.05,abs(x+(n-.5)*1.1)); float a=e*smoothstep(.0,.03,t)*pow(max(1.-t,0.),1.7)*smoothstep(.22,.70,n)*uAmt;
      vec3 c=uAmb*1.6+uHor*.6+uMid*.3; c=mix(vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.05,1.03,1.02),c,.30)*1.1+uSunCol*.12+uLampC*.028*exp(-t*42.); gl_FragColor=vec4(air(c,vP),a); }` });
  return new THREE.Mesh(g, m);
}

export function birdMaterial(U) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uSettle: { value: 0 }, uB: { value: 0 }, uC: { value: new THREE.Vector3() }, uScare: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: HASH + COMMON + /* glsl */`attribute vec3 aPerch; attribute vec4 aSeed; attribute float aW; uniform float uSettle,uB; uniform vec3 uC; uniform vec4 uScare; varying vec3 vP,vN; 
      float land(){ float k=clamp((uSettle*1.42-aSeed.x*.80-aSeed.y*.12)/.42,0.,1.); float sc=uScare.z*exp(-dot(aPerch.xy-uScare.xy,aPerch.xy-uScare.xy)*.045)*(.35+.65*aSeed.z); return clamp(k-sc,0.,1.); }
      vec3 fly(float t,float k){ float a=t*(.42+.10*aSeed.z)+aSeed.x*2.6+aSeed.w*.9; float r=11.+8.*aSeed.y; 
        vec3 c=uC+vec3(sin(t*.17)*9.,sin(t*.23+1.)*3.,cos(t*.13)*6.);
        vec3 f=c+vec3(cos(a)*r*1.9,sin(a*2.+aSeed.z*2.)*3.4+(aSeed.w-.5)*7.+sin(a)*3.,sin(a)*r*.9+(aSeed.z-.5)*7.);
        float e=k*k*(3.-2.*k); vec3 p=mix(f,aPerch,e); p.y+=sin(e*3.1416)*1.6*(aSeed.y+.3)-sin(min(1.,e*1.0)*3.1416*2.)*.5*e; return p; }
      void main(){ float k=land(); float t=uB+aSeed.w*.6; vec3 p=fly(t,k), q=fly(t-.07,clamp(k-.012,0.,1.)); vec3 v=p-q; float air0=1.-smoothstep(.90,1.,k); 
        vec3 fw=normalize(mix(vec3((aSeed.z-.5)*.7,0.,aSeed.y>.22?1.:-1.),normalize(v+1e-5),air0)); fw.y*=air0*.6; fw=normalize(fw); vec3 rt=normalize(cross(vec3(0.,1.,0.),fw)), up=cross(fw,rt);
        vec3 o=position; float ph=uB*(17.+5.*aSeed.y)+aSeed.w*40.; float glide=smoothstep(.55,.95,nzl(vec2(uB*.05+aSeed.x,aSeed.z)).r+.05); float amp=mix(.75,.12,glide)*mix(1.,1.35,smoothstep(.55,.9,k)*air0);
        if(aW>.5){ float x=abs(o.x), s=sign(o.x); if(air0>.02){ float an=sin(ph)*amp+.12, an2=an+sin(ph-.9)*amp*.6; float x1=min(x,.22),x2=x-x1; o=vec3(s*(cos(an)*x1+cos(an2)*x2),.03+sin(an)*x1+sin(an2)*x2,o.z-(1.-cos(an))*.1); } vec3 fold=vec3(s*(.055+x*.02),.045-x*.16,o.z*.6-.05-x*.42); o=mix(fold,o,smoothstep(0.,.5,air0)); }
        // perched birds sit upright
        float pit=(1.-air0)*.85; float c=cos(pit),sn=sin(pit); o=mix(o,vec3(o.x,o.y*c+o.z*sn+.17,o.z*c-o.y*sn),1.-air0);
        vec3 wp=p+(rt*o.x+up*o.y+fw*o.z)*1.0; vN=rt*normal.x+up*normal.y+fw*normal.z; vec4 w=modelMatrix*vec4(wp,1.); vP=w.xyz; vN=mat3(modelMatrix)*vN; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + `varying vec3 vP,vN; void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 c=vec3(.022,.024,.030)*(uAmb*(N.y*.5+.8)+uSunCol*max(dot(N,uSun),0.)); gl_FragColor=vec4(air(c,vP),1.); }` });
}

// One depth map that fits whichever structure is in view; drawn along the sun.
export function createShadow(renderer, U, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat, type: THREE.UnsignedByteType }); rt.depthTexture = new THREE.DepthTexture(size, size, THREE.FloatType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `#include <common>\nvoid main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n gl_Position=projectionMatrix*modelViewMatrix*p; }`, fragmentShader: `void main(){ gl_FragColor=vec4(1.); }` });
  U.uShadow.value = rt.depthTexture; let last = "";
  return { render(obj, centre, radius, on) {
      U.uShadowP.value.x = on ? 1 : 0; if (!on) return; const s = U.uSun.value, key = obj.uuid + s.x.toFixed(4) + s.y.toFixed(4); if (key === last) return; last = key;
      const back = radius * 1.5, far = radius * 1.5 + 1400; cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 0; cam.far = far; cam.updateProjectionMatrix(); cam.position.copy(centre).addScaledVector(s, back); cam.up.set(0, 1, 0); cam.lookAt(centre); cam.updateMatrixWorld();
      U.uShadowM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uShadowP.value.set(1, 1 / size, far, .35 / far); U.uShadowS.value = size / (2 * radius);
      const parent = obj.parent, vis = obj.visible; obj.visible = true; const scene = new THREE.Scene(); scene.overrideMaterial = mat; scene.add(obj); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); parent.add(obj); obj.visible = vis; },
    dispose() { rt.depthTexture.dispose(); rt.dispose(); mat.dispose(); } };
}
export { place };
