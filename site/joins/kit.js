// Shared by the five joins: colour, easing, layer styles, and the one WebGL surface that lies over both scenes.
import { clamp, lerp, span, smooth, smoother, picture } from "../util.js";
export { clamp, lerp, span, smooth, smoother };
// Slow, heavy departure and a long settle. k is where the fastest point sits.
export const heavy = (t, k = 0.42) => { t = clamp(t); const g = Math.log(0.5) / Math.log(k); return smoother(Math.pow(t, g)); };


// Any CSS colour to linear RGB.
const probe = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d", { willReadFrequently: true }) : null;
export function rgb(css, fallback = "#888") {
  probe.canvas.width = probe.canvas.height = 1;
  probe.fillStyle = fallback; probe.fillStyle = css ?? fallback;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
}
export const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const luma = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

const lab = ([r, g, b]) => { const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const unlab = ([L, a, b]) => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(v)); };
export const chroma = (c) => Math.hypot(lab(c)[1], lab(c)[2]);
export const hue = (c) => (Math.atan2(lab(c)[2], lab(c)[1]) * 180) / Math.PI;

const okL = (c) => lab(c)[0], apart = (a, b) => Math.abs(((hue(a) - hue(b) + 540) % 360) - 180);
const warmHue = (g) => hue(g) > -65 && hue(g) < 118;                 // pink, red, orange, yellow, brown
export const warmPage = (g, k = 0.02) => chroma(g) > k && warmHue(g);
// A page so strong and so warm that any tint of it looks cheap beside it (flat red, orange, yellow).
export const loud = (g) => chroma(g) > 0.17 && warmHue(g);
// Approved materials. A material is never a diluted page colour: it is one of these neutrals, or the page's own hue at full strength, painted darker.
export const STOCK = {
  graphite: "#34373b", charcoal: "#2a2b2e", iron: "#5b6066", steel: "#9ba1a6", stone: "#a59d91", bone: "#ddd8cd", plaster: "#d9d4ca", warmWhite: "#f1ede4", black: "#1d1e20",
};
export const painted = (g, k = 0.6) => g.map((v) => v * k ** 2.2);
// Picks the material that stands clear of both pages in lightness. paint: a deep, cool page colour may lend its own hue as paint.
export function material(names, gA, gB, { paint = 0, bias = {} } = {}) {
  const score = (c) => Math.min(Math.abs(okL(c) - okL(gA)), 0.3) + Math.min(Math.abs(okL(c) - okL(gB)), 0.3) - [gA, gB].reduce((x, g) => x + (chroma(c) > 0.04 && chroma(g) > 0.04 ? 0.25 * clamp((apart(c, g) - 40) / 60) : 0), 0);
  const list = names.map((n) => { const c = rgb(STOCK[n]); return [score(c) + (bias[n] ?? 0), c]; });
  if (paint) for (const g of [gB, gA]) if (chroma(g) > 0.09 && !warmHue(g) && !loud(gA) && !loud(gB)) list.push([score(painted(g, paint)) + 0.12, painted(g, paint)]);
  return list.sort((p, q) => q[0] - p[0])[0][1];
}
export const tinted = (c, g, k) => { const m = Math.max(...g, 1e-3), l = luma(c), t = g.map((v) => v / m), q = l / Math.max(0.05, luma(t)); return c.map((v, i) => lerp(v, Math.min(t[i] * q, 1), k)); };

// Mixes two colours in light and passes through a warm neutral when their hues disagree, so teal to red never turns purple.
export const through = (a, b, t) => {
  const m = mixc(a, b, t), l = luma(m), n = (c) => { const k = luma(c) + 0.02; return c.map((v) => v / k); }, p = n(a), q = n(b), d = Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 0.45), w = d * (4 * t * (1 - t)) ** 0.55 * 0.9;
  return m.map((v, i) => lerp(v, l * [1.06, 1, 0.92][i], w));
};
export const mixc = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));


export const FULL_VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0., 1.); }`;
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
out vec4 o;
float sat(float x){ return clamp(x,0.,1.); }
vec3 toS(vec3 c){ c = max(c, 0.); return mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-.055, step(.0031308, c)); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x), f.y); }
float dith(){ return (h12(gl_FragCoord.xy) + h12(gl_FragCoord.xy+71.7) - 1.)/255.; }
// Soft shoulder: colours keep their hue until they get close to white.
vec3 shoulder(vec3 c){ float m = max(c.r, max(c.g, c.b)); float s = .76; if (m <= s) return c; float n = 1. - (1.-s)*(1.-s)/(m + 1. - 2.*s); return mix(c*n/m, vec3(n), .35*sat((m-1.)*.5)); }
`;

// The second dialect: the turntable and the shutter are written against these names.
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

export const STAGE = `#version 300 es
precision highp float; precision highp sampler2D;
out vec4 outColor; uniform vec2 uRes;
${GLSL}`;

export class Overlay {
  constructor(stage) {
    const canvas = (this.canvas = document.createElement("canvas")); canvas.className = "overlay"; canvas.setAttribute("aria-hidden", "true"); stage.append(canvas);
    const gl = (this.gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" }));
    this.w = this.h = this.ratio = 1; this.on = false; this.quality = {}; if (!gl) return;
    this.par = gl.getExtension("KHR_parallel_shader_compile"); this.aniso = gl.getExtension("EXT_texture_filter_anisotropic"); gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear"); this.vao = gl.createVertexArray();
  }
  // share: the part of the usual resolution this join gets by with
  resize(w, h, share = 1) {
    const { gl, canvas, quality: q } = this; if (!gl) return; this.W = w; this.H = h;
    this.ratio = (q.weak ? 0.75 : Math.min(devicePixelRatio || 1, q.strong ? 1.5 : 1)) * share; const cw = Math.round(w * this.ratio), ch = Math.round(h * this.ratio);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } this.w = cw; this.h = ch;
  }
  program(vs, fs) {
    const { gl, par } = this, p = gl.createProgram(), loc = new Map(); let checked = false;
    const sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p);
    const at = (n) => { let l = loc.get(n); if (l === undefined) loc.set(n, (l = gl.getUniformLocation(p, n))); return l; };
    const e = {
      p, done: () => !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR),
      use() { if (!checked) { checked = true; if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) console.error(sh.map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(p)); } gl.useProgram(p); return e; },
      set(n, v) { const l = at(n); if (!l) return e; if (typeof v === "number") gl.uniform1f(l, v); else if (v.length === 9) gl.uniformMatrix3fv(l, false, v); else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); else gl[`uniform${v.length}fv`](l, v); return e; },
      all(o) { for (const n in o) e.set(n, o[n]); return e; },
      rows(n, v) { const l = at(n); if (l) gl.uniform4fv(l, v); return e; },
      tex(n, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); const l = at(n); if (l) gl.uniform1i(l, unit); return e; },
    };
    return e;
  }
  // Waits for the shaders without holding up the page.
  async linked(...programs) { while (!programs.every((p) => p.done())) await new Promise((r) => setTimeout(r, 30)); for (const p of programs) p.use(); }
  async texture(url, { flip = true, repeat = false, aniso = 8 } = {}) {
    const im = await picture(url), { gl } = this, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    const src = flip ? await createImageBitmap(im, { imageOrientation: "flipY", colorSpaceConversion: "none", premultiplyAlpha: "none" }) : im; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
    if (!repeat) for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); return t;
  }
  // A picture of a scene, taken once when a join starts: its canvas over its ground colour, mirrored to WebGL's way up.
  snapshot(t, layer, w, h) {
    const { gl } = this, src = layer.querySelector("canvas"); if (!src?.width) return; this.small ??= document.createElement("canvas"); const c = this.small; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext("2d", { alpha: false }); x.imageSmoothingQuality = "medium"; x.drawImage(src, 0, 0, w, h);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  }
  blank(w, h, srgb = false) { const { gl } = this, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h); for (const [e, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, e, v); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; }
  begin(clear = false) { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.vao); }
  full() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  // Draws once into a corner that is thrown away, so the driver has finished with the shader before it is needed.
  rehearse(p) { const { gl } = this; p.use(); this.begin(); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 2, 2); this.full(); gl.disable(gl.SCISSOR_TEST); }
  show(on) { if (this.on !== on) { this.on = on; this.canvas.style.visibility = on ? "visible" : "hidden"; } }
  dispose() { this.gl?.getExtension("WEBGL_lose_context")?.loseContext(); this.canvas.remove(); }
}

// Styles a join puts on the two scenes; clear() takes exactly those away again.
export function styler(...els) {
  const used = new Map(els.map((e) => [e, new Map()])); for (const e of els) { e.style.willChange = "transform, opacity"; }
  return {
    set(el, props) { const u = used.get(el); for (const k in props) { const v = String(props[k]); if (u.get(k) !== v) { u.set(k, v); el.style.setProperty(k, v); } } },
    clear() { for (const [el, keys] of used) { for (const k of keys.keys()) el.style.removeProperty(k); el.style.willChange = ""; } },
  };
}

// For visitors who ask for less motion, and when WebGL or a shader is not there: one calm dissolve.
export function dissolve({ a, b }) {
  const s = styler(a, b); s.set(a, { "z-index": 1 }); s.set(b, { "z-index": 2 });
  return { seek(t) { s.set(b, { opacity: smooth(span(t, 0.38, 0.62)).toFixed(4) }); }, end() { s.clear(); } };
}
