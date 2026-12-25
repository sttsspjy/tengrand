// Matches. The sentence is planted in the table as wooden matches; one struck match sets it alight and the fire reads it from left to right.
import * as THREE from "three";
import { BRDF, NOISE, SHADOW, Sun, clamp, damp, lerp, onPlane, Pass, rng, setLines, rt, shader, ss, ss5, track } from "../gfx.js";
import { plant } from "../glyphs.js";

const PITCH = 70 * Math.PI / 180, FOV = 14, STEP = 4.9, L = 11.6; // millimetres; STEP is the distance between two matches

function matchGeometry() {
  const pos = [], nor = [], part = [], idx = [], h = 1.0, b = 0.16, SEG = 14;
  const ring = []; // two points per face of the square section
  for (let f = 0; f < 4; f++) for (const e of [-1, 1]) { const a = (f * Math.PI) / 2, nx = Math.cos(a), nz = Math.sin(a); ring.push([nx * h - nz * e * (h - b), nz * h + nx * e * (h - b), nx, nz]); }
  for (let k = 0; k <= SEG; k++) for (const r of ring) { pos.push(r[0], (k / SEG) * L, r[1]); nor.push(r[2], 0, r[3]); part.push(0); }
  for (let k = 0; k < SEG; k++) for (let i = 0; i < 8; i++) { const a = k * 8 + i, c = k * 8 + ((i + 1) % 8); idx.push(a, a + 8, c, c, a + 8, c + 8); }
  // the head: dipped and dried, fullest below the middle, with a drawn-out tip
  const base = pos.length / 3, S = 22, K = 15, prof = []; for (let k = 0; k <= K; k++) { const t = k / K, a = -Math.PI * 0.36 + t * Math.PI * 0.86; prof.push([Math.max(0, Math.cos(a)) * 1.86 * (1 - 0.09 * Math.sin(a)), Math.sin(a) * (a > 0 ? 2.35 : 2.0) + L - 0.6]); }
  prof.forEach(([r, y], k) => { const p = prof[Math.max(0, k - 1)], q = prof[Math.min(K, k + 1)], nr = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nr, ny); for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push((Math.cos(a) * nr) / l, ny / l, (Math.sin(a) * nr) / l); part.push(1); } });
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < S; i++) { const a = base + k * S + i, c = base + k * S + ((i + 1) % S); idx.push(a, a + S, c, c, a + S, c + S); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx); return g;
}

// Shared by sticks, flames, light and smoke: where a match is in its life and how far it has bent.
const LIFE = /* glsl */`
in vec4 aPos;   // x, z on the table, turn, random
in vec4 aLife;  // moment it catches, how long it burns, how far it curls, direction it curls
uniform float uT, uTime; uniform vec4 uActor, uActorDir; uniform float uActorLife;
float life(){ return aPos.x > 9e4 ? uActorLife : (uT - aLife.x)/aLife.y; }
float charAt(float t){ return ${(L + 2.2).toFixed(1)} - 5.2*smoothstep(-.01, .11, t) - ${(L * 0.36).toFixed(2)}*smoothstep(.10, 1.05, t); }   // height of the edge between wood and coal
// bend a point of the straight match at height y
vec3 curl(vec3 p, float t, out float ang){
  float amt = aLife.z*smoothstep(.15, 1.5, t), y0 = ${(L * 0.30).toFixed(2)}, s = max(p.y - y0, 0.)/${(L * 0.70).toFixed(2)};
  ang = amt*s*s; float len = ${(L * 0.70).toFixed(2)};
  vec2 d = vec2(cos(aLife.w), sin(aLife.w)); vec3 q = p; float off = len*amt*s*s*s/3.;
  q.xz += d*(off + 0.); q.y -= len*amt*amt*pow(s, 5.)*.1; q.xz -= d*0.; return q; }
vec3 place(vec3 q){
  if (aPos.x > 9e4) { // the match that lights the others, held at an angle
    vec3 up = normalize(uActorDir.xyz), sd = normalize(cross(up, vec3(0.,0.,1.))), fw = cross(sd, up); return uActor.xyz + sd*q.x + up*(q.y-${L.toFixed(1)}) + fw*q.z; }
  float c = cos(aPos.z), s = sin(aPos.z); q.xz = vec2(q.x*c + q.z*s, -q.x*s + q.z*c);
  vec2 lean = (vec2(fract(aPos.w*13.7), fract(aPos.w*51.3))-.5)*.15; q.xz += lean*q.y; return q + vec3(aPos.x, 0., aPos.y); }
vec3 turnN(vec3 n){ if (aPos.x > 9e4) { vec3 up = normalize(uActorDir.xyz), sd = normalize(cross(up, vec3(0.,0.,1.))), fw = cross(sd, up); return sd*n.x + up*n.y + fw*n.z; }
  float c = cos(aPos.z), s = sin(aPos.z); return vec3(n.x*c + n.z*s, n.y, -n.x*s + n.z*c); }
float flick(float seed){ return .86 + .14*sin(uTime*11.+seed*40.)*sin(uTime*7.3+seed*91.) ; }
float power(float t){ return smoothstep(.0, .05, t)*(1. + .7*exp(-pow((t-.07)/.05, 2.)))*(1.-smoothstep(.72, 1., t)); }
`;

export default function matches({ renderer, reduced }, sentence) {
  const scene = new THREE.Scene(), overlay = new THREE.Scene(), shadowScene = new THREE.Scene(), glow = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 10, 4000);
  const WOOD = rt(4096, 2048, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 12, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping });
  const sun = new Sun(4096), LM = rt(768, 512), depth = { value: null }, area = new THREE.Vector4(0, 0, 600, 400), geo = matchGeometry();
  const U = { ...sun.u, uT: { value: 0 }, uTime: { value: 0 }, uActor: { value: new THREE.Vector4() }, uActorDir: { value: new THREE.Vector4(0.35, 0.8, 0.4, 0) }, uActorLife: { value: -1 }, tLight: { value: LM.texture }, uArea: { value: area }, tDepth: depth, uRes: { value: new THREE.Vector2(1, 1) }, uPtr: { value: new THREE.Vector4(0, 0, 0, 0) }, uKey: { value: 1 }, uLean: { value: new THREE.Vector3() }, uCool: { value: new THREE.Vector3() }, uTorch: { value: new THREE.Vector4() }, tWood: { value: WOOD.texture } };
  const FIRE = /* glsl */`
    uniform sampler2D tLight; uniform vec4 uArea; uniform float uKey;
    const vec3 WARM = vec3(1., .37, .085), COOL = vec3(.68,.78,.90);
    vec4 fire(vec2 p){ return texture(tLight, (p-uArea.xy)/uArea.zw+.5); }
    vec2 fireDir(vec2 p){ float e = 9.; return vec2(fire(p+vec2(e,0.)).r-fire(p-vec2(e,0.)).r, fire(p+vec2(0.,e)).r-fire(p-vec2(0.,e)).r); }`;
  const VS = /* glsl */`
    in float aPart; ${LIFE}
    out vec3 vP, vN, vL; out vec4 vI; out float vLean;
    void main(){
      float t = life(), a; vec3 q = position; if (aPos.x > 9e4) q.y -= max(0., ${(L * 0.36).toFixed(2)}-q.y)*30.; vec3 q0 = q;
      if (aPart > .5) { // no two heads were dipped alike
        float an = atan(q.z, q.x), s = aPos.w*43.; q.xz *= 1. + .055*sin(an*2.+s) + .045*sin(an*3.+q.y*1.1+s*2.3) + .035*sin(q.y*2.3+an+s*3.1); q.xz *= .95+.13*fract(aPos.w*5.3); q.y += (fract(aPos.w*9.1)-.45)*.5*smoothstep(${(L - 3.3).toFixed(1)}, ${(L + 2.1).toFixed(1)}, q.y); }
      float burnt = smoothstep(charAt(t)-1.5, charAt(t)+1.5, position.y)*step(0., t);
      q.xz *= 1. - burnt*(aPart > .5 ? .27 : .24)*smoothstep(.1, 1., t); if (aPart > .5) q.y = mix(q.y, ${L.toFixed(1)}-.6 + (q.y-${L.toFixed(1)})*.8, burnt*smoothstep(.1,1.,t));
      q = curl(q, t, a); vec3 n = normal; vec2 d = vec2(cos(aLife.w), sin(aLife.w)); float along = dot(n.xz, d); n.y -= along*sin(a); n.xz -= d*along*(1.-cos(a)); n.xz += d*normal.y*sin(a)*1.;
      vP = place(q); vN = turnN(normalize(n)); vL = q0; vI = vec4(t, aPart, aPos.w, charAt(t)); vLean = aLife.w;
      gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
    }`;
  const matStick = shader(VS, /* glsl */`
    in vec3 vP, vN, vL; in vec4 vI; in float vLean; uniform float uTime; uniform vec3 uCool; uniform vec4 uTorch;
    ${NOISE}${BRDF}${SHADOW}${FIRE}
    void main(){
      vec3 n = normalize(vN), v = normalize(cameraPosition-vP); float t = vI.x, sd = vI.z*77.; bool isHead = vI.y > .5;
      float px = length(fwidth(vL)), fine = smoothstep(.55, .08, px);
      // aspen: long soft fibres, slight colour change from stick to stick, rough where the knife tore it
      float g = vn3(vec3(vL.x*1.5+sd, vL.y*.05, vL.z*1.5)), g2 = vn3(vec3(vL.x*7.+sd, vL.y*.16, vL.z*7.)), g3 = vn3(vec3(vL.x*15.+sd, vL.y*.5, vL.z*15.));
      vec3 wood = mix(vec3(.70,.43,.205), vec3(.90,.67,.39), g*.7+.3*fract(vI.z*7.7)); wood *= 1. - (.42*smoothstep(.50,.78,g2) + .30*(g3-.5))*fine;
      if (!isHead) n = normalize(n + fine*.22*vec3(g2-.5, 0., g3-.5));
      // the dip leaves a thin dark collar on the wood
      float collar = smoothstep(.35, -.35, ${(L - 4.0).toFixed(1)} - vL.y + (vn3(vec3(vL.xz*1.3, 1.)+sd)-.5)*1.9); vec3 red = vec3(.47,.042,.024)*(.74+.5*vI.z);
      float grit = vn3(vL*7.+sd), lump = vn3(vL*1.7+sd);
      vec3 alb = isHead ? red*(1.+.55*(lump-.5)+.45*(grit-.5)*fine)*mix(.42, 1., smoothstep(${(L - 3.4).toFixed(1)}, ${(L - 1.9).toFixed(1)}, vL.y)) : mix(wood, red*vec3(.62,.8,.8), collar*.93); float rough = isHead ? .80 : .66;
      if (isHead) n = normalize(n + (vec3(lump, vn3(vL*1.7+sd+9.), vn3(vL*1.7+sd+17.))-.5)*.55*fine + (vec3(grit, vn3(vL*7.+sd+9.), vn3(vL*7.+sd+17.))-.5)*.38*fine);
      // coal climbs down from the head
      float edge = vI.w + (vn3(vec3(vL.xz*1.6, vL.y*.8)+sd)-.5)*2.4, on = step(0., t);
      float coal = smoothstep(-.35, .35, vL.y - edge)*on, scorch = smoothstep(-4.2, 0., vL.y - edge)*on*smoothstep(0., .3, t);
      alb = mix(alb, alb*vec3(.38,.23,.14), scorch);
      float cr = vn3(vec3(vL.x*1.3, vL.y*1.0, vL.z*1.3)+sd)*.8 + g2*.1 + grit*.1, crack = (1.-smoothstep(.02, .15, abs(cr-.5)))*mix(.35, 1., fine), crack2 = smoothstep(.55, .85, vn3(vL*2.9+sd+5.));
      vec3 black = vec3(.0125,.0120,.0125)*(1.-.6*crack);
      // what is left on top is a skin of pale ash
      float ash = isHead ? smoothstep(.96, 1.45, t)*smoothstep(.05, .85, n.y + (vn3(vL*2.2+sd)-.5)*1.1 + (cr-.5)*.7*fine)*(.55+.6*fract(sd*7.31))*(1.-.75*crack) : smoothstep(1.2, 2.2, t)*.16*smoothstep(.4,.8,g2);
      black = mix(black, vec3(.255,.245,.232), ash); alb = mix(alb, black, coal); rough = mix(rough, mix(.42, .9, ash), coal); n = normalize(n + coal*fine*.7*(vec3(cr, vn3(vL*3.+sd), g2)-.5));
      float nv = max(dot(n,v),.03), nl = max(dot(n,uSun),0.); vec3 h = normalize(uSun+v);
      float vis = sunVis(vP, n, .004), low = pow(smoothstep(-3., ${(L).toFixed(1)}, vP.y), 1.3);
      vec3 c = alb*uCool*uKey*(nl*vis*.95 + (.5+.5*n.y)*.11*mix(.35,1.,low));
      c += D_ggx(max(dot(n,h),0.), rough*rough)*V_sm(nv,nl,rough*rough)*.045*uCool*uKey*nl*vis*mix(1.2, 2.4*(1.-.8*fine), coal);
      // cold edge from behind keeps the coal readable
      vec3 bl = normalize(vec3(.35,.38,-.86)), bh = normalize(bl+v); float bn = max(dot(n,bl),0.);
      c += (alb*.5*bn + D_ggx(max(dot(n,bh),0.), .22)*V_sm(nv,bn,.22)*bn*.06*(.5+1.9*coal*(1.-.85*fine)))*COOL*uKey*1.5*mix(.25,1.,low);
      // fire of the neighbours
      vec4 f = fire(vP.xz); vec2 gd = fireDir(vP.xz); float gl = length(gd); vec3 fl = normalize(vec3(gd/max(gl,1e-4)*min(gl*9., 1.6), .55));
      fl = normalize(vec3(fl.x, .45, fl.y)); float wrap = max(dot(n, fl)*.75+.25, 0.);
      c += alb*WARM*f.r*wrap*2.1*mix(.28, 1., low);
      c += D_ggx(max(dot(n, normalize(fl+v)),0.), rough*rough)*.02*WARM*f.r*2.;
      // the struck match is close enough to model the others like a candle
      if (uTorch.w > .001) { vec3 tl = uTorch.xyz - vP; float td = dot(tl, tl); tl /= sqrt(td); float tn = max(dot(n, tl)*.86+.14, 0.); vec3 th = normalize(tl+v);
        c += (alb*tn + .05*D_ggx(max(dot(n,th),0.), rough*rough)*V_sm(nv,tn,rough*rough)*tn)*vec3(1.,.50,.17)*uTorch.w/(30.+td)*(t > 0. && t < 1. && isHead ? .15 : 1.); }
      // its own flame, just above
      float own = smoothstep(0.,.06,t)*(1.-smoothstep(.75,1.,t)); c += alb*vec3(1.,.52,.18)*own*1.9*smoothstep(8., -1., vI.w - vL.y);
      // ember line, then the cracks go out one after another
      float em = exp(-pow((vL.y-edge-.1)/.45, 2.))*on*smoothstep(.10,.3,t)*(1.-smoothstep(.95,1.18,t));
      float breath = .6 + .4*sin(uTime*(1.1+vI.z) + vI.z*40.), hot = on*smoothstep(-.005,.03,t)*(1.-smoothstep(1.0, 1.34 + .25*vI.z, t));
      if (isHead) em += crack*(.25+.75*crack2)*.8*hot*breath*mix(1., .55, smoothstep(.1,.5,t));
      c += mix(vec3(1.,.10,.012), vec3(1.,.30,.05), hot*crack)*em*1.7;
      if (isHead) c += vec3(1.,.42,.10)*(.25+.75*grit)*.22*exp(-pow((t-.022)/.018, 2.))*on; // the instant it catches
      outColor = vec4(c, 1.);
    }`, U);
  // Dark walnut, drawn once: tone, pores, sheen of the fibre. 900 by 450 millimetres of it.
  const wood = new Pass(/* glsl */`${NOISE}
    void main(){ vec2 p = vUv*vec2(900., 450.); float k = floor(p.y/112.5), v = fract(p.y/112.5)*112.5, id = h11(k*7.3+2.); p.x += id*700.;
      float wander = (vn2(vec2(p.x*.004, k*9.+v*.012))-.5)*46. + (vn2(vec2(p.x*.017, k*5.+v*.03))-.5)*9.;
      // growth rings cut at a slant: long pointed arches in the middle of a board, straight lines at its edges
      float c = v - mix(35., 78., id) + wander, ring = sqrt(c*c + pow((fract(p.x/1450.+id)-.5)*1450.*.085, 2.))*1.05 + (vn2(p*vec2(.02,.16))-.5)*3.2;
      float r = fract(ring/8.5), late = smoothstep(.35, .92, r)*(1.-smoothstep(.95, 1., r));
      float fibre = vn2(vec2(p.x*.045, p.y*3.1))*.5 + vn2(vec2(p.x*.11, p.y*7.7))*.3 + vn2(vec2(p.x*.02, p.y*1.1))*.2;
      vec2 q = vec2(p.x*.115 + 3.*h11(floor(p.y*2.4)), p.y*2.4); float pore = smoothstep(.66, .80, vn2(vec2(q.x, floor(q.y)*3.7)))*smoothstep(.5, .1, abs(fract(q.y)-.5))*(.35+.65*(1.-late));
      float tone = .40 + .30*(fibre-.5)*1.6 - .26*late + .18*(id-.5) + .16*(vn2(p*vec2(.006,.02))-.5);
      float seam = smoothstep(.55, .1, min(v, 112.5-v)); tone *= 1.-.85*seam;
      float figure = vn2(vec2(p.x*.045 + 2.*vn2(p*.03), p.y*.010 + k*3.)); // soft cross figure that only shows in the gloss
      outColor = vec4(clamp(tone, 0., 1.), pore + seam, fibre*.6 + figure*.4, 1.); }`, {});
  const matTable = shader(`out vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`, /* glsl */`
    in vec3 vP; uniform vec4 uView, uTorch; uniform sampler2D tWood;
    ${NOISE}${BRDF}${SHADOW}${FIRE}
    void main(){
      vec3 v = normalize(cameraPosition-vP), n = vec3(0,1,0); vec2 p = vP.xz;
      vec4 w = texture(tWood, p/vec2(900., 450.) + vec2(.37, .41));
      vec3 alb = mix(vec3(.016,.0105,.0075), vec3(.128,.078,.046), w.r)*(1.-.72*w.g);
      n = normalize(n + vec3(0., 0., (w.b-.5)*.05));
      float nl = max(dot(n,uSun),0.), nv = max(dot(n,v),.05), vis = mix(.30, 1., sunVis(vP, vec3(0,1,0), .004)), rough = .36 + .20*(w.b-.5) + .25*w.g;
      float pool = mix(.16, 1.1, smoothstep(1.15, .05, length((p-uView.xy)/uView.zw)));
      vec3 h = normalize(uSun+v); vec3 c = alb*vec3(.88,.79,.74)*uKey*(nl*vis*.78 + .12)*pool;
      c += D_ggx(max(dot(n,h),0.), rough*rough)*V_sm(nv,nl,rough*rough)*.04*COOL*uKey*nl*vis*pool*1.2;
      vec3 bl = normalize(vec3(.35,.38,-.86)), bh = normalize(bl+v); c += D_ggx(max(dot(n,bh),0.), .16)*V_sm(nv,bl.y,.16)*bl.y*.035*COOL*uKey*pool*(.6+.8*w.b);
      // the fire: light on the wood, and its blurred mirror image in the oil finish
      vec4 f = fire(p); c += alb*WARM*(f.r*3.6 + f.g*2.6);
      c += vec3(1.,.42,.11)*f.b*mix(.045, .16, w.b)*(1.-.8*w.g);
      if (uTorch.w > .001) { vec3 tl = uTorch.xyz - vP; float td = dot(tl, tl); tl /= sqrt(td); vec3 th = normalize(tl+v); c += (alb*1.15*max(tl.y, 0.) + .05*D_ggx(max(dot(n,th),0.), .085)*V_sm(nv,max(tl.y,.01),.085)*tl.y*(.3+1.4*w.b)*(1.-.8*w.g))*vec3(1.,.47,.15)*uTorch.w/(30.+td); }
      outColor = vec4(c, 1.);
    }`, { ...U, uView: { value: new THREE.Vector4(0, 0, 1, 1) } });
  const matShadow = shader(VS, `void main(){ outColor = vec4(1.); }`, U, { side: THREE.DoubleSide });
  // Shadows thrown by the fire: one soft sliver per match, pointing away from where the light is.
  const matSliver = shader(/* glsl */`
    ${LIFE}
    uniform sampler2D tLight; uniform vec4 uArea; out vec2 vUv; out float vK;
    float fr(vec2 p){ return textureLod(tLight, (p-uArea.xy)/uArea.zw+.5, 0.).r; }
    void main(){ vec2 p = aPos.xy; float e = 11.; vec2 g = vec2(fr(p+vec2(e,0.))-fr(p-vec2(e,0.)), fr(p+vec2(0.,e))-fr(p-vec2(0.,e))); float l = length(g), t = life();
      vec2 d = -g/max(l,1e-4), s = vec2(-d.y, d.x); float len = 24.; vUv = position.xy; 
      vK = clamp(l*2.6, 0., 1.)*(aPos.x > 9e4 ? 0. : 1.)*(1.-power(t));
      vec2 q = p + d*(position.y*len - .8) + s*position.x*mix(1.0, 3.6, position.y); gl_Position = projectionMatrix*viewMatrix*vec4(q.x, .05, q.y, 1.); }`,
    `in vec2 vUv; in float vK; void main(){ float a = (1.-smoothstep(mix(.75,.0,vUv.y), 1., abs(vUv.x)))*pow(clamp(1.-vUv.y,0.,1.), .8)*vK*.62; outColor = vec4(0.,0.,0.,a); }`, U, { transparent: true, depthWrite: false });
  // Light the fire throws, painted from above.
  const matGlow = shader(/* glsl */`
    ${LIFE}
    uniform vec4 uArea; uniform vec3 uLean; out vec2 vUv; out float vK; out vec2 vM;
    void main(){ float t = life(); vK = power(t)*flick(aPos.w)*(aLife.y > 1. ? 11. : 1.); vM = uLean.xy; vUv = position.xy; vec2 p = aPos.x > 9e4 ? uActor.xz : aPos.xy; float R = 78.; vec2 q = (p + position.xy*R - uArea.xy)/uArea.zw*2.; gl_Position = vec4(q, 0., 1.); if (vK < .002) gl_Position = vec4(2.,2.,2.,1.); }`,
    `in vec2 vUv; in float vK; in vec2 vM; void main(){ vec2 p = vUv*78.; float d = length(p), k = max(0., 1.-d/78.); vec2 m = (p - vM)*vec2(1.,.62); outColor = vec4(.29*k*k/(1.+d*d/120.), .026*k*k, .17*exp(-dot(m, m)/26.), 1.)*vK; }`, U, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // A flame is a thin glowing skin round a dark hollow: its brightness is how much of that skin one looks through.
  const FL_VS = /* glsl */`
    ${LIFE}
    uniform vec4 uPtr, uArea; uniform sampler2D tLight; out vec2 vUv; out vec4 vI; out float vZ, vBend;
    void main(){ float t = life(), a; float pw = power(t); bool torch = aPos.x > 9e4;
      vec3 b = place(curl(vec3(0., torch ? ${(L - 0.4).toFixed(1)} : mix(${(L - 0.6).toFixed(1)}, charAt(t)+1., .7), 0.), t, a)); float grow = mix(.45, 1., smoothstep(0.,.10,t))*(1.-.70*smoothstep(.70,1.,t));
      float crowd = torch ? 0. : smoothstep(.7, 2.6, textureLod(tLight, (aPos.xy-uArea.xy)/uArea.zw+.5, 0.).r); // neighbours feed each other
      float big = torch ? 1. : mix(.68, 1.16, fract(aPos.w*7.31))*(1.+.30*exp(-pow((t-.10)/.07, 2.)))*(1.+.30*crowd*fract(aPos.w*3.7))*mix(1., .74, smoothstep(.35,.75,t))*(aLife.y > 1. ? 1.65 : 1.);
      vec3 rt_ = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); vec2 sz = torch ? vec2(4.1, 25.) : vec2(2.55*mix(.7, 1., big), 13.4*big)*vec2(mix(.75,1.,grow), grow);
      vUv = vec2(position.x*2.1, position.y*1.24-.14); vec3 toC = normalize(cameraPosition-b);
      vec3 q = b + rt_*vUv.x*sz.x + normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*.75+vec3(0.,.65,0.))*vUv.y*sz.y + toC*2.6;
      vec2 away = b.xz-uPtr.xy; float gust = (sin(uTime*.62 + b.x*.021 + b.z*.013) + .6*sin(uTime*1.37 - b.x*.035))*.09 + .05; vBend = clamp(gust + dot(vec3(uPtr.z, 0., uPtr.w), rt_)*exp(-dot(away,away)/1500.), -.62, .62); vI = vec4(t, aPos.w, pw, grow); vec4 c = projectionMatrix*viewMatrix*vec4(q,1.); vZ = c.w; gl_Position = c; if (t < 0. || t > 1.) gl_Position = vec4(2.,2.,2.,1.); }`;
  const FL_FS = /* glsl */`
    in vec2 vUv; in vec4 vI; in float vZ, vBend; uniform float uTime, uClose; uniform sampler2D tDepth; uniform vec2 uRes, uNF;
    ${NOISE}
    void main(){
      float s = vI.y*53., T = uTime + s, x = vUv.x, y = vUv.y, up = max(y, 0.);
      // the air: a slow lean of the whole flame, then licks that climb and matter only near the tip
      float lean = (vn2(vec2(T*.8, s))-.5)*.9, lick = (vn2(vec2(y*2.6 - T*3.1, s+4.))-.5)*1.7, curlx = (vn2(vec2(y*6.5 - T*5.6, s+9.))-.5)*.6;
      x += (lean*up*up*1.5 + lick*up*up*up*1.5 + curlx*pow(up, 3.)*1.2) - vBend*pow(up, 1.35)*2.6;
      float top = 1.0 + .10*(vn2(vec2(T*2.3, s+2.))-.5)*2. - .16*abs(vBend); float t = clamp((y+.105)/(top+.105), 0., 1.);
      float w = 1.86*pow(t, .40)*pow(1.-t, .84)*(1.+.30*t*(vn2(vec2(y*4.2 - T*3.7, s+21.))-.5)*2.);
      float q = abs(x)/max(w, 1e-3); if (q >= 1.) discard;
      float outer = sqrt(1.-q*q)*w, wi = w*mix(.90, .55, smoothstep(.10,.42,t))*(1.-smoothstep(.22, .50, t)), inner = sqrt(max(0., wi*wi-x*x));
      float soot = smoothstep(mix(.10, .02, q*q), .34, t)*(1.-.45*smoothstep(.62, 1., t)), glow = max(0., outer - inner*.90)*soot;
      float soft = smoothstep(1., 1.-mix(.16, .75, smoothstep(.35,1.,t)), q); glow *= soft;
      vec3 c = mix(vec3(1.,.20,.018)*1.5, vec3(1.,.46,.085)*3.4, smoothstep(.02,.42,glow)); c = mix(c, vec3(1.,.62,.21)*mix(3.4, 4.6, uClose), smoothstep(.38,1.05,glow)); c *= smoothstep(0., .26, glow);
      // the foot burns blue, seen best edge on
      float foot = (1.-smoothstep(.06, .30, t))*smoothstep(.0, .09, t), rim = pow(q, 3.)*smoothstep(1., .72, q); c += vec3(.020,.085,.62)*foot*(.05 + .95*rim)*mix(.45, 1., uClose);
      float a = clamp(glow*1.4, 0., 1.);
      float z = texture(tDepth, gl_FragCoord.xy/uRes).r*2.-1.; z = 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); float k = smoothstep(-1.6, .4, z - vZ)*smoothstep(0., .03, vI.x)*(1.-smoothstep(.90,1.,vI.x));
      outColor = vec4(c*k, a*.6*k);
    }`;
  const nf = { value: new THREE.Vector2() }, add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const matFlame = shader(FL_VS, FL_FS, { ...U, uNF: nf, uClose: { value: 1 } }, add);
  // Smoke: a thin sheet of air that leaves the ember, straight at first, then curls.
  const SM = 34, matSmoke = shader(/* glsl */`
    ${LIFE}${NOISE}
    uniform sampler2D tLight; uniform vec4 uArea, uPtr; out vec2 vUv; out vec2 vK; out float vZ, vL2;
    vec2 path(float y, float s){ float T = uTime*.55; float a = y*.030 - T; // the shape rises with the air
      vec2 o = vec2(vn2(vec2(a*1.5, s))-.5, vn2(vec2(a*1.5, s+31.))-.5)*2.*smoothstep(4., 62., y)*17.; o += vec2(vn2(vec2(a*4.2, s+7.))-.5, vn2(vec2(a*4.2, s+53.))-.5)*smoothstep(12., 80., y)*13.; return o; }
    void main(){ float t = life(), a; float s = aPos.w*97.; vec3 b = place(curl(vec3(0.,${L.toFixed(1)}+1.,0.), t, a));
      float H = 30. + 75.*smoothstep(.75, 1.9, t); float y = position.y*H; vec2 o = path(y, s); vec3 c = b + vec3(o.x + y*.10, y, o.y); vec2 away = b.xz-uPtr.xy; c.xz += uPtr.zw*exp(-dot(away,away)/3200.)*42.*pow(position.y, 1.4);
      vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); float w = mix(.55, 5.2, pow(position.y, .8))*(.7+.6*vn2(vec2(y*.05-uTime*.4, s+3.)));
      c += r*position.x*w; vUv = position.xy; float on = smoothstep(.70, 1.05, t)*(1.-smoothstep(1.4, 3.6 + aPos.w, t)); vK = vec2(on*step(.58, fract(aPos.w*17.3))*1.25, s);
      vL2 = textureLod(tLight, (c.xz-uArea.xy)/uArea.zw+.5, 0.).r*exp(-y*.012);
      vec4 q = projectionMatrix*viewMatrix*vec4(c,1.); vZ = q.w; gl_Position = q; if (vK.x < .004) gl_Position = vec4(2.,2.,2.,1.); }`, /* glsl */`
    in vec2 vUv; in vec2 vK; in float vZ, vL2; uniform float uTime; uniform sampler2D tDepth; uniform vec2 uRes, uNF;
    ${NOISE}
    void main(){ float e = 1.-abs(vUv.x); float a = pow(smoothstep(0., 1., e)+1e-4, 1.4)*.6 + .5*exp(-pow((vUv.x-.35*sin(vUv.y*9.+vK.y))/.25, 2.))*smoothstep(0.,.3,e);
      a *= smoothstep(0., .05, vUv.y)*pow(clamp(1.-vUv.y,0.,1.), 1.25)*vK.x*mix(.9, .30, smoothstep(0.,.5,vUv.y))*(.6+.8*vn2(vec2(vUv.y*5.-uTime*.5, vK.y)));
      float z = texture(tDepth, gl_FragCoord.xy/uRes).r*2.-1.; z = 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); a *= smoothstep(-1., 3., z-vZ);
      vec3 c = vec3(.21,.225,.24)*.9 + vec3(1.,.47,.17)*min(vL2, 1.6)*.85; a *= .42; outColor = vec4(c*a, a*.8); }`, { ...U, uNF: nf }, add);

  const table = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), matTable); scene.add(table);
  const quad = new THREE.BufferGeometry(); quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const disc = new THREE.BufferGeometry(); disc.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); disc.setIndex([0, 1, 2, 0, 2, 3]);
  const strip = new THREE.PlaneGeometry(2, 1, 1, SM).translate(0, 0.5, 0);
  let sets = [], tall = null, plan;
  const inst = (src, A, B, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setAttribute("aPos", A); g.setAttribute("aLife", B); g.instanceCount = n; return g; };
  function build(isTall) {
    const lines = setLines(sentence, isTall ? [1, 1, 1, 1, 1, 1] : [2, 2, 2]), R = rng(11), per = isTall ? 6.0 : 6.8, sy = isTall ? 1.12 : 1.14, pitch = (isTall ? 2.22 : 2.20) * sy, X = STEP * per, Z = X / Math.sin(PITCH);
    const set = plant(lines, { step: 1 / per, pitch, sy }), dots = set.dots.map(([x, z]) => [x * X, z * Z]), n = dots.length;
    // the fire reads: along a line from left to right, and it creeps down to the next line while the first still burns
    const lag = isTall ? 0.62 : 0.56, whole = 1 + lag * (lines.length - 1); let start = 0; const when = set.dots.map(([x, z, l], i) => { const f = x / set.w + 0.5, dz = z + set.h / 2 - l * pitch; return (f + lag * l + 0.045 * dz) / whole; });
    when.forEach((v, i) => { if (v < when[start]) start = i; });
    const lo = when[start], hi = Math.max(...when), A = new Float32Array((n + 1) * 4), B = new Float32Array((n + 1) * 4);
    dots.forEach((d, i) => { A.set([d[0] + (R() - 0.5) * 0.35, d[1] + (R() - 0.5) * 0.35, (R() - 0.5) * 0.9, R()], i * 4); B.set([(when[i] - lo) / (hi - lo) * 0.985 + (i === start ? 0 : 0.008 + 0.014 * R()), 0.30 + 0.12 * R(), 0.4 + 1.0 * R() * R(), R() * 6.283], i * 4); });
    B.set([1.03, 1.7, 0.15, 1.2], (n - 1) * 4); A[(n - 1) * 4 + 3] = 0.2653; // the full stop is the last flame standing
    A.set([1e5, 0, 0, 0.42], n * 4); B.set([0, 1, 0.25, 2.4], n * 4);
    const a = new THREE.InstancedBufferAttribute(A, 4), b = new THREE.InstancedBufferAttribute(B, 4);
    for (const [sc, m] of sets) { sc.remove(m); m.geometry.dispose(); } sets = [];
    const put = (sc, src, mat, order = 0) => { const m = new THREE.Mesh(inst(src, a, b, n + 1), mat); m.frustumCulled = false; m.renderOrder = order; sc.add(m); sets.push([sc, m]); };
    put(scene, geo, matStick, 1); put(scene, quad, matSliver, 0); put(shadowScene, geo, matShadow); put(glow, disc, matGlow); put(overlay, quad, matFlame, 1); put(overlay, strip, matSmoke, 2);
    table.renderOrder = -1; matSliver.polygonOffset = true;
    plan = { w: set.w * X, h: set.h * Z, first: dots[start], n };
    area.set(0, 0, plan.w + 260, plan.h + 260);
  }
  let rig; const look = { exposure: 1.0, film: 1, contrast: 0.18, sat: 1.04, vignette: 0.32, clear: 0x000000, aperture: 0, focus: 1, maxBlur: 0.016, grain: 0.012 };
  function resize(w, h, dpr) {
    const t = w / h < 0.8, asp = w / h; if (t !== tall) { tall = t; build(t); }
    U.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr)); camera.aspect = asp;
    const k = Math.tan((FOV / 2) * Math.PI / 180), D = Math.max((plan.w / (tall ? 0.86 : 0.83)) / (2 * k * asp), (plan.h * Math.sin(PITCH)) / (tall ? 0.80 : 0.75) / (2 * k)), [fx, fz] = plan.first, near = tall ? 1.6 : 1, p = 70;
    rig = track([
      { t: 0, x: fx - 2, y: 17, z: fz + 6, d: 240 * near, p: 15, w: 13, T: 0 },
      { t: 0.11, x: fx, y: 16.5, z: fz + 5, d: 246 * near, p: 16.5, w: 12, T: 0.004 },
      { t: 0.19, x: fx * 0.55, y: 10, z: fz * 0.5 + 3, d: D * 0.50, p: 40, w: 8, T: 0.045 },
      { t: 0.29, x: 0, y: 5, z: -2, d: D * 0.97, p: p - 4, w: 2, T: 0.16 },
      { t: 0.80, x: 0, y: 5, z: -2, d: D, p, w: 0, T: 1.03 },
      { t: 0.94, x: 0, y: 5, z: -2, d: D * 0.98, p: p - 1, w: -1.5, T: 1.38 },
      { t: 1, x: 0, y: 8, z: -2, d: D * 0.9, p: p - 5, w: -2, T: 1.55 },
    ]);
  }
  const key = new THREE.Vector3(-0.26, 0.92, 0.20).normalize(), v = new THREE.Vector3(); let blow = { on: 0 }, drawn = false;
  return {
    scene, overlay, depth, camera, look, resize,
    frame(u, time, dt, pointer) {
      const k = rig(u), p = (k.p * Math.PI) / 180, w = (k.w * Math.PI) / 180, [fx, fz] = plan.first;
      camera.position.set(k.x + Math.sin(w) * Math.cos(p) * k.d, k.y + Math.sin(p) * k.d, k.z + Math.cos(w) * Math.cos(p) * k.d); camera.near = k.d * 0.15; camera.far = k.d * 6; camera.lookAt(k.x, k.y, k.z); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      nf.value.set(camera.near, camera.far); look.focus = k.d; look.aperture = lerp(0.036, 0, ss(0.10, 0.27, u));
      // the struck match comes in from the left, lights the first one and leaves
      const come = ss5(-0.05, 0.085, u), go = ss5(0.125, 0.23, u), ac = U.uActor.value, life = u < 0.001 ? 0.2 : 0.2 + 0.4 * clamp(u / 0.29);
      ac.set(fx - 2.7 - 22 * (1 - come) - 150 * go, 13.4 + 3 * (1 - come) + 30 * go, fz + 1.4 + 10 * (1 - come) + 60 * go, 0); U.uActorDir.value.set(0.90, 0.13, -0.40, 0); U.uActorLife.value = life;
      { const fl = reduced ? 1 : 0.93 + 0.07 * Math.sin(time * 9.1) * Math.sin(time * 5.3 + 1); U.uTorch.value.set(ac.x - 0.5, ac.y + 8.5, ac.z + 1.5, 430 * fl * (1 - go)); }
      U.uT.value = u < 0.085 ? -0.001 : k.T + 0.012 * ss(0.085, 0.11, u); U.uTime.value = time;
      const hand = pointer.active ? onPlane(camera, pointer, 14) : null, air = U.uPtr.value;
      if (hand) { if (!blow.on) { blow = { on: 1, x: hand.x, z: hand.z, vx: 0, vz: 0 }; } const x = damp(blow.x, hand.x, 9, dt), z = damp(blow.z, hand.z, 9, dt), i = 1 / Math.max(dt, 1e-3); blow.vx = damp(blow.vx, (x - blow.x) * i, 4, dt); blow.vz = damp(blow.vz, (z - blow.z) * i, 4, dt); blow.x = x; blow.z = z; air.set(x, z, clamp(blow.vx / 170, -1, 1), clamp(blow.vz / 170, -1, 1)); } else { air.z *= 0.95; air.w *= 0.95; blow.on = 0; }
      U.uKey.value = lerp(1.15, 1.8, ss(0.12, 0.27, u)) * (1 - 0.22 * ss(0.34, 0.6, u)) * (1 + 0.3 * ss(0.66, 0.9, u)) * (1 - 0.5 * ss(0.94, 1, u)); { const c = ss(0.1, 0.8, u); U.uCool.value.set(lerp(0.92, 0.74, c), lerp(0.84, 0.82, c), lerp(0.74, 0.92, c)); } matFlame.uniforms.uClose.value = 1 - ss(0.12, 0.27, u);
      { const e = Math.tan(Math.PI / 2 - p) * 19; U.uLean.value.set(Math.sin(w) * e, Math.cos(w) * e, 0); }
      if (!drawn) { wood.render(renderer, WOOD); drawn = true; }
      matTable.uniforms.uView.value.set(k.x, k.z, k.d * 0.34 * Math.max(0.6, camera.aspect), k.d * 0.42);
      sun.aim(v.set(k.x, 0, k.z), key, Math.max(60, k.d * 0.24 * Math.max(1, camera.aspect)), 900, 0.02); sun.render(renderer, shadowScene);
      renderer.setRenderTarget(LM); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(glow, camera);
    },
    dispose() { for (const [, m] of sets) m.geometry.dispose(); for (const m of [matStick, matTable, matShadow, matSliver, matGlow, matFlame, matSmoke]) m.dispose(); geo.dispose(); quad.dispose(); disc.dispose(); strip.dispose(); table.geometry.dispose(); sun.dispose(); LM.dispose(); wood.dispose(); WOOD.dispose(); },
  };
}
