// Offline light bake: path traces sky light and bounced sun into one small map per room and moment. Run with bake/run.mjs.
import "@fontsource-variable/albert-sans";
import { runAt, RUN, WALLS, ZONES, MATS, PAINT, CUT, HERO_SUN, X0, SIX, FINS, envAt, finAngles, srgb } from "../plan.js";
import { buildCharts, packWalls } from "../geo.js";
import { SUN_GLSL, sunNormals } from "../light.glsl.js";

const cv = document.createElement("canvas"); const gl = cv.getContext("webgl2", { powerPreference: "high-performance" });
gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend");
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uPosT, uNorT; uniform int uS0, uSN; uniform vec3 uSunC, uFill, uHor; uniform float uDusk, uLamp; uniform vec3 uAlb[${MATS.length}];
out vec4 o;
${SUN_GLSL}
vec3 sky(vec3 d){ if (d.y < 0.) return uFill * .25; float h = 1. - d.y; return uFill * (.82 + .45 * h * h) + uDusk * uHor * 1.1 * pow(h, 3.) * max(-d.x, 0.); }
// nearest surface: returns distance, sets normal and paint
float trace(vec3 ro, vec3 rd, out vec3 N, out int mat){
  float best = 1e9; vec3 ir = 1. / rd; mat = -1; N = vec3(0.);
  for (int i = 0; i < uNW; i++) {
    vec4 a = texelFetch(uGeo, ivec2(i, 0), 0), b = texelFetch(uGeo, ivec2(i, 1), 0), c = texelFetch(uGeo, ivec2(i, 2), 0);
    vec3 m = (a.xyz - ro) * ir, k = abs(ir) * b.xyz, lo = m - k, hi = m + k;
    float tN = max(max(lo.x, lo.y), lo.z), tF = min(min(hi.x, hi.y), hi.z);
    if (tF < max(tN, 0.) || tN > best) continue;
    int n = int(c.x), hc = int(b.w); bool cut = c.y > .5;
    vec3 nn = -sign(rd) * vec3(lo.x == tN, lo.y == tN && lo.x != tN, lo.z == tN && lo.x != tN && lo.y != tN);
    bool onFace = n == 0 ? nn.x != 0. : n == 1 ? nn.y != 0. : nn.z != 0.;
    int mm = int(c.z); if (onFace && tN > 0.) mm = (n == 0 ? nn.x : n == 1 ? nn.y : nn.z) > 0. ? int(c.w) : int(texelFetch(uGeo, ivec2(i, 3), 0).x);
    if (hc == 0 && !cut) { if (tN > 0.) { best = tN; N = nn; mat = mm; } continue; }
    float te = max(tN, 0.); vec2 A; inPlane(n, ro + rd * te, A);
    if (tN > 0. && !onFace) { best = tN; N = nn; mat = mm; continue; }
    if (cut) { vec2 B; inPlane(n, ro + rd * tF, B); if (cutSd(A) > 0. && cutSd(B) > 0.) continue; if (tN > 0.) { best = tN; N = nn; mat = mm; } continue; }
    int hs = int(a.w); bool inHole = false;
    for (int j = 0; j < hc; j++) { vec4 r = texelFetch(uGeo, ivec2(hs + j, 4), 0);
      if (A.x > r.x && A.x < r.y && A.y > r.z && A.y < r.w) { inHole = true;
        vec2 d2; inPlane(n, rd, d2); float tu = ((d2.x > 0. ? r.y : r.x) - A.x) / d2.x, tv = ((d2.y > 0. ? r.w : r.z) - A.y) / d2.y, ts = te + min(tu, tv);
        if (ts < tF && ts < best) { best = ts; vec2 g = tu < tv ? vec2(-sign(d2.x), 0.) : vec2(0., -sign(d2.y)); N = n == 0 ? vec3(0., g.y, g.x) : n == 1 ? vec3(g.x, 0., g.y) : vec3(g, 0.); mat = int(c.z); }
        break; } }
    if (!inHole && tN > 0.) { best = tN; N = nn; mat = mm; }
  }
  if (uFinOn > 0) for (int i = 0; i < ${FINS.n}; i++) {
    vec3 c = vec3(${FINS.x0.toFixed(3)} + float(i) * ${FINS.dx.toFixed(3)}, ${(FINS.h / 2).toFixed(3)}, ${FINS.z.toFixed(3)}); float s = sin(uFinA[i]), k = cos(uFinA[i]);
    vec3 q = ro - c; q = vec3(q.x * k - q.z * s, q.y, q.x * s + q.z * k); vec3 r = vec3(rd.x * k - rd.z * s, rd.y, rd.x * s + rd.z * k);
    vec3 ii = 1. / r, e = abs(ii) * vec3(${(FINS.thick / 2).toFixed(3)}, ${(FINS.h / 2).toFixed(3)}, ${(FINS.depth / 2).toFixed(3)}), m = -q * ii, lo = m - e, hi = m + e;
    float tN = max(max(lo.x, lo.y), lo.z), tF = min(min(hi.x, hi.y), hi.z); if (tF < max(tN, 0.) || tN > best || tN < 0.) continue;
    best = tN; vec3 l = -sign(r) * vec3(lo.x == tN, lo.y == tN, lo.z == tN); N = normalize(vec3(l.x * k + l.z * s, l.y, -l.x * s + l.z * k)); mat = ${MATS.indexOf("louvre")};
  }
  return best;
}
uvec2 pcg2(uvec2 v){ v = v*1664525u + 1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; return v; }
vec2 seq(int s, int b){ if (b == 0) return fract(vec2(.5) + float(s + 1) * vec2(.7548776662, .5698402910)); return vec2(pcg2(uvec2(uint(s), uint(b)))) / 4294967296.; }
vec3 cosDir(vec3 n, vec2 x){ float r = sqrt(x.x), a = 6.2831853 * x.y; vec3 t = normalize(abs(n.y) > .9 ? cross(n, vec3(1., 0., 0.)) : cross(n, vec3(0., 1., 0.))), b = cross(n, t); return normalize(t * r * cos(a) + b * r * sin(a) + n * sqrt(max(0., 1. - x.x)) + 1e-5); }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(uPosT, ip, 0); if (P.w < .5) { o = vec4(0.); return; }
  vec3 N0 = texelFetch(uNorT, ip, 0).xyz, sum = vec3(0.);
  for (int s = uS0; s < uS0 + uSN; s++) {
    vec3 ro = P.xyz + N0 * .002, n = N0, thr = vec3(1.);
    for (int b = 0; b < 5; b++) {
      vec2 x = seq(s, b); vec3 rd = cosDir(n, x), hn; int m;
      float t = trace(ro, rd, hn, m);
      if (m < 0) { sum += thr * sky(rd); break; }
      vec3 hp = ro + rd * t; if (m == ${MATS.indexOf("lamp")}) { sum += thr * uLamp * vec3(1., .80, .50); break; }
      thr *= uAlb[m]; ro = hp + hn * .002; n = hn;
      float nl = dot(hn, uL); if (nl > 0. && uSunC.x > 0.) sum += thr * uSunC * nl * sunVis(ro);
      if (b == 4) sum += thr * uFill * .12;
    }
  }
  o = vec4(sum, float(uSN));
}`;
function sh(t, s) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }
const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
const U = (n) => gl.getUniformLocation(prog, n);
const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
const ftex = (w, h, data, unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; };

// ---- the name as a stencil: round counters keep a bridge, as they would in a real wall
async function cutField() {
  await document.fonts.load('600 100px "Albert Sans Variable"');
  const [W, H] = CUT.tex, S = 2, c = new OffscreenCanvas(W * S, H * S), x = c.getContext("2d", { willReadFrequently: true });
  const word = "JAEYOUNG", px = W * S / 11; // canvas pixels per metre
  let fs = 1000; x.font = `760 ${fs}px "Albert Sans Variable"`; const track = 0.045;
  const width = (f) => { x.font = `760 ${f}px "Albert Sans Variable"`; let w = 0; for (const ch of word) w += x.measureText(ch).width + f * track; return w - f * track; };
  fs = 1000 * (W * S * 0.965) / width(1000); x.font = `760 ${fs}px "Albert Sans Variable"`;
  const m = x.measureText("E"), cap = m.actualBoundingBoxAscent, base = H * S / 2 + cap / 2;
  x.fillStyle = "#000"; x.fillRect(0, 0, W * S, H * S); let at = (W * S - width(fs)) / 2; x.font = `760 ${fs}px "Albert Sans Variable"`;
  const kern = { JA: 0.008, AE: 0.004, EY: -0.015, YO: -0.05, OU: 0, UN: 0.012, NG: -0.008 };
  for (let i = 0; i < word.length; i++) {
    const ch = word[i], w = x.measureText(ch).width; x.fillStyle = "#fff"; x.fillText(ch, at, base);
    const br = 0.085 * px; x.fillStyle = "#000";
    if (ch === "O") x.fillRect(at + w / 2 - br / 2, base - cap * 1.1, br, cap * 1.2);
    if (ch === "A") x.fillRect(at + w / 2 - br / 2, base - cap * 0.5, br, cap * 0.5);
    at += w + fs * (track + (kern[ch + word[i + 1]] ?? 0));
  }
  const d = x.getImageData(0, 0, W * S, H * S).data, N = W * S * H * S, inside = new Uint8Array(N); for (let i = 0; i < N; i++) inside[i] = d[i * 4] > 127 ? 1 : 0;
  const edt = (want) => { // squared distance to the nearest pixel with value `want`
    const w = W * S, h = H * S, INF = 1e12, g = new Float64Array(N); for (let i = 0; i < N; i++) g[i] = inside[i] === want ? 0 : INF;
    const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const pass = (off, st, len) => { for (let i = 0; i < len; i++) f[i] = g[off + i * st]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[off + q * st] = (q - r) * (q - r) + f[r]; } };
    for (let i = 0; i < w; i++) pass(i, w, h); for (let j = 0; j < h; j++) pass(j * w, 1, w); return g; };
  const dOut = edt(1), dIn = edt(0), out = new OffscreenCanvas(W, H), ox = out.getContext("2d"), im = ox.createImageData(W, H), range = 0.2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * S + 1) * W * S + i * S + 1, sd = (Math.sqrt(dIn[k]) - Math.sqrt(dOut[k])) / px, q = Math.round((Math.max(-1, Math.min(1, sd / range)) * 0.5 + 0.5) * 255), t = ((H - 1 - j) * W + i) * 4; im.data[t] = im.data[t + 1] = im.data[t + 2] = q; im.data[t + 3] = 255; }
  ox.putImageData(im, 0, 0); return out; // row 0 = bottom, so it uploads without a flip
}
const b64 = async (c, type, q) => { const b = await (c.convertToBlob ? c.convertToBlob({ type, quality: q }) : new Promise((r) => c.toBlob(r, type, q))); const a = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
const cutCanvas = await cutField();
{ const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cutCanvas); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }

const zones = buildCharts(); const cache = {};
function solidAt(p, pick, e) {
  for (const i of pick) { const w = WALLS[i]; if (p[0] < w.min[0] - e || p[0] > w.max[0] + e || p[1] < w.min[1] - e || p[1] > w.max[1] + e || p[2] < w.min[2] - e || p[2] > w.max[2] + e) continue;
    const uv = w.n === 0 ? [p[2], p[1]] : w.n === 1 ? [p[0], p[2]] : [p[0], p[1]]; if (w.holes.some((h) => uv[0] > h[0] + e && uv[0] < h[1] - e && uv[1] > h[2] + e && uv[1] < h[3] - e)) continue; return true; }
  return false;
}
function prep(zi) {
  if (cache[zi]) return cache[zi]; const Z = zones[zi], pos = new Float32Array(Z.W * Z.H * 4), nor = new Float32Array(Z.W * Z.H * 4);
  const pick = WALLS.map((w, i) => i).filter((i) => { const w = WALLS[i]; return w.max[0] > Z.min[0] - 24 && w.min[0] < Z.max[0] + 24; });
  for (const c of Z.charts) for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) {
    const a = (i / (c.nx - 1)) * c.lu, b = (j / (c.ny - 1)) * c.lv, p = [0, 1, 2].map((k) => c.origin[k] + c.du[k] * a + c.dv[k] * b), k = ((c.y + j) * Z.W + c.x + i) * 4, q = p.map((v, m) => v + c.normal[m] * 0.012);
    pos.set([...p, solidAt(q, pick, 0.006) ? 0 : 1], k); nor.set([...c.normal, 0], k);
  }
  return (cache[zi] = { Z, pos, nor, pick });
}
window.info = () => ({ zones: zones.map((z) => ({ name: z.name, W: z.W, H: z.H, charts: z.charts.length, keys: z.keys, tris: z.idx.length / 3 })), walls: WALLS.length });
window.cutPng = () => b64(cutCanvas, "image/png");
window.bake = async (pal, zi, ki, spp, quality = 0.93) => {
  const { Z, pos, nor, pick } = prep(zi), u = Z.keys[ki], env = envAt(u, pal), W = Z.W, H = Z.H;
  cv.width = 4; cv.height = 4;
  const texs = [ftex(W, H, pos, 0), ftex(W, H, nor, 1)]; const g = packWalls(pick); texs.push(ftex(g.width, g.height, g.data, 2));
  const target = ftex(W, H, null, 5), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("no float target");
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1i(U("uPosT"), 0); gl.uniform1i(U("uNorT"), 1); gl.uniform1i(U("uGeo"), 2); gl.uniform1i(U("uCut"), 4); gl.uniform1i(U("uNW"), g.count);
  const N = sunNormals(env.L); gl.uniform3fv(U("uL"), env.L); gl.uniform3fv(U("uNx"), N[0]); gl.uniform3fv(U("uNy"), N[1]); gl.uniform3fv(U("uNz"), N[2]); gl.uniform1f(U("uPen"), 0.004);
  gl.uniform4f(U("uCutR"), CUT.x, CUT.y, CUT.w, CUT.h); gl.uniform1f(U("uCutRange"), (0.2 * CUT.w) / 11); gl.uniform1f(U("uCutFat"), 0); gl.uniform2fv(U("uCutK"), HERO_SUN.k); gl.uniform1f(U("uCutX"), X0); gl.uniform4f(U("uSlot"), SIX.gap, ...env.slot, Z.name === "six" ? 1 : 0);
  gl.uniform4f(U("uBar"), 2, RUN.z, runAt(u), Z.name === "mirae" ? 3 : 0); gl.uniform1fv(U("uFinA"), new Float32Array(finAngles(u, env.az))); gl.uniform1i(U("uFinOn"), Z.min[0] < 45 && u > 0.6 ? 1 : 0);
  gl.uniform3fv(U("uSunC"), env.sun); gl.uniform3fv(U("uFill"), env.fill); gl.uniform3fv(U("uHor"), env.hor); gl.uniform1f(U("uDusk"), env.dusk); gl.uniform1f(U("uLamp"), env.lamp);
  gl.uniform3fv(U("uAlb"), new Float32Array(MATS.flatMap((m) => srgb(PAINT[pal][m]).map((c) => Math.min(0.88, c)))));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST);
  const per = 4, band = 128; gl.uniform1i(U("uSN"), per);
  for (let s = 0; s < spp; s += per) { gl.uniform1i(U("uS0"), s); for (let y = 0; y < H; y += band) { gl.scissor(0, y, W, band); gl.drawArrays(gl.TRIANGLES, 0, 3); } if (s % 32 === 0) { gl.finish(); await new Promise((r) => setTimeout(r)); } }
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  const px = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); texs.forEach((t) => gl.deleteTexture(t)); gl.deleteTexture(target);
  const E = new Float32Array(W * H * 3), ok = new Uint8Array(W * H); const vals = [];
  for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 0) { ok[i] = 1; let m = 0; for (let c = 0; c < 3; c++) { E[i * 3 + c] = px[i * 4 + c] / px[i * 4 + 3]; m = Math.max(m, E[i * 3 + c]); } vals.push(m); }
  // grow light into texels that sit inside another wall, then into the gutter
  for (const c of Z.charts) {
    const at = (i, j) => (c.y + j) * W + c.x + i; let todo = [];
    for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) if (!ok[at(i, j)]) todo.push([i, j]);
    for (let it = 0; todo.length && it < 400; it++) { const next = [], done = [];
      for (const [i, j] of todo) { let n = 0, s = [0, 0, 0]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= c.nx || y >= c.ny) continue; const k = at(x, y); if (ok[k]) { n++; for (let q = 0; q < 3; q++) s[q] += E[k * 3 + q]; } }
        if (n) done.push([at(i, j), s.map((v) => v / n)]); else next.push([i, j]); }
      for (const [k, v] of done) { E.set(v, k * 3); ok[k] = 1; } if (!done.length) break; todo = next; }
    for (let j = -2; j < c.ny + 2; j++) for (let i = -2; i < c.nx + 2; i++) { if (i >= 0 && j >= 0 && i < c.nx && j < c.ny) continue; const k = at(i, j) * 3, s = at(Math.min(c.nx - 1, Math.max(0, i)), Math.min(c.ny - 1, Math.max(0, j))) * 3; if (k >= 0 && k < E.length) for (let q = 0; q < 3; q++) E[k + q] = E[s + q]; }
  }
  vals.sort((a, b) => a - b); const scale = Math.max(0.02, vals[Math.floor(vals.length * 0.9995)] ?? 1);
  const c = new OffscreenCanvas(W, H), x = c.getContext("2d"), im = x.createImageData(W, H); let seed = 1;
  for (let i = 0; i < W * H; i++) { for (let q = 0; q < 3; q++) { seed = (seed * 16807) % 2147483647; im.data[i * 4 + q] = Math.min(255, Math.floor(Math.cbrt(Math.min(1, E[i * 3 + q] / scale)) * 255 + seed / 2147483647)); } im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); const med = vals[vals.length >> 1]; return { scale, med, err: gl.getError(), data: await b64(c, "image/webp", quality) };
};


// ---- the shadow of one tree, worked out the way the sun does it: 72 points of the sun's disc each draw the whole crown, and the drawings are added up.
// So twigs near the wall are sharp, the far crown is soft, and small gaps between leaves become round spots of sun. Metres, seen along the light: x along the wall, y up, d = distance from the wall.
const TREE = { w: 8.2, h: 5.4667, y0: -0.2, W: 1536, H: 1024, split: [4.4, 6.4] };
window.treePng = async (seed = 5) => {
  let s = seed * 7919 + 11; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647), g3 = () => { const t = r() * 6.283, z = r() * 2 - 1, q = Math.sqrt(1 - z * z); return [q * Math.cos(t), z, q * Math.sin(t)]; };
  const node = [{ p: [2.18, -3, 7], a: -1 }], add = (p, a) => (node.push({ p, a }), node.length - 1);
  const limb = (from, ...q) => { // smooth line through points
    let at = from; const P = [node[from].p, ...q]; for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], n = Math.ceil(Math.hypot(...p2.map((v, k) => v - p1[k])) / 0.07);
      for (let j = 1; j <= n; j++) { const t = j / n; at = add([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3) + (r() - 0.5) * 0.012), at); } } return at; };
  const foot = limb(0, [2.2, -0.2, 7], [2.3, 0.55, 6.95], [2.22, 1.15, 6.9]);
  const L1 = limb(foot, [1.9, 1.75, 7.1], [1.35, 2.45, 7.5], [0.95, 3.4, 7.9], [0.7, 4.3, 8.2]); limb(L1 - 24, [0.62, 3.1, 8.3], [0.25, 3.35, 8.6]);
  const M0 = node.length, M1 = limb(foot, [2.5, 1.8, 6.6], [2.62, 2.7, 6.2], [2.4, 3.6, 6.1], [2.55, 4.6, 6]); limb(M1 - 30, [3.05, 3.5, 5.6], [3.5, 4.3, 5.2]);
  limb(M0 + 9, [3.05, 2.28, 5.8], [4.0, 2.72, 4.7], [5.0, 3.3, 3.9], [5.9, 3.42, 3.4], [6.75, 3.2, 3.1]);
  const mid = node.length - 34; limb(mid - 14, [4.75, 3.65, 4], [5.2, 4.3, 3.9]); limb(mid, [5.5, 2.95, 3.4], [5.75, 2.62, 3.3]);
  const cloud = [[0.75, 3.95, 8.1, 0.62, 0.62, 1], [1.55, 4.55, 7.4, 1, 0.55, 1], [2.55, 4.7, 6.1, 1, 0.6, 0.9], [0.62, 3.05, 8.5, 0.5, 0.36, 0.6], [1.75, 3.45, 7, 0.75, 0.4, 0.8], [3.35, 3.95, 5.4, 0.85, 0.45, 0.7], [4.55, 4.45, 4.3, 0.95, 0.5, 0.7], [5.15, 3.75, 3.8, 0.7, 0.3, 0.4], [6.0, 3.5, 3.4, 0.7, 0.36, 0.35], [6.8, 3.14, 3.1, 0.6, 0.26, 0.25], [5.72, 2.62, 3.3, 0.34, 0.3, 0.2], [4.1, 3.0, 4.6, 0.5, 0.24, 0.4], [3.05, 2.95, 5.9, 0.45, 0.24, 0.5]];
  const pts = []; for (const [x, y, d, a, b, c] of cloud) for (let i = 0, n = Math.round(270 * Math.cbrt(a * b * c) ** 2); i < n; i++) { const g = g3(), q = Math.cbrt(r()); pts.push([x + g[0] * a * q, y + g[1] * b * q, d + g[2] * c * q]); }
  const live = pts.map(() => true), near = pts.map(() => [0, 1e9]); let from = 0;
  for (let it = 0; it < 120; it++) { // twigs grow towards free air (space colonisation, Runions et al.)
    const pull = new Map(); let any = false; pts.forEach((q, i) => { if (!live[i]) return; const best = near[i]; for (let j = from; j < node.length; j++) { const n = node[j].p, e = (n[0] - q[0]) ** 2 + (n[1] - q[1]) ** 2 + (n[2] - q[2]) ** 2; if (e < best[1]) { best[1] = e; best[0] = j; } } if (best[1] < 0.075 ** 2) { live[i] = false; return; } const n = node[best[0]].p, l = Math.sqrt(best[1]), v = pull.get(best[0]) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) v[k] += (q[k] - n[k]) / l; pull.set(best[0], v); any = true; });
    if (!any) break; from = node.length; for (const [j, v] of pull) { const n = node[j], l = Math.hypot(...v) || 1; n.k = (n.k ?? 0) + 1; if (n.k > 4) { near.forEach((b, i) => { if (b[0] === j) live[i] = false; }); continue; } add(n.p.map((c, k) => c + (v[k] / l) * 0.06 + (r() - 0.5) * 0.02 - (k === 1 ? 0.006 : 0)), j); } }
  const w = new Float64Array(node.length); for (let i = node.length - 1; i > 0; i--) { if (!w[i]) w[i] = 1; w[node[i].a] += w[i]; }
  const rad = (i) => Math.min(0.105, 0.0024 * Math.pow(w[i], 0.45) + 0.0012);
  const leaves = []; for (let i = 1; i < node.length; i++) { if (w[i] > 9 || node[i].p[1] < 1.6) continue; const n = node[i].p, m = node[node[i].a].p, t = n.map((v, k) => v - m[k]); let l = Math.hypot(...t) || 1;
    for (let q = 0, c = w[i] < 2 ? 5 : 2; q < c; q++) { const g = g3(), a = t.map((v, k) => (v / l) * 0.75 + g[k] * 0.8 - (k === 1 ? 0.3 : 0)), al = Math.hypot(...a), ln = 0.062 + r() * 0.05, e = g3(), A = a.map((v) => (v / al) * ln); let B = [e[1] * A[2] - e[2] * A[1], e[2] * A[0] - e[0] * A[2]]; const bl = Math.hypot(...B, e[0] * A[1] - e[1] * A[0]) || 1; B = B.map((v) => (v / bl) * ln * 0.2); if (A[0] * B[1] - A[1] * B[0] < 0) B = B.map((v) => -v); const u = r(); leaves.push([m[0] + t[0] * u, m[1] + t[1] * u, m[2] + t[2] * u, A[0], A[1], B[0], B[1]]); } }
  const { W: TW, H: TH, w: MW, h: MH, y0, split } = TREE, px = TW / MW, out = new OffscreenCanvas(TW * 3, TH), o = out.getContext("2d", { willReadFrequently: true }), im = o.createImageData(TW * 3, TH), S = 72;
  for (let k = 0; k < 3; k++) { const inL = (d) => (k === 0 ? d < split[0] : k === 1 ? d >= split[0] && d < split[1] : d >= split[1]); const c = new OffscreenCanvas(TW, TH), x = c.getContext("2d", { willReadFrequently: true }), sum = new Float32Array(TW * TH); x.lineCap = "round";
    for (let q = 0; q < S; q++) { const R = Math.sqrt((q + 0.5) / S) * 0.0047, th = q * 2.39996, ox = R * Math.cos(th), oy = R * Math.sin(th), X = (v, d) => (v + ox * d) * px, Y = (v, d) => TH - (v + oy * d - y0) * px;
      x.fillStyle = "#000"; x.fillRect(0, 0, TW, TH); x.fillStyle = x.strokeStyle = "#fff";
      for (let i = 1; i < node.length; i++) { const n = node[i].p; if (!inL(n[2])) continue; const m = node[node[i].a].p; x.lineWidth = 2 * rad(i) * px; x.beginPath(); x.moveTo(X(m[0], m[2]), Y(m[1], m[2])); x.lineTo(X(n[0], n[2]), Y(n[1], n[2])); x.stroke(); }
      x.beginPath(); for (const l of leaves) { if (!inL(l[2])) continue; const a = X(l[0], l[2]), b = Y(l[1], l[2]), e = l[3] * px, f = -l[4] * px, g = l[5] * px, h = -l[6] * px; x.moveTo(a, b); x.quadraticCurveTo(a + e * 0.45 + g * 2, b + f * 0.45 + h * 2, a + e, b + f); x.quadraticCurveTo(a + e * 0.45 - g * 2, b + f * 0.45 - h * 2, a, b); } x.fill("nonzero");
      const D = x.getImageData(0, 0, TW, TH).data; for (let i = 0; i < sum.length; i++) sum[i] += D[i * 4]; }
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { const t = ((TH - 1 - j) * TW * 3 + k * TW + i) * 4, e = Math.min(1, Math.min(i, TW - 1 - i) / 12); im.data[t] = im.data[t + 1] = im.data[t + 2] = (sum[j * TW + i] / S) * e + 0.5; im.data[t + 3] = 255; } }
  o.putImageData(im, 0, 0); return { data: await b64(out, "image/webp", 0.88), nodes: node.length, leaves: leaves.length };
};
// ---- light thrown up by water: rays bent by a small patch of real waves, gathered on a plane. One tile, repeats.
window.causticPng = async () => {
  const N = 512, K = 4, M = N * K, sum = new Float32Array(N * N), F = 0.0085; let s = 77; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647), wv = [];
  for (let i = 0; i < 34; i++) { const k = 2 + Math.floor(r() * 5.5), a = r() * 6.283, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k), l = Math.hypot(x, y); if (l < 1.5) { i--; continue; } wv.push([x * 6.28318, y * 6.28318, r() * 6.283, 0.33 / Math.pow(l, 1.25)]); }
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const u = (i + 0.5) / M, v = (j + 0.5) / M; let gx = 0, gy = 0; for (const [a, b, c, h] of wv) { const q = Math.cos(a * u + b * v + c) * h; gx += q * a; gy += q * b; }
    const x = (((u + gx * F) % 1) + 1) % 1 * N - 0.5, y = (((v + gy * F) % 1) + 1) % 1 * N - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, X = (x0 + N) % N, Y = (y0 + N) % N, X1 = (X + 1) % N, Y1 = (Y + 1) % N; sum[Y * N + X] += (1 - fx) * (1 - fy); sum[Y * N + X1] += fx * (1 - fy); sum[Y1 * N + X] += (1 - fx) * fy; sum[Y1 * N + X1] += fx * fy; }
  const c = new OffscreenCanvas(N, N), x = c.getContext("2d"), im = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const e = sum[i] / (K * K); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = Math.min(255, Math.sqrt(e / 6) * 255); im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return b64(c, "image/webp", 0.82);
};
window.ready = true;
