// Shared by the page and the light bake.
import { FINS } from "./plan.js";
export const SUN_GLSL = /* glsl */`
uniform sampler2D uGeo; uniform int uNW;
uniform vec3 uL, uNx, uNy, uNz; uniform float uPen;         // direction to the sun, the three normals square to it, tan of the sun's half angle
uniform sampler2D uCut; uniform vec4 uCutR; uniform float uCutRange, uCutFat; uniform vec2 uCutK; uniform float uCutX;  // the name: centre x,y and size on the high wall
uniform float uFinA[${FINS.n}]; uniform int uFinOn;
uniform vec4 uSlot; // a screen in the tall gap: plane x, from z, to z, on
uniform vec4 uBar; // one more edge the sun has to clear: axis (0 x, 2 z), plane, limit, kind (1: above it, 2: below it, 3: west of it, 0: none)
int gSkip = -1; float gFoot = 0.;
float edge(float d, float w){ return smoothstep(-w, w, d); }
// p = (z, y) on the high wall; the letters are drawn where their light lands on the pink wall
float cutSd(vec2 p){ vec2 q = (vec2(uCutX + p.x * uCutK.x, p.y - p.x * uCutK.y) - uCutR.xy) / uCutR.zw + .5; if (q.x < .002 || q.y < .002 || q.x > .998 || q.y > .998) return -.2; return (textureLod(uCut, q, 0.).r - .5) * 2. * uCutRange + uCutFat; }
float band(float x, float h, float w){ return smoothstep(-w, w, x + h) - smoothstep(-w, w, x - h); } // share of a soft edge covered by a bar
void inPlane(int n, vec3 P, out vec2 uv){ uv = n == 0 ? P.zy : n == 1 ? P.xz : P.xy; }
// How much of the sun's disc is visible from p. Exact outlines, softness from the distance to whatever casts the edge.
float sunVis(vec3 p){
  float vis = 1.; vec3 iL = 1. / uL, aL = abs(iL);
  for (int i = 0; i < uNW; i++) {
    vec4 a = texelFetch(uGeo, ivec2(i, 0), 0), b = texelFetch(uGeo, ivec2(i, 1), 0);
    vec3 q = p - a.xyz, h = b.xyz, m = -q * iL, k = aL * h, lo = m - k, hi = m + k;
    float tN = max(max(lo.x, lo.y), lo.z), tF = min(min(hi.x, hi.y), hi.z);
    if (tF < .003) continue;
    float t = max(.5 * (tN + tF), 0.);
    float d = max(max(abs(dot(uNx, q)) - dot(abs(uNx), h), abs(dot(uNy, q)) - dot(abs(uNy), h)), abs(dot(uNz, q)) - dot(abs(uNz), h));
    float w = uPen * t + .0012; if (d > w) continue;
    float occ = 1. - edge(d, w);
    vec4 c = texelFetch(uGeo, ivec2(i, 2), 0); int hc = int(b.w), n = int(c.x);
    if (hc > 0 || c.y > .5) {
      float ln = n == 0 ? lo.x : n == 1 ? lo.y : lo.z, hn = n == 0 ? hi.x : n == 1 ? hi.y : hi.z;
      float t0 = max(ln, 0.); vec2 A, B; inPlane(n, p + uL * t0, A); inPlane(n, p + uL * hn, B);
      vec2 mn = min(A, B), mx = max(A, B); float wh = uPen * .5 * (t0 + hn) + .0012;
      vec3 nu = n == 0 ? uNy : n == 1 ? uNz : uNy, nv = n == 0 ? uNz : n == 1 ? uNx : uNx;    // edges running along v, along u
      float fu = abs(n == 0 ? nu.z : nu.x), fv = abs(n == 1 ? nv.z : nv.y), dh = -1., ho = 0.;
      if (c.y > .5) { dh = cutSd(A) * .82; wh = uPen * t0 + .0012; } // each opening widens outwards along the sun, so its inner edge draws the letter
      else { int hs = int(a.w); for (int j = 0; j < hc; j++) { vec4 r = texelFetch(uGeo, ivec2(hs + j, 4), 0); if (r.y - mx.x < -.5 || mn.x - r.x < -.5 || r.w - mx.y < -.5 || mn.y - r.z < -.5) continue; ho = max(ho, max(0., edge((r.y - mx.x) * fu, wh) + edge((mn.x - r.x) * fu, wh) - 1.) * max(0., edge((r.w - mx.y) * fv, wh) + edge((mn.y - r.z) * fv, wh) - 1.)); } }
      occ *= 1. - (c.y > .5 ? edge(dh, wh) : ho);
    }
    vis = min(vis, 1. - occ);
    if (vis < .002) return 0.;
  }
  if (uSlot.w > .5 && p.x > uSlot.x + .5) { float t = (uSlot.x - p.x) * iL.x, z = p.z + uL.z * t, w = uPen * t + .0012; vis *= edge(z - uSlot.y, w) * edge(uSlot.z - z, w); if (vis < .002) return 0.; }
  if (uBar.w > .5) { bool ax = uBar.x < 1.; float t = (uBar.y - (ax ? p.x : p.z)) * (ax ? iL.x : iL.z); if (t > 0.) { vec3 q = p + uL * t; float w = uPen * t + .0012; vis *= uBar.w > 2.5 ? edge(uBar.z - q.x, w) : edge((q.y - uBar.z) * (uBar.w > 1.5 ? -1. : 1.), w); if (vis < .002) return 0.; } }
  if (uFinOn > 0) {
    float cover = 0.;
    vec2 l = normalize(uL.xz); float ch = length(uL.xz);
    for (int i = 0; i < ${FINS.n}; i++) {
      vec2 c = vec2(${FINS.x0.toFixed(3)} + float(i) * ${FINS.dx.toFixed(3)}, ${FINS.z.toFixed(3)}) - p.xz; float t = dot(c, l); if (t < .01 || i == gSkip) continue;
      vec2 f = vec2(sin(uFinA[i]), cos(uFinA[i]));
      float d = abs(l.x * c.y - l.y * c.x), hw = abs(l.x * f.y - l.y * f.x) * ${(FINS.depth / 2).toFixed(3)} + abs(dot(l, f)) * ${(FINS.thick / 2).toFixed(3)};
      if (p.y + uL.y * t / ch > ${FINS.h.toFixed(2)}) continue;
      cover += band(d, hw, uPen * t / ch + .0012 + gFoot);
    }
    vis = min(vis, 1. - min(cover, 1.));
  }
  return vis;
}`;

export function sunNormals(L) {
  const cr = (a, b) => { const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  return [cr(L, [1, 0, 0]), cr(L, [0, 1, 0]), cr(L, [0, 0, 1])];
}
