// Metal lit by real rectangles: every strip box is a rectangle at a finite distance, and the brushing spreads its reflection
// along one direction only. Written for this world.
import * as THREE from "three";

export const NL = 6;
export const shared = () => ({
  uCam: { value: new THREE.Vector3() },
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, uLU: { value: Array.from({ length: NL }, () => new THREE.Vector3(1, 0, 0)) }, uLV: { value: Array.from({ length: NL }, () => new THREE.Vector3(0, 1, 0)) },
  uLN: { value: Array.from({ length: NL }, () => new THREE.Vector3(0, 0, -1)) }, uLH: { value: Array.from({ length: NL }, () => new THREE.Vector4(1, 1, 0.5, 0)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Color(0)) },
  uAmbUp: { value: new THREE.Color(0.02, 0.02, 0.022) }, uAmbLo: { value: new THREE.Color(0.01, 0.01, 0.01) },
  uNoise: { value: noiseTex() }, uSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShP: { value: new THREE.Vector4(1 / 1536, 0.03, 0.004, 1) }, uFocus: { value: 40 },
});

function noiseTex(n = 512) {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), d = new Uint8Array(n * n * 4);
  const smooth = (cell) => { const m = n / cell, g = Float32Array.from({ length: m * m }, rnd), o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const G = (a, b) => g[((b + m) % m) * m + ((a + m) % m)]; o[y * n + x] = (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v; } return o; };
  const a = smooth(2), b = smooth(8), c = smooth(32);
  for (let i = 0; i < n * n; i++) { d[i * 4] = 255 * rnd(); d[i * 4 + 1] = 255 * a[i]; d[i * 4 + 2] = 255 * b[i]; d[i * 4 + 3] = 255 * c[i]; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export const SPIRAL_GLSL = /* glsl */`
uniform float uSpw; uniform vec4 uSpi; uniform vec2 uSpr; uniform float uHook; attribute float aS;   // r0, r1, turns, inner angle; twist, breathing
void spiralAt(float s, out vec2 c, out vec2 rad){
  float th = uSpi.w + 6.2831853*uSpi.z*s + uSpr.x*pow(1. - s, 1.4);
  float r = mix(uSpi.x, uSpi.y, s) + uSpr.y*uSpr.x*sin(3.14159*s)*(.6 + .4*cos(th));
  if (uHook > 0.) r = mix(r, uHook, smoothstep(.97, .995, s));          // the outer end is held by the wall of the drum
  rad = vec2(cos(th), sin(th)); c = rad*r;
}`;
const VERT = /* glsl */`
attribute float aReg; varying vec3 vP, vN, vO, vON; varying float vR, vZ; varying vec3 vOX, vOY; varying float vI;
#ifdef SPIRAL
${SPIRAL_GLSL}
#endif
void main(){
  vec3 p = position, n = normal; mat4 m = modelMatrix; vI = 0.;
#ifdef SPIRAL
  vec2 c, rd; spiralAt(aS, c, rd); vI = position.x*uSpw; p = vec3(c + rd*position.x, position.y); n = vec3(rd*normal.x, normal.z);
#endif
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix; vI = float(gl_InstanceID);
#ifdef COLUMN
  vI = instanceMatrix[3].z; if (p.z < -.5) p.z = -vI;                // the shaft ends at the floor, however far it has risen
#endif
#endif
  vO = p; vON = n; vR = aReg; vec4 w = m*vec4(p, 1.); vP = w.xyz; vN = mat3(m)*n; vOX = m[0].xyz; vOY = m[1].xyz;
  vec4 mv = viewMatrix*w; vZ = -mv.z; gl_Position = projectionMatrix*mv;
}`;
const COMMON = /* glsl */`
precision highp float; precision highp sampler2DShadow;
uniform vec3 uCam, uLP[${NL}], uLU[${NL}], uLV[${NL}], uLN[${NL}], uLC[${NL}], uAmbUp, uAmbLo; uniform vec4 uLH[${NL}], uShP; uniform sampler2D uNoise; uniform sampler2DShadow uSh; uniform mat4 uShM;
varying vec3 vP, vN, vO, vON; varying float vR, vZ; varying vec3 vOX, vOY; varying float vI;
float sig(float x){ return x/sqrt(1. + x*x); }
// rectangle lights seen in a mirror of roughness rt along T and rb along B
vec3 strips(vec3 P, vec3 N, vec3 V, vec3 T, vec3 B, float rt, float rb){
  float nv = max(dot(N, V), .03); vec3 R = 2.*nv*N - V;
  vec3 Jt = 2.*rt*(dot(T, V)*N + nv*T), Jb = 2.*rb*(dot(B, V)*N + nv*B), s = vec3(0.);
  for (int i = 0; i < ${NL}; i++) {
    float dn = -dot(R, uLN[i]), wide = rt + rb; float face = smoothstep(-.1 - wide*.5, .22 + wide*.3, dn); dn = max(dn, .12);
    float t = max(dot(P - uLP[i], uLN[i]), 0.)/dn; vec3 h = P + t*R - uLP[i];
    vec3 a = t*(Jt + R*dot(Jt, uLN[i])/dn), b = t*(Jb + R*dot(Jb, uLN[i])/dn); vec4 H = uLH[i];
    float x = dot(h, uLU[i]), y = dot(h, uLV[i]), ax = dot(a, uLU[i]), bx = dot(b, uLU[i]), ay = dot(a, uLV[i]), by = dot(b, uLV[i]);
    float kx = 1.1/sqrt(ax*ax + bx*bx + H.z*H.z), ky = 1.1/sqrt(ay*ay + by*by + H.z*H.z*2.);
    float cx = .5*(sig((x + H.x)*kx*1.35) - sig((x - H.x)*kx*1.35)), cy = .5*(sig((y + H.y)*ky*1.35) - sig((y - H.y)*ky*1.35));
    s += uLC[i]*face*cx*cy;
  }
  return s;
}
vec3 room(vec3 R){ return mix(uAmbLo, uAmbUp, smoothstep(-.6, .9, R.z)) + uAmbUp*.9*exp(-R.z*R.z*9.); }
float shadowAt(vec3 P, vec3 N){
  vec4 q = uShM*vec4(P + N*uShP.y, 1.); vec3 p = q.xyz*.5 + .5; if (any(lessThan(p, vec3(0.))) || any(greaterThan(p, vec3(1.)))) return 1.;
  float a = 6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
  for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + .5)/16.), t = float(i)*2.3999632; s += texture(uSh, vec3(p.xy + m*vec2(cos(t), sin(t))*r*uShP.z, p.z - .0004)); }
  return mix(1., s*.0625, uShP.w);
}
vec3 pack(vec3 c){ return c/(1. + max(c.r, max(c.g, c.b))); }
`;
const FRAG = COMMON + /* glsl */`
uniform vec3 uCol[3]; uniform vec2 uRgh[3]; uniform int uFin; uniform vec4 uFP; uniform float uGrain, uShK, uWave;
uniform sampler2D uEng; uniform vec4 uER, uER2, uInk; uniform vec3 uFill, uCut; uniform vec2 uLip; uniform float uDeep, uGain; uniform vec4 uDk; uniform vec3 uWell[4];
#ifdef INST_TINT
uniform vec3 uTint;
#endif
layout(location = 0) out vec4 outColor;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main(){
  vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N;
  vec3 X = normalize(vOX), Y = normalize(vOY); vec2 o = vO.xy; bool top = vR < .5, bev = vR < 1.5;
  int k = top ? 0 : bev ? 1 : 2; vec3 col = uCol[k]; vec2 rg = uRgh[k]; vec2 g = vec2(1., 0.); float tilt = 0., rk = 1., flatW = 1.; vec2 extra = vec2(0.);
  vec3 T, B; vec4 wv = texture(uNoise, o*.021 + vO.z*.013);
  if (top) {
    float px = length(fwidth(o));
    if (uFin == 1) { g = vec2(cos(uFP.y), sin(uFP.y)); vec2 q = vec2(dot(o, vec2(-g.y, g.x)), dot(o, g)); vec4 n = texture(uNoise, vec2(q.x*3.1, q.y*.05)); tilt = n.g - .5; rk = .75 + .5*n.b; }
    else if (uFin == 2 || uFin == 3 || uFin == 7) {
      vec2 d = o - uFP.zw; float r = max(length(d), 1e-3); vec2 e = d/r, f = vec2(-e.y, e.x);
      if (uFin == 2) { g = f; vec2 dx = dFdx(d), dy = dFdy(d); vec4 n = textureGrad(uNoise, vec2(r*2.7, e.x*.045 + e.y*.021), vec2(dot(dx, e)*2.7, dot(dx, f)/r*.02), vec2(dot(dy, e)*2.7, dot(dy, f)/r*.02)); tilt = n.g - .5; rk = .75 + .5*n.b; }
      else { float sw = uFin == 7 ? uFP.y : 0.; float c = cos(sw), s = sin(sw); g = e*c + f*s; float an = (atan(d.y, d.x) - (uFin == 7 ? tan(sw)*log(r + .2) : 0.))/6.2831853; vec2 dx = dFdx(d), dy = dFdy(d);
        vec4 n = textureGrad(uNoise, vec2(an*uFP.x, r*.02), vec2(dot(dx, f)/r*.159*uFP.x, dot(dx, e)*.02), vec2(dot(dy, f)/r*.159*uFP.x, dot(dy, e)*.02)); tilt = n.g - .5; rk = .75 + .5*n.b; }
    }
    else if (uFin == 4) {                                                         // Geneva stripes: arcs left by a wheel wider than the stripe
      mat2 m = rot(-uFP.y); vec2 q = m*o; float s = q.x/uFP.x, f = fract(s), fw = fwidth(s); float th = mix(-.32, 1.02, f);
      vec2 l = vec2(cos(th), sin(th)); g = l*m; float arc = q.y + uFP.x*log(cos(th))/1.34; vec4 n = texture(uNoise, vec2(arc*2.3, f*.11 + floor(s)*.37)), n2 = texture(uNoise, vec2(arc*.35, f*.07 + floor(s)*.37));
      tilt = (n.g - .5)*.8 + (n2.b - .5)*.25; rk = .8 + .4*n.b; float ed = smoothstep(0., .035 + fw, f)*smoothstep(1., .965 - fw, f);
      extra = vec2(1., 0.)*m*((f - .5)*.05); col *= mix(.72, 1., ed);
    }
    else if (uFin == 5) {                                                         // perlage: overlapping turned spots, later ones cover earlier ones
      // rows run round the plate, and two finer rows round every well; no two spots are quite alike
      vec2 ce = vec2(0.); float R0 = 0., sp = uFP.x; for (int w = 0; w < 4; w++) { float d = length(o - uWell[w].xy) - uWell[w].z; if (d < uFP.y*2. && uWell[w].z > 0.) { ce = uWell[w].xy; R0 = uWell[w].z; sp = uFP.y; } }
      vec2 q = o - ce; float rq = length(q) - R0, row = floor(rq/sp), an = atan(q.y, q.x)/6.2831853 + .5, R = sp*.8, best = -9.; vec2 bi = vec2(0.), bd = vec2(R, 0.), hh = vec2(.5);
      for (int j = -1; j <= 1; j++) { float ro = row + float(j), rr = R0 + (ro + .5)*sp; if (rr < sp*.4) continue; float n = max(1., floor(6.2831853*rr/(sp*.86))), k0 = floor(an*n);
        for (int i = -1; i <= 1; i++) { float id = mod(k0 + float(i), n); vec2 h2 = fract(sin(vec2(dot(vec2(ro, id), vec2(12.99, 78.23)), dot(vec2(ro, id), vec2(39.35, 11.14))))*43758.5453); float a = (k0 + float(i) + .5 + (h2.x - .5)*.16)/n*6.2831853 - 3.14159265; vec2 d = q - vec2(cos(a), sin(a))*(rr + (h2.y - .5)*.1*sp); float ord = fract(h2.x*7.31 + h2.y*3.17); if (dot(d, d) < R*R && ord > best) { best = ord; bd = d; bi = vec2(ro, id); hh = h2; } } }
      float r = max(length(bd), 1e-3), fine = 1./(1. + px*26.); vec2 e = bd/r; g = vec2(-e.y, e.x); vec4 n = textureGrad(uNoise, vec2(r*4., dot(bi, vec2(.13, .37))), vec2(px*4., 0.), vec2(0., px*.1)); tilt = (n.g - .5)*fine; extra = e*.012*(r/R) + (hh - .5)*.026; col *= (.92 + .16*hh.x)*mix(mix(.94, 1., fine), 1., smoothstep(R, R - .035 - px*1.5, r)); rk = 1. + .3*(n.b - .5)*fine;
      flatW = smoothstep(.0, .12, r/R);
    }
    else if (uFin == 6) { vec4 n = texture(uNoise, o*1.7), n2 = texture(uNoise, o*.31); extra = (vec2(n.r, n.g) - .5)*.13; rk = 1.; }
    else { vec4 n = texture(uNoise, vec2(dot(o, vec2(.9, .43))*.9, dot(o, vec2(-.43, .9))*.02)); rk = .7 + .6*wv.b + .3*n.b; }
    vec3 l3 = normalize(X*g.x + Y*g.y); T = normalize(l3 - N*dot(l3, N)); B = cross(N, T);
    N = normalize(N + B*tilt*rg.y*uGrain + X*extra.x + Y*extra.y);
  } else {
    vec3 Z = normalize(cross(X, Y)); vec3 h = cross(N, Z); T = length(h) > .05 ? normalize(h) : X; B = cross(N, T);
    if (!bev) { vec4 n = texture(uNoise, vec2(vO.z*2.3, (o.x + o.y)*.06)); N = normalize(N + B*(n.g - .5)*rg.y*.8*uGrain); rk = .8 + .4*n.b; } else rk = .75 + .5*wv.b;
  }
  N = normalize(N + (X*(wv.b - .5) + Y*(wv.a - .5))*uWave);
  float nv = clamp(dot(N, V), 0., 1.), rt = max(rg.x*rk, .004), rb = max(rg.y*rk, .004);
  { vec3 na = dFdx(vN), nb = dFdy(vN); float k = min(.03, .16*(dot(na, na) + dot(nb, nb))); rt = sqrt(rt*rt + k); rb = sqrt(rb*rb + k); }   // thin and tightly curved parts: spread what a pixel cannot hold
  vec3 R = reflect(-V, N);
  float sh = mix(1., shadowAt(vP, normalize(vN)), uShK);
#ifdef SPIRAL
  if (top) { float ed = smoothstep(.62, .8, abs(vI)); col *= mix(.6, 1.5, ed); N = normalize(N + vec3(normalize(vO.xy)*sign(vI)*ed*.16, 0.)); }
#endif
  vec3 L = strips(vP, N, V, T, B, rt, rb)*.86 + strips(vP, N, V, T, B, rt*3. + .03, rb*1.8 + .03)*.14;
  float f5 = pow(1. - nv, 5.); float li = dot(L, vec3(.333))*sh; col = mix(col, uDk.rgb, uDk.w*(1. - smoothstep(.05, 3.4, li))); vec3 F = col + (1. - col)*f5*(1. - rb)*.7;
  vec3 c = F*(L*sh + room(R))*uGain;
#ifdef COLUMN
  c *= mix(.16, 1.15, smoothstep(.3, 3.4, vI + (bev ? 0. : vO.z*.9)));                  // the lamp stands at the side: it reaches what rises, the low ones stay in the shade
#endif
#ifdef ENGRAVED
  if (top) {
    vec3 Zp = normalize(cross(X, Y)); vec2 vt = vec2(dot(V, X), dot(V, Y))/max(dot(V, Zp), .3), pw = fwidth(o); float e = max(.014, .8*max(pw.x, pw.y)), aa = .75*max(pw.x, pw.y) + .002; vec3 kd = uLP[0] - vP; vec2 k2 = normalize(vec2(dot(kd, X), dot(kd, Y)) + 1e-4);
    for (int i = 0; i < 2; i++) {
      vec4 er = i == 0 ? uER : uER2; vec2 mk = i == 0 ? vec2(1., 0.) : vec2(0., 1.), uv = (o - er.xy)/er.zw + .5, st = e/er.zw; if (any(lessThan(uv, vec2(.004))) || any(greaterThan(uv, vec2(.996)))) continue;
      float d0 = dot(texture(uEng, uv).rg, mk); if (d0 < -.12) continue;
      uv -= vt*clamp(d0, 0., .2)*.62/er.zw; float d = dot(texture(uEng, uv).rg, mk), cov = smoothstep(-aa, aa, d);
      vec2 gr = vec2(dot(texture(uEng, uv + vec2(st.x, 0.)).rg - texture(uEng, uv - vec2(st.x, 0.)).rg, mk), dot(texture(uEng, uv + vec2(0., st.y)).rg - texture(uEng, uv - vec2(0., st.y)).rg, mk))/(2.*e); float gl = length(gr); gr /= max(1., gl);
      c *= 1. - .22*smoothstep(-.1, 0., d)*(1. - cov)*max(0., -dot(gr, k2));                                       // the near lip turns away from the lamp
      if (cov > .001) {
        vec4 n = texture(uNoise, vec2(d*3., dot(o, vec2(-gr.y, gr.x) + vec2(.3, .2))*.2)); vec3 G = X*gr.x + Y*gr.y, C = normalize(Zp + G*.66 + (X*(n.g - .5) + Y*(n.b - .5))*.035), Q = normalize(cross(C, G + X*.02 + Y*.01));
        vec3 S = strips(vP, C, V, Q, cross(C, Q), .22, .05)*mix(sh, 1., .5)*smoothstep(.4, .95, gl); { float m = max(S.r, max(S.g, S.b)); S *= m/(m + 1.1)/(1. + .24*m); }   // cut walls keep their tool marks: never quite white
        float fc = .5 + .5*dot(gr, k2); vec3 w = uCut*(S*uLip.x*(i == 0 ? 1. : .55) + room(reflect(-V, C))*(.12 + .75*fc))*uGain*(1. - uDeep*smoothstep(.03, .2, d))*(.86 + .28*n.g);
        float ink = smoothstep(uInk[i*2] - aa*.6, uInk[i*2] + aa*.6 + .01, d); w = mix(w, uFill*(.62 + .38*dot(gr, k2))*(.9 + .3*li), ink*uInk[i*2 + 1]);
        w += c*uCut*uLip.y*(i == 0 ? 1. : .35)*smoothstep(.02 + aa, .002, d)*max(0., dot(gr, k2));                                       // one lit lip, on the side that faces the lamp
        c = mix(c, w, cov);
      }
    }
  }
#endif
  outColor = vec4(pack(c), vZ);
}`;
const RUBY = COMMON + /* glsl */`
uniform vec3 uCol[3]; uniform float uGain; layout(location = 0) out vec4 outColor;
void main(){
  vec3 V = normalize(uCam - vP), N = normalize(vN), X = normalize(vOX), Y = normalize(vOY), Z = normalize(cross(X, Y));
  float nv = clamp(dot(N, V), 0., 1.), sh = shadowAt(vP, N); vec3 T = normalize(cross(N, X + Y*.37)), B = cross(N, T);
  vec3 s = strips(vP, N, V, T, B, .012, .012);
  // the lamp enters on its own side, crosses the stone and lights the far wall
  float r = length(vO.xy); vec3 e = r > 1e-3 ? (X*vO.x + Y*vO.y)/r : X; vec3 k = -uLN[0]; k = normalize(k - Z*dot(k, Z) + 1e-4); float far = .5 - .5*dot(e, k); float rr = clamp(r/uCol[2].r, 0., 1.);
  float li = .10 + .9*pow(far, 1.6)*smoothstep(.25, .85, rr)*(1. - .6*smoothstep(.9, 1., rr)); vec3 lum = strips(vP, Z, V, T, B, .5, .5) + strips(vP, normalize(Z + V), V, T, B, .4, .4);
  vec3 tr = exp(-uCol[1]*mix(1.5, .42, li)); vec3 body = uCol[0]*tr*(lum*.55 + .06)*(.35 + li*1.5); float hole = smoothstep(.17, .13, r); body *= 1. - hole*.95;
  float F = .077 + .923*pow(1. - nv, 5.); outColor = vec4(pack((mix(body, vec3(0.), F)*sh + F*s*sh)*uGain), vZ);
}`;
const GROUND = COMMON + /* glsl */`
uniform vec3 uCol[3]; uniform vec4 uPool; layout(location = 0) out vec4 outColor;
void main(){ vec2 d = (vP.xy - uPool.xy)/uPool.zw; float l = exp(-dot(d, d)); outColor = vec4(pack(mix(uCol[1], uCol[0], l)), vZ); }`;

export function makeKit() {
  const S = shared(), all = [], dk = new THREE.Color();
  const one = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); one.needsUpdate = true;
  const make = (fragmentShader, own, defines = {}, extra = {}) => { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT.replace("varying vec3 vP, vN,", "centroid out vec3 vP, vN; out vec3").replace(/varying/g, "out").replace(/attribute/g, "in"), fragmentShader: fragmentShader.replace("varying vec3 vP, vN,", "centroid in vec3 vP, vN; in vec3").replace(/varying/g, "in"), uniforms: { ...S, ...own }, defines, ...extra }); all.push(m); return m; };
  return {
    S, all,
    // role: palette entry. fin: face finish. p: [scale, angle, cx, cy]
    metal(role, fin = 0, p = [1, 0, 0, 0], { rough, bevel, side, grain = 1, shadow = 0.85, wave = 0.006, defines = {}, eng, spiral, double, wells = [] } = {}) {
      const face = rough ?? [[0.025, 0.025], [0.045, 0.3], [0.05, 0.3], [0.05, 0.28], [0.05, 0.3], [0.05, 0.34], [0.3, 0.3], [0.05, 0.3]][fin];
      const own = { uCol: { value: [0, 1, 2].map(() => new THREE.Color(0.7, 0.7, 0.7)) }, uRgh: { value: [face, bevel ?? [0.03, 0.045], side ?? [0.06, 0.26]].map((a) => new THREE.Vector2(...a)) }, uFin: { value: fin }, uFP: { value: new THREE.Vector4(...p) }, uGrain: { value: grain }, uShK: { value: shadow }, uWave: { value: wave },
        uEng: { value: eng?.tex ?? one }, uER: { value: new THREE.Vector4(0, 0, eng?.w ?? 1, eng?.h ?? 1) }, uER2: { value: new THREE.Vector4(0, 0, 1, 1) }, uInk: { value: new THREE.Vector4(9, 1, 9, 1) }, uFill: { value: new THREE.Color(0) }, uCut: { value: new THREE.Color(0.9, 0.9, 0.9) }, uDeep: { value: 0.5 }, uGain: { value: 1 }, uDk: { value: new THREE.Vector4(0, 0, 0, 0) }, uWell: { value: [0, 1, 2, 3].map((i) => new THREE.Vector3(...(wells[i] ?? [0, 0, -99]))) } };
      const m = make(FRAG, own, { ...defines, ...(eng ? { ENGRAVED: 1 } : {}), ...(spiral ? { SPIRAL: 1 } : {}) }, double ? { side: THREE.DoubleSide } : {}); m.uniforms.uLip = { value: new THREE.Vector2(1.5, 0.22) };
      if (spiral) Object.assign(m.uniforms, { uSpi: { value: new THREE.Vector4(...spiral) }, uSpr: { value: new THREE.Vector2() }, uHook: { value: 0 }, uSpw: { value: 2 / spiral[4] } });
      m.userData.role = role; return m;
    },
    ruby() { const m = make(RUBY, { uCol: { value: [new THREE.Color(1, 0.3, 0.36), new THREE.Color(0.42, 3.6, 2.7), new THREE.Color(0.68, 0, 0)] }, uGain: { value: 1 } }); m.userData.role = "ruby"; return m; },
    ground() { const m = make(GROUND, { uCol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uPool: { value: new THREE.Vector4(0, 0, 60, 50) } }); m.userData.role = "ground"; return m; },
    apply(pal) {
      for (const m of all) { const e = pal[m.userData.role]; if (!e) continue; const c = m.uniforms.uCol.value; e.slice(0, 3).forEach((h, i) => c[i].set(h)); if (m.uniforms.uDk) { if (e[3]) { dk.set(e[3]); m.uniforms.uDk.value.set(dk.r, dk.g, dk.b, 1); } else m.uniforms.uDk.value.w = 0; } if (m.uniforms.uFill && pal.fill) { m.uniforms.uFill.value.set(pal.fill); m.uniforms.uCut.value.set(pal.cut); } }
    },
    dispose() { all.forEach((m) => m.dispose()); S.uNoise.value.dispose(); one.dispose(); },
  };
}

/* ---------- picture: shadow map, metal, occlusion, lens blur, print ---------- */
const FS = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export class Picture {
  constructor(renderer, S) {
    this.r = renderer; this.S = S; const sz = 1536;
    this.sh = new THREE.WebGLRenderTarget(sz, sz, { depthTexture: new THREE.DepthTexture(sz, sz, THREE.UnsignedIntType) }); this.sh.depthTexture.compareFunction = THREE.LessEqualCompare; this.sh.depthTexture.minFilter = this.sh.depthTexture.magFilter = THREE.LinearFilter; S.uSh.value = this.sh.depthTexture;
    this.lc = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160); this.dm = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    const half = THREE.HalfFloatType;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: half, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), minFilter: THREE.LinearFilter });
    this.ao = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false }); this.a = new THREE.WebGLRenderTarget(4, 4, { type: half, depthBuffer: false }); this.b = this.a.clone();
    const q = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS, fragmentShader: "precision highp float; in vec2 vUv; layout(location = 0) out vec4 o;\n" + f, uniforms: u, depthTest: false, depthWrite: false });
    const lens = { uCoc: { value: new THREE.Vector4(40, 1, 12, 0) }, uPx: { value: new THREE.Vector2() } };
    const COC = `uniform vec4 uCoc; float coc(float z){ return clamp((1. - uCoc.x/max(z, .1))*uCoc.y, -uCoc.z, uCoc.z); }\n`; // px radius in the half-size picture
    this.mAO = q(/* glsl */`uniform sampler2D tD; uniform vec4 uP; uniform vec2 uNF; uniform vec3 uA; uniform vec2 uPx;
      float lz(vec2 u){ float d = texture(tD, u).r*2. - 1.; return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - d*(uNF.y - uNF.x)); }
      vec3 pos(vec2 u){ float z = lz(u); return vec3((u*2. - 1. + uP.zw)*uP.xy*z, -z); }
      void main(){ vec3 p = pos(vUv); vec3 l = pos(vUv - vec2(uPx.x, 0.)), r = pos(vUv + vec2(uPx.x, 0.)), t = pos(vUv + vec2(0., uPx.y)), b = pos(vUv - vec2(0., uPx.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p; vec3 n = normalize(cross(dx, dy));
        float an = 6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.; vec2 rad = uA.x/(uP.xy*2.*-p.z);
        for (int i = 0; i < 14; i++) { float k = (float(i) + .5)/14.; float a = an + float(i)*2.3999632; vec3 v = pos(vUv + vec2(cos(a), sin(a))*rad*k*k) - p; float d2 = dot(v, v); s += max(0., dot(v, n) - .012*uA.x)/(d2 + .03*uA.x*uA.x)*smoothstep(uA.x*uA.x*2.2, 0., d2); }
        o = vec4(clamp(1. - s*uA.x*uA.y/14., 0., 1.)); }`, { tD: { value: null }, uP: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector3(1.5, 1.5, 0) }, uPx: { value: new THREE.Vector2() } });
    const AOB = /* glsl */`float aoAt(vec2 u, float z){ float s = 0., w = 0.; for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec2 q = u + (vec2(float(x), float(y)) - 1.)*uAP*1.35; float k = 1./(.02 + abs(texture(tC, q).a - z)); s += texture(tA, q).r*k; w += k; } return s/w; }
      vec3 un(vec3 c){ return c/max(1. - max(c.r, max(c.g, c.b)), .004); }\n`;
    this.mPre = q(COC + `uniform sampler2D tC, tA; uniform vec2 uAP; uniform float uAK;` + AOB + /* glsl */`void main(){ vec4 c = texture(tC, vUv); float a = mix(1., aoAt(vUv, c.a), uAK); vec3 k = un(c.rgb)*a; o = vec4(min(k, vec3(9.)), coc(c.a)); }`, { ...lens, tC: { value: null }, tA: { value: null }, uAP: { value: new THREE.Vector2() }, uAK: { value: 1 } });
    this.mBlur = q(COC + /* glsl */`uniform sampler2D tC; uniform vec2 uPx; void main(){ vec4 c = texture(tC, vUv); vec3 s = c.rgb; float w = 1., far = max(abs(c.a), .6); float cc = c.a;
      float an = 6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      for (int i = 0; i < 40; i++) { float r = sqrt((float(i) + .5)/40.)*uCoc.z, a = float(i)*2.3999632 + an*.16; vec4 q = textureLod(tC, vUv + vec2(cos(a), sin(a))*r*uPx, 0.); float k = q.a > cc ? min(abs(q.a), abs(c.a)*1.6 + .4) : abs(q.a); float m = smoothstep(r - 1., r + 1., k); s += q.rgb*m; w += m; }
      o = vec4(s/w, c.a); }`, { ...lens, tC: { value: null } });
    this.mSoft = q(`uniform sampler2D tC; uniform vec2 uPx; void main(){ vec4 c = texture(tC, vUv); float k = smoothstep(.8, 4., abs(c.a))*1.2; vec3 s = c.rgb*2.; for (int i = 0; i < 4; i++) { vec2 d = vec2(float(i & 1)*2. - 1., float(i >> 1)*2. - 1.); s += texture(tC, vUv + d*uPx*k).rgb; } o = vec4(s/6., c.a); }`, { ...lens, tC: { value: null } });
    this.mOut = q(COC + `uniform sampler2D tC, tA, tB; uniform vec2 uAP; uniform float uAK, uExp, uT; uniform vec4 uFlagA, uFlagB; uniform vec3 uLo, uHi, uGnd; uniform vec2 uCS;` + AOB + /* glsl */`
      vec3 gt(vec3 x){ float P = 1., a = 1.02, m = .2, l = .38, c = 1.3; float l0 = (P - m)*l/a, S0 = m + l0, S1 = m + a*l0, C2 = a*P/(P - S1), CP = -C2/P; vec3 w0 = 1. - smoothstep(0., m, x), w2 = step(m + l0, x), w1 = 1. - w0 - w2; return m*pow(x/m, vec3(c))*w0 + (m + a*(x - m))*w1 + (P - (P - S1)*exp(CP*(x - S0)))*w2; }
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      void main(){ vec4 c = texture(tC, vUv); float ao = mix(1., aoAt(vUv, c.a), uAK); vec3 s = un(c.rgb)*ao; vec4 b = texture(tB, vUv); float r = max(abs(coc(c.a)), max(0., -b.a)); vec3 k = mix(s, b.rgb, smoothstep(.55, 1.6, r));
        // black flags in front of the lamps: linear, soft
        float f = 1.; f *= mix(1., uFlagA.w, smoothstep(uFlagA.y, uFlagA.x, dot(vUv, vec2(1., 0.)))); f *= mix(1., uFlagB.w, smoothstep(uFlagB.y, uFlagB.x, vUv.y)); f *= mix(1., uFlagA.z, smoothstep(1. - uFlagB.z, 1., vUv.y));
        k *= uExp; k = gt(max(k, 0.)); k = pow(clamp(k, 0., 1.), vec3(1./2.2)); float l = dot(k, vec3(.2126, .7152, .0722)); k = mix(vec3(l), k, uCS.y); k += uCS.x*k*(1. - k)*(2.*k - 1.); k *= mix(uLo, uHi, smoothstep(.05, .75, l)); k = mix(uGnd, k, f);
        float n = h(gl_FragCoord.xy + uT) + h(gl_FragCoord.yx + 17.3 + uT) - 1.; o = vec4(k + n*(1./255. + .012*l*(1. - l)*1.6), 1.); }`,
      { ...lens, tC: { value: null }, tA: { value: null }, tB: { value: null }, uAP: { value: new THREE.Vector2() }, uAK: { value: 1 }, uExp: { value: 1 }, uT: { value: 0 }, uFlagA: { value: new THREE.Vector4(0, 0, 1, 1) }, uFlagB: { value: new THREE.Vector4(0, 0, 0.3, 1) }, uGnd: { value: new THREE.Color(0) }, uLo: { value: new THREE.Color(1, 1, 1) }, uHi: { value: new THREE.Color(1, 1, 1) }, uCS: { value: new THREE.Vector2(0.2, 1) } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); this.lens = lens;
  }
  size(w, h) {
    this.w = w; this.h = h; const w2 = Math.max(2, w >> 1), h2 = Math.max(2, h >> 1); this.main.setSize(w, h); this.ao.setSize(w2, h2); this.a.setSize(w2, h2); this.b.setSize(w2, h2);
    this.lens.uPx.value.set(1 / w2, 1 / h2); this.mAO.uniforms.uPx.value.set(1 / w, 1 / h); for (const m of [this.mPre, this.mOut]) m.uniforms.uAP.value.set(1 / w2, 1 / h2);
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  // dir: towards the main lamp. span: half size of the lit area
  shadow(scene, target, dir, span, soft, skip, strength = 1) {
    const c = this.lc; c.position.copy(target).addScaledVector(dir, 80); c.up.set(0, 1, 0.01); c.lookAt(target); c.left = c.bottom = -span; c.right = c.top = span; c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.S.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.S.uShP.value.set(1 / 1536, span * 0.0022 + 0.012, soft / (span * 2), strength);
    skip.forEach((m) => (m.userData._v = m.visible, m.visible = false)); scene.overrideMaterial = this.dm; this.r.setRenderTarget(this.sh); this.r.clear(); this.r.render(scene, c); scene.overrideMaterial = null; skip.forEach((m) => (m.visible = m.userData._v));
  }
  render(scene, cam, focus, aperture, time) {
    const r = this.r, { mAO, mPre, mBlur, mSoft, mOut } = this, P = cam.projectionMatrix.elements;
    this.lens.uCoc.value.set(focus, aperture * this.h / 900, Math.min(16, 3 + aperture * 0.4) * this.h / 900, 0);
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    mAO.uniforms.tD.value = this.main.depthTexture; mAO.uniforms.uP.value.set(1 / P[0], 1 / P[5], P[8], P[9]); mAO.uniforms.uNF.value.set(cam.near, cam.far); this.pass(mAO, this.ao);
    mPre.uniforms.tC.value = mOut.uniforms.tC.value = this.main.texture; mPre.uniforms.tA.value = mOut.uniforms.tA.value = this.ao.texture; this.pass(mPre, this.a);
    mBlur.uniforms.tC.value = this.a.texture; this.pass(mBlur, this.b); mSoft.uniforms.tC.value = this.b.texture; this.pass(mSoft, this.a); mOut.uniforms.tB.value = this.a.texture;
    mOut.uniforms.uT.value = time; this.pass(mOut, null);
  }
  dispose() { this.sh.depthTexture.dispose(); this.main.depthTexture.dispose(); for (const t of [this.sh, this.main, this.ao, this.a, this.b]) t.dispose(); for (const m of [this.mAO, this.mPre, this.mBlur, this.mSoft, this.mOut, this.dm]) m.dispose(); this.quad.geometry.dispose(); }
}
