import { MATS, M, CUT_T } from "./plan.js";
import { SUN_GLSL } from "./light.glsl.js";
const id = (n) => `${M[n]}`;

// Khronos Neutral tone curve (keeps paint colours), a light split tone, and one step of noise against banding.
export const OUT_GLSL = /* glsl */`
uniform float uExp, uWarm, uLinear; uniform float uTick;
vec3 neutral(vec3 c){ float s = .74, p = max(c.r, max(c.g, c.b)); if (p < s) return c; float d = 1. - s, np = 1. - d*d / (p + d - s); c *= np / p; return mix(c, vec3(np), 1. - 1. / (.13*(p - np) + 1.)); } // no toe: shade keeps its paint
vec3 srgbOut(vec3 c){ return mix(1.055*pow(max(c, 0.), vec3(1./2.4)) - .055, c*12.92, vec3(lessThan(c, vec3(.0031308)))); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 finish(vec3 c){
  if (uLinear > .5) return vec4(min(c, vec3(24.)), 1.);
  c = srgbOut(neutral(c * uExp)); float l = dot(c, vec3(.2126, .7152, .0722));
  c += .16 * c * (1. - c) * (2.*c - 1.);
  c *= mix(mix(vec3(.985, .985, 1.03), vec3(1.02, .99, .95), uWarm), vec3(1.008, 1., .985), smoothstep(0., .8, l));
  float n = h12(gl_FragCoord.xy + uTick) + h12(gl_FragCoord.xy + uTick + 71.7) - 1.; return vec4(c + n / 255., 1.);
}`;

export const HOUSE_VS = /* glsl */`
in vec3 aN; in vec3 aG; in float aM; in vec2 aL;
out vec3 vP; out vec3 vN; flat out vec3 vG; flat out int vM; out vec2 vL;
uniform float uMirror, uWy;
void main(){ vP = position; vN = aN; vG = aG; vM = int(aM + .5); vL = aL; vec3 p = position; if (uMirror > .5) p.y = 2.*uWy - p.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;

export const HOUSE_FS = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
in vec3 vP; in vec3 vN; flat in vec3 vG; flat in int vM; in vec2 vL; out vec4 o;
${SUN_GLSL}
${OUT_GLSL}
uniform float uMirror, uWy, uMix, uTime, uCaus, uGloss, uTreeOn, uWind;
uniform sampler2D uLmA, uLmB, uPn, uPh, uSt, uTree, uPaint, uRefl;
uniform vec2 uLmS, uRes; uniform vec3 uScale; uniform vec3 uSun; uniform vec3 uAlb[${MATS.length}]; uniform vec3 uInk;
uniform vec4 uPaintR, uTreeP, uWat, uChalk; uniform float uCutOn, uRel, uBig, uInkOn; uniform vec3 uShade; uniform vec2 uCutD, uTreeK, uJn; uniform sampler2D uCa;
#ifdef FIN
uniform vec3 uFinE[2];
#endif
vec3 lmTap(sampler2D t, vec2 u, float s){ // bicubic from four taps
  vec2 q = u * uLmS - .5, f = fract(q), b = q - f; vec2 w0 = f*(-.5 + f*(1. - .5*f)); // unused by B-spline; kept smooth below
  vec2 g0 = (1.-f)*(1.-f)*(1.-f)/6., g1 = (4. - 6.*f*f + 3.*f*f*f)/6., g3 = f*f*f/6., g2 = 1. - g0 - g1 - g3;
  vec2 a = g0 + g1, c = g2 + g3, p0 = (b + g1/a - .5) / uLmS, p1 = (b + g3/c + 1.5) / uLmS;
  vec3 r = a.y*(a.x*textureLod(t, p0, 0.).rgb + c.x*textureLod(t, vec2(p1.x, p0.y), 0.).rgb) + c.y*(a.x*textureLod(t, vec2(p0.x, p1.y), 0.).rgb + c.x*textureLod(t, p1, 0.).rgb);
  return r*r*r*s; }
// One tree behind you, in three depths. The picture is the shadow on the wall for one sun (bake/bake.js); when the sun moves, far branches travel a little further than near ones, but never so far that the tree comes apart.
float treeLayer(vec2 w, vec2 dk, float j, float D, float d, float lod, float sway){
  vec2 m = (w + (2.1 + (D - 5.2) * .07) * uTreeP.z * dk - uTreeP.xy) / uTreeP.z; float h = clamp(m.y / 4.5, 0., 1.), g = h * h * uWind * sway;
  m += g * vec2(sin(uTime*.83 + m.x*.9 + j*2.1) + .45*sin(uTime*2.05 + m.x*3.1 + m.y*2.3), .5*sin(uTime*1.21 + m.x*1.9 + j)); vec2 u = vec2(m.x / 8.2, (m.y + .2) / 5.4667);
  if (u.x < .003 || u.x > .997 || u.y > .998) return 1.; u.y = max(u.y, .004); u.x = (u.x + j) / 3.;
  return 1. - textureLod(uTree, u, lod).r * smoothstep(D * uTreeP.z + .1, D * uTreeP.z - 1.6, d); }
float tree(vec3 p, float px){
  float d = p.z + 3.; vec2 k = uL.xy / uL.z, w = p.xy - d * k, dk = k - uTreeK; float lod = max(0., log2(px * 187. / uTreeP.z));
  if (p.z < -2.5 && p.y < .06) return 1.; return treeLayer(w, dk, 0., 3.6, d, lod, .006) * treeLayer(w, dk, 1., 5.4, d, lod, .010) * treeLayer(w, dk, 2., 7.4, d, lod, .015); }
float net(vec2 q, float t){ // light gathered by small waves: two drifting takes of the same tile, only where both agree
  vec2 a = q * .52 + vec2(.021, .013) * t + .012*sin(q.yx*2.1 + t*.5), b = mat2(.8, .6, -.6, .8) * q * .43 - vec2(.017, -.019) * t + .4; float x = texture(uCa, a).r, y = texture(uCa, b).r; x *= x; y *= y; return (x + y) * 2.2 + min(x, y) * 1.5; }
uniform vec3 uZen, uHor; uniform float uDusk;
float splay(vec2 q, float k){ return max(cutSd(q), cutSd(q - uCutD * k)); } // k: 0 at the inner face, 1 at the outer
vec3 through(vec2 q0, vec3 rd, vec3 E, vec3 a){
  float s = 0., T = ${CUT_T.toFixed(3)} / max(.04, -rd.x), h = 0., k = 0.; vec2 q = q0;
  for (int i = 0; i < 16; i++) { k = -rd.x * s / ${CUT_T.toFixed(3)}; h = splay(q, k) * .8; if (h < .003) break; s += max(h, .006); if (s > T) return mix(uHor, uZen, 1. - exp(-clamp(rd.y, 0., 1.) * 3.4)) / max(.2, uExp); q = q0 + rd.zy * s; }
  vec2 e = vec2(.014, 0.), g = vec2(splay(q + e.xy, k) - splay(q - e.xy, k), splay(q + e.yx, k) - splay(q - e.yx, k)); vec3 N = normalize(vec3(0., g.y + 1e-5, g.x));
  return a * (uSun * max(0., dot(N, uL)) + E * (1.25 + .5 * k)); }
void main(){
  if (uMirror > .5 && (vP.y < uWy - (vM == ${id("stone")} ? .001 : .3) || (vP.y < .016 && vG.y > .5 && (vM == ${id("floor")} || vM == ${id("stone")})) || vM == ${id("pool")})) discard;
  vec2 zx = dFdx(vP.zy), zy = dFdy(vP.zy);
  vec3 V = normalize(cameraPosition - vP), G = vG, N = normalize(vN), P = vP; int m = vM;
  if (uMirror > .5) V.y = -V.y * 1.;
  int ax = abs(G.x) > .5 ? 0 : abs(G.y) > .5 ? 1 : 2; vec2 w; inPlane(ax, vP, w);
    float open = 0.; // the name goes clean through the high wall: blend at the outline, four rays into the thickness
  if (m == ${id("cut")} && ax == 0 && uCutOn > .5) { float sd = cutSd(vP.zy), f = .75 * (length(vec2(length(zx), length(zy))) + 1e-5); open = smoothstep(-f, f, sd); }
  vec3 alb = uAlb[m]; float rough = 1.;
  // ---- surface
  float px = length(fwidth(w)), far = smoothstep(.02, .004, px); vec3 hA = texture(uPh, w * .43 + .13).rgb, hB = texture(uPh, w.yx * .117 + .37).rgb, hC = texture(uPh, w * .034).rgb; vec2 dn; float hgt, tone;
  bool ground = m == ${id("floor")} || m == ${id("stone")};
  if (ground) {
    float st = texture(uSt, w * .31).r, st2 = texture(uSt, w.yx * .083 + .2).r; vec2 cell = m == ${id("stone")} ? vec2(2.4, 1.6) : vec2(1.6); vec2 c = (w + vec2(.45, .2)) / cell;
    vec2 f = abs(fract(c) - .5), aw = fwidth(c) + 1e-5; vec2 jw = .0022 / cell; vec2 jn = smoothstep(jw + aw, jw, .5 - f) * min(vec2(1.), jw * 2. / aw + .15); float jk = smoothstep(uJn.x, uJn.y, gl_FragCoord.y / uRes.y), jo = max(jn.x, jn.y) * jk; float id = h12(floor(c) + 3.7);
    tone = (1. + (st - .5) * .20 + (st2 - .5) * .22) * (1. + (id - .5) * .07 * jk) * (1. - .42 * jo); dn = (texture(uPn, w * .9).xy * 2. - 1.) * .10 * far + (vec2(h12(floor(c) + 9.1), h12(floor(c) + 5.3)) - .5) * .006 * jk; hgt = 0.;
  } else {
    vec2 n1 = texture(uPn, w * .47).xy * 2. - 1., n2 = texture(uPn, w.yx * .171 + .31).yx * 2. - 1., n3 = texture(uPn, w * 1.63 + .7).xy * 2. - 1.;
    vec2 n4 = texture(uPn, w * .061 + .2).xy * 2. - 1.; dn = n1 * .42 + n2 * .50 + n3 * .20 * far + n4 * uBig; hgt = (hA.r - .5) * .55 + (hB.r - .5) * .9;
    tone = 1. + (hB.g - .55) * .13 + (hC.g - .55) * .20 + (hA.g - .55) * .07 + (hA.b - .5) * .05 * far;
  }
  alb = pow(alb, vec3(1. + (1. - tone) * .55)) * mix(1., tone, .75);
  dn *= uRel; vec3 T = ax == 0 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), B = ax == 1 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
  vec3 Nd = normalize(N + T * dn.x + B * dn.y);
  // ---- light
  vec3 ps = P + G * (.0025 + (ground ? 0. : max(0., hgt + .45) * .0035)) + N * .0005; float gl = dot(G, uL), sv = 0.;
  { vec2 pr = normalize(vec2(uL.z, -uL.x)); gFoot = .5 * (abs(dot(dFdx(vP.xz), pr)) + abs(dot(dFdy(vP.xz), pr))); }
  #ifdef FIN
  gSkip = int(vL.x + .5);
#endif
  if (gl > 0. && uSun.x > .001) { sv = sunVis(ps); if (uTreeOn > .5 && sv > 0.) sv *= tree(ps, px); }
  float nl = max(0., dot(Nd, uL)); nl *= smoothstep(0., .06, gl);
  #ifndef FIN
  { float f = dot(N, G); if (f < .9995 && f > -.5) { vec3 e = normalize(N - G * f); f *= f; nl = f * max(0., gl) * smoothstep(0., .06, gl) + (1. - f) * max(0., dot(e, uL)) * step(.02, gl); } } // rounded arris: runs from one face's light to the other's, without a bright line
  #endif
  #ifdef FIN
  vec3 E = mix(uFinE[0], uFinE[1], smoothstep(-.9, .9, N.z)) * (.62 + .38 * smoothstep(5.2, .2, P.y)) * (.8 + .35 * smoothstep(12., 22., P.x)) * mix(.6, 2.2, vL.y * vL.y * (3. - 2. * vL.y));
#else
  vec3 E = mix(lmTap(uLmA, vL, uScale.x), lmTap(uLmB, vL, uScale.y), uMix);
#endif
  E *= ground ? 1.18 : 1.; if (m == ${id("hero")}) E *= uShade; E *= 1. + (ground ? 0. : dn.y * (ax == 1 ? 0. : .32) + hgt * .16 + dn.x * uDusk * .5 * (ax == 1 ? 0. : 1.));          // the sky side of every trowel mark is a little lighter
  if (uCaus > 0. && ax == 2 && P.z < -2.9 && P.y < 1.5) { float t = (P.y - uWy) / max(.02, uL.y); vec3 q = P + t * vec3(uL.x, -uL.y, uL.z); if (q.x > uWat.x && q.x < uWat.y && q.z > uWat.z && q.z < uWat.w) { float k = sunVis(vec3(q.x, .035, q.z)) * tree(vec3(q.x, .035, q.z), px); k *= smoothstep(1.25, .1, P.y) * smoothstep(0., .12, q.z - uWat.z); E += uSun * uCaus * k * net(vec2(q.x, P.y * .8), uTime); } }
  vec3 c; float inked = 0.;
  if (m == ${id("quote")} && uPaintR.z > 0.) { vec2 q = (vP.zy - uPaintR.xy) / uPaintR.zw + .5; if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. && ax == 0) { float k = texture(uPaint, q).r; inked = k; alb = mix(alb, uInk * (.9 + .2*hA.g), k * mix(uInkOn, 1., smoothstep(.04, .5, sv)) * (.95 + .06 * hA.g)); } }
  vec3 al = m == ${id("hero")} ? mix(alb, uChalk.rgb, uChalk.w) : m == ${id("mirae")} ? mix(alb, uChalk.rgb, uChalk.w * .3) : alb; // sun on lime paint is chalkier than shade
  if (m == ${id("quote")}) sv = mix(sv, 1., inked * uInkOn);
  c = al * uSun * nl * sv + alb * E;
  if (m == ${id("lamp")}) c = vec3(1., .72, .38) * 6.;
  if (ground && uGloss > 0. && G.y > .5 && uMirror < .5) { float fr = .035 + .75 * pow(1. - clamp(V.y, 0., 1.), 5.); vec2 su = gl_FragCoord.xy / uRes + dn * .10; vec3 r = textureLod(uRefl, su, 2.6).rgb * .6 + textureLod(uRefl, su + vec2(0., .012), 4.2).rgb * .4; c = mix(c, r, fr * uGloss); }
  if (open > 0.) { vec3 r = vec3(0.); for (int i = 0; i < 8; i++) { vec2 j = vec2(fract(float(i) * .7549 + .25), (float(i) + .5) / 8.) - .5; r += through(vP.zy + zx * j.x + zy * j.y, -V, E, uAlb[m]); } c = mix(c, r * .125, open); }
  o = finish(c);
}`;

export const SKY_VS = `out vec2 vS; void main(){ vS = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }`;
export const SKY_FS = /* glsl */`precision highp float; in vec2 vS; out vec4 o; uniform mat4 uInvP; uniform mat3 uCamR; uniform vec3 uZen, uHor, uSunD; uniform float uMirror, uDusk; ${OUT_GLSL}
void main(){ vec4 q = uInvP * vec4(vS, 1., 1.); vec3 d = normalize(uCamR * (q.xyz / q.w)); if (uMirror > .5) d.y = abs(d.y); float h = clamp(d.y, 0., 1.);
  vec3 c = mix(uHor, uZen, 1. - exp(-h * mix(3.4, 2.6, uDusk))); c *= 1. + .16 * dot(d, vec3(uSunD.x, 0., uSunD.z)) * (1. - uDusk); o = finish(c / max(.2, uExp)); }`;

export const WATER_VS = `out vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const WATER_FS = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; in vec3 vP; out vec4 o;
${SUN_GLSL}
${OUT_GLSL}
uniform sampler2D uRefl; uniform vec2 uRes; uniform float uTime, uCalm; uniform vec2 uBody; uniform vec3 uDeep, uAmb, uSun; uniform vec4 uRip[8]; uniform vec4 uRect;
void main(){
  vec3 V = cameraPosition - vP; float D = length(V); V /= D; vec2 p = vP.xz, g = vec2(0.); float px = length(fwidth(p));
  float gust = .55 + .45 * sin(p.x*.31 + uTime*.13 + sin(p.y*.23)) * sin(p.y*.27 - uTime*.11);
  for (int i = 0; i < 6; i++) { float f = float(i), a = f*2.399 + .7, k = 1.3*pow(1.62, f); vec2 d = vec2(cos(a), sin(a)), q = p + .7*sin(p.yx*.53 + f*1.7 + uTime*.1) + .2*sin(p.yx*2.1 + f); g += d * cos(dot(d, q)*k + uTime*sqrt(9.8*k)*.3) * smoothstep(1.2, .3, px*k) * (.0017 - .00012*f) * (f > 2. ? gust*.8 : 1.); }
  g *= uCalm;
  for (int i = 0; i < 8; i++) { vec4 r = uRip[i]; if (r.w <= 0.) continue; vec2 e = p - r.xy; float l = length(e) + 1e-4, age = uTime - r.z, fr = age * .95, x = l - fr; g += e / l * sin(x * 13.) * exp(-x*x*3.2) * r.w * exp(-age*.85) * .05 / (1. + l*.7) * smoothstep(0., .25, l); }
  vec3 N = normalize(vec3(-g.x, 1., -g.y)); float cs = max(0., dot(N, V)), F = .022 + .978 * pow(1. - cs, 5.);
  vec2 su = gl_FragCoord.xy / uRes; vec3 vn = mat3(viewMatrix) * vec3(N.x, 0., N.z); su += vec2(vn.x, vn.y * .0 + dot(N.xz, normalize(V.xz)) * .9) * vec2(uRes.y / uRes.x, 1.) * .85 * min(1., 6. / D + .35);
  vec3 r = textureLod(uRefl, .999 - abs(.998 - abs(su)), .0).rgb; vec2 ed = min(p - uRect.xz, uRect.yw - p); 
  float s = uSun.x > .01 ? sunVis(vec3(vP.x, .004, vP.z)) : 0.; vec3 deep = uDeep * (uAmb + uSun * s * uL.y * .8);
  o = finish(mix(deep, r, clamp(F * uBody.x + uBody.y, 0., 1.)));
}`;
