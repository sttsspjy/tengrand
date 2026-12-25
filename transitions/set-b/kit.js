// Small shared kit for the six camera and stage transitions: colour, easing, one-pass WebGL2 canvas, layer styles.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const span = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const smoother = (t) => ((t = clamp(t)), t * t * t * (t * (t * 6 - 15) + 10));
// Slow, heavy departure and a long settle. k is where the fastest point sits.
export const heavy = (t, k = 0.42) => { t = clamp(t); const g = Math.log(0.5) / Math.log(k); return smoother(Math.pow(t, g)); };

export function linear(css) {
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#888"; x.fillStyle = css || "#888"; x.fillRect(0, 0, 1, 1);
  return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => ((v /= 255), v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
}
export const luma = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
// Mixes two colours in light and passes through a warm neutral when their hues disagree, so teal to red never turns purple.
export const through = (a, b, t) => {
  const m = mixc(a, b, t), l = luma(m), n = (c) => { const k = luma(c) + 0.02; return c.map((v) => v / k); }, p = n(a), q = n(b), d = Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 0.45), w = d * (4 * t * (1 - t)) ** 0.55 * 0.9;
  return m.map((v, i) => lerp(v, l * [1.06, 1, 0.92][i], w));
};
export const mixc = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

// Remembers only the inline properties a transition touches and gives them back.
export function styler(...els) {
  const saved = new Map(els.map((e) => [e, new Map()]));
  return {
    set(el, props) {
      const s = saved.get(el);
      for (const k in props) { if (!s.has(k)) s.set(k, el.style.getPropertyValue(k)); if (el.style.getPropertyValue(k) !== String(props[k])) props[k] === "" ? el.style.removeProperty(k) : el.style.setProperty(k, props[k]); }
    },
    restore() {
      for (const [el, s] of saved) for (const [k, v] of s) v ? el.style.setProperty(k, v) : el.style.removeProperty(k);
      // player.js clears the whole style attribute of every layer right after dispose(); worlds keep their ink and ground there. Put back what went missing, before the next paint.
      const keep = [...saved.keys()].map((el) => [el, [...el.style].map((k) => [k, el.style.getPropertyValue(k), el.style.getPropertyPriority(k)])]);
      queueMicrotask(() => { for (const [el, own] of keep) for (const [k, v, p] of own) if (!el.style.getPropertyValue(k)) el.style.setProperty(k, v, p); });
    },
  };
}

// For visitors who ask for less motion, shared by all six: the light goes down, the scenes change places in the dark, the light comes back. Nothing turns, slides or scales.
export function calm(overlay, { a, b }) {
  const S = styler(a, b), dark = document.createElement("div"); dark.style.cssText = "position:absolute;inset:0;background:#000;opacity:0;pointer-events:none"; overlay.append(dark);
  S.set(a, { "z-index": 1, opacity: 1 }); S.set(b, { "z-index": 2, opacity: 0 });
  return {
    seek(t) { dark.style.opacity = (smooth(span(t, 0, 0.45)) * (1 - smooth(span(t, 0.55, 1)))).toFixed(4); S.set(b, { opacity: smooth(span(t, 0.46, 0.54)).toFixed(4) }); },
    resize() {}, dispose() { S.restore(); dark.remove(); },
  };
}

export const GLSL = /* glsl */ `
const float PI = 3.14159265;
float sat(float x){ return clamp(x, 0., 1.); }
vec3 srgb(vec3 c){ c = max(c, 0.); return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
vec3 film(vec3 c){ return c * (1. + c*.16) / (1. + c*.62); }        // gentle shoulder: 1 stays near .72
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
float dither(vec2 p){ return (hash(p) + hash(p + 71.7) - 1.) / 255.; }
vec4 paint(vec3 lin, float a){ return vec4((srgb(film(lin)) + dither(gl_FragCoord.xy)) * a, a); }   // premultiplied for the page
`;

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p*2. - 1., 0., 1.); }`;

// One canvas, one context. passes: { name: fragmentSource }. Compiles in the background; the first call that needs it waits.
export function glCanvas(overlay, passes, { maxRatio = 1.5, scale = 1 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0";
  overlay.append(canvas);
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const par = gl.getExtension("KHR_parallel_shader_compile");
  const lose = gl.getExtension("WEBGL_lose_context");
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const vs = shader(gl.VERTEX_SHADER, VERT), progs = {}, textures = new Set();
  for (const k in passes) { const p = gl.createProgram(), fs = shader(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;\nprecision highp sampler2D;\nout vec4 outColor;\nuniform vec2 uRes;\n${GLSL}\n${passes[k]}`); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); progs[k] = { p, fs, u: null }; }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const isDone = () => Object.values(progs).every((q) => q.u || !par || gl.getProgramParameter(q.p, par.COMPLETION_STATUS_KHR));
  const use = (k) => {
    const q = progs[k];
    if (!q.u) {
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(`${k}: ${gl.getShaderInfoLog(q.fs) || gl.getProgramInfoLog(q.p)}`);
      q.u = {}; for (let i = 0, n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(q.p, i), nm = a.name.replace("[0]", ""); q.u[nm] = { loc: gl.getUniformLocation(q.p, a.name), type: a.type, array: a.size > 1 }; }
    }
    gl.useProgram(q.p); return q;
  };
  const apply = (q, vals) => {
    let unit = 0;
    for (const k in vals) {
      const u = q.u[k]; if (!u) continue; const v = vals[k];
      if (u.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.loc, unit++); }
      else if (u.type === gl.FLOAT) u.array ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v);
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, v);
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, v);
      else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, v);
      else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.loc, false, v);
      else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.loc, false, v);
    }
  };
  const k = {
    gl, canvas, isDone, w: 1, h: 1, ratio: 1,
    resize(w, h) { k.ratio = Math.min(devicePixelRatio || 1, maxRatio) * scale; k.w = Math.max(1, Math.round(w * k.ratio)); k.h = Math.max(1, Math.round(h * k.ratio)); if (canvas.width !== k.w || canvas.height !== k.h) { canvas.width = k.w; canvas.height = k.h; } },
    draw(name, vals, target = null, tw = k.w, th = k.h) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, tw, th);
      const q = use(name); apply(q, { uRes: [tw, th], ...vals }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    show(v) { v = String(v); if (canvas.style.opacity !== v) canvas.style.opacity = v; },
    texture({ w, h, repeat, linear: lin = true, mips = false, internal = gl.RGBA8, format = gl.RGBA, type = gl.UNSIGNED_BYTE, data = null, source = null } = {}) {
      const t = gl.createTexture(); textures.add(t); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : lin ? gl.LINEAR : gl.NEAREST);
      if (source) gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, type, source); else gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
      if (mips) { gl.generateMipmap(gl.TEXTURE_2D); const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an && repeat) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
      return t;
    },
    upload(t, source, mips) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); if (mips) gl.generateMipmap(gl.TEXTURE_2D); },
    freeTexture(t) { gl.deleteTexture(t); textures.delete(t); },
    dispose() { for (const t of textures) gl.deleteTexture(t); for (const q of Object.values(progs)) { gl.deleteProgram(q.p); gl.deleteShader(q.fs); } gl.deleteShader(vs); gl.deleteVertexArray(vao); lose?.loseContext(); canvas.remove(); },
  };
  return k;
}

// Material picture, fetched when the module loads so it is ready long before the transition.
export function material(url) { const m = { bitmap: null }; m.ready = fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: "none" })).then((b) => (m.bitmap = b)).catch(() => null); return m; }
