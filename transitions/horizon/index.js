// Over a dune: the first scene sets behind it as night falls, the ground drops away underneath, a second ridge comes up, the light runs along the crests from left to right, and the next scene rises.
// The dunes are still plates rendered offline by transitions/set-b/bake (two sun heights and sky light), lit and coloured here.
import { glCanvas, styler, luma, mixc, span, smooth, smoother, lerp, material, calm } from "../set-b/kit.js";
import { topStrip } from "../set-b/snap.js";
import crest from "./mat/crest.json";
const near = material(new URL("./mat/near.jpg", import.meta.url).href), far = material(new URL("./mat/far.jpg", import.meta.url).href);

const FRAG = /* glsl */ `
uniform sampler2D uNear, uFar, uNearY, uFarY, uSkyA, uSkyB;
uniform vec4 uN, uF;                      // left edge, width, screen height of the plate's first row, vertical stretch (all in css pixels)
uniform vec2 uSize, uDim, uDetail; uniform float uTop, uSide, uLow, uGlow, uSunX, uSunY, uDay, uNh, uFh, uNight, uShut, uSwallow; uniform vec3 uSun, uTint, uAir, uDusk;
float skyline(sampler2D c, vec4 pl, float x){ return pl.z + texture(c, vec2((x - pl.x) / pl.y, .5)).r * pl.y * pl.w; }
void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * uSize / uRes; float px = uSize.y / uRes.y, x = s.x, y = s.y, H = uSize.y, u = x / uSize.x;
  float cN = skyline(uNearY, uN, x), cF = skyline(uFarY, uF, x);
  float gN = smoothstep(-.7, .7, (y - cN) / px), gF = smoothstep(-.7, .7, (y - cF) / px);
  // Night comes down from overhead and is one blue grey, whatever the two scenes are: they only change places inside it, so their colours never mix. Scene and sky above it are covered by exactly the same amount, so no seam can show.
  float h = sat(y / (uSunY + .05 * H)), dim = mix(uDim.x, uDim.y, h * h), k = smoothstep(0., 1., uNight * 1.6 - .6 * h);
  float gap = uTop - y; k = max(k, uShut * (1. - smoothstep(-.06, .44, -gap / H - uSwallow * uTop / H)));                   // a room has no sky: its upper part is already lost in the dark
  vec3 night = mix(vec3(.066, .082, .108), vec3(.200, .240, .290), pow(h, 2.2));
  float soft = clamp(2. + gap / H * 20., 0., 5.); vec3 sky = mix(textureLod(uSkyA, vec2(u, .5), soft * (1. - uDetail.x)).rgb, textureLod(uSkyB, vec2(u, .5), soft * (1. - uDetail.y)).rgb, uSide) * dim;
  sky = mix(sky, night, k);
  float R = max(uSize.x, H * .9), sx = (x - uSunX) / R, side = exp(-sx * sx * 6.5), sy = max((uSunY - y) / H, 0.);        // the sun is just under the crest
  float r1 = length(vec2(sx * 1.05, sy * 2.6));
  vec3 glow = uSun * uGlow * (.62 * exp(-r1 * r1 * 60.) + .17 * exp(-r1 * 11.)) + uDusk * uGlow * exp(-sy * 17.) * (.30 + .70 * exp(-sx * sx * 1.8));
  float a = smoothstep(-2.2, -1.2, gap / px); vec3 ls = pow(max(sky, 0.), vec3(2.2)), lit = pow(ls + glow, vec3(1. / 2.2)), lift = lit - sky;
  vec4 back = mix(vec4(night * k, k + (1. - k) * (1. - dim)), vec4(sky, 1.), a); back.rgb += lift;
  back.rgb += dither(gl_FragCoord.xy) * back.a;
  vec3 cool = vec3(.052, .064, .086) * uNight;
  if (gN < 1. && gF > 0.) {                                                                              // the ridge behind, with air in front of it
    vec2 q = vec2((x - uF.x) / uF.y, (y - uF.z) / uF.w / uF.y / uFh); vec3 m = texture(uFar, vec2(q.x, .985 - abs(.985 - q.y))).rgb; m *= m; float d = y - cF;
    float key = mix(m.r / 1.6, m.b / 2.4, uLow); vec3 c = uTint * (uSun * key * uDay * 2.3 * mix(.5, 1., side) + uAir * m.g * 2.2) + cool * m.g * .40 + uSun * uGlow * (.12 + side) * (.50 * exp(-d / 1.6) + .07 * exp(-d / (.02 * H)));
    vec3 haze = uAir * .62 + cool * .34 + uSun * uGlow * side * .07; c = mix(c, haze, mix(.20, .34, uNight) + .30 * exp(-d / (.10 * H)) * (1. - uGlow * .5));
    back = mix(back, paint(c, 1.), gF);
  }
  if (gN <= 0.) { outColor = back; return; }
  vec2 q = vec2((x - uN.x) / uN.y, (y - uN.z) / uN.w / uN.y / uNh); vec3 m = texture(uNear, vec2(q.x, .985 - abs(.985 - q.y))).rgb; m *= m; float d = y - cN, dn = d / H;
  float key = mix(m.r / 1.6, m.b / 2.4, uLow), fall = exp(-dn / .19) * .90 + .10 * smoothstep(.55, .1, dn), reach = mix(.30, 1., side);
  vec3 c = uTint * (uSun * key * uDay * 3.1 * fall * reach + uAir * m.g * .75 * (fall * .85 + .05));
  c += cool * pow(m.g, 1.5) * mix(1.25, .62, smoothstep(0., .45, dn)) * mix(1., 1.12, sat(q.x * 1.4 - .4));     // the night sky fills the side the sun never reaches
  c += uSun * side * (uGlow * 1.7 + uDay * .16) * (exp(-d / 1.8) * .85 + .05 * exp(-d / (.010 * H)));       // the thin edge that still sees the sun
  outColor = mix(back, paint(c, 1.), gN);
}`;

export default {
  id: "horizon", name: "Over the hill", line: "One scene sets behind the crest of a dune and the next one rises over it.", len: 1.5,
  mount(overlay, { a, b, width, height, reduced }) {
    if (reduced) return calm(overlay, { a, b });
    const S = styler(a, b), G = glCanvas(overlay, { hill: FRAG });
    let W = width, H = height, tex = null, sky = null, mean = null, whole = null, strips = null, fresh = [0, 0];                      // reading the sky back from a live scene waits for the GPU, so it is done now and then, not every frame
    G?.resize(W, H);
    S.set(a, { "z-index": 1 }); S.set(b, { "z-index": 2, opacity: 0 });
    const load = () => {
      if (tex || !G || !near.bitmap || !far.bitmap) return; const gl = G.gl, line = (c) => G.texture({ w: c.y.length, h: 1, internal: gl.R16F, format: gl.RED, type: gl.FLOAT, data: new Float32Array(c.y) });
      tex = { uNear: G.texture({ source: near.bitmap, mips: true }), uFar: G.texture({ source: far.bitmap, mips: true }), uNearY: line(crest.near), uFarY: line(crest.far) };
    };
    load();
    const hue = (c, k) => { const m = Math.max(...c, 0.02); return c.map((v) => lerp(1, v / m, k)); };
    const grey = (c) => c.map((v) => lerp(v, luma(c) * 1.15, 0.55));                                                                 // sand stays sand: it takes only a little of the sky's colour
    const readSky = () => { if (sky) sky.forEach(G.freeTexture); const s = [topStrip(a, W, H), topStrip(b, W, H)]; mean = s.map((q) => q.mean); whole = s.map((q) => q.whole.map((v) => v + 0.003)); strips = s; sky = s.map((q) => G.texture({ source: q.canvas, mips: true })); };
    const minOf = (c) => Math.min(...c.y), PN = 0.365, lineAt = (c, n, x) => { const u = Math.min(1, Math.max(0, (x - n[0]) / n[1])) * (c.y.length - 1), i = Math.floor(u); return n[2] + lerp(c.y[i], c.y[Math.min(i + 1, c.y.length - 1)], u - i) * n[1] * n[3]; };
    return {
      seek(t) {
        const past = t >= 0.5, idle = t <= 0.0005 || t >= 0.9995;
        if (!idle && !sky && G) { S.set(a, { transform: "none" }); S.set(b, { transform: "none" }); readSky(); }
        const shut = strips?.[past ? 1 : 0].closed, fast = shut && !past, end = fast ? 0.40 : 0.46;
        const sink = smooth(span(past ? 1 - t : t, 0, end)) ** 1.15, dy = sink * (fast ? 0.92 : 0.80) * H;
        S.set(a, { opacity: past ? 0 : 1, transform: past || idle ? "none" : `translate3d(0,${dy.toFixed(2)}px,0)` });
        S.set(b, { opacity: past ? 1 : 0, transform: !past || idle ? "none" : `translate3d(0,${dy.toFixed(2)}px,0)` });
        load();
        if (!G || !tex || idle || (t < 0.03 && !G.isDone())) { G?.show(0); return; }
        const i = past ? 1 : 0; if (sink < 0.97 && performance.now() - fresh[i] > 60) { fresh[i] = performance.now(); strips[i].draw(); G.upload(sky[i], strips[i].canvas, true); }
        // The camera never stops. It climbs to the near crest, which then slides away below and grows as we pass over it; the far ridge comes up more slowly behind and goes down last.
        const wide = W / H, tall = wide < 1, up = smoother(span(t, 0, 0.38)), over = span(t, 0.30, 0.96), rise = smoother(span(t, 0.12, 0.62)), leave = span(t, 0.54, 0.99);
        const grow = 1 + 0.20 * smooth(span(t, 0.22, 0.80)), pw = Math.max(1.10 * W, 1.32 * H) * grow, fw = Math.max(1.25 * W, 1.25 * H) * (1 + 0.05 * span(t, 0.3, 0.9)), k = lerp(0.80, 1, smooth(up));
        const peak = (lerp(1.015, tall ? 0.565 : 0.545, up) + 0.80 * over ** 2.1) * H, peakF = (lerp(1.05, tall ? 0.575 : 0.55, rise) + 0.62 * leave ** 1.9) * H, drift = (t - 0.5) * 0.10 * W;
        const n = [(tall ? 0.44 : 0.355) * W - PN * pw - drift, pw, peak - minOf(crest.near) * pw * k, k], f = [(tall ? 0.80 : 0.76) * W - 0.61 * fw - drift * 0.35, fw, peakF - minOf(crest.far) * fw, 1];
        // Night is whole only from .44 to .54; the scenes change places in it
        const night = smooth(span(t, 0.10, 0.44)) * (1 - smooth(span(t, 0.55, 0.90))), side = smooth(span(t, 0.45, 0.53)), low = smooth(span(night, 0.1, 0.9));
        const amb = mixc(grey(mean[0]), grey(mean[1]), side).map((v, j) => lerp(v, [0.10, 0.115, 0.14][j], night)), glow = smooth(span(t, 0.24, 0.42)) * (1 - smooth(span(t, 0.55, 0.74)));
        const ground = mixc(hue(whole[0], 0.30), hue(whole[1], 0.30), side).map((v, j) => lerp(v, [0.92, 0.95, 1][j], night)), sun = [1, 0.72, 0.46].map((v, j) => v * lerp(1, ground[j], 0.30));
        // the sun runs along under the crest from left to right
        const sunX = lerp(0.10, 0.80, 0.35 * span(t, 0.22, 0.74) + 0.65 * smooth(span(t, 0.22, 0.74))) * W, sunY = Math.min(lineAt(crest.near, n, sunX), lineAt(crest.far, f, sunX)) + 0.004 * H;
        G.draw("hill", {
          ...tex, uSkyA: sky[0], uSkyB: sky[1], uSize: [W, H], uTop: dy, uSide: side, uDetail: strips.map((q) => q.detail), uDim: [lerp(1, 0.30, night), lerp(1, 0.60, night)], uNight: night, uSwallow: past ? 0.15 : 0.55, uShut: shut ? smooth(span(dy / H, 0, 0.09)) : 0,
          uN: n, uF: f, uNh: crest.near.h / crest.near.w, uFh: crest.far.h / crest.far.w, uLow: low, uGlow: glow, uSunX: sunX, uSunY: sunY, uSun: sun, uDusk: [0.082, 0.078, 0.074], uDay: lerp(lerp(0.35, 1, smooth(luma(amb) * 2)), 0.66, night),
          uTint: ground.map((v, j) => [0.34, 0.31, 0.285][j] * lerp(1, v, 0.5)), uAir: amb.map((v) => v * lerp(0.55, 0.20, night) + 0.004),
        });
        G.show(1);
      },
      resize(w, h) { W = w; H = h; S.set(a, { transform: "none" }); S.set(b, { transform: "none" }); if (sky) { sky.forEach(G.freeTexture); sky = null; } G?.resize(w, h); },
      dispose() { S.restore(); G?.dispose(); },
    };
  },
};
