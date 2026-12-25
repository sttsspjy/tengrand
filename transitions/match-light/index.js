// The lamp on the first scene closes to a pool on its subject, slips off its edge on to a dark plaster wall, and opens again on the next subject.
// The wall is a still plate rendered offline (transitions/set-b/bake/plaster.glsl) with this same lamp raking over it.
import { glCanvas, styler, linear, luma, span, smooth, smoother, lerp, clamp, material, mixc, calm } from "../set-b/kit.js";
import { focusOf } from "../set-b/snap.js";
const plaster = material(new URL("./mat/plaster.jpg", import.meta.url).href);

const FRAG = /* glsl */ `
uniform sampler2D uPlaster; uniform float uAsp, uPan, uGap, uOpen, uEdge; uniform vec2 uSpot, uSize; uniform vec3 uWall;
const vec3 LAMP = vec3(1., .885, .72);
// a spot from the upper left: crisp head, long soft foot, hottest a little inside the head
float pool(vec2 p){
  vec2 q = p - uSpot, ax = normalize(vec2(.80, -.60)); q = vec2(dot(q, ax), dot(q, vec2(-ax.y, ax.x))) / uSize;
  float u = q.x + .10; q.y /= 1. + .16 * u; q.x = u / (u > 0. ? 1.22 : .98); float r = length(q), a = u / max(length(vec2(u, q.y)), 1e-3) * .5 + .5, foot = a * a;
  float soft = mix(.055, .42, foot), beam = 1. - smoothstep(1. - soft, 1. + soft * .75, r); vec2 c = q - vec2(-.24, .05); float core = exp(-dot(c, c) * 1.9);
  return beam * (.50 + .74 * core) + .012 * exp(-r * .9) + .030 * exp(-max(r - 1., 0.) * 5.);
}
void main(){
  vec2 p = (gl_FragCoord.xy * 2. - uRes) / uRes.y; float px = 2. / uRes.y; float light = mix(pool(p), 1., uOpen);
  // which part of the wall are we looking at: scene A, bare wall, scene B. Both scenes are panels standing off the wall, so each shows the side that faces the middle
  float x = p.x + uPan, a1 = uAsp, b0 = uAsp + uGap, dA = a1 - uPan, dB = b0 - uPan;
  float tA = .052 * smoothstep(.35, -1.1, dA / uAsp) * uEdge, tB = .052 * smoothstep(-.35, 1.1, dB / uAsp) * uEdge, into = min(x - a1, b0 - x);
  if (into < 0.) {
    float d = -into; float k = clamp(light * (1. - .30 * uEdge * exp(-d / .010)), 0., 1.), a = 1. - pow(k, 1. / 2.2);
    vec3 lip = LAMP * light * uEdge * (1. - uOpen) * smoothstep(.0065, .003, d) * (x > a1 ? .30 : .05) + LAMP * max(light - 1., 0.) * .12 * (1. - uOpen);   // the edge that meets the lamp shines
    a = sat(a + dither(gl_FragCoord.xy) * 1.6); outColor = vec4(min(lip, vec3(1.)) * (1. - a * .5), a); return;
  }
  float sA = x - a1, sB = b0 - x; float mid = x - (a1 + b0) * .5;
  if (sA < tA || sB < tB) {                                                                                  // primed board edge, in shade on the left panel, in full light on the right one
    bool right = sB < tB; float u = right ? sB / tB : sA / tA, g = vnoise(vec2(u * 9., p.y * 90.)) * .5 + vnoise(vec2(u * 3., p.y * 7. + 4.)) * .5;
    vec3 c = vec3(.46, .43, .38) * (.82 + .30 * g) * LAMP * light * (right ? 1.45 - .5 * u : .16 + .10 * u); c += LAMP * light * smoothstep(px * 2.5, 0., (right ? sB : sA)) * (right ? .5 : .08);
    outColor = paint(c + .0004, 1.); return;
  }
  vec3 w = texture(uPlaster, vec2(mid, -p.y) / 2.2 * vec2(1768. / 1360., 1.) * .985 + .5).rgb; w *= w; float rake = w.r / 1.35;
  float rel = rake / .29; vec3 col = uWall * LAMP * light * pow(rel, 1.18) * mix(.75, 1., w.g) * .98; col += LAMP * light * .030 * smoothstep(1., 1.7, rel);
  // the left panel throws its shadow over the wall, the right one only touches it
  float fall = .10 + (1. - p.y) * .035; col *= 1. - .94 * (1. - smoothstep(tA + fall * .55, tA + fall * 1.35, sA)) * uEdge; col *= 1. - .62 * exp(-(sB - tB) / .016) * uEdge; col *= 1. - .30 * exp(-max(sB - tB, 0.) / .09) * uEdge;
  outColor = paint(col + uWall * vec3(.0022, .0024, .0030) * w.g, 1.);
}`;

let serial = 0;
export default {
  id: "match-light", name: "One lamp", line: "The lamp leaves the first scene, crosses a dark wall and opens on the next.", len: 1.4,
  mount(overlay, { a, b, themeA, themeB, width, height, reduced }) {
    if (reduced) return calm(overlay, { a, b });
    const S = styler(a, b), G = glCanvas(overlay, { wall: FRAG }), A = linear(themeA.ground), B = linear(themeB.ground);
    let W = width, H = height, tex = null, aim = null; G?.resize(W, H);
    // The lamp is the same warm one on both scenes as on the plaster: a colour matrix on the two layers, only while the pool is closed.
    const NS = "http://www.w3.org/2000/svg", id = `lamp-${++serial}`, svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", 0); svg.setAttribute("height", 0); svg.setAttribute("aria-hidden", "true"); svg.style.position = "absolute";
    const filter = document.createElementNS(NS, "filter"), tint = document.createElementNS(NS, "feColorMatrix"); filter.id = id; for (const [k, v] of [["x", 0], ["y", 0], ["width", 1], ["height", 1], ["color-interpolation-filters", "sRGB"]]) filter.setAttribute(k, v); filter.append(tint); svg.append(filter); overlay.append(svg);
    let warm = -1; const setWarm = (v) => { v = Math.round(v * 50) / 50; if (v === warm) return; warm = v; tint.setAttribute("values", `1 0 0 0 0  0 ${1 - 0.105 * v} 0 0 0  0 0 ${1 - 0.2 * v} 0 0  0 0 0 1 0`); };
    S.set(a, { "z-index": 1 }); S.set(b, { "z-index": 2, opacity: 0 });
    // the wall itself is old lime plaster; it only borrows a breath of colour from the scenes
    const tone = (c) => { const l = luma(c) + 0.02; return [0.62, 0.57, 0.50].map((v, i) => v * lerp(1, c[i] / l, 0.07)); }, wA = tone(A), wB = tone(B);
    const load = () => { if (G && !tex && plaster.bitmap) tex = G.texture({ source: plaster.bitmap, mips: true }); }; load();
    return {
      seek(t) {
        const idle = t <= 0.0005 || t >= 0.9995, asp = W / H, tall = smooth(span(asp, 1.25, 0.6)), gap = lerp(0.42 * asp + 0.42, 0.62 * asp, tall), far = 2 * asp + gap;   // distance from scene A to scene B along the wall
        const rest = Math.min(0.62, asp * 0.80), bare = lerp(0.42, asp * 0.66, tall);
        aim ??= [focusOf(a, W, H, rest), focusOf(b, W, H, rest)];
        const P = (v) => smoother(span(v, 0.19, 0.68)), pan = far * P(t), px = (pan * H) / 2, seesA = pan < 2 * asp, seesB = pan > gap;
        const close = smooth(span(t, 0, 0.29)), open = smoother(span(1 - t, 0, 0.36)), c = Math.min(close, open), dark = smooth(span(c, 0.02, 0.40)), glow = idle ? 0 : smooth(span(c, 0.15, 0.85)); setWarm(glow);
        const lit = warm > 0 ? { filter: `url(#${id})` } : { filter: "none" };
        S.set(a, { opacity: !idle ? (seesA ? 1 : 0) : t < 0.5 ? 1 : 0, transform: idle ? "none" : `translate3d(${(-px).toFixed(2)}px,0,0)`, ...lit });
        S.set(b, { opacity: !idle ? (seesB ? 1 : 0) : t < 0.5 ? 0 : 1, transform: idle ? "none" : `translate3d(${((far * H) / 2 - px).toFixed(2)}px,0,0)`, ...lit });
        load(); if (!G || idle || !tex || (t < 0.02 && !G.isDone())) { G?.show(0); return; }
        const big = 2.05 * Math.hypot(asp, 1), wall = smooth(span(t, 0.28, 0.44)) * (1 - smooth(span(t, 0.52, 0.66))), size = big * Math.pow(rest / big, c) * lerp(1, bare / rest, wall);
        // The pool goes with its subject, slips over the edge on to the plaster and stays there while the wall slides past. It leaves only when the next subject is inside the frame, and goes straight to it.
        const seen = clamp((far + aim[1][0] - 0.97 * asp) / far, 0, 1); let leave = 0.2; while (leave < 0.62 && P(leave) < seen) leave += 0.004; leave = clamp(leave, 0.47, 0.575);
        const go = smoother(span(t, 0.27, 0.48)), come = smoother(span(t, leave - 0.07, leave + 0.13)), mid = asp + gap * 0.5 - 0.03, at = lerp(lerp(aim[0][0], mid, go) + gap * 0.16 * smooth(span(t, 0.42, leave)), far + aim[1][0], come);
        const lift = lerp(0.03, 0.10, tall) * Math.sin(Math.PI * span(t, 0.28, 0.72)), sy = lerp(lerp(aim[0][1], 0.02, go), aim[1][1], come) + lift * 2 * tall + lift * (1 - tall);
        G.draw("wall", { uPlaster: tex, uAsp: asp, uPan: pan, uGap: gap, uOpen: 1 - dark, uSpot: [at - pan, sy], uSize: [size * 1.16, size], uWall: mixc(wA, wB, smooth(span(t, 0.4, 0.6))), uEdge: smooth(span(c, 0.35, 0.8)) });
        G.show(1);
      },
      resize(w, h) { W = w; H = h; aim = null; S.set(a, { transform: "none" }); S.set(b, { transform: "none" }); G?.resize(w, h); },
      dispose() { S.restore(); svg.remove(); G?.dispose(); },
    };
  },
};
