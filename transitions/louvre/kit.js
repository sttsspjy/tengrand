// Small raw-WebGL2 helper shared by the six material transitions (louvre, silk-sweep, page-fold, doorway, sun-shadow, ink).
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const span = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (t) => t * t * (3 - 2 * t);
export const smoother = (t) => t * t * t * (t * (6 * t - 15) + 10);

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

// A very small moving picture of a scene (its largest canvas or photo), so a material can catch that scene's light. Falls back to the flat page colour.
export function glimpse(gl, layer, ground, w = 48, h = 27) {
  const c = document.createElement("canvas"), mid = document.createElement("canvas"), x = c.getContext("2d"), m = mid.getContext("2d"), t = gl.createTexture(); c.width = w; c.height = h; mid.width = w * 4; mid.height = h * 4; m.imageSmoothingQuality = x.imageSmoothingQuality = "high"; let n = 0;
  gl.bindTexture(gl.TEXTURE_2D, t); for (const [e, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, e, v);
  const area = (e) => (e.tagName === "IMG" ? e.naturalWidth * e.naturalHeight : e.width * e.height), find = () => [...layer.querySelectorAll("canvas,img")].filter((e) => area(e) > 4e4 && getComputedStyle(e).display !== "none").sort((p, q) => area(q) - area(p))[0];
  let src = find();
  return { t, update(every = 8) {
    if (n++ % every) return;
    m.fillStyle = ground; m.fillRect(0, 0, mid.width, mid.height); src ??= find();
    if (src) try { const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, k = Math.max(mid.width / sw, mid.height / sh); m.drawImage(src, (mid.width - sw * k) / 2, (mid.height - sh * k) / 2, sw * k, sh * k); } catch { src = null; }
    x.drawImage(mid, 0, 0, w, h);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  } };
}

const images = new Map();
export function image(url) {
  if (!images.has(url)) images.set(url, new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }));
  return images.get(url);
}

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

// Compiles a transition's shaders once while the page is still reading its first scene. The browser keeps the result, so the real mount is instant.
// All transitions share one throwaway context, freed as soon as the last shader is done.
const jobs = []; let heating = false;
export function warm(pairs, ...pictures) {
  if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  jobs.push(...pairs); pictures.forEach(image); if (heating) return; heating = true;
  setTimeout(() => {
    const gl = document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance" }), par = gl?.getExtension("KHR_parallel_shader_compile"); if (!gl) return;
    let run = [];
    const step = () => {
      if (gl.isContextLost()) return;
      while (jobs.length) { const p = gl.createProgram(); jobs.shift().forEach((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }); gl.linkProgram(p); run.push(p); if (!par) break; }
      run = run.filter((p) => (par ? !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR) : (gl.getProgramParameter(p, gl.LINK_STATUS), false)));
      if (run.length || jobs.length) setTimeout(step, 50); else { heating = false; gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    };
    step();
  }, 60);
}

export function createGL(overlay, { depth = false, antialias = false, blend = "" } = {}) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = `position:absolute;inset:0;width:100%;height:100%;visibility:hidden;${blend ? `mix-blend-mode:${blend};` : ""}`;
  overlay.append(canvas);
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias, depth, stencil: false, powerPreference: "high-performance" });
  if (!gl) return { gl: null, canvas, ready: () => false, dispose: () => canvas.remove(), size() {}, show() {} };
  const par = gl.getExtension("KHR_parallel_shader_compile");
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const programs = [];
  let dead = false, late = false;
  const api = {
    gl, canvas, dpr: 1, w: 1, h: 1,
    program(vs, fs) {
      const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
      gl.linkProgram(p);
      const loc = new Map(); let checked = false;
      const e = {
        p,
        done: () => !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR),
        use() {
          if (!checked) { checked = true; if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) console.error(sh.map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(p)); }
          gl.useProgram(p); return e;
        },
        set(name, v, ...r) {
          let l = loc.get(name); if (l === undefined) loc.set(name, (l = gl.getUniformLocation(p, name))); if (!l) return e;
          if (typeof v === "number") { r.length ? gl[`uniform${r.length + 1}f`](l, v, ...r) : gl.uniform1f(l, v); }
          else if (v.length === 9) gl.uniformMatrix3fv(l, false, v); else if (v.length === 16) gl.uniformMatrix4fv(l, false, v);
          else gl[`uniform${v.length}fv`](l, v);
          return e;
        },
        ints(name, v) { const l = gl.getUniformLocation(p, name); if (l) gl.uniform1i(l, v); return e; },
        tex(name, unit, t, target = gl.TEXTURE_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); return e.ints(name, unit); },
      };
      programs.push(e); return e;
    },
    // True when every program has linked. While t is close to the start nothing is visible yet, so we can wait without blocking the page.
    ready: () => !dead && programs.every((p) => p.done()),
    // On a slow machine the shader may still be compiling when the visitor is already well into the move. Then this pass is a dissolve to the end, never a frozen page and a jump.
    gate(t) {
      if (t <= 0.0005 || t >= 0.9995) { late = false; return { live: false, mix: t < 0.5 ? 0 : 1 }; }
      if (!late && !api.ready()) { if (t > 0.14 && t < 0.86) late = true; else return { live: false, mix: t < 0.5 ? 0 : 1 }; }
      return { live: !late, mix: +smooth(span(t, 0.2, 0.8)).toFixed(4) };
    },
    texture(url, { srgb = false, flip = true } = {}) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));
      image(url).then((im) => { if (dead || !im) return; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
        gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); });
      return t;
    },
    target(w, h, { format = gl.RGBA8, filter = gl.LINEAR } = {}) {
      const tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const [k, v] of [["MIN_FILTER", filter], ["MAG_FILTER", filter], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v] ?? v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } };
    },
    size(w, h, cap = 1.5) { api.w = w; api.h = h; api.dpr = Math.min(devicePixelRatio || 1, cap); canvas.width = Math.round(w * api.dpr); canvas.height = Math.round(h * api.dpr); },
    begin() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | (depth ? gl.DEPTH_BUFFER_BIT : 0)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
    full() { gl.drawArrays(gl.TRIANGLES, 0, 3); },
    show(on) { const v = on ? "visible" : "hidden"; if (canvas.style.visibility !== v) canvas.style.visibility = v; },
    dispose() { if (dead) return; dead = true; gl.getExtension("WEBGL_lose_context")?.loseContext(); canvas.width = canvas.height = 1; canvas.remove(); },
  };
  return api;
}

// Styles this transition put on a layer, removed one by one on dispose. The player owns "visibility".
export function styler(...els) {
  const used = new Map(els.map((e) => [e, new Set()]));
  return {
    set(el, props) { for (const [k, v] of Object.entries(props)) { used.get(el).add(k); if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); } },
    clear() { for (const [el, keys] of used) for (const k of keys) el.style.removeProperty(k); keepOwn(els[0]?.parentNode); },
  };
}
// Right after dispose the player strips the whole style attribute from every layer, and with it the ink and ground colours some worlds keep there.
// So remember what the worlds had written, and put back whatever is missing before the frame is painted.
const OURS = new Set(["visibility", "z-index", "transform", "transform-origin", "clip-path", "opacity", "filter"]);
function keepOwn(stage) {
  if (!stage) return;
  const saved = [...stage.children].filter((e) => e.classList.contains("layer")).map((e) => [e, [...e.style].filter((k) => !OURS.has(k) && !k.startsWith("mask")).map((k) => [k, e.style.getPropertyValue(k), e.style.getPropertyPriority(k)])]);
  queueMicrotask(() => { for (const [e, list] of saved) for (const [k, v, p] of list) if (!e.style.getPropertyValue(k)) e.style.setProperty(k, v, p); });
}

// When WebGL is missing or the visitor asked for less motion: one calm dissolve.
export function calm(overlay, { a, b }) {
  const s = styler(a, b);
  return { seek(t) { s.set(a, { "z-index": "1" }); s.set(b, { "z-index": "2", opacity: String(+smooth(span(t, 0.2, 0.8)).toFixed(4)) }); }, resize() {}, dispose() { s.clear(); } };
}
