// Offline renderer for the still plates the transitions light at run time (hill, plaster wall).
// node transitions/set-b/bake/bake.mjs <scene>.glsl out.png --w=2400 --h=900 --n=32 [--D KEY=VALUE]   writes RGBA PNG (linear values, square root encoded)
import { chromium } from "playwright-core"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [src, out] = args.filter((a) => !a.startsWith("--")), W = +flag("w", 1600), H = +flag("h", 600), N = +flag("n", 16);
const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true }); let held = null; const t0 = Date.now();
while (!held) { for (let i = 0; i < 4 && !held; i++) { const f = path.join(locks, `s${i}`); try { if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs > 150000) fs.rmSync(f, { force: true }); fs.writeFileSync(f, String(process.pid), { flag: "wx" }); held = f; } catch {} } if (!held) await new Promise((r) => setTimeout(r, 400)); if (Date.now() - t0 > 480000) process.exit(1); }
process.on("exit", () => fs.rmSync(held, { force: true })); setTimeout(() => { console.log("timeout"); process.exit(1); }, 140000);
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] }), page = await br.newPage();
page.on("console", (c) => console.log(c.text().slice(0, 1500))); page.on("pageerror", (e) => console.log(String(e).slice(0, 1500)));
const defs = args.filter((a) => a.startsWith("--D=")).map((a) => `#define ${a.slice(4).replace("=", " ")}`).join("\n");
const url = await page.evaluate(async ([frag, defs, W, H, N]) => {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const gl = c.getContext("webgl2", { preserveDrawingBuffer: true, premultipliedAlpha: false, alpha: true }); gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend");
  const head = `#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;out vec4 o;uniform vec2 uRes;uniform float uI,uN;\n${defs}\n`;
  const lib = `const float PI=3.14159265;float sat(float x){return clamp(x,0.,1.);}
uint uh(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v.x^v.y;}
float hash(vec2 p){return float(uh(uvec2(ivec2(p)))>>8u)/16777216.;}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*vn(p);p=mat2(.8,.6,-.6,.8)*p*2.03+17.;a*=.5;}return s;}\n`;
  const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const prog = (f) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, `#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const P = prog(head + lib + frag), Q = prog(head + `uniform sampler2D uT;void main(){vec4 c=texelFetch(uT,ivec2(gl_FragCoord.xy),0)/uN;o=sqrt(clamp(c,0.,1.));}`);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.viewport(0, 0, W, H); gl.useProgram(P); const u = (n) => gl.getUniformLocation(P, n); gl.uniform2f(u("uRes"), W, H); gl.uniform1f(u("uN"), N);
  const T = 400, px = new Uint8Array(4);
  for (let i = 0; i < N; i++) { gl.uniform1f(u("uI"), i); for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) { gl.scissor(x, y, T, T); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } if (i % 4 === 3) { gl.finish(); await new Promise((r) => setTimeout(r)); } }
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(Q); gl.uniform1f(gl.getUniformLocation(Q, "uN"), N); gl.drawArrays(gl.TRIANGLES, 0, 3); console.log("gl error", gl.getError());
  return c.toDataURL("image/png");
}, [fs.readFileSync(src, "utf8"), defs, W, H, N]);
fs.writeFileSync(out, Buffer.from(url.split(",")[1], "base64")); await br.close(); console.log("ok", Date.now() - t0); process.exit(0);
