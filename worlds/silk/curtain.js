// Everything that happens to the big curtain on top of its baked motion.
export const CURTAIN_MOVE = /* glsl */`
uniform sampler2D uLet, uHand; uniform sampler2DArray uLetS, uHandS; uniform vec4 uLetUV, uHandAt, uPress; uniform vec2 uLetN, uHandN, uHandLean; uniform float uLetW, uWind, uHang; uniform sampler2D uRest; uniform sampler2DArray uRestS; uniform vec2 uRestN; uniform float uRestW;
void move(vec2 uv, inout vec3 P, inout vec3 S){
  if (uRestW > 0.) { P = mix(P, spl2(uRest, uv, uRestN), uRestW); S = mix(S, texture(uRestS, vec3(shadeUv(uRestS, uv), 0.)).rgb, uRestW); }
  float hold = 0.;
  // the name: a patch of the same cloth, taut over the letters. It lets go from left to right.
  if (uLetW > 0.) { vec2 q = (uv-uLetUV.xz)/(uLetUV.yw-uLetUV.xz); vec2 e = min(q, 1.-q); if (min(e.x, e.y) >= 0.) {
    float w = smoothstep(0., .05, e.x)*smoothstep(0., .05, 1.-q.y); float g = clamp(uLetW*1.6 - (1.-q.x)*.6, 0., 1.); g = g*g*(3.-2.*g); w *= g; hold = w;
    P = mix(P, vec3((uv.x-.5)*11.6, 5.62*(1.-uv.y), 0.)+spl2(uLet, q, uLetN), w); S = mix(S, texture(uLetS, vec3(shadeUv(uLetS, q), 0.)).rgb, w); } }
  // the hand: a patch of the same hanging cloth that travels with it. uHandAt = shift in uv, amount, keyframe
  if (uHandAt.z > 0.) { vec2 q = vec2((uv.x-uHandAt.x-.5-1.95/11.6)*11.6/4.6+.5, clamp(uv.y-uHandAt.y*smoothstep(0., .3, uv.y), 0., 1.)); float e = min(q.x, 1.-q.x); if (e > 0.) { float w = smoothstep(0., .22, e)*uHandAt.z;
    vec3 D = spl2(uHand, q, uHandN); float held = smoothstep(.38, .75, D.z); D.xy += uHandLean*held*.6; P = mix(P, vec3((uv.x-.5)*11.6, 5.62*(1.-uv.y), 0.)+D, w); hold = max(hold, w*held);
    float f = uHandAt.w, f0 = floor(f); vec2 s = shadeUv(uHandS, q); S = mix(S, mix(texture(uHandS, vec3(s, f0)).rgb, texture(uHandS, vec3(s, f0+1.)).rgb, f-f0), w); } }
  // air: slow swells travelling along the hanging sheet, stronger away from the rail and from what holds it
  float loose = uv.y*(1.-.75*hold)*uWind; vec2 m = uv*vec2(11.6, 5.62);
  float a = cn(vec2(m.x*.42 - uTime*.34, m.y*.20 + uTime*.05)), b = cn(vec2(m.x*1.15 - uTime*.62 + 9., m.y*.34 - uTime*.06)), c = cn(vec2(m.x*2.7 - uTime*.9, m.y*.55 + 4.));
  P.z += loose*(a*.17 + b*.075*uHang + c*.018*uHang)*(.35+.65*uHang); P.x += loose*b*.05;
  // the pointer: a fingertip pressed into the cloth, with tension creases running out of it
  if (uPress.z > .001) { vec2 d = P.xy-uPress.xy; float r = length(d), R = uPress.w; float k = uPress.z*(1.-.6*hold); float dent = exp(-r*r/(R*R)*2.2); vec2 n = d/(r+.06); float cr = (cn(n*1.5+3.)+.5*cn(n*3.1+7.))*smoothstep(.2*R, 1.0*R, r)*exp(-r/(R*1.1));
    P.z += k*(-.40*dent + .055*cr); P.xy -= k*d*.10*exp(-r*r/(R*R)); S.x *= 1.-.35*k*dent; }
}`;

// A banner: wind on top of the bake, and the lag of the hem when its runner slides along the rail.
export const BANNER_MOVE = /* glsl */`
uniform vec4 uSway; // slide lag, phase, wind, pointer push
void move(vec2 uv, inout vec3 P, inout vec3 S){ float v = uv.y, l = v*v; float a = cn(vec2(uv.x*1.3+uSway.y-uTime*.42, v*1.1-uTime*.38)), b = cn(vec2(uv.x*3.1+uSway.y*2.-uTime*.7, v*1.9-uTime*.75+5.));
  P.z += uSway.z*(v*a*.13+v*b*.05); P.x += uSway.x*l + uSway.z*l*.07*sin(uTime*.6+uSway.y*3.); P.y += abs(uSway.x)*l*.22; P.z += uSway.w*l; }`;
// Draped and folded silk: a breath of air, and the pointer's touch.
export const DRAPE_MOVE = /* glsl */`
uniform vec4 uTouch; uniform float uAir;
void move(vec2 uv, inout vec3 P, inout vec3 S){ float free = smoothstep(.05, .9, length(uv-.5)*1.6); float a = cn(uv*3.1+vec2(uTime*.3, -uTime*.22)); P.xz += uAir*free*a*vec2(.018, .026)*smoothstep(.02, .3, P.y);
  if (uTouch.w > .001) { vec2 d = P.xy-uTouch.xy; float r2 = dot(d, d); float k = uTouch.w*exp(-r2/(uTouch.z*uTouch.z)); P.z -= .10*k*smoothstep(-.4, .25, P.z)*smoothstep(.03, .3, P.y); S.x *= 1.-.25*k; } }`;

// The last sheet folds itself in half twice and turns one corner back. The same formula is in bake/sim.rs (fold_pose), which bakes its occlusion.
export const FOLD_SIZE = 2.16;
export const FOLD_MOVE = /* glsl */`
uniform vec4 uTouch; uniform float uFold; const float FS = 2.16, FYAW = -.42;
float fe(float a, float b, float x){ float t = clamp((x-a)/(b-a), 0., 1.); return t*t*t*(t*(t*6.-15.)+10.); }
float hump(float p){ return pow(max(sin(p*3.14159265), 0.), .7); }
// a sheet rolled back over itself: s the way along it, c where it leaves the ground, r the size of the roll, h the height it comes to rest at
vec4 roll(float s, float c, float r, float h){ if (s <= c) return vec4(s, 0., 0., 1.); float q = s-c, d = acos(clamp((h+2.*r)/(4.*r), 0., 1.)), a = 3.14159265+d, a1 = r*a, a2 = 3.*r*d;
  if (q < a1) { float t = q/r; return vec4(c+r*sin(t), r*(1.-cos(t)), -sin(t), cos(t)); } vec2 p = vec2(c+r*sin(a), r*(1.-cos(a))); float t = a-min((q-a1)/(3.*r), d); return vec4(p.x+3.*r*(sin(a)-sin(t))-max(q-a1-a2, 0.), p.y+3.*r*(cos(t)-cos(a)), -sin(t), cos(t)); }
// where the fold has to stop for the edges to meet
float fend(float r, float h){ float d = acos(clamp((h+2.*r)/(4.*r), 0., 1.)); return r*(4.*sin(d)-4.*d-3.14159265)*.5; }
// a few long soft folds the hands left in the layers
float ridge(vec2 p, vec2 a, vec2 d, float bow, float len, float wd){ p -= a; float g = dot(p, d), o = p.y*d.x-p.x*d.y+bow*g*g, q = g/len; if (q <= 0. || q >= 1.) return 0.; float k = o/(wd*(.55+.9*q)); return exp(-k*k)*pow(sin(q*3.14159265), 1.6); }
void move(vec2 uv, inout vec3 P, inout vec3 S){ float l = FS*.5, t = uFold, x0 = (.5-uv.x)*FS, z0 = (uv.y-.5)*FS;
  float p1 = fe(.04, .42, t-.018*sin(x0*2.1+.7)); float r1 = .020+.085*hump(p1), r2; vec4 a = roll(z0, mix(l, fend(r1, .029), p1), r1, .029); float z1 = a.x, y1 = a.y;
  float p2 = fe(.44, .82, t-.016*sin(z1*2.6+1.9)); r2 = .050+.106*hump(p2); vec4 b = roll(-x0, mix(l, fend(r2, .080), p2), r2, .080); float x2 = -(b.x+b.z*y1), y2 = b.y+b.w*y1, z2 = z1;
  float p3 = fe(.80, 1., t); if (p3 > 0. && x0 < 0. && z0 < 0.) { float cx = l, cz = -l, k = .70710678, dd = .27, s = ((x2-cx)-(z2-cz))*k+dd; if (s > 0.) { vec4 r = roll(s, dd*(1.-p3), .019+.050*hump(p3), .030); float m = r.x-s; x2 += m*k; z2 -= m*k; y2 += r.y; } }
  float w = sin(4.1*x2+1.7*z2+.6)*sin(3.3*z2-1.9*x2+.4), w2 = sin(9.*x2-5.*z2+2.)*sin(6.1*z2+3.*x2); vec2 q = vec2(x2+.05, z2-.03); float rr = length(q), fan = sin(atan(q.y, q.x)*11.+2.*rr)*exp(-rr*2.4)*smoothstep(.05, .35, rr);
  vec2 c = vec2(x2, z2); float folds = .023*ridge(c, vec2(.02, .02), vec2(.80, -.60), .35, .95, .050)+.015*ridge(c, vec2(0., -.05), vec2(.34, -.94), -.45, .90, .055)+.016*ridge(c, vec2(.06, .06), vec2(.985, -.174), .25, .92, .045)+.010*ridge(c, vec2(.05, -.02), vec2(.60, -.80), .2, .7, .035)-.012*ridge(c, vec2(.30, -.10), vec2(.70, -.714), .3, .75, .07);
  float air = .16*(1.-fe(-.35, .16, t))*max(1.-x0*x0/(l*l), 0.)*max(1.-z0*z0/(l*l), 0.); float y = .010+y2*(1.+.20*w+.07*w2)+.007*(1.+w)+.0035*(1.+w2)+(.0045*(1.+fan)+folds)*smoothstep(0., .10, y2)+air;
  float x = x2+.007*sin(z2*5.+1.)-.52, z = z2+.007*sin(x2*4.4+2.)+.52; P += vec3(x*cos(FYAW)+z*sin(FYAW), y, z*cos(FYAW)-x*sin(FYAW));
  // the pointer: a palm laid on the top layers, which give and spring at the rim
  if (uTouch.w > .001) { vec2 d = P.xz-uTouch.xy; float r = length(d)/uTouch.z, k = uTouch.w, h = smoothstep(.015, .10, P.y), an = atan(d.y, d.x), cr = sin(an*5.+uTouch.x*7.)*.5+sin(an*3.-1.)*.5;
    P.y -= k*h*(.050*exp(-r*r) - (.010+.007*cr)*smoothstep(.5, 1.4, r)*exp(-(r-1.4)*(r-1.4)*3.)); S.x *= 1.-.45*k*h*exp(-r*r*1.3); P.y = max(P.y, .007); } }`;
