// A leaf shutter: nine curved steel blades on pivots outside the frame close to the centre, then open on the next scene.
import { glCanvas, styler, linear, luma, span, heavy, lerp, smooth, through, smoother, clamp, calm } from "../set-b/kit.js";
import { focusOf } from "../set-b/snap.js";

// Every blade is the metal outside a circle of radius R whose centre swings around that blade's own pivot.
// The blades overlap in a ring (each lies on the next), so the one on top is the first that covers the pixel.
const FRAG = /* glsl */ `
uniform float uAng; uniform float uSeal; uniform float uTurn; uniform vec3 uRoom, uScene; uniform float uSpill, uSweep, uPress; uniform vec2 uOff;
const float R = 1.35, PR = 1.40, PL = 1.50; const int N = 9;
vec2 centre(int k){ float a = float(k) * 2. * PI / 9. + uTurn; vec2 u = vec2(cos(a), sin(a)); float b = uAng; vec2 r = -u * cos(b) + vec2(-u.y, u.x) * sin(b); return u * PR + r * PL; }

vec3 metal(vec2 p, vec2 c, float d, float id, float shade){
  vec2 q = p - c; float r = length(q); vec2 e = q / r, t = vec2(-e.y, e.x), m = -normalize(c);
  float along = atan(m.x*e.y - m.y*e.x, dot(m, e));              // measured from the middle of the blade, so the seam is never seen
  // each blade is rolled very slightly and leans on its neighbour
  float roll = (d - .26) * .46; vec3 n = normalize(vec3(e * roll + t * .05, 1.));
  // brushed along the length of the blade: fine lines that fade before they alias
  float px = 1.6 / uRes.y; float g1 = vnoise(vec2(r * 640., along * 13. + id * 17.)) - .5, g2 = vnoise(vec2(r * 230., along * 5. + id * 9.)) - .5, g3 = vnoise(vec2(r * 9. + id * 4., along * 3.)) - .5;
  float grain = g1 * .62 * smoothstep(.004, .0012, px) + g2 * .17;
  n = normalize(n + vec3(e * grain * .11, 0.));
  vec3 T = normalize(vec3(t, 0.) - n * dot(vec3(t, 0.), n)), B = cross(n, T);
  vec3 V = normalize(vec3(-p * .42, 1.));
  vec3 col = vec3(0.);
  float rough = .30 + g3 * .08;
  #define LAMP(D, C, AT) { vec3 H = normalize(normalize(D) + V); float ht = dot(H, T), hb = dot(H, B), hn = max(dot(H, n), .05); float s = exp(-(ht*ht/(AT*AT) + hb*hb/(rough*rough*3.2)) / (hn*hn)); col += (C) * s; }
  LAMP(vec3(-.95 + uSweep * .75, .95, .85), vec3(1., .985, .96) * 2.15, .175)
  LAMP(vec3(1.1, -.25, .7), mix(vec3(.62), uRoom * .9, .5), .13)
  LAMP(vec3(.1, -1.2, 1.1), uRoom * .20, .30)
  vec3 steel = vec3(.50, .515, .53);
  vec3 c0 = steel * (col + mix(vec3(.022), uRoom * .055, .6) * (1. + grain * .5));
  return c0 * shade;
}

void main(){
  vec2 full = (gl_FragCoord.xy * 2. - uRes) / length(uRes), p = full - uOff; float px = 2. / length(uRes);
  float sd[9]; vec2 cc[9]; float far = -9., farS = -9.; vec2 lo = vec2(-.020, .026);
  for (int k = 0; k < N; k++) { cc[k] = centre(k); sd[k] = length(p - cc[k]) - R; far = max(far, sd[k]); farS = max(farS, length(p + lo - cc[k]) - R); }
  int top = -1; float best = 9.; int low = 0;
  for (int k = 0; k < N; k++) { int j = k == 0 ? N - 1 : k - 1; if (sd[k] > 0. && sd[j] <= 0.) top = k; if (sd[k] < best) { best = sd[k]; low = k; } }
  if (top < 0 && far > 0.) top = low;
  // blades throw a soft shadow on the scene behind them
  float drop = (.50 * pow(smoothstep(-.105, .02, farS), 1.7) + .22 * smoothstep(-.02, 0., far)) * uSpill;
  vec4 bg = vec4(0., 0., 0., drop > 0. ? sat(drop + dither(gl_FragCoord.xy) * 1.4) : 0.); bg = mix(bg, vec4(0.,0.,0.,1.), uSeal * smoothstep(-.02, 0., far));
  if (top < 0) { outColor = bg; return; }
  int up = top == 0 ? N - 1 : top - 1, un = top == N - 1 ? 0 : top + 1;
  vec2 c = cc[top]; float d = sd[top];
  // shadow of the blade lying on this one: tight at the contact, soft further off
  float over = length(p + lo * .55 - cc[up]) - R, near = sd[up];
  float shade = 1. - (.80 + .10 * uPress) * smoothstep(-.060 - .045 * uPress, .010, over); shade *= 1. - (.55 + .35 * uPress) * exp(min(near, 0.) / (.0065 + .0075 * uPress));
  vec3 col = metal(p, c, d, float(top), shade);
  // the cut edge: a bright bevel where it faces the lamp, and the scene's own light on the thickness
  vec2 e = normalize(p - c); float bev = max(.0024, 1.7 * px) * (.75 + .95 * fract(float(top) * .618 + .3)), k = d / bev;
  float face = dot(-e, normalize(vec2(-.62, .78)));
  float run = vnoise(vec2(atan(e.y, e.x) * 5. + float(top) * 3.7, float(top) * 9.)), worn = vnoise(vec2(atan(e.y, e.x) * 90., float(top) * 5.));   // the edge has been used: the lamp catches it in long uneven stretches
  vec3 cut = vec3(1., .985, .955) * (.030 + 1.75 * pow(sat(face * .5 + .5), 4.) * smoothstep(.22, .85, run) * mix(.55, 1., worn)) + uScene * .42 * uSpill * smoothstep(1.1, .05, length(p));
  col = mix(cut * mix(.55, 1., sat(near < 0. ? -near / .03 : 1.)), col, smoothstep(.62, 1.1, k));
  col *= 1. - .34 * smoothstep(.35, 1.05, length(full - vec2(-.22, .16)));
  float a = smoothstep(0., 1.25 * px, d);
  vec4 fg = paint(col, 1.); vec4 under = sd[un] > 0. ? paint(metal(p, cc[un], sd[un], float(un), .10), 1.) : bg;
  outColor = mix(under, fg, a);
}`;

const OPEN = 0.165, SHUT = Math.acos((1.4 ** 2 + 1.5 ** 2 - 1.35 ** 2) / (2 * 1.4 * 1.5));

export default {
  id: "shutter", name: "Camera shutter", line: "Nine curved steel blades close over the first scene and open on the next.", len: 1.2,
  mount(overlay, { a, b, themeA, themeB, width, height, reduced }) {
    if (reduced) return calm(overlay, { a, b });
    const S = styler(a, b), G = glCanvas(overlay, { blades: FRAG }), A = linear(themeA.ground), B = linear(themeB.ground);
    let W = width, H = height, aim = null; G?.resize(W, H);
    S.set(a, { "z-index": 1 }); S.set(b, { "z-index": 2, opacity: 0 });
    return {
      seek(t) {
        const after = t >= 0.5;
        S.set(b, { opacity: after ? 1 : 0 });
        if (!G || t <= 0.0005 || t >= 0.9995 || (t < 0.03 && !G.isDone())) { G?.show(0); return; }
        // Close with gathering speed; the last two hundredths go slowly, the blades press together, rest, and only then let go.
        const shut = t < 0.5 ? 0.98 * heavy(span(t, -0.02, 0.42), 0.46) + 0.02 * smooth(span(t, 0.36, 0.47)) : 1 - heavy(span(t, 0.54, 1.01), 0.46);
        const press = smooth(span(t, 0.41, 0.49)) * (1 - smooth(span(t, 0.535, 0.58))), ang = lerp(OPEN, SHUT, shut) + 0.0035 * press, side = smooth(span(t, 0.46, 0.54));
        // The ring closes on the object of the first scene. Shut, the mechanism only settles sideways by a hand; the rest of the way to the next object is made while the blades are opening.
        aim ??= (() => {
          const k = H / Math.hypot(W, H), w = W / Math.hypot(W, H), [p, q] = [a, b].map((l) => { const [x, y] = focusOf(l, W, H, Math.min(0.5, (W / H) * 0.7), 0.3); return [clamp(x * k, -0.62 * w, 0.62 * w), clamp(y * k, -0.62 * k, 0.62 * k)]; });
          const d = [q[0] - p[0], q[1] - p[1]], far = Math.hypot(...d) || 1, slide = Math.min(1, (0.10 * w) / far), from = p.map((v, i) => v + d[i] * 0.10), to = from.map((v, i) => v + d[i] * slide), end = q.map((v, i) => lerp(v, to[i], 0.18));
          return { p, from, to, end };
        })();
        const near = smoother(span(t, 0.05, 0.34)), last = smooth(span(t, 0.28, 0.46)), rest = smoother(span(t, 0.45, 0.58)), go = smoother(span(t, 0.555, 0.86)), away = 1 - smooth(span(t, 0.86, 1));
        const off = [0, 1].map((i) => lerp(lerp(lerp(aim.p[i], aim.from[i], last), aim.to[i], rest), aim.end[i], go) * near * away);
        const room = through(A, B, side), l = Math.max(0.12, luma(room));
        G.draw("blades", { uAng: ang, uTurn: 0.31 + 0.10 * smooth(span(t, 0.05, 0.95)), uOff: off, uSweep: smooth(span(t, 0.2, 0.8)), uPress: press, uSeal: smooth(span(shut, 0.985, 0.998)), uRoom: room.map((v) => lerp(l, v, 0.75)), uScene: after ? B : A, uSpill: smooth(shut * 8) * (1 - smooth(span(shut, 0.96, 1)) * 0.75) });
        G.show(1);
      },
      resize(w, h) { W = w; H = h; aim = null; G?.resize(w, h); },
      dispose() { S.restore(); G?.dispose(); },
    };
  },
};
