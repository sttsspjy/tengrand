// One large sheet of silk, simulated beforehand, is pulled across the page by a single gust. The scenes change while it covers everything.
import { HEAD, FULL_VS, rgb, mix3, chroma, styler, clamp } from "./kit.js";
import { dyeFor } from "./dye.js";

const BIN = new URL("../media/silk.bin", import.meta.url).href;
// The simulated movement: second differences of every point, unpacked a few frames at a time.
async function load(breathe) {
  const buf = await new Response((await fetch(BIN)).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const d = new DataView(buf), nx = d.getUint16(0, true), ny = d.getUint16(2, true), frames = d.getUint16(4, true), swap = d.getUint16(6, true), S = d.getFloat32(8, true), cover = d.getFloat32(12, true);
  const n = nx * ny, st = n * 3, len = st * frames, lo = new Uint8Array(buf, 16, len), hi = new Int8Array(buf, 16 + len, len), pos = new Int16Array(len), minX = [], maxX = []; let since = performance.now();
  for (let k = 0; k < frames; k++) {
    for (let c = 0; c < 3; c++) { let r = 0; for (let i = 0; i < n; i++) { const s = k * st + c * n + i; r += (hi[s] << 8) | lo[s]; pos[s] = r + (k === 0 ? 0 : k === 1 ? pos[s - st] : 2 * pos[s - st] - pos[s - 2 * st]); } }
    let a = 1e9, b = -1e9; for (let i = 0; i < n; i++) { const x = pos[k * st + i]; if (x < a) a = x; if (x > b) b = x; } minX.push(a / S); maxX.push(b / S);
    if (performance.now() - since > 5) { await breathe(); since = performance.now(); }
  }
  return { nx, ny, n, frames, swap, S, cover, pos, minX, maxX };
}

const VSURF = `
uniform sampler2D uCloth; uniform vec2 uN2; uniform vec3 uView; uniform mat4 uLight; uniform float uRot;     // uView: aspect, scale, camera distance; uRot: on an upright screen the cloth is blown upward
vec3 cAt(ivec2 c){ ivec2 m = ivec2(uN2)-1, k = clamp(c, ivec2(0), m); vec3 a = texelFetch(uCloth, k, 0).xyz; if (k == c) return a; return 2.*a - texelFetch(uCloth, clamp(2*k-c, ivec2(0), m), 0).xyz; }
void cEval(vec2 st, out vec3 P, out vec3 U, out vec3 V){
  vec2 x = st*(uN2-1.), i = min(floor(x), uN2-2.), f = x-i, g = 1.-f; ivec2 b = ivec2(i);
  vec4 wx = vec4(g.x*g.x*g.x, 3.*f.x*f.x*f.x-6.*f.x*f.x+4., 3.*g.x*g.x*g.x-6.*g.x*g.x+4., f.x*f.x*f.x)/6.;
  vec4 wy = vec4(g.y*g.y*g.y, 3.*f.y*f.y*f.y-6.*f.y*f.y+4., 3.*g.y*g.y*g.y-6.*g.y*g.y+4., f.y*f.y*f.y)/6.;
  vec4 dx = .5*vec4(-g.x*g.x, 3.*f.x*f.x-4.*f.x, -3.*g.x*g.x+4.*g.x, f.x*f.x), dy = .5*vec4(-g.y*g.y, 3.*f.y*f.y-4.*f.y, -3.*g.y*g.y+4.*g.y, f.y*f.y);
  U = vec3(0.); V = vec3(0.); P = vec3(0.);
  for (int r = 0; r < 4; r++){ vec3 R = vec3(0.), D = vec3(0.); for (int c = 0; c < 4; c++){ vec3 q = cAt(b+ivec2(c-1,r-1)); R += wx[c]*q; D += dx[c]*q; } P += wy[r]*R; U += wy[r]*D; V += dy[r]*R; }
}`;
const VS = `#version 300 es
precision highp float; layout(location=0) in vec2 aUV;
${VSURF}
out vec3 vP; out vec3 vN; out vec3 vT; out vec2 vUV; out float vC; out vec3 vL; out vec2 vS;
void main(){
  vec3 U, V; cEval(aUV, vP, U, V); vN = normalize(cross(U,V)); vS = vec2(length(U)*(uN2.x-1.)/6.2, length(V)*(uN2.y-1.)/3.9);     // how far the weave is stretched (above 1) or pushed together (below 1), along and across
  vT = normalize(U); vUV = aUV;
  ivec2 c = ivec2(round(aUV*(uN2-1.)));
  vec3 m = .25*(cAt(c+ivec2(3,0))+cAt(c-ivec2(3,0))+cAt(c+ivec2(0,3))+cAt(c-ivec2(0,3))) - cAt(c); vC = dot(m, vN);
  vL = (uLight*vec4(vP,1.)).xyz*.5+.5;
  float w = uView.z - vP.z; vec2 s = uRot > .5 ? vec2(-vP.y, vP.x/uView.x) : vec2(vP.x/uView.x, vP.y); gl_Position = vec4(s*uView.y*uView.z, -vP.z*.3*w, w);
}`;
const DVS = `#version 300 es
precision highp float; layout(location=0) in vec2 aUV;
${VSURF}
void main(){ vec3 P, U, V; cEval(aUV, P, U, V); gl_Position = uLight*vec4(P, 1.); }`;
const DFS = `#version 300 es
precision mediump float; void main(){}`;
const SH = `
uniform sampler2DShadow uSM;
float shadeN(vec3 c, float r, float bias, int n){
  float a = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831, s = 0.;
  for (int i = 0; i < n; i++){ float k = (float(i)+.5)/float(n), t = a + float(i)*2.39996; s += texture(uSM, vec3(c.xy + vec2(cos(t),sin(t))*sqrt(k)*r, c.z - bias)); }
  return s/float(n); }
uniform sampler2D uSD;
// Crisp where a fold touches the cloth below it, softer the further it stands off: look for what blocks the lamp first, then filter as wide as its distance asks.
float shadeD(vec3 c, float bias){
  float a = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831, z = 0., m = 0.;
  for (int i = 0; i < FIND; i++){ float t = a + float(i)*2.39996, d = texture(uSD, c.xy + vec2(cos(t),sin(t))*sqrt((float(i)+.5)/float(FIND))*.011).r; if (d < c.z-bias*2.) { z += d; m += 1.; } }
  if (m < .5) return 1.; float gap = c.z - z/m; return shadeN(c, clamp(gap*.115, .0010, .0085), bias*(.6+clamp(gap*8.,0.,.8)), SOFT); }
`;
const FS = (H) => `${H}
in vec3 vP; in vec3 vN; in vec3 vT; in vec2 vUV; in float vC; in vec3 vL; in vec2 vS;
uniform vec3 uFront, uBack, uSpec, uL; uniform float uCam, uRot;
vec3 scr(vec3 v){ return uRot > .5 ? vec3(-v.y, v.x, v.z) : v; }
${SH}
void main(){
  vec3 V = normalize(vec3(0.,0.,uCam)-vP), n = normalize(vN), T = normalize(vT - n*dot(vT,n));
  bool front = gl_FrontFacing; if (!front) n = -n; float gz = dot(n,V); if (gz < .03) n = normalize(n + V*(.03-gz));   // the outline of a fold must not flip to its other side
  vec3 B = cross(n,T);
  // Fine drag lines that only a satin weave shows, fading out before they get smaller than a pixel.
  vec2 q = vUV*vec2(150., 95.); float px = max(length(dFdx(q)), length(dFdy(q))), fd = smoothstep(.9,.25,px);
  float w1 = vn(q*vec2(.24,.62)), w2 = vn(q*vec2(.24,.62)+vec2(0.,.35)), w3 = vn(q*vec2(.45,.12)+9.), w4 = vn(q*vec2(.45,.12)+vec2(9.35,9.));
  vec2 ed = min(vUV, 1.-vUV)*vec2(6.2,3.9); float he = min(ed.x,ed.y);           // a narrow rolled hem
  vec3 hem = (ed.x < ed.y ? T*sign(.5-vUV.x) : B*sign(.5-vUV.y))*(smoothstep(.030,.022,he)*smoothstep(.012,.02,he)*.9 - smoothstep(.014,.004,he)*.8);
  // Threads: long floats along the length, now and then a thicker one. And the small soft creases a light cloth keeps between its folds.
  vec2 cu = vUV*vec2(6.2,3.9); float tp = length(vec2(dFdx(cu.y),dFdy(cu.y))), tf = smoothstep(.0062,.0024,tp);
  float th = vn(cu*vec2(9.,104.))*.55+vn(cu*vec2(4.,47.)+5.)*.45; th = (th-.5)*tf*.72;
  vec2 cw = cu*vec2(.9,2.1)+.8*vec2(vn(cu*.7),vn(cu*.7+7.)), e2 = vec2(.12,0.); float k0 = vn(cw), k1 = vn(cw*2.1+3.);
  vec2 cr = vec2(vn(cw+e2.xy)-k0, vn(cw+e2.yx)-k0)*.55 + vec2(vn((cw+e2.xy)*2.1+3.)-k1, vn((cw+e2.yx)*2.1+3.)-k1)*.20;
  // Tension folds: where the weave is pushed together sideways it gathers into narrow ridges that run along the pull, taper off and join.
  float push_ = sat((1.06-vS.y)*3.2)*.65+.35, wander = vn(cu*vec2(.55,.9)+3.)*1.5+vn(cu*vec2(1.4,1.1)+17.)*.35, fy = cu.y*7.4+wander*3.1+cu.x*.35, vis = smoothstep(.030,.012,tp);
  float amp = push_*smoothstep(.30,.62,vn(cu*vec2(.62,1.5)+41.)+.12); float e3 = .04;
  float na_, nb_;
  #define RIDGE(y) (na_ = 2.*vn(vec2(cu.x*.55+2., (y)))-1., nb_ = 2.*vn(vec2(cu.x*.9+9., (y)*2.3+5.))-1., exp(-na_*na_*5.)*.62 + exp(-nb_*nb_*4.)*.30)
  float rg = RIDGE(fy), ry = (RIDGE(fy+e3)-RIDGE(fy-e3))/(2.*e3); vec2 tf2 = vec2(0., -ry*amp*.34*vis);
  vec2 wv = tf2 + cr*mix(.30,.62,sat(dot(n,uL)*2.)) + vec2(0., th*.16);
  n = normalize(n + (B*(w1-w2)*.050 + T*(w3-w4)*.05)*fd + hem + T*wv.x + B*wv.y);
  float cav = front ? vC : -vC;                                                   // positive in a valley
  float ao = clamp(1. - 5.5*max(cav,0.) + 1.2*min(-cav,.08), .28, 1.12)*mix(1., .80+.30*rg, amp*vis*(front ? 1. : .4));
  float raw = dot(n,uL), sh = shadeD(vL, .0022 + .0035*(1.-sat(raw))), lit = smoothstep(-.06,.35,raw)*sat(raw+.06)*sh;
  vec3 base = front ? uFront : uBack;
  vec3 H = normalize(uL+V); float tn = 1.-dot(T,H)*dot(T,H), nh = sat(dot(n,H)), nv = sat(dot(n,V));
  float hb = dot(B,H); float an = pow(max(tn,0.), 60.)*pow(nh, 16.), br = pow(nh, 70.), broad = pow(nh, 14.);           // threads run along the cloth, so the light gathers into narrow lines on the crests of the folds
  vec3 R = scr(reflect(-V,n)); float up = scr(n).y;
  float win = smoothstep(.05,.62, dot(R, normalize(vec3(-.35,.75,.55))))*smoothstep(-.3,.5,R.y);
  float rim = smoothstep(.15,.75, dot(R, normalize(vec3(.92,-.05,.28))))*.5;
  float fr = .05 + .45*pow(1.-nv, 4.);
  vec3 deep = base*(.25+.75*base/max(max(base.r,base.g),max(base.b,1e-3)));       // light that bounced inside a fold comes back in the cloth's own colour
  vec3 pure = base/max(max(base.r,base.g),max(base.b,1e-3)), glow = base*mix(pure, vec3(1.), .25);   // silk is thin: the lamp behind it comes through, warm and saturated, so its shadows are never black
  vec3 c = base*lit*.90 + glow*(.13+.10*smoothstep(-.2,-.9,raw)+.07*th)*(1.-sh*.7)*(.65+.35*ao) + deep*(.20+.14*up+.05*n.z)*ao*(.52+.48*sh) + deep*pow(1.-nv,2.)*.10*ao;
  vec3 sheen = mix(base/max(max(base.r,base.g),max(base.b,1e-3)), uSpec, sat(an*.6+br*.8));
  c += sheen*(an*.34 + br*.22 + broad*.055)*lit*(1.+th*1.5);
  c *= 1.+th*.34;
  c += mix(sheen, uSpec, .35)*(win*(.030+fr*.60)*mix(.10,1.,sh) + rim*(.03+fr*.45)*mix(.08,1.,sh))*ao;
  o = vec4(toS(shoulder(c)) + dith(), 1.);
}`;
// How much of the lamp reaches the page itself. Very soft, so it is worked out at a quarter of the size and stretched.
const PAGE = (H) => `${H}
uniform vec2 uRes; uniform vec3 uView; uniform mat4 uLight; uniform float uZ, uRot;
${SH}
void main(){
  vec2 e = gl_FragCoord.xy/uRes*2.-1., p = (uRot > .5 ? vec2(e.y*uView.x, -e.x) : vec2(e.x*uView.x, e.y))/uView.y;                 // the page itself
  vec3 c = (uLight*vec4(p*(1.-uZ/uView.z), uZ, 1.)).xyz*.5+.5;
  o = vec4(1.-(.5*shadeN(c, .026, .0, 18)+.5*shadeN(c, .070, .0, 24)));
}`;
const LAY = `${HEAD}
uniform sampler2D uSoft; uniform vec2 uRes; uniform vec3 uInk; uniform float uK;
void main(){ float a = uK*texture(uSoft, gl_FragCoord.xy/uRes).r; if (a < .003) discard; o = vec4(uInk*a, a + dith()); }`;
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];


const SX = 220, SY = 140, SM = 1536, CAM = 8, PAGEZ = -0.4;
let K, data, buf, main, depth, page, lay, grid, count, clothT, smT, smF, raw, soft, msaa = null;

export default {
  lean: 0.82, // share of the resolution on slow machines
  async prepare(k, { quality, breathe }) {
    K = k; const { gl } = k, H = HEAD + `\n#define FIND ${quality.weak ? 6 : 10}\n#define SOFT ${quality.weak ? 9 : 18}\n`;
    main = k.program(VS, FS(H)); depth = k.program(DVS, DFS); page = k.program(FULL_VS, PAGE(H)); lay = k.program(FULL_VS, LAY);
    data = await load(breathe); buf = new Float32Array(data.n * 4);
    const uv = new Float32Array((SX + 1) * (SY + 1) * 2), ix = new Uint16Array(SX * SY * 6); let m = 0;
    for (let j = 0; j <= SY; j++) for (let i = 0; i <= SX; i++) { uv[m++] = i / SX; uv[m++] = j / SY; } m = 0;
    for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) { const q = j * (SX + 1) + i; ix.set([q, q + 1, q + SX + 1, q + 1, q + SX + 2, q + SX + 1], m); m += 6; } count = ix.length;
    grid = gl.createVertexArray(); gl.bindVertexArray(grid); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const tex = (w, h, format, params) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); for (const [e, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], ...params]) gl.texParameteri(gl.TEXTURE_2D, e, v); return t; };
    const lin = [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]], near = [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]];
    clothT = tex(data.nx, data.ny, gl.RGBA32F, near); smT = tex(SM, SM, gl.DEPTH_COMPONENT24, [...lin, [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]);
    smF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, smF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smT, 0); gl.drawBuffers([gl.NONE]);
    raw = gl.createSampler(); for (const [e, v] of [...near, [gl.TEXTURE_COMPARE_MODE, gl.NONE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(raw, e, v); // the same shadow map, read as plain depth
    soft = { t: tex(480, 270, gl.RGBA8, lin), f: gl.createFramebuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, soft.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, soft.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    await k.linked(main, depth, page, lay);
    // one full pass out of sight
    const run = this.start({ a: document.createElement("div"), b: document.createElement("div"), themeA: { ground: "#888" }, themeB: { ground: "#888", ink: "#000" }, W: k.W, H: k.H }); run.seek(0.5); k.show(false); run.end();
  },
  start({ a, b, themeA, themeB, W, H }) {
    const k = K, { gl } = k, s = styler(a, b), gA = rgb(themeA.ground), gB = rgb(themeB.ground), { dye, reverse } = dyeFor(gA, gB, rgb(themeB.accent ?? themeB.ink)), top = Math.max(...dye), spec = mix3(dye.map((v) => v / top), [1, 0.98, 0.95], top > 0.5 && dye[2] < 0.1 ? 0.40 : chroma(dye) > 0.09 ? 0.20 : 0.45);
    if (msaa?.w !== k.w || msaa?.h !== k.h) { // edges of the cloth are smoothed here, then copied to the page
      if (msaa) { gl.deleteFramebuffer(msaa.f); gl.deleteRenderbuffer(msaa.c); gl.deleteRenderbuffer(msaa.d); } msaa = { w: k.w, h: k.h, f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, msaa.f);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaa.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, k.w, k.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaa.c);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaa.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, k.w, k.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaa.d);
    }
    const rot = H > W ? 1 : 0, asp = rot ? H / W : W / H, L = norm([rot ? 0.62 : -0.62, 0.62, 0.62]), X = norm(cross([0, 1, 0], L)), Y = cross(L, X);
    const cov = data.cover - 0.03, scale = Math.max(1 / cov, asp / (cov * 16 / 9)), hw = asp / scale + 0.02; let f0 = 0, f1 = data.frames - 1;
    while (f0 < data.frames - 1 && data.maxX[f0 + 1] < -hw - 0.02) f0++; while (f1 > 0 && data.minX[f1 - 1] > hw + 0.3) f1--;
    const ts = clamp((data.swap - f0) / (f1 - f0), 0.2, 0.8), ex = hw + 0.75, ey = 1 / scale + 0.75, r = [Math.abs(X[0]) * ex + Math.abs(X[1]) * ey + 0.5, Math.abs(Y[0]) * ex + Math.abs(Y[1]) * ey + 0.5], zr = 6;
    const light = new Float32Array([X[0] / r[0], Y[0] / r[1], -L[0] / zr, 0, X[1] / r[0], Y[1] / r[1], -L[1] / zr, 0, X[2] / r[0], Y[2] / r[1], -L[2] / zr, 0, 0, 0, 0, 1]);
    const N2 = [data.nx, data.ny], V = [asp, scale, CAM], common = { uRot: rot, uN2: N2, uView: V, uLight: light };
    const pose = (f) => {
      const { n, frames, pos, S } = data, i = Math.min(frames - 2, Math.floor(f)), x = f - i, st = n * 3, at = (j) => clamp(j, 0, frames - 1) * st;
      const w0 = ((-x + 2) * x - 1) * x * 0.5 / S, w1 = ((3 * x - 5) * x * x + 2) * 0.5 / S, w2 = ((-3 * x + 4) * x + 1) * x * 0.5 / S, w3 = (x - 1) * x * x * 0.5 / S, A = at(i - 1), B = at(i), C = at(i + 1), D = at(i + 2);
      for (let c = 0; c < 3; c++) for (let j = 0, q = c * n, o = c; j < n; j++, q++, o += 4) buf[o] = w0 * pos[A + q] + w1 * pos[B + q] + w2 * pos[C + q] + w3 * pos[D + q];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, clothT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, data.nx, data.ny, gl.RGBA, gl.FLOAT, buf);
    };
    let past = false;
    s.set(a, { "z-index": 1 });
    return {
      sees: () => (past ? [0, 1] : [1, 0]),
      seek(t) {
        const on = t > 0.0005 && t < 0.9995; past = t >= ts;
        s.set(b, { "z-index": 2, "clip-path": past ? "none" : "inset(0 100% 0 0)" });
        if (!on) { k.show(false); return; }
        // One gust: it gathers speed, slackens a little while the sheet fills the frame, then carries off.
        const e = t < ts ? data.swap - (data.swap - f0) * Math.pow(1 - t / ts, 1.18) : data.swap + (f1 - data.swap) * Math.pow((t - ts) / (1 - ts), 1.18);
        pose(clamp(e, 0, data.frames - 1.001));
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.bindVertexArray(grid);
        gl.bindFramebuffer(gl.FRAMEBUFFER, smF); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
        depth.use().tex("uCloth", 0, clothT).all(common); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindVertexArray(k.vao); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, soft.f); gl.viewport(0, 0, 480, 270); page.use().tex("uSM", 1, smT).all({ uRot: rot, uRes: [480, 270], uView: V, uLight: light, uZ: PAGEZ }); k.full(); gl.enable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, msaa.f); gl.viewport(0, 0, k.w, k.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(grid); gl.bindSampler(2, raw);
        main.use().tex("uCloth", 0, clothT).tex("uSM", 1, smT).tex("uSD", 2, smT).all(common).all({ uFront: dye, uBack: reverse, uSpec: spec, uL: L, uCam: CAM }); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); gl.bindSampler(2, null);
        // The shadow on the page goes last, at the far end of the depth range, so nothing is spent where the cloth covers it.
        gl.depthRange(1, 1); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(k.vao);
        lay.use().tex("uSoft", 3, soft.t).all({ uRes: [k.w, k.h], uInk: dye.map((v) => v * 0.05), uK: 0.5 * Math.min(1, t / 0.07) ** 2 * Math.min(1, (1 - t) / 0.05) }); k.full(); gl.depthRange(0, 1); gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, k.w, k.h, 0, 0, k.w, k.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); k.show(true);
      },
      end() { s.clear(); },
    };
  },
};
