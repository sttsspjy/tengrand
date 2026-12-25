// Tall blades run in on a track, twist shut in a wave, keep turning the same way and open on the next scene.
import { createGL, warm, HEAD, FULL_VS, rgb, luma, loud, chroma, material, mix3, styler, calm, clamp } from "./kit.js";

const ST = 0.115, WAVE = 0.13, TURN = 0.64, SHUT = 0.115, REST = 0.105, CHORD = 1.05;                            // when the first blade starts to turn, how late the last one follows, how long one turn takes; for the middle SHUT of a turn the blades lie almost still, each resting on its neighbour like a shingle (REST: that small tilt)

// Where blade i is and how far it has turned, at height v (0 top, 1 bottom). Shared by geometry, shading and shadow.
const STATE = `
uniform float uT, uN, uW, uP;
float ez(float a, float b, float x){ x = clamp((x-a)/(b-a),0.,1.); return x*x*x*(x*(6.*x-15.)+10.); }
// x: centre, y: angle (0 edge-on, pi/2 shut, pi edge-on again)
vec2 blade(float i, float v){
  float s = (i+.5)/uN, bow = (v-.5);
  float into = ez(.0+.10*s, .36+.10*s, uT), out_ = ez(.60+.14*s, .85+.15*s, uT);
  float x = (i+.5)*uW/uN + uW*(1.04+3./uN)*(1.-into-out_);
  float d = .15*bow - .05*bow*bow;
  float r = clamp((uT - (${ST.toFixed(3)}+${WAVE.toFixed(3)}*s) - d*.62)/${TURN.toFixed(3)}, 0., 1.), q = 2.*r-1., h = abs(q);
  float k = clamp((h-${SHUT.toFixed(3)})/(1.-${SHUT.toFixed(3)}), 0., 1.); h = mix(${REST.toFixed(3)}*.60*smoothstep(0.,1.,h/${SHUT.toFixed(3)}), 1., mix(k*k*(3.-2.*k), pow(k, 1.55), .55));   // closed: no gap anywhere, only the light moves
  return vec2(x, 1.5707963*(1.+sign(q)*h));
}`;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aProf; layout(location=1) in float aV;
${STATE}
uniform float uH, uD, uZ;
out vec3 vP; out vec3 vN; flat out float vI; out float vV; out float vS;
void main(){
  float i = float(gl_InstanceID) - 1., v = aV;
  vec2 b = blade(i, v), b2 = blade(i, v+.01);
  float dphi = (b2.y-b.y)/(.01*uH*1.3);
  vec2 dir = vec2(sin(b.y), cos(b.y)), nor = vec2(cos(b.y), -sin(b.y));      // chord direction and face normal in x,z
  vec2 q = aProf.x*uP*dir + aProf.y*uP*nor, n = aProf.z*dir + aProf.w*nor;
  vec2 dq = dphi*(aProf.x*uP*vec2(cos(b.y), -sin(b.y)) + aProf.y*uP*vec2(-sin(b.y), -cos(b.y)));
  vP = vec3(b.x+q.x, (v-.5)*uH*1.3, uZ+q.y); vN = vec3(n.x, -dot(n, dq), n.y); vI = i; vV = v; vS = aProf.x;
  float w = uD - vP.z;
  gl_Position = vec4((vP.x-.5*uW)/(.5*uW)*uD, -vP.y/(.5*uH)*uD, (-vP.z/(uP*8.))*w, w);
}`;
const FS = `${HEAD}
in vec3 vP; in vec3 vN; flat in float vI; in float vV; in float vS;
${STATE}
uniform float uH, uD, uZ; uniform vec3 uDeep, uBase, uEdge, uBounceA, uBounceB; uniform float uLift, uPool, uAspect, uTint, uExp;
const float PI = 3.14159265;
float wrap(float a){ return a - 2.*PI*floor((a+PI)/(2.*PI)); }
// How much of the angular window [c-w, c+w] a neighbouring blade covers, seen from p.
void nb(float j, vec2 p, float na, inout float key, inout float sky, inout float near_){
  if (j < -1. || j > uN) return;
  vec2 b = blade(j, vV); vec2 c = vec2(b.x, uZ) - p, d = vec2(sin(b.y), cos(b.y))*uP*.525;
  float a0 = wrap(atan((c-d).x, (c-d).y) - na), a1 = wrap(atan((c+d).x, (c+d).y) - na);
  if (abs(a0-a1) > PI) return;
  float lo = min(a0,a1), hi = max(a0,a1);
  float L = wrap(-.72 - na), w = .20;
  key -= sat((min(hi,L+w)-max(lo,L-w))/(2.*w));
  float s0 = sin(clamp(lo,-PI*.5,PI*.5)), s1 = sin(clamp(hi,-PI*.5,PI*.5));
  sky -= .5*(s1-s0); near_ += .5*(s1-s0);
}
float strip(float a, float c, float w, float soft){ return smoothstep(w+soft, w-soft*.6, abs(wrap(a-c))); }
void main(){
  vec3 n = normalize(vN), V = normalize(vec3(.5*uW, 0., uD) - vP);
  if (dot(n,V) < 0.) n = normalize(n - 1.02*dot(n,V)*V);
  float na = atan(n.x, n.z), face = 1.-smoothstep(.472,.508,abs(vS));
  float cr = vS*mix(.52,1.05,smoothstep(1.,.7,uExp))*face*sign(sin(na - blade(vI,vV).y + 3.14159265)); vec3 nc = vec3(sin(na+cr), n.y, cos(na+cr)); n = normalize(nc);   // blades are very slightly crowned
  float key = 1., sky = 1., nr = 0.;
  vec2 p = vP.xz + n.xz*uP*.004;
  nb(vI-1., p, na, key, sky, nr); nb(vI+1., p, na, key, sky, nr); nb(vI-2., p, na, key, sky, nr);
  key = sat(key); sky = sat(sky);
  float y = vP.y/uH;                                              // -.5 top, .5 bottom
  vec3 L = normalize(vec3(-sin(.72), -.42, cos(.72)));
  float nl = sat(dot(vec3(n.x,n.y,n.z), vec3(L.x, L.y, L.z))*1.02);
  // Lamp falls off slowly across the frame.
  vec2 lp = vec2((vP.x/uW - uPool - .16*y)*uAspect, (y + .12)*.8); float fall = (.27*uExp*uExp + 1.45*exp(-dot(lp,lp)*mix(2.9,3.8,smoothstep(1.,.7,uExp))))*uExp;   // one broad pool of light travels with the wave
  float brush = vn(vec2(vS*46. + vI*17., vP.y*.012))*.5 + vn(vec2(vS*120.+vI*31., vP.y*.03))*.5 - .5;
  vec3 base = mix(uEdge, uBase, face) * (1. + brush*.05) * (1. + .035*(h12(vec2(vI,3.))-.5));
  float back = step(1.5707963, blade(vI, vV).y);
  vec3 bounce = mix(uBounceA, uBounceB, smoothstep(.45,.55,uT));
  vec3 c = base*(nl*key*fall*1.08 + (sky*(.10+.06*(.5-y))*(.35+.65*fall) + nr*.06*fall)*vec3(.90,.98,1.10)) + base*bounce*(.10*sat(-n.z*.5+.5));
  c *= mix(uDeep, vec3(1.), sat(nl*key*1.1 + .25));                  // colour deepens where the lamp does not reach
  // Satin lacquer: a broad window reflection and a narrow one, moving over the blades as they turn.
  vec3 R = reflect(-V, n); float ra = atan(R.x, R.z), fr = .035 + .5*pow(1.-sat(dot(n,V)), 5.);
  float win = strip(ra + brush*.05, -.62, .30, .26)*.9 + strip(ra + brush*.05, .95, .10, .16)*.5;
  win *= smoothstep(.95,-.35, y+R.y*.6)*fall*1.15;
  vec3 gloss = mix(uBase/max(max(uBase.r,uBase.g),max(uBase.b,1e-3)), vec3(1.,.985,.96), uTint);
  c += gloss*win*(.075+fr)*(.25+.75*key)*uLift;
  c += vec3(1.,.985,.96)*(1.-face)*.16*key*nl*uLift;
  o = vec4(toS(shoulder(c)) + dith(), 1.);
}`;
// Shadow on the scene behind, at a third of the resolution.
const SHADOW = `${HEAD}
${STATE}
uniform vec2 uRes; uniform float uZ, uK;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes; float x = uv.x*uW, v = .5 + (.5-uv.y)/1.3, occ = 0., amb = 0., gap = 0.;
  vec2 L = normalize(vec2(-sin(.72), cos(.72)));
  for (float i = -1.; i <= uN; i += 1.) {
    vec2 b = blade(i, v), c = vec2(b.x-x, uZ), d = vec2(sin(b.y), cos(b.y))*uP*.525;
    float off = c.x*L.y - c.y*L.x, hw = abs(d.x*L.y - d.y*L.x), pen = .20*length(c)*.55;
    occ += (sat((off+hw)/pen*.5+.5) - sat((off-hw)/pen*.5+.5));
    float hw2 = abs(d.x), e = abs(c.x);
    amb += (sat((c.x+hw2)/uP*.4+.5) - sat((c.x-hw2)/uP*.4+.5));
    float shut = 1.-abs(sin(b.y))*1.05, mine = smoothstep(uP*.95,uP*.62,e)*smoothstep(1.6*uP,.4*uP,abs(b.x-(i+.5)*uW/uN)); gap = max(gap, smoothstep(.62,.20,shut)*mine);   // how narrow the slit beside this blade is: nothing behind it can be read until it is a good quarter open
  }
  o = vec4(max(.38*sat(occ) + .32*sat(amb)*sat(amb), gap*.94), 0., 0., 1.);
}`;
const BACK = `${HEAD}
uniform sampler2D uS; uniform vec2 uRes; uniform vec3 uInk;
void main(){ float a = texture(uS, gl_FragCoord.xy/uRes).r; if (a < .002) discard; o = vec4(uInk*a, a + dith()*2.*step(.01,a)); }`;

function bladeMesh(gl) {
  // Cross-section: a thin plate with rounded edges, chord 1.05 and thickness .085 of the spacing.
  const c = CHORD / 2, h = 0.043, r = 0.04, prof = [], K = 5;
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
    for (let k = 0; k <= K; k++) { const a = (a0 + (k / K)) * Math.PI / 2, x = Math.cos(a), y = Math.sin(a); prof.push([sx * (c - r) + x * r, sy * (h - r) + y * r, x, y]); }
  const M = prof.length, S = 40, v = [], idx = [];
  for (let j = 0; j <= S; j++) for (let k = 0; k < M; k++) v.push(...prof[k], j / S);
  for (let j = 0; j < S; j++) for (let k = 0; k < M; k++) { const a = j * M + k, b = j * M + ((k + 1) % M); idx.push(a, b, a + M, b, b + M, a + M); }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: idx.length };
}

warm([[VS, FS], [FULL_VS, SHADOW], [FULL_VS, BACK]]);

export default {
  id: "louvre", name: "Turning blades", line: "Tall blades close over the page in a wave and open on the next one.", len: 1.3,
  mount(overlay, o) {
    if (o.reduced) return calm(overlay, o);
    const { a, b, themeA, themeB } = o, k = createGL(overlay, { depth: true, antialias: true }), { gl } = k;
    if (!gl) return calm(overlay, o);
    const s = styler(a, b), main = k.program(VS, FS), shadow = k.program(FULL_VS, SHADOW), back = k.program(FULL_VS, BACK);
    const mesh = bladeMesh(gl), empty = gl.createVertexArray();
    const gA = rgb(themeA.ground), gB = rgb(themeB.ground), base = material(["graphite", "steel", "bone"], gA, gB, { paint: 0.62, bias: { graphite: loud(gA) || loud(gB) ? 0.6 : 0.03 } }), lift = 1 + 0.9 * (1 - clamp(luma(base) / 0.12));
    const top = Math.max(...base), deep = base.map((v) => 0.45 + 0.55 * (v / top) ** 3);
    let W = 1, H = 1, N = 30, sh = null;
    const resize = (w, h) => {
      W = w; H = h; N = Math.round(clamp(w / 66, 9, 34)); k.size(w, h, 1.5);
      sh?.free(); sh = k.target(Math.ceil(w / 2), Math.ceil(h / 6));
    };
    resize(o.width, o.height);
    const common = (p, t) => p.use().set("uT", t).set("uN", N).set("uW", W).set("uP", W / N).set("uZ", (W / N) * 1.15).set("uH", H).set("uD", Math.max(W, H) * 2.1);
    return {
      resize,
      seek(t) {
        const on = t > 0.0005 && t < 0.9995, wait = on && !k.ready();
        s.set(a, { "z-index": "1" });
        // The seam runs down whichever blade is exactly shut, so it is never seen.
        const x = (v) => { const d = 0.15 * (v - 0.5) - 0.05 * (v - 0.5) ** 2; return (((t - (ST + TURN / 2) - d * 0.62) / WAVE) * 100).toFixed(2); };
        const v0 = 0.5 - 0.5 / 1.3, pts = [0, 0.25, 0.5, 0.75, 1].map((y) => [x(v0 + y / 1.3), y * 100]);
        if (t <= ST + TURN / 2 - 0.07) s.set(b, { "z-index": "2", "clip-path": "inset(0 100% 0 0)" });
        else if (t >= ST + TURN / 2 + WAVE + 0.07) s.set(b, { "z-index": "2", "clip-path": "none" });
        else s.set(b, { "z-index": "2", "clip-path": `polygon(-1% -1%, ${pts.map(([px, py]) => `${px}% ${py === 0 ? -1 : py === 100 ? 101 : py}%`).join(", ")}, -1% 101%)` });
        k.show(on && !wait);
        if (!on || wait) return;
        gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sh.fb); gl.viewport(0, 0, sh.w, sh.h);
        common(shadow, t).set("uRes", [sh.w, sh.h]); k.full();
        k.begin();
        back.use().tex("uS", 0, sh.tex).set("uRes", [k.canvas.width, k.canvas.height]).set("uInk", base.map((v) => v * 0.14 * (v / top) ** 2)); k.full();
        gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(mesh.vao);
        common(main, t).set("uBase", base).set("uDeep", deep).set("uEdge", mix3(base, [0.95, 0.94, 0.92], 0.45)).set("uBounceA", gA).set("uBounceB", gB).set("uLift", lift).set("uTint", chroma(base) > 0.05 ? 0.16 : 0.42).set("uExp", 1 - 0.36 * clamp((luma(base) - 0.25) / 0.35)).set("uPool", clamp((t - 0.20) / 0.60, -0.2, 1.2)).set("uAspect", Math.max(1, W / H));
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0, N + 2);
      },
      dispose() { s.clear(); k.dispose(); },
    };
  },
};
