// All light in this world: one large warm window up and to the left, a pale room, and the ground's own colour bounced back.
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2D;
uniform sampler2D uPath; uniform float uRings, uS0, uDs, uLay;
uniform vec3 uL, uKey, uSky, uGround, uCord;
uniform float uPhase; uniform ivec2 uTaps;
#define A 0.464
const float TAU = 6.2831853;`;

// The plucked string: heights along x, one row for each moment the shutter is open. Row 0 is now.
const STR = /* glsl */`
uniform sampler2D uStr; uniform vec3 uStrX; uniform int uSub;     // start, 1/length, on
float height(float x, int r){ float t = (x - uStrX.x)*uStrX.y; if (t <= 0. || t >= 1.) return 0.; t *= 255.; int i = int(t); return mix(texelFetch(uStr, ivec2(i, r), 0).r, texelFetch(uStr, ivec2(min(i + 1, 255), r), 0).r, fract(t)); }
float pluck(float x){ return uStrX.z < .5 ? 0. : height(x, uSub); }`;

// Row k*2: strand centre + arc length. Row k*2+1: outward direction (from the cord's axis) + how far the strands are laid together.
export const TUBE = /* glsl */`
attribute vec2 aRA; attribute float aK; varying vec2 vX;` + STR + /* glsl */`
void tube(out vec3 P, out vec3 N, out vec3 T, out vec3 O, out vec4 st){
  int i = int(aRA.x), k = int(aK)*3, m = int(uRings) - 1;
  vec4 c = texelFetch(uPath, ivec2(i, k), 0), o = texelFetch(uPath, ivec2(i, k + 1), 0);
  vec3 a = texelFetch(uPath, ivec2(max(i - 1, 0), k), 0).xyz, b = texelFetch(uPath, ivec2(min(i + 1, m), k), 0).xyz;
  c.y += pluck(c.x); a.y += pluck(a.x); b.y += pluck(b.x);
  T = normalize(b - a); O = normalize(o.xyz - T*dot(o.xyz, T)); vec3 E = cross(T, O);
  N = cos(aRA.y)*O + sin(aRA.y)*E;
  float r = A * fract(o.w) * 1.6667;                   // fraction: strand thickness / 0.6 (tapers at a cut end)
  P = c.xyz + N*r; st = vec4(c.w, aRA.y, floor(o.w), aK); vX = texelFetch(uPath, ivec2(i, k + 2), 0).xy;
}`;

export const SHADOW = /* glsl */`
uniform sampler2D uSh; uniform mat4 uShM; uniform vec4 uShP;   // uShP: soft slope (uv per unit of depth), bias, texel
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 disk(int i, float n, float phi){ float r = sqrt((float(i) + .5) / n), t = float(i)*2.3999632 + phi; return r*vec2(cos(t), sin(t)); }
#ifdef MOVES
// While the string rings it is drawn into the shadow map at rest; every tap looks at another moment instead, so its shadow is
// blurred by the same movement as the string.
` + STR + /* glsl */`
uniform int uRows; uniform float uBlur;
vec3 moved(float x, int i, int n, float j){ if (uBlur < .5) return vec3(0.); float k = (float(i) + j)/float(n)*float(uRows - 1); int r = int(k); float d = mix(height(x, r), height(x, r + 1), fract(k)); return (uShM*vec4(0., -d, 0., 0.)).xyz*.5; }
#define MOVED(i, n) moved(sx, i, n, j)
#else
#define MOVED(i, n) vec3(0.)
#endif
float keyLight(vec3 wp, vec3 n, float phi){
  vec4 q = uShM * vec4(wp + n*uShP.y, 1.); vec3 p = q.xyz*.5 + .5;
  if (any(lessThan(p.xy, vec2(.002))) || any(greaterThan(p.xy, vec2(.998)))) return 1.;
  float z = p.z - .0004, search = max(uShP.w, 2.*uShP.z), sum = 0., c = 0., j = fract(phi*.6180339 + .37), sx = wp.x + uL.x/uL.z*(7. - wp.z);
  for (int i = 0; i < uTaps.x; i++) { vec3 m = MOVED(i, uTaps.x); float d = textureLod(uSh, p.xy + m.xy + disk(i, float(uTaps.x), phi)*search, 0.).r; if (d < z + m.z) { sum += d - m.z; c++; } }
  if (c < .5) return 1.;
  float r = clamp((z - sum/c)*uShP.x, 1.6*uShP.z, .06), s = 0.;
  for (int i = 0; i < uTaps.y; i++) { vec3 m = MOVED(i, uTaps.y); s += step(z + m.z, textureLod(uSh, p.xy + m.xy + disk(i*7 % uTaps.y, float(uTaps.y), phi)*r, 0.).r); }
  return smoothstep(.14, 1.04, s/float(uTaps.y))*1.02;                       // small leaks of light between two passes of cord close up
}`;

// Seen from straight above: how much cord is near the ground here (x) and how high it reaches (y).
export const OVER = /* glsl */`
uniform sampler2D uOver; uniform vec4 uOverBox;                 // centre xy, 1/size
vec4 over(vec3 p){ return texture2D(uOver, (p.xy - uOverBox.xy)*uOverBox.zw + .5); }`;

export const OUT = /* glsl */`
uniform vec2 uRes; uniform vec4 uGrade, uEdge; uniform float uLin;
vec3 finish(vec3 c){
  vec2 q = gl_FragCoord.xy / uRes;
  c = max(c, 0.); if (uLin > .5) return c; c = c / (1. + max(c - .82, 0.)*.55);           // soft shoulder, colours below it stay exact
  c = mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4)) - .055, step(.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), m = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 37.7, vec2(.00583715, .06711056))));
  return c + (n + m - 1.) / 255.;
}
// One tall window, up and to the left. Its light lies on the table and ends in one soft slanted edge; past it only the room is left,
// a little cooler. uEdge: direction of the edge's normal, its distance from the middle of the picture, its softness.
// uGrade: level in the light, level at the far corner, how much of the window reaches the shaded side. x of the result: window, yzw: room.
float window(){ vec2 q = gl_FragCoord.xy/uRes; vec2 p = (q - .5)*vec2(min(uRes.x/uRes.y, 1.7778), 1.); float along = dot(p, vec2(-uEdge.y, uEdge.x)), soft = uEdge.w*(1. + .55*along);
  float e = (dot(p, uEdge.xy) - uEdge.z)/max(soft, .02); return 1. - smoothstep(-.5, .5, e)*(1. - .06*exp(-e*e)); }
vec3 pool(out vec3 room){
  vec2 q = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y; vec2 p = (q - .5)*vec2(asp, 1.);
  float far = smoothstep(.0, 1.25, distance(p*vec2(.8, .9), vec2(-.42, .28))), k = mix(uGrade.x, uGrade.y, far), w = window();
  room = k*mix(vec3(.93, 1., 1.07), vec3(1.), w)*mix(.94, 1., w);
  return k*mix(uGrade.z*vec3(.95, 1., 1.05), vec3(1.022, 1., .968), w); }
vec3 pool(){ vec3 r; vec3 k = pool(r); return mix(r, k, .68); }`;

export const cordVert = COMMON + TUBE + /* glsl */`
varying vec3 vP, vN, vT, vO; varying vec4 vSt;
void main(){ tube(vP, vN, vT, vO, vSt); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

export const cordFrag = COMMON + SHADOW + OVER + OUT + /* glsl */`
uniform sampler2D uFib; uniform vec3 uTint; uniform vec4 uCan; varying vec3 vP, vN, vT, vO; varying vec4 vSt; varying vec2 vX;
void main(){
  vec3 V = normalize(cameraPosition - vP), T = normalize(vT), n = normalize(vN - T*dot(vN, T)), E = cross(T, n);
  // Fibres run nearly along the whole cord, so on each strand they lean against its lay.
  const float K = .155;
  vec2 uv = vec2(vSt.x/5.5, vSt.y/TAU + vSt.x*K + vX.x*.24 + vSt.w*.37);
  vec4 f = texture2D(uFib, uv);
  float laid = clamp(vSt.z/200., 0., 1.);
  vec2 g = (f.xy - .502)*2.;                                      // d height / d(along, around)
  vec3 N = normalize(n - (2.7 - 1.2*laid)*(T*(g.x*.35 + g.y*K*2.9) + E*g.y));
  float outw = dot(n, normalize(vO));                              // 1 on the crown of a strand, -1 against its neighbours
  float valley = mix(1., smoothstep(-.35, .75, outw), laid);
  float ao = (.26 + .74*valley) * mix(.42, 1., smoothstep(.12, .95, f.z));
  vec4 ov = over(vP);
  float top = ov.y / max(ov.x, .02);
  ao *= 1. - .55*smoothstep(.55, 2.1, top - vP.z)*smoothstep(.15, .75, ov.x);
  float gnd = smoothstep(-.1, 1.5, vP.z); ao *= mix(.55, 1., mix(1., gnd, smoothstep(.45, -.7, n.z)));
  float sh = keyLight(vP, n, TAU*(ign(gl_FragCoord.xy) + uPhase));
  float nl = dot(N, uL), wrap = max((nl + .28)/1.28, 0.); wrap = mix(max(nl, 0.), wrap*wrap*1.05, .6);
  vec3 alb = uCord * uTint * mix(.62, 1.22, f.w) * mix(1., .80 + .20*vSt.w, vX.y);
  if (vP.x > uCan.x) { vec2 q = vP.yz - uCan.yz; if (dot(q, q) < 121.) ao *= mix(.3, .9, clamp((vP.x - uCan.x)/uCan.w, 0., 1.)); }
  vec3 up = mix(uGround*.62, uSky, .5 + .5*N.z);
  vec3 aoc = pow(vec3(ao), 1.18 - .75*alb/(max(max(alb.r, alb.g), alb.b) + .05)*.55);   // light bounced inside the fibres keeps the colour in the dark
  vec3 room, key = pool(room);
  vec3 c = alb * (uKey*wrap*sh*mix(.45, 1., valley)*key*1.22 + up*aoc*mix(vec3(.75), vec3(1.), room));
  // fine fibres catch light at the edge and along the highlight
  float fr = pow(1. - max(dot(N, V), 0.), 2.6);
  vec3 H = normalize(uL + V); float th = dot(normalize(T*cos(.42) - E*sin(.42)), H), an = pow(sqrt(max(1. - th*th, 0.)), 26.);
  vec3 sheen = mix(alb, vec3(1.), .32);
  c += sheen * (fr*mix(.25, 1., valley)*(.26*ao*uSky + .30*sh*max(nl + .2, 0.)*uKey) + .10*an*sh*max(nl, 0.)*uKey*f.w) * key;
  gl_FragColor = vec4(finish(c), 1.);
}`;

export const depthVert = COMMON + TUBE + /* glsl */`
varying float vZ; void main(){ vec3 P, N, T, O; vec4 st; tube(P, N, T, O, st); vZ = P.z; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`;
export const depthFrag = `void main(){ gl_FragColor = vec4(1.); }`;
export const overFrag = /* glsl */`varying float vZ; void main(){ float near = exp(-max(vZ - 2., 0.)*.42); gl_FragColor = vec4(1., vZ, near, 1.); }`;

export const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const blurFrag = /* glsl */`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uD;
void main(){ vec4 s = vec4(0.); float w = 0.; for (int i = -7; i <= 7; i++) { float g = exp(-float(i*i)*.055); s += g*texture2D(tMap, vUv + uD*float(i)); w += g; } gl_FragColor = s/w; }`;

export const groundVert = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const groundFrag = "#define MOVES\n" + COMMON + SHADOW + OVER + OUT + /* glsl */`
varying vec3 vP; uniform sampler2D uPaper; uniform vec3 uGnd;     // relief, tone, slow clouds
void main(){
  vec2 q = vP.xy;
  vec3 a = texture2D(uPaper, q/78.).rgb; float cl = textureLod(uPaper, mat2(.8, .6, -.6, .8)*q/290. + .31, 4.5).b - .5 + (textureLod(uPaper, mat2(.6, -.8, .8, .6)*q/170. + .7, 5.).b - .5)*.8;
  vec3 N = normalize(vec3(-(a.xy - .5)*uGnd.x, 1.));
  float fibre = 1. + (a.z - .5)*uGnd.y + cl*uGnd.z;
  float n = ign(gl_FragCoord.xy); vec4 ov = over(vP);
  if (uBlur > .5) { ov = vec4(0.); for (int i = 0; i < 4; i++) { float k = (float(i) + n)*.25*float(uRows - 1); ov += over(vP - vec3(0., height(vP.x, int(k)), 0.))*.25; } }
  float ao = 1. - .60*pow(clamp(ov.z, 0., 1.), .82);
  float sh = keyLight(vP, vec3(0., 0., .02), TAU*n);
  vec3 room, key = pool(room); float nl = max(dot(N, uL), 0.)/uL.z;
  vec3 alb = uGround*fibre;
  vec3 stain = mix(vec3(1.), .35 + uCord*1.5, .34*smoothstep(0., .5, ov.z));     // colour thrown onto the ground beside the cord
  vec3 c = alb*(key*uKey*.70*nl*sh + room*(uSky*.33*(.8 + .2*nl)*ao*stain + (1. - sh)*uCord*.018*ao));
  gl_FragColor = vec4(finish(c), 1.);
}`;

// Loose fibres. Each one belongs to a fixed place on the cord, found again in whatever stretch is on screen.
export const hairVert = COMMON + STR + OVER + /* glsl */`
uniform sampler2D uSh; uniform mat4 uShM; uniform vec4 uShP; uniform vec2 uRes;
attribute vec2 aH; uniform float uN0, uPer, uLen, uPx; varying float vA; varying vec3 vC; uniform vec3 uTint;
float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){
  float n = float(gl_InstanceID) + uN0; float r1 = h1(mod(n, 9973.)), r2 = h1(mod(n, 9973.) + 1.7), r3 = h1(mod(n, 9973.) + 5.1), r4 = h1(mod(n, 9973.) + 9.3);
  float s = (n + r1)/uPer, len = uLen*mix(.35, 1.5, r3*r3), t = aH.x, dir = r4 > .5 ? 1. : -1.;
  float fi = (s + dir*t*len*.75 - uS0)/uDs; int i = int(clamp(floor(fi), 0., uRings - 2.)); int k = int(floor(r2*2.999))*3;
  vec4 c0 = texelFetch(uPath, ivec2(i, k), 0), c1 = texelFetch(uPath, ivec2(i + 1, k), 0), o = texelFetch(uPath, ivec2(i, k + 1), 0);
  c0.y += pluck(c0.x); c1.y += pluck(c1.x);
  vec3 c = mix(c0.xyz, c1.xyz, clamp(fi - float(i), 0., 1.)), T = normalize(c1.xyz - c0.xyz), O = normalize(o.xyz - T*dot(o.xyz, T)), E = cross(T, O);
  float al = (r1*2. - 1.)*2.3 + t*(r3 - .5)*1.3; vec3 N = cos(al)*O + sin(al)*E;
  float lift = A*fract(o.w)*1.6667*(.98 + len*(.55*t*(1.4 - t*(.2 + r4)))*mix(.25, 1., r2*r2));
  vec3 P = c + N*lift; P.z = max(P.z, .03);
  vec4 q = projectionMatrix*viewMatrix*vec4(P, 1.), q2 = projectionMatrix*viewMatrix*vec4(P + T*dir*.2 + N*.1*(1. - t), 1.);
  vec2 d = normalize((q2.xy/q2.w - q.xy/q.w)*uRes + 1e-5), nrm = vec2(-d.y, d.x);
  float px = uPx/q.w, w = max(px*.035, 1.0);                       // px = pixels per unit here
  q.xy += nrm*aH.y*w/uRes*q.w; gl_Position = q; float f0 = (s - uS0)/uDs; if (f0 < 12. || f0 > uRings - 14. || c.z < .25) gl_Position = vec4(2., 2., 2., 1.);
  // a fibre is only as bright as the place it grows from: in a gap or under another strand it is not seen at all
  vec3 e = c + N*.62; vec3 sp = (uShM*vec4(e, 1.)).xyz*.5 + .5; float sh = 0.; for (int k = 0; k < 4; k++) sh += step(sp.z - .0006, textureLod(uSh, sp.xy + (vec2(k & 1, k >> 1) - .5)*uShP.z*5., 0.).r)*.25;
  vec4 ov = texture2D(uOver, (e.xy - uOverBox.xy)*uOverBox.zw + .5); float occ = smoothstep(.15, 1.5, ov.y/max(ov.x, .02) - e.z)*smoothstep(.15, .7, ov.x);
  float rim = 1. - abs(dot(N, normalize(cameraPosition - P))); vA = min(1., px*.028/w*1.6)*(1. - t*t)*mix(.10, 1., smoothstep(.35, .9, rim))*(1. - smoothstep(.25, .55, occ))*mix(.3, 1., sh);
  float lit = max(dot(N, uL)*.6 + .55, .12);
  vC = mix(uCord*uTint, vec3(1.), .07)*(uKey*lit*1.15*sh + uSky*.4*(1. - .8*occ));
}`;
export const hairFrag = COMMON + OUT + /* glsl */`varying float vA; varying vec3 vC; void main(){ if (vA < .004) discard; gl_FragColor = vec4(finish(vC*pool()), vA*.8); }`;

// The shutter. The string is drawn once, at rest; every pixel then looks up and down along the way the string has travelled while
// the shutter was open. Moments are evenly spaced in time, so the string is dense where it turns and thin where it is fast, and the
// starting point differs from pixel to pixel, so there are no steps, only fine grain.
export const shutterFrag = COMMON + STR + /* glsl */`
varying vec2 vUv; uniform sampler2D tCord, tGround; uniform int uRows; uniform vec4 uMap; uniform vec2 uRes; uniform float uDark;   // uMap: x = uv*a + b, screen height of one unit, screen y of the axis
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float blue(vec2 p){ p = floor(p); return fract(.5 + hash(p) - .25*(hash(p + vec2(1., 0.)) + hash(p - vec2(1., 0.)) + hash(p + vec2(0., 1.)) + hash(p - vec2(0., 1.)))); }   // neighbours differ, so the grain is fine
void main(){
  const int N = 44; float x = vUv.x*uMap.x + uMap.y, j = blue(gl_FragCoord.xy), j2 = hash(floor(gl_FragCoord.xy) + 91.7); vec4 s = vec4(0.); float tw = 0.;
  float lo = 1e3, hi = -1e3; for (int r = 0; r < uRows; r++) { float d = height(x, r); lo = min(lo, d); hi = max(hi, d); }
  float at = (vUv.y - uMap.w)/uMap.z; bool far = at < lo - 3.2 || at > hi + 3.2;                   // away from the string there is only ground
  if (!far) for (int i = 0; i < N; i++) {
    float k = (float(i) + j)/float(N)*float(uRows - 1); int r = int(k); float d0 = height(x, r), d1 = height(x, r + 1), d = mix(d0, d1, fract(k)), slope = (height(x + .5, r) - height(x - .5, r));
    float fast = smoothstep(.12, .55, abs(d1 - d0)), w = exp(-1.7*k/float(uRows - 1));
    float dx = (fract(j2 + float(i)*.618) - .5)*2.6*fast/uMap.x;                                  // where it is fast the lay of the strands is lost
    float y = uMap.w + (vUv.y - uMap.w - d*uMap.z)/sqrt(1. + slope*slope);
    s += textureLod(tCord, vec2(vUv.x + dx, y), 0.)*w; tw += w; }
  s /= max(tw, 1e-4); vec3 col = s.rgb/max(s.a, 1e-4); float a = pow(clamp(s.a, 0., 1.), mix(.52, .7, uDark)); vec3 g = texture2D(tGround, vUv).rgb;      // the eye keeps more of the string than an even average
  vec3 c = g*pow(1. - a, 1.25) + mix(vec3(dot(col, vec3(.3, .6, .1))), col, mix(1. + .3*uDark, 1., a))*a*mix(1. + .34*uDark, 1., a);
  c = c/(1. + max(c - .82, 0.)*.55); c = mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (j + j2 - 1.)/255., 1.);
}`;
