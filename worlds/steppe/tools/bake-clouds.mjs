// Offline cloud renderer (original code). Writes grey strips: [sunA, sunB, sunC, ambient, opacity] stacked.
//   node worlds/steppe/tools/bake-clouds.mjs cumulus|sheet [scale=1]
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const kind = process.argv[2] ?? "cumulus", scale = +(process.argv[3] ?? 1);
const [W, H, ELMAX] = kind === "cumulus" ? [6144 * scale, 1152 * scale, 36] : [4096 * scale, 1024 * scale, 50];
const b = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await b.newPage(); p.on("console", (m) => console.log(m.text()));
await p.goto("http://127.0.0.1:3217/catalog.html"); await p.setContent("<canvas></canvas>");
const N = `#version 300 es
precision highp float; precision highp sampler3D;
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }`;
const noiseFS = N + `
uniform float uZ; out vec4 o; in vec2 v;
vec3 g(vec3 i,float per){ return h33(mod(i,per)+vec3(7.,31.,57.))*2.-1.; }
float perlin(vec3 x,float per){ x*=per; vec3 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.); float r=0.;
 float n[8]; for(int k=0;k<8;k++){ vec3 c=vec3(k&1,(k>>1)&1,(k>>2)&1); n[k]=dot(g(i+c,per),f-c);} 
 return mix(mix(mix(n[0],n[1],u.x),mix(n[2],n[3],u.x),u.y),mix(mix(n[4],n[5],u.x),mix(n[6],n[7],u.x),u.y),u.z); }
float wor(vec3 x,float per){ x*=per; vec3 i=floor(x),f=fract(x); float d=9.; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){ vec3 o=vec3(a,b,c); vec3 q=h33(mod(i+o,per)+vec3(3.,17.,91.))+o-f; d=min(d,dot(q,q)); } return 1.-min(sqrt(d),1.); }
void main(){ vec3 x=vec3(v,uZ);
 float pf=0.,a=.5; for(int i=0;i<5;i++){ pf+=a*perlin(x,4.*pow(2.,float(i))); a*=.55; } pf=clamp(pf*.9+.5,0.,1.);
 float w1=wor(x,4.)*.62+wor(x,8.)*.26+wor(x,16.)*.12, w2=wor(x,8.)*.62+wor(x,16.)*.26+wor(x,32.)*.12, w3=wor(x,16.)*.6+wor(x,32.)*.28+wor(x,48.)*.12;
 o=vec4(clamp(mix(w1,1.,pf*.0)+ (pf-.5)*.9,0.,1.),w2,w3,pf); }`;
const cloudFS = N + `
uniform sampler3D uN; uniform vec2 uO,uS; uniform int uMode; uniform float uSeed; in vec2 v; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
const float PI=3.14159265;
#if KIND==0
const float Y0=1300., Y1=3100., SIG=.022;
float dens(vec3 q,bool fine){ float h=(q.y-Y0)/(Y1-Y0); if(h<0.||h>1.) return 0.;
 vec3 p=q+vec3(3100.,0.,900.);
 float big=texture(uN,vec3(p.zx/52000.,.77)).a, mid=texture(uN,vec3(p.xz/17000.,.37)).a;
 float cov=smoothstep(.30,.78,mid*.62+big*.38+texture(uN,vec3(p.xz/7000.,.11)).a*.22-.065);
 float top=mix(.10,1.,cov*cov);
 float prof=smoothstep(0.,.05,h)*(1.-smoothstep(top*.25,top,h));
 float s=texture(uN,p/4700.).r*.6+texture(uN,p/1900.).r*.4;
 float d=s*prof-(1.-cov*.78); d*=2.6; if(d<=0.) return 0.;
 if(fine){ vec3 c=vec3(texture(uN,p/1300.).a-.5,texture(uN,p.yzx/1500.).a-.5,texture(uN,p.zxy/1300.).a-.5)*190.;
  float e=texture(uN,(p+c)/980.).g*.55+texture(uN,(p+c)/370.).b*.45; d-=(1.-e)*mix(.75,.42,smoothstep(0.,.4,h))*exp(-d*1.1); }
 return clamp(d*1.5,0.,1.)*mix(.4,1.,smoothstep(0.,.5,h)); }
#else
const float Y0=5200., Y1=5700., SIG=.0019;
float dens(vec3 q,bool fine){ float h=(q.y-Y0)/(Y1-Y0); if(h<0.||h>1.) return 0.;
 vec3 p=q+vec3(9100.,0.,4700.); float ca=cos(.55),sa=sin(.55); p.xz=mat2(ca,sa,-sa,ca)*p.xz;
 vec2 w=vec2(texture(uN,vec3(p.xz/41000.,.2)).a,texture(uN,vec3(p.zx/37000.,.4)).a)-.5;
 vec2 r=p.xz+w*vec2(7000.,8000.);
 float cov=smoothstep(.36,.74,texture(uN,vec3(r/vec2(90000.,38000.),.61)).a*.65+texture(uN,vec3(r/vec2(38000.,15000.),.13)).a*.35);
 vec2 w2=vec2(texture(uN,vec3(p.xz/9000.,.7)).a-.5,texture(uN,vec3(p.zx/9000.,.3)).a-.5);
 vec2 z=r+w2*1500.+vec2(h*900.,h*300.);
 float s=texture(uN,vec3(z/vec2(21000.,5200.),h*.06+.5)).a*.5+texture(uN,vec3(z/vec2(9000.,2300.),h*.1+.2)).a*.3+texture(uN,vec3(z/vec2(3600.,1100.),h*.2+.9)).a*.2; s+=(texture(uN,vec3(z/vec2(5200.,520.),h*.3+.7)).a-.5)*.42;
 float cell=texture(uN,vec3(z/vec2(5200.,3800.),h*.15+.3)).g; float ripple=mix(1.,smoothstep(.2,.85,cell),smoothstep(.45,.9,texture(uN,vec3(r/52000.,.9)).a+.12)*.75);
 float prof=smoothstep(0.,.4,h)*smoothstep(1.,.5,h);
 float d=smoothstep(.34,.86,s*(.45+.75*cov)*1.25)*cov*prof*ripple;
 return d; }
#endif
float hg(float c,float g){ return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)/(4.*PI); }
float tau(vec3 q,vec3 l,float len,float j){ float t=0.,s=len/10.,x=s*j*.3,sum=0.; for(int i=0;i<9;i++){ float st=s*(.25+float(i)*.32); sum+=dens(q+l*(x+st*.5),i<5)*st; x+=st; } return sum*SIG; }
float lit(float t,float c){ float r=0.,a=1.,b=1.,k=1.; for(int i=0;i<4;i++){ r+=a*exp(-t*b)*mix(hg(c,-.18*k),hg(c,.72*k),.62); a*=.58; b*=.42; k*=.5; } return r*4.*PI; }
vec3 dirOf(float az,float el){ az*=PI/180.; el*=PI/180.; return vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); }
void main(){ vec2 uv=uO+v*uS; float az=mix(-100.,100.,uv.x), el=max(uv.y*ELM,.25);
 vec3 d=dirOf(az,el); float t0=Y0/d.y,t1=min(Y1/d.y,t0+22000.);
 vec3 LA=dirOf(-52.,16.),LB=dirOf(34.,40.),LC=dirOf(66.,5.);
 float cA=dot(d,LA),cB=dot(d,LB),cC=dot(d,LC); float n=240., st=(t1-t0)/n; float j=h33(vec3(gl_FragCoord.xy+uO*4096.,uSeed)).x;
 float T=1.; vec4 S=vec4(0.); float ds=0.,dw=0.;
 for(float i=0.;i<n;i++){ vec3 q=d*(t0+(i+j)*st); float dn=dens(q,true); if(dn>.002){ float a=1.-exp(-dn*SIG*st); float h=(q.y-Y0)/(Y1-Y0);
   vec4 L; L.x=lit(tau(q,LA,1500.,j),cA); L.y=lit(tau(q,LB,1500.,j),cB); L.z=lit(tau(q,LC,2600.,j),cC);
   L.w=exp(-tau(q,vec3(0.,1.,0.),900.,j)*.55)*.85+.15+ .12*(1.-h);
   S+=T*a*L; T*=1.-a; if(T<.004) break; } }
 o0=S; o1=vec4(1.-T,0.,0.,1.); }`;
const out = await p.evaluate(async ({ W, H, noiseFS, cloudFS, KIND, ELMAX }) => {
  const gl = document.querySelector("canvas").getContext("webgl2"); gl.getExtension("EXT_color_buffer_float");
  const VS = `#version 300 es
  out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,0.,1.); }`;
  const prog = (fs) => { const P = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(h)); gl.attachShader(P, h); } gl.linkProgram(P); return P; };
  const S = 128, n3 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, n3); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, S, S, S);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const pn = prog(noiseFS); gl.useProgram(pn); gl.viewport(0, 0, S, S);
  for (let z = 0; z < S; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, n3, 0, z); gl.uniform1f(gl.getUniformLocation(pn, "uZ"), (z + .5) / S); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  const pc = prog(cloudFS.replace("precision highp sampler3D;", "precision highp sampler3D;\n#define KIND " + KIND + "\n#define ELM " + ELMAX + ".0"));
  const TW = 128, TH = 64, tx = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TW, TH); return t; });
  gl.bindTexture(gl.TEXTURE_3D, n3); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  tx.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.useProgram(pc); gl.viewport(0, 0, TW, TH); const U = (n) => gl.getUniformLocation(pc, n);
  const full = new Float32Array(W * H * 5), a = new Float32Array(TW * TH * 4), c = new Float32Array(TW * TH * 4), PASS = 4;
  for (let y = 0; y < H; y += TH) { for (let x = 0; x < W; x += TW) { gl.uniform2f(U("uO"), x / W, y / H); gl.uniform2f(U("uS"), TW / W, TH / H);
      for (let s = 0; s < PASS; s++) { gl.uniform1f(U("uSeed"), s * 13.7 + 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, TW, TH, gl.RGBA, gl.FLOAT, a); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, TW, TH, gl.RGBA, gl.FLOAT, c);
        for (let j = 0; j < TH && y + j < H; j++) for (let i = 0; i < TW && x + i < W; i++) { const q = (H - 1 - y - j) * W + x + i, k = (j * TW + i) * 4; for (let m = 0; m < 4; m++) full[m * W * H + q] += a[k + m] / PASS; full[4 * W * H + q] += c[k] / PASS; } } }
    await new Promise((r) => setTimeout(r, 0)); }
  const mx = [0, 1, 2, 3, 4].map((m) => { let v = []; for (let i = 0; i < W * H; i += 7) v.push(full[m * W * H + i]); v.sort((p, q) => p - q); return v[Math.floor(v.length * .9995)]; });
  // store un-premultiplied light (light / opacity), sqrt encoded, so 8 bits are spent well
  const by = new Uint8Array(W * H * 5); const LM = [6, 4, 8, 1.3];
  for (let i = 0; i < W * H; i++) { const al = full[4 * W * H + i]; for (let m = 0; m < 4; m++) by[m * W * H + i] = Math.min(255, 255 * Math.sqrt(full[m * W * H + i] / Math.max(al, .02) / LM[m]) + .5); by[4 * W * H + i] = Math.min(255, al * 255 + .5); }
  // spread light outwards into empty pixels so filtering never pulls in black
  for (let m = 0; m < 4; m++) { let lv = [], w = W, h = H, v = new Float32Array(W * H), a = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { const al = by[4 * W * H + i] / 255; a[i] = al < .03 ? 0 : al; v[i] = by[m * W * H + i] * a[i]; }
    while (w >= 4 && h >= 2) { lv.push([w, h, v, a]); const w2 = w >> 1, h2 = h >> 1, v2 = new Float32Array(w2 * h2), a2 = new Float32Array(w2 * h2); for (let y = 0; y < h2 * 2; y++) for (let x = 0; x < w2 * 2; x++) { const q = (y >> 1) * w2 + (x >> 1); v2[q] += v[y * w + x]; a2[q] += a[y * w + x]; } v = v2; a = a2; w = w2; h = h2; }
    let [uw, uh, uv, ua] = lv.pop(); let up = uv.map((q, i) => q / Math.max(ua[i], 1e-3));
    while (lv.length) { const [w3, h3, v3, a3] = lv.pop(); const n = new Float32Array(w3 * h3); for (let y = 0; y < h3; y++) for (let x = 0; x < w3; x++) { const fx = Math.min(uw - 1.001, Math.max(0, x / 2 - .25)), fy = Math.min(uh - 1.001, Math.max(0, y / 2 - .25)), X = fx | 0, Y = fy | 0, tx = fx - X, ty = fy - Y; const q = Y * uw + X; const b = (up[q] * (1 - tx) + up[q + 1] * tx) * (1 - ty) + (up[q + uw] * (1 - tx) + up[q + uw + 1] * tx) * ty; const i = y * w3 + x, k = Math.min(1, a3[i] * 6); n[i] = b * (1 - k) + (a3[i] > 0 ? v3[i] / a3[i] : 0) * k; } up = n; uw = w3; uh = h3; }
    for (let i = 0; i < W * H; i++) by[m * W * H + i] = up[i]; }
  const pv = document.createElement("canvas"); pv.width = W / 2; pv.height = H / 2 * 3; const cx = pv.getContext("2d"), im = cx.createImageData(pv.width, pv.height);
  const Z = [[.20, .34, .56], [.09, .22, .50], [.16, .27, .44]], Hz = [[.85, .72, .58], [.62, .74, .86], [1.0, .62, .34]], SC = [[1.0, .78, .55], [1.0, .96, .88], [1.0, .55, .26]], SI = [.34, .42, .30], AM = [[.30, .36, .46], [.42, .52, .66], [.30, .32, .42]];
  for (let k = 0; k < 3; k++) for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) { const i = y * 2 * W + x * 2, el = (1 - y * 2 / H) * ELMAX, g = Math.exp(-el / 9), al = full[4 * W * H + i]; const j = ((k * H / 2 + y) * W / 2 + x) * 4; const fade = Math.exp(-Math.max(0, 7 - el) * .35);
    for (let c = 0; c < 3; c++) { const sky = Z[k][c] * (1 - g) + Hz[k][c] * g; const cl = full[k * W * H + i] * SC[k][c] * SI[k] + full[3 * W * H + i] * AM[k][c]; const v = sky * (1 - al * fade) + cl * fade; im.data[j + c] = 255 * Math.pow(1 - Math.exp(-v * 1.5), 1 / 2.2); } im.data[j + 3] = 255; }
  cx.putImageData(im, 0, 0); const pre = pv.toDataURL("image/jpeg", .9);
  let str = ""; const CH = 32768; for (let i = 0; i < by.length; i += CH) str += String.fromCharCode.apply(null, by.subarray(i, i + CH));
  return { pre, mx, data: btoa(str), err: gl.getError() };
}, { W, H, noiseFS, cloudFS, KIND: kind === "cumulus" ? 0 : 1, ELMAX });
await b.close(); console.log(kind, out.mx, "gl", out.err);
fs.mkdirSync("shots/steppe/bake", { recursive: true });
fs.writeFileSync(`shots/steppe/bake/${kind}-lit.jpg`, Buffer.from(out.pre.split(",")[1], "base64"));
const raw = `shots/steppe/bake/${kind}.gray`; fs.writeFileSync(raw, Buffer.from(out.data, "base64"));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", `${W}x${H * 5}`, "-i", raw, `shots/steppe/bake/${kind}.png`]);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `shots/steppe/bake/${kind}.png`, "-vf", "scale=2048:-1", "-q:v", "3", `shots/steppe/bake/${kind}-preview.jpg`]);
const o = `worlds/steppe/assets/${kind}`;
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `shots/steppe/bake/${kind}.png`, "-filter_complex", `[0]split=5[a][b][c][d][e];` + "abcde".split("").map((k, i) => `[${k}]crop=${W}:${H}:0:${i * H}[${k}1]`).join(";") + `;[e1]split[e2][e3];[b1][c1][a1]mergeplanes=0x001020:gbrp[s];[e2][d1][e3]mergeplanes=0x001020:gbrp[t]`,
  "-map", "[s]", "-pix_fmt", "yuvj444p", "-q:v", "3", `${o}-sun.jpg`, "-map", "[t]", "-pix_fmt", "yuvj444p", "-q:v", "3", `${o}-sky.jpg`]); // sun: R morning, G afternoon, B low sun. sky: G opacity, B sky light
