// Small WebGL2 renderer for cut photographs: sky, layers, birds, star trails, lighthouse beam.
// All colour maths happens on display values, the way a photograph is graded.
const COMMON = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr, uSeed;
const vec3 W3 = vec3(.2126, .7152, .0722);
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x), f.y); }
struct Grade { vec4 a; vec4 b; }; // a: exposure, saturation, tone amount, contrast   b: tint rgb, lift
uniform vec3 uS, uM, uH;
vec3 tone(float l){ vec3 lo = mix(uS, uM, smoothstep(0., 1., l*2.)*.35 + l*2.*.65), hi = mix(uM, uH, l*2.-1.); return l < .5 ? lo : hi; }
vec3 grade(vec3 c, Grade g){
  c = c * g.a.x * g.b.rgb;
  c = c / (1. + max(c - .82, 0.) * .9);
  float l = clamp(dot(c, W3), 0., 1.);
  c = mix(vec3(l), c, g.a.y);
  c = mix(c, tone(l), g.a.z);
  c += g.a.w * c * (1. - c) * (2.*c - 1.);
  return clamp(c + g.b.w, 0., 1.);
}
// one film grain for every photograph, plus one step of dither so no sky ever bands
vec3 grain(vec3 c){
  vec2 p = gl_FragCoord.xy; float s = uSeed;
  float n = h12(p + s*17.3) + h12(p*1.37 + 41.7 + s*9.1) - 1.;
  float l = dot(c, W3);
  c += n * (.0042 + .030 * sqrt(max(l,0.)) * (1. - l) * .7);
  return c + (vec3(h12(p+3.1+s), h12(p+7.7+s), h12(p+13.9+s)) - .5) / 255.;
}`;
const QUAD = /* glsl */ `#version 300 es
precision highp float;
const vec2 P[4] = vec2[4](vec2(-1,-1), vec2(1,-1), vec2(-1,1), vec2(1,1));
void main(){ gl_Position = vec4(P[gl_VertexID], 0., 1.); }`;

const SKY = COMMON + /* glsl */ `
uniform sampler2D uA, uB; uniform vec4 uMapA, uMapB; // uv = xy + screen * zw
uniform float uMix, uTime; uniform vec2 uFlow, uTop; // flow per sky, darkening of the zenith per sky
uniform Grade uGA, uGB; uniform vec4 uAfterA, uAfterB; uniform vec2 uHor; // afterglow: colour, height; horizon line of each picture
out vec4 o;
vec3 tap(sampler2D t, vec2 uv){ vec2 e = 1.4 / vec2(textureSize(t, 0)); // spread taps give values between 8-bit steps
  return .28*texture(t, uv).rgb + .18*(texture(t, uv+vec2(e.x,.4*e.y)).rgb + texture(t, uv+vec2(-.4*e.x,e.y)).rgb + texture(t, uv-vec2(e.x,.4*e.y)).rgb + texture(t, uv-vec2(-.4*e.x,e.y)).rgb); }
vec3 sky(sampler2D t, vec2 uv, float flow, float y){
  if (flow < .0005) return tap(t, uv);
  // clouds drift: two phases of the same picture, nearer the horizon they move less
  float sp = flow * (1. - .75*smoothstep(.1, .85, y)); float p0 = fract(uTime / 90.), p1 = fract(uTime / 90. + .5);
  vec3 a = tap(t, uv + vec2(sp*(p0-.5), 0.)), b = tap(t, uv + vec2(sp*(p1-.5), 0.));
  return mix(a, b, abs(p0*2.-1.));
}
vec3 after(vec3 c, vec4 a, float hy, float y){ float d = (hy - y) / a.w; return 1. - (1. - c) * (1. - a.rgb * (d > 0. ? exp(-d*1.1 - d*d*.25) : 1.)); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes;
  float m = smoothstep(0., 1., clamp(uMix*1.5 - .5*(1.-s.y), 0., 1.)); // the next hour starts at the horizon
  vec3 c = vec3(0.);
  if (m < .999){ vec3 a = grade(sky(uA, uMapA.xy + s*uMapA.zw, uFlow.x, s.y), uGA); a *= 1. - uTop.x*pow(1.-s.y, 1.6); a = after(a, uAfterA, uHor.x, s.y); c += a*(1.-m); }
  if (m > .001){ vec3 b = grade(sky(uB, uMapB.xy + s*uMapB.zw, uFlow.y, s.y), uGB); b *= 1. - uTop.y*pow(1.-s.y, 1.6); b = after(b, uAfterB, uHor.y, s.y); c += b*m; }
  o = vec4(grain(c), 1.);
}`;

const LAYER_V = /* glsl */ `#version 300 es
precision highp float;
const vec2 P[4] = vec2[4](vec2(0,0), vec2(1,0), vec2(0,1), vec2(1,1));
uniform vec4 uBox, uUv, uView; uniform vec3 uRot, uSq; uniform vec2 uCss; // uSq: squeeze along and across an axis, for a head turning in depth; // view: anchor img xy -> screen px, scale
uniform float uScale; out vec2 vUv, vImg, vPx;
void main(){ vec2 q = P[gl_VertexID], i = uBox.xy + q*uBox.zw; vUv = uUv.xy + q*uUv.zw; vImg = i;
  float c = cos(uRot.x), s = sin(uRot.x), cb = cos(uSq.z), sb = sin(uSq.z); vec2 d = i - uRot.yz; d = vec2(cb*d.x + sb*d.y, cb*d.y - sb*d.x) * uSq.xy; d = vec2(cb*d.x - sb*d.y, sb*d.x + cb*d.y); i = uRot.yz + vec2(c*d.x - s*d.y, s*d.x + c*d.y);
  vec2 px = uView.zw + (i - uView.xy)*uScale; vPx = px; gl_Position = vec4(px/uCss*vec2(2,-2) + vec2(-1,1), 0., 1.); }`;
const LAYER = COMMON + /* glsl */ `
in vec2 vUv, vImg, vPx; uniform sampler2D uT, uE; uniform Grade uG; uniform float uAlpha, uTime; uniform int uMode; uniform vec3 uGain;
uniform vec4 uSeam; // x px, softness px, side (1: keep right, -1: keep left, 0: off)
uniform vec4 uEBox, uFx; uniform vec3 uLight; uniform vec4 uLamp, uLamp2; uniform vec2 uCam;
out vec4 o;
void main(){
  vec2 uv = vUv; float a = uAlpha, shine = 0.;
  if (uMode == 3){ // sea: long slow swell, finer towards the horizon
    float dep = max(vImg.y - 1249., 2.), per = 1. / dep;
    float n = vnoise(vec2(vImg.x*.9*per*6. + uTime*.10, 900.*per*9. - uTime*.22)), n2 = vnoise(vec2(vImg.x*per*2.2 - uTime*.07, 900.*per*4. + uTime*.13));
    uv.x += (n - .5) * .0016 * uFx.x; uv.y += (n2 - .5) * .0035 * uFx.x * smoothstep(0., 160., dep);
    shine = (n*n2 - .25) * .10 * uFx.x * smoothstep(0., 40., dep);
  }
  vec4 t = texture(uT, uv, -.6);
  if (uSeam.z != 0.) a *= smoothstep(-uSeam.y, uSeam.y, (vPx.x - uSeam.x) * uSeam.z);
  if (t.a * a < .004) discard;
  vec3 raw = t.rgb / t.a * uGain;
  if (uMode == 5){ // silo at night: a round wall, one soft light low in the west, the far side almost gone
    float n = clamp((vImg.x - 1218.) / 1382. * 2. - 1., -1., 1.), dif = max(n*.95 + sqrt(1. - n*n)*.31, 0.), l0 = dot(raw, W3);
    raw = mix(vec3(l0), raw, .42) * (vec3(.30,.36,.50)*(.55 + .45*(1. - abs(n)))*uFx.y + vec3(.66,.80,1.06) * pow(dif, 2.6) * uFx.x);
  } else if (uMode == 6) raw *= uFx.x * (1. + uFx.y * (fract(vUv.x*4.) - .5)); // dish heads: the light slides over them as they turn
  vec3 c = grade(raw * (1. + shine), uG);
  if (uMode == 3) c = 1. - (1. - c) * (1. - uLight * (exp(-max(vImg.y - 1249., 0.) / 90.) * .8 + shine * 2.2 + .06));
  if (uMode == 1 || uMode == 2){ // windows light one after another, pane by pane; the map holds glass, order and the light in each room
    vec2 q = (vImg - uEBox.xy) / uEBox.zw; vec3 e = texture(uE, q).rgb; float inb = step(0., q.x)*step(q.x, 1.)*step(0., q.y)*step(q.y, 1.);
    float on = smoothstep(0., .09, uFx.x*1.09 - e.g) * inb;
    c = mix(c, uLight * mix(vec3(1.), vec3(1., .93, .84), 1. - e.b) * e.b * uFx.y, e.r * on);
    c += uLight * raw * e.b * on * (1. - e.r) * uFx.z;
  } else if (uMode == 4){ // shore: lamp level and the beam passing over the sand
    vec2 d = vImg - uFx.zw; float r = length(d);
    float lampy = exp(-r*r / 5200.), lit = mix(1., uFx.y, lampy);
    c *= lit;
    float yp = vPx.y - uCam.y;
    if (yp > uLamp.w){ float Z = uLamp.w / yp, X = (vPx.x - uCam.x) / uLamp.z * Z; vec2 g = vec2(X - uLamp.x/uLamp.z, 1. - Z);
      float az = atan(g.y, g.x), k = 0., dd = length(g);
      for (int i = 0; i < 2; i++){ float df = az - uLamp2.x - float(i)*3.14159265; df = atan(sin(df), cos(df)); k += exp(-df*df / (uLamp2.z*1.5)) * (i == 0 ? 1. : .5); }
      c += (raw*.8 + dot(raw, W3)*.5) * uLight * k * uFx.x * 3. * exp(-dd*.7) * smoothstep(0., 30., yp - uLamp.w); }
  }
  c = grain(c); a *= t.a; o = vec4(c*a, a);
}`;

const BEAM = COMMON + /* glsl */ `
uniform vec2 uCam; uniform vec4 uLamp, uLamp2; uniform vec3 uLight; uniform float uAmt, uHalo; uniform vec2 uL; uniform float uTime;
out vec4 o;
void main(){ // two opposite beams: a real direction in space, seen in perspective
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr, d = p - uL; float sum = 0.;
  for (int i = 0; i < 2; i++){
    float f = uLamp2.x + float(i)*3.14159265, c = cos(f), s = sin(f);
    vec2 v = vec2(c + uLamp.x/uLamp.z*s, uLamp.y/uLamp.z*s); float n = max(length(v), .012); vec2 e = vec2(v.x, -v.y) / n;
    float r = dot(d, e) / uLamp.z; if (r <= 0.) continue;
    float t = r / max(n - r*(-s), .0001); if (s < 0. && r > n / -s * .985) continue; // far beams end at their vanishing point
    t = r / max(n + r*s, .0001);
    float z = max(1. - t*s, .05), w = (.0035 + t*.034) / z, q = abs(d.x*e.y - d.y*e.x) / uLamp.z / w;
    sum += exp(-q*q*1.6) * exp(-t*1.15) * smoothstep(0., .035, t) / (1. + t*9.) / mix(1., n, .75) * (i == 0 ? 1. : .5);
  }
  float r2 = length(d) / uLamp.z; float halo = exp(-r2*62.)*1.05 + exp(-r2*20.)*.30 + exp(-r2*6.)*.07;
  float flash = pow(abs(sin(uLamp2.x)), 24.); halo *= .62 + .62*flash;
  float mist = .72 + .5*vnoise(p*.006 + vec2(uTime*.03, 0.)) ;
  vec3 col = (mix(vec3(.80,.90,1.), uLight, clamp(sum*2.6, 0., 1.)) * sum * mist * 1.15) * uAmt + uLight * halo * uHalo;
  o = vec4(col + (h12(gl_FragCoord.xy + uSeed) - .5) / 180. * min(sum*6., 1.), 0.);
}`;

const TRAIL_V = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aS; // radius, angle, brightness, tint
uniform vec2 uCss, uPole; uniform float uArc, uTurn, uDpr, uGain; uniform vec4 uFade; out vec3 vC; out float vE;
void main(){
  int seg = gl_VertexID / 2; float side = float(gl_VertexID % 2)*2. - 1., k = float(seg) / 20.;
  float a = aS.y + uTurn + (k - .5) * uArc, wd = (.5 + aS.z*.55) ;
  vec2 n = vec2(cos(a), sin(a)), p = uPole + n * aS.x + n * side * wd;
  float tiny = max(0., 1. - uArc * aS.x / 3.); p += vec2(-n.y, n.x) * (k - .5) * 2.4 * tiny; // a still star keeps its size
  vE = side; float up = smoothstep(uFade.x, uFade.y, p.y), sidew = mix(uFade.w, 1., smoothstep(uFade.z, uFade.z - uCss.x*.22, p.x));
  if (uFade.z < 0.) sidew = mix(uFade.w, 1., smoothstep(-uFade.z, -uFade.z + uCss.x*.22, p.x));
  float fine = mix(1., .55, smoothstep(0., .25, uArc));
  vC = mix(vec3(.80,.88,1.), vec3(1.,.90,.76), aS.w) * aS.z * uGain * (1.-up) * sidew * fine;
  gl_Position = vec4(p/uCss*vec2(2,-2) + vec2(-1,1), 0., 1.);
}`;
const TRAIL = /* glsl */ `#version 300 es
precision highp float; in vec3 vC; in float vE; out vec4 o; void main(){ o = vec4(vC * (1. - vE*vE*vE*vE*.6), 0.); }`;

const BIRD_V = /* glsl */ `#version 300 es
precision highp float; const vec2 P[4] = vec2[4](vec2(-1,-1), vec2(1,-1), vec2(-1,1), vec2(1,1));
layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; // xy px, size, alpha / cell, flap, mirror, tilt
uniform vec2 uCss; out vec2 vUv; out float vA;
void main(){ vec2 q = P[gl_VertexID]; vUv = vec2((aQ.x + (q.x*aQ.z*.5 + .5)) / 8., q.y*.5 + .5); vA = aP.w;
  vec2 d = vec2(q.x, q.y * aQ.y) * aP.z; float c = cos(aQ.w), s = sin(aQ.w); d = vec2(c*d.x - s*d.y, s*d.x + c*d.y);
  gl_Position = vec4((aP.xy + d)/uCss*vec2(2,-2) + vec2(-1,1), 0., 1.); }`;
const BIRD = /* glsl */ `#version 300 es
precision highp float; in vec2 vUv; in float vA; uniform sampler2D uT; uniform vec3 uInk; out vec4 o;
void main(){ float a = texture(uT, vUv, -.8).a * vA; o = vec4(uInk*a, a); }`;

export function createStage(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance", premultipliedAlpha: true });
  if (!gl) throw new Error("WebGL2 is not available");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const progs = {}, textures = {}, buffers = [];
  let W = 1, H = 1, dpr = 1, seed = 0, tones = null;
  const sources = { sky: [QUAD, SKY], layer: [LAYER_V, LAYER], beam: [QUAD, BEAM], trail: [TRAIL_V, TRAIL], bird: [BIRD_V, BIRD] };
  for (const [k, [v, f]] of Object.entries(sources)) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p["s" + type] = s; }
    gl.linkProgram(p); progs[k] = { p, u: {} };
  }
  const par = gl.getExtension("KHR_parallel_shader_compile");
  async function compiled() {
    for (const [k, o] of Object.entries(progs)) {
      while (par && !gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8));
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error(`${k}: ${gl.getProgramInfoLog(o.p)} ${gl.getShaderInfoLog(o.p["s" + gl.VERTEX_SHADER])} ${gl.getShaderInfoLog(o.p["s" + gl.FRAGMENT_SHADER])}`);
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i); o.u[a.name] = { l: gl.getUniformLocation(o.p, a.name), t: a.type }; }
    }
  }
  async function load(name, url, { mips = true, mirror = false } = {}) {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: "premultiply", colorSpaceConversion: "none" });
    if (gl.isContextLost()) return;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    const wrap = mirror ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 2);
    textures[name] = { t, w: bmp.width, h: bmp.height }; bmp.close();
  }
  const set = (o, name, v) => {
    const u = o.u[name]; if (!u || v == null) return;
    if (u.t === gl.FLOAT) gl.uniform1f(u.l, v); else if (u.t === gl.FLOAT_VEC2) gl.uniform2fv(u.l, v); else if (u.t === gl.FLOAT_VEC3) gl.uniform3fv(u.l, v); else if (u.t === gl.FLOAT_VEC4) gl.uniform4fv(u.l, v); else gl.uniform1i(u.l, v);
  };
  const use = (k, vals) => {
    const o = progs[k]; gl.useProgram(o.p); set(o, "uRes", [canvas.width, canvas.height]); set(o, "uDpr", dpr); set(o, "uSeed", seed); set(o, "uCss", [W, H]);
    if (tones) { set(o, "uS", tones[0]); set(o, "uM", tones[1]); set(o, "uH", tones[2]); }
    for (const n in vals) set(o, n, vals[n]);
    return o;
  };
  const bind = (unit, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, textures[name]?.t ?? null); };
  const empty = gl.createVertexArray();
  const inst = (attrs) => { const vao = gl.createVertexArray(), b = gl.createBuffer(); buffers.push(b); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < attrs; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, attrs * 16, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { vao, b, n: 0 }; };
  const stars = inst(1), birds = inst(2);
  return {
    gl, textures, compiled, load,
    resize(w, h, ratio) { W = w; H = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); },
    begin(s, t) { seed = s; tones = t; gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.bindVertexArray(empty); },
    sky(a, b, vals) { gl.disable(gl.BLEND); bind(0, a); bind(1, b); use("sky", { uA: 0, uB: 1, ...vals }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); },
    layer(tex, vals, extra) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(empty); bind(0, tex); bind(1, extra ?? tex); use("layer", { uT: 0, uE: 1, uUv: [0, 0, 1, 1], uRot: [0, 0, 0], uSq: [1, 1, 0], uGain: [1, 1, 1], uSeam: [0, 1, 0, 0], uMode: 0, uAlpha: 1, uFx: [0, 0, 0, 0], ...vals }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    beam(vals) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.bindVertexArray(empty); use("beam", vals); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    setStars(data) { gl.bindBuffer(gl.ARRAY_BUFFER, stars.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); stars.n = data.length / 4; },
    trails(vals) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.bindVertexArray(stars.vao); use("trail", vals); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 42, stars.n); gl.bindVertexArray(empty); },
    birds(data, ink) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(birds.vao); gl.bindBuffer(gl.ARRAY_BUFFER, birds.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); bind(0, "birds"); use("bird", { uT: 0, uInk: ink }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / 8); gl.bindVertexArray(empty); },
    dispose() {
      for (const k in textures) gl.deleteTexture(textures[k].t);
      for (const b of buffers) gl.deleteBuffer(b);
      for (const k in progs) gl.deleteProgram(progs[k].p);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
