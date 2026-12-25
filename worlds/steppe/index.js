import * as THREE from "three";
import "@fontsource-variable/albert-sans/wght.css";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { FULL_VS } from "./glsl.js";
import { createLand } from "./land.js";
import { createGrass } from "./grass.js";
import { createSky } from "./sky.js";
import * as T from "./things.js";
import { createMist } from "./mist.js";
import { HOLD, STOPS, NAME, SEASONS, cameraTracks, hourTracks, track } from "./story.js";

const concrete = new URL("../../assets/mat/concrete_smooth/color.jpg", import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rad = Math.PI / 180, dirOf = (az, el, o) => o.set(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad));

const palettes = [
  { id: "autumn", name: "Dry gold", ground: "#8a9cab", ink: "#f6f1e6", accent: "#c8a462" },
  { id: "summer", name: "Early summer", ground: "#7d9ab4", ink: "#f4f3ee", accent: "#a49a58" },
  { id: "snow", name: "Snow", ground: "#93a9bf", ink: "#f5f7fa", accent: "#bfa878" },
];
const dark = { ground: "#a4c8e0", ink: "#14222e" };

// Colours are kept as chosen up to a soft shoulder; a little contrast, fine grain, and dither against banding.
const FINAL = /* glsl */`
precision highp float; uniform sampler2D uSrc,uMistT; uniform vec2 uRes; uniform float uSeed,uMistOn;
float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
bool bad(vec3 c){ uvec3 b=floatBitsToUint(c)&uvec3(0x7f800000u); return any(equal(b,uvec3(0x7f800000u))); }
void main(){ vec2 uv=gl_FragCoord.xy/uRes; vec3 c=texelFetch(uSrc,ivec2(gl_FragCoord.xy),0).rgb;
  for(int i=0;i<4&&bad(c);i++) c=texelFetch(uSrc,ivec2(gl_FragCoord.xy)+ivec2(i<2?i*2-1:0,i<2?0:i*2-5),0).rgb; if(bad(c)) c=vec3(0.); c=max(c,0.);   // a broken sample takes the colour of its neighbour
  if(uMistOn>0.){ vec2 e=2./uRes; vec3 m=vec3(0.); for(int i=0;i<16;i++) m+=texture(uMistT,uv+e*(vec2(float(i&3),float(i>>2))-1.5)).rgb; c+=m/16.; }
  float m=max(c.r,max(c.g,c.b)); float k=.62; if(m>k){ float n=k+(1.-k)*(1.-exp(-(m-k)/(1.-k))); vec3 q=c*n/m; c=mix(q,vec3(n),(1.-1./(1.+.22*(m-n)))); }
  c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  float l=dot(c,vec3(.2126,.7152,.0722)); c+=.16*c*(1.-c)*(2.*c-1.); c=mix(vec3(l),c,1.04);
  float a=h(vec3(gl_FragCoord.xy,uSeed)),b=h(vec3(gl_FragCoord.yx+17.,uSeed+3.)); float t=a+b-1.; c+=t*(.022*l*(1.-l)+1./255.);
  gl_FragColor=vec4(c,1.); }`;

export default {
  id: "steppe", name: "Steppe", line: "One low flight over grassland, from before dawn to night.",
  theme: { ground: palettes[0].ground, ink: palettes[0].ink, accent: palettes[0].accent, dark: false }, palettes,
  scenes: [
    { id: "hero", role: "hero", name: "First light", len: 1.8, hold: HOLD.hero, still: .4 },
    { id: "quote", role: "quote", name: "The gust", len: 2.4, hold: HOLD.quote, still: .6 },
    { id: "about", role: "about", name: "Morning", len: 2.2, hold: HOLD.about, still: .5, theme: dark },
    { id: "skills", role: "skills", name: "Six stones", len: 4.4, hold: HOLD.skills, still: .3, theme: dark },
    { id: "projects", role: "projects", name: "Four structures", len: 9.5, hold: HOLD.projects, still: .13, theme: { ground: "#b0b9b6", ink: "#f4f3ee" } },
    { id: "contact", role: "contact", name: "Night", len: 2.2, hold: HOLD.contact, still: .8, theme: { ground: "#0b1624", ink: "#f4f3ee", dark: true } },
  ],
  async mount(root, { palette, reduced, width, height: vh }) {
    root.classList.add("w-steppe");
    const keep = (s) => s.replace(/\b(I|a|A|It) /g, "$1\u00a0");   // no line ends on a lone short word
    root.innerHTML = `<canvas aria-hidden="true"></canvas>
      <section class="hero"><div><h1 class="vh">${profile.name}</h1><p class="role">${profile.role}</p><p>${keep(profile.statement)}</p></div></section>
      <section class="quote"><p class="vh">${quotes.motion}</p></section>
      <section class="about"><div><p class="lead">${keep(profile.about[0])}</p><div class="rest" style="position:static;width:auto"><p>${keep(profile.about[1])}</p><p>${keep(profile.about[2])}</p></div></div></section>
      <section class="skills"><h2 class="vh">Skills</h2>${skills.map((s, i) => `<div class="g"><button type="button" aria-expanded="false" data-i="${i}">${s.title}</button><div class="d"><p>${s.line}</p><ul${s.items.length > 5 ? ' class="two"' : ""}>${s.items.map((t) => `<li>${t}</li>`).join("")}</ul></div></div>`).join("")}</section>
      <section class="projects"><h2 class="vh">Projects</h2>${projects.map((p) => `<article><h3>${p.name}</h3><p class="k">${p.kind}, ${p.year}</p><p>${keep(p.desc)}</p><p class="s">${p.stack.join(", ")}</p>${p.link ? `<p class="l"><a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a></p>` : p.status ? `<p class="l">${p.status}</p>` : ""}</article>`).join("")}</section>
      <section class="contact"><div><h2 class="vh">Contact</h2><p class="mail"><a href="mailto:${profile.email}">${profile.email}</a></p><p class="git"><a href="${profile.github}" target="_blank" rel="noopener">GitHub</a></p></div></section>`;
    const $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)];
    const sec = Object.fromEntries(["hero", "quote", "about", "skills", "projects", "contact"].map((k) => [k, $("." + k)]));
    const groups = $$(".skills .g").map((g) => ({ b: g.children[0], d: g.children[1] })), arts = $$(".projects article");

    let W = width || innerWidth, H = vh || innerHeight; const mobile = Math.min(W, H) < 620;
    const renderer = new THREE.WebGLRenderer({ canvas: $("canvas"), antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: false });
    renderer.autoClear = false; renderer.info.autoReset = true; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setClearColor(0x000000, 1);
    const v = (x) => ({ value: x });
    const U = { uHgt: v(null), uNrm: v(null), uCeil: v(null), uNoise: v(null), uShadow: v(null), uTxt: v(null), uDom: v(new THREE.Vector3()), uSun: v(new THREE.Vector3(0, .5, -1)), uSunCol: v(new THREE.Vector3()), uAmb: v(new THREE.Vector3()), uBounce: v(new THREE.Vector3()), uHor: v(new THREE.Vector3()), uMid: v(new THREE.Vector3()), uZen: v(new THREE.Vector3()), uGlow: v(new THREE.Vector3()), uHaze: v(new THREE.Vector2()), uMist: v(new THREE.Vector4()), uCover: v(new THREE.Vector4()), uShade: v(new THREE.Vector4()), uSpot: v(new THREE.Vector4()), uSpotG: v(1), uShadowM: v(new THREE.Matrix4()), uShadowP: v(new THREE.Vector4()), uShadowS: v(16), uWind: v(new THREE.Vector4(0, 1, .93, .37)), uLay: v(new THREE.Vector2(1, 0)), uTrail: v(Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 1, 0))), uHand: v(0), uHandK: v(1), uLine: v(new THREE.Vector4()), uWave: v(new THREE.Vector4()), uLayS: v(.10), uRing: v(new THREE.Vector4(0, 0, 0, 0)), uTxtM: v(new THREE.Matrix4()), uGust: v(new THREE.Vector4()), uGA: v(new THREE.Color()), uGB: v(new THREE.Color()), uGC: v(new THREE.Color()), uPl: v(new THREE.Color()), uPress: v(new THREE.Color()), uGrass: v(new THREE.Vector4()), uWear: v(null), uWearR: v(new THREE.Vector4()), uLampP: v([new THREE.Vector3(), new THREE.Vector3()]), uLampN: v([new THREE.Vector3(), new THREE.Vector3()]), uLampC: v(new THREE.Vector3()) };

    const fontsReady = Promise.all(["450 1em", "520 1em", "560 1em", "640 1em"].map((f) => document.fonts.load(`${f} "Albert Sans Variable"`)));
    const land = createLand(renderer, U, { mobile }); const hgt = land.height;
    const grass = createGrass(U, hgt, { mobile });
    const texP = new THREE.TextureLoader().loadAsync(concrete).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
    const [sky, tex, stoneGeo] = await Promise.all([createSky(renderer, U), texP, T.loadStones(), fontsReady]);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(31, 1, .25, 9000); scene.add(land.mesh, grass.group, sky.dome, sky.stars);

    // --- the things standing in the land ---
    const mats = [], mat = (o) => { const m = T.objectMaterial(U, tex, o); mats.push(m); return m; }; const M = (g, m) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; return q; };
    const things = {}; const thing = (id, from, to, centre, radius) => { const g = new THREE.Group(); scene.add(g); things[id] = { g, from, to, centre: new THREE.Vector3(...centre), radius }; return g; };
    { const g = thing("name", -.1, 1.02, [NAME.x, NAME.y + 7, NAME.z], 60); const stone = mat({ color: "#767b8a", kind: 1, fill: .001, cap: 15 }), row = M(T.lettersGeometry(15, 3.6), stone);
      // on a tall screen the name stands in two storeys, the first three letters on the shoulders of the other five
      const low = T.lettersGeometry(15, 4.4, 3), high = T.lettersGeometry(15, 4.4, 0, 3); high.translate((high.userData.width - low.userData.width) / 2, 0, 0); const pile = new THREE.Group(), up = M(high, stone); up.position.y = 14.9; pile.add(M(low, stone), up);
      g.add(row, pile); things.name.fit = () => { row.visible = !tall; pile.visible = tall; }; T.place(g, NAME.x, NAME.y, NAME.z, NAME.h); }
    // Six stones, set by eye: distance along the row, depth, turn of the broad face.
    const ROW = [[-28.6, -4.5, -50, 1.25], [-17.2, -5, -58, 1.18], [-6.0, -3, -46, 1.25], [5.4, -3.6, -62, 1.12], [17.8, .4, -54, 1.2], [29.4, -1.6, -48, 1.12]]; const stones = [], hd = -33;
    { const g = thing("stones", 1.8, 4.02, [-43, 18, -951], 46); const c = [-43, -951], m = mat({ color: "#a7a49d", kind: 2, fill: .03 });
      ROW.forEach(([a, b, turn, k], i) => { const x = c[0] + Math.cos(hd * rad) * a + Math.sin(hd * rad) * b, z = c[1] + Math.sin(hd * rad) * a - Math.cos(hd * rad) * b, y = hgt(x, z); const q = T.place(M(stoneGeo[i], m), x, y - .25, z, hd + turn); q.scale.setScalar(k); g.add(q); stones.push(new THREE.Vector3(x, y + stoneGeo[i].userData.top * k, z)); }); }
    { const g = thing("mirror", 2.8, 4.5, [-37, 13, -1105], 18); g.add(M(T.mirrorGeometry(), mat({ color: "#b4b9bb", kind: 4, fill: .03 })), M(T.postGeometry(), mat({ color: "#34383a", kind: 0, gloss: .4 })), M(T.hornGeometry(), mat({ color: "#8b8f8e", kind: 3, gloss: .6 }))); T.place(g, -37, hgt(-37, -1105) - .55, -1105, -62); }
    const HOUSE = [82, -1284]; let litMat, lampWorld = new THREE.Vector3();
    { const y = hgt(...HOUSE), g = thing("house", 3.0, 6.1, [82, y + 3, -1284], 12); const h = T.houseGeometry(); litMat = mat({ color: "#1a1206", kind: 0, snow: 0 }); g.add(M(h.walls, mat({ color: "#ddd7ca", kind: 5, snow: 0 })), M(h.roof, mat({ color: "#4a4644", kind: 3 })), M(h.trim, mat({ color: "#e4dfd2", kind: 0, snow: 0 })), M(h.dark, mat({ color: "#23282c", kind: 0, gloss: 1, snow: 0 })), M(h.lit, litMat)); T.place(g, HOUSE[0], y + .35, HOUSE[1], 24); g.updateMatrixWorld(); [[2.35, 1.55, 3.02], [-1.6, 1.55, -3.02]].forEach((p, i) => { U.uLampP.value[i].set(...p).applyMatrix4(g.matrixWorld); U.uLampN.value[i].set(0, 0, Math.sign(p[2])).transformDirection(g.matrixWorld); }); }
    const puff = T.smoke(U); puff.frustumCulled = false; puff.renderOrder = 7; scene.add(puff); puff.position.set(2.6, 6.95, -.5).applyMatrix4(things.house.g.matrixWorld);
    // --- worn ground: the track to the door with its fence, trodden places at the feet of things ---
    const bez = (a, b, c, t) => { const s = 1 - t; return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]]; };
    const way = (t) => (t < .5 ? bez([-96, -1092], [6, -1128], [31, -1190], t * 2) : bez([31, -1190], [47, -1230], [77, -1277], t * 2 - 1)); const wayPts = Array.from({ length: 121 }, (_, i) => way(i / 120));
    const wear = (cx, cz, size, draw) => { const n = 1024, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, n, n); x.globalCompositeOperation = "lighter"; const X = (v) => ((v - cx) / size + .5) * n, Z = (v) => ((v - cz) / size + .5) * n, k = n / size;
      const spot = (px, pz, r, col, inner = 0) => { const g = x.createRadialGradient(X(px), Z(pz), inner * k, X(px), Z(pz), r * k); g.addColorStop(0, col); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(X(px - r), Z(pz - r), 2 * r * k, 2 * r * k); };
      draw(x, X, Z, k, spot); const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; renderer.initTexture(t); return { t, r: new THREE.Vector4(cx, cz, size, 1) }; };
    const wearA = wear(-43, -951, 96, (x, X, Z, k, spot) => stones.forEach((s) => { spot(s.x, s.z, 4.2, "rgb(0,190,0)", .6); spot(s.x, s.z, 10, "rgb(0,0,235)", 2.5); }));
    const wearB = wear(10, -1190, 230, (x, X, Z, k, spot) => { x.lineCap = x.lineJoin = "round"; for (const off of [-.86, .86]) for (const [w, col] of [[1.5, "rgb(70,0,0)"], [.8, "rgb(170,30,0)"]]) { x.strokeStyle = col; x.lineWidth = w * k; x.beginPath(); wayPts.forEach((p, i) => { const q = wayPts[Math.min(120, i + 1)], o = wayPts[Math.max(0, i - 1)], dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz); const a = X(p[0] - dz / l * off), b = Z(p[1] + dx / l * off); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); }
      spot(76, -1276, 5, "rgb(150,20,0)"); spot(HOUSE[0], HOUSE[1], 11, "rgb(0,120,0)", 3); const f = [Math.cos(-62 * rad), Math.sin(-62 * rad)]; for (let i = -8; i <= 8; i++) { spot(-37 + f[0] * i, -1105 + f[1] * i, 4.6, "rgb(0,60,0)"); spot(-37 + f[0] * i, -1105 + f[1] * i, 6.5, "rgb(0,0,60)", 2); } });
    { const side = (d) => { let l = 0; for (let i = 1; i < wayPts.length; i++) { const a = wayPts[i - 1], b = wayPts[i], q = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l + q >= d) { const f = (d - l) / q, nx = -(b[1] - a[1]) / q, nz = (b[0] - a[0]) / q; const x = a[0] + (b[0] - a[0]) * f - nx * 3.4, z = a[1] + (b[1] - a[1]) * f - nz * 3.4; return [x, hgt(x, z), z]; } l += q; } const e = wayPts[120]; return [e[0], hgt(...e), e[1]]; };
      const F = T.fenceGeometry((d) => side(d + 34), 50, 3.6), g = thing("fence", 3.0, 6.1, [20, 14, -1190], 1); g.add(M(F.posts, mat({ color: "#6d6256", kind: 3 })), M(F.wires, mat({ color: "#3a3a3a", kind: 0, snow: 0 }))); }
    let birds, birdMat; const wires = T.wireLine();
    { const cx = 86, cz = -1399, y = hgt(cx, cz), g = thing("wires", 4.15, 6.1, [cx, y + 5, cz], 90); g.add(M(wires.poles, mat({ color: "#5a4d40", kind: 3 })), M(wires.wires, mat({ color: "#22252a", kind: 0, snow: 0 }))); T.place(g, cx, y, cz, 76);
      const n = mobile ? 120 : 190, geo = new THREE.InstancedBufferGeometry(), src = T.birdGeometry(); for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); const P = new Float32Array(n * 3), S = new Float32Array(n * 4); let s = 9; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647); const per = n / 4;
      for (let i = 0; i < n; i++) { const lv = i % 4, k = Math.floor(i / 4), q = wires.at(lv, (k - per / 2) * .98 + lv * .24 - 1); q.y -= .015; P.set([q.x, q.y, q.z], i * 3); S.set([clamp(k / per + (r() - .5) * .25), r(), r(), r()], i * 4); }
      geo.setAttribute("aPerch", new THREE.InstancedBufferAttribute(P, 3)); geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(S, 4)); geo.instanceCount = n; birdMat = T.birdMaterial(U); birdMat.uniforms.uC.value.set(14, 16, -14); birds = M(geo, birdMat); scene.add(birds); birds.position.copy(g.position); birds.rotation.copy(g.rotation); }
    const cups = [];
    { const g = thing("masts", 4.15, 6.1, [240, 22, -1318], 60); const hs = [6.2, 7.6, 9.8, 12.6, 14.8, 15.6, 14.2, 11.6, 9.4, 9.0, 10.8, 14.0, 17.6, 20.4, 21.6]; const mm = mat({ color: "#7e858b", kind: 0, gloss: .6 }); const hd = 112, cg = T.cupsGeometry(); const kinds = [0, 1, 0, 2, 0, 1, 2, 0, 1, 0, 2, 1, 0, 2, 0]; hs.forEach((h, i) => { const q = (i - 7) * 5.5 + Math.sin(i * 5.3) * .5, x = 240 + Math.cos(hd * rad) * q, z = -1318 + Math.sin(hd * rad) * q; const y = hgt(x, z); const m = M(T.mastGeometry(h, kinds[i], -2.6 + Math.sin(i * 2.7) * .55, i * 1.9), mm); m.position.set(x, y, z); m.rotation.y = -hd * rad; const c = M(cg, mm); c.position.set(x, y + h, z); g.add(m, c); cups.push({ c, x, z, s: .8 + .4 * Math.abs(Math.sin(i * 3.3)) }); }); }
    const shadow = T.createShadow(renderer, U, mobile ? 1024 : 2048), mist = createMist(U); 

    // --- final pass ---
    let target = null; const fin = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: FINAL, uniforms: { uSrc: v(null), uMistT: v(null), uMistOn: v(0), uRes: v(new THREE.Vector2()), uSeed: v(0) }, depthTest: false, depthWrite: false }));
    fin.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)); fin.frustumCulled = false; const finScene = new THREE.Scene(); finScene.add(fin); const flat = new THREE.Camera();

    const LINE = [150, -430, Math.cos(50 * rad), Math.sin(50 * rad), 160, 126]; U.uLine.value.set(...LINE.slice(0, 4));   // the slope: centre, direction along it, half length, half depth
    // --- the line, set in type as seen from where the camera rests, then laid on the slope ---
    const txt = document.createElement("canvas"); let txtTex = null, path = null, hours = null, season = SEASONS.summer, tall = false, pr = 1;
    // The camera stays level and the picture is shifted instead of tilted, as an architectural photographer would, so uprights stay upright.
    const lens = (c, k) => { c.fov = k.f; c.aspect = W / H; c.updateProjectionMatrix(); c.projectionMatrix.elements[9] = Math.tan(k.p * rad) / Math.tan(k.f * rad / 2); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); };
    const camAt = (u, out) => { const k = path(u); out.position.set(k.x, k.y, k.z); out.rotation.set(0, -k.h * rad, 0, "YXZ"); lens(out, k); return k; };
    const probe = new THREE.PerspectiveCamera(31, 1, .25, 9000), tmp = new THREE.Vector3();
    function layLine() {
      camAt(1.54, probe); U.uTxtM.value.multiplyMatrices(probe.projectionMatrix, probe.matrixWorldInverse);
      const w = tall ? 1024 : 2560, h = Math.round(w * H / W); txt.width = w; txt.height = h; const c = txt.getContext("2d"); c.fillStyle = "#000"; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fontKerning = "normal";
      const cut = quotes.motion.indexOf("the "), lines = tall ? [quotes.motion.slice(0, cut).trim(), "the", quotes.motion.slice(cut + 4)] : [quotes.motion.slice(0, cut).trim(), quotes.motion.slice(cut)]; const fit = tall ? .84 : .67; let s = 100; c.font = `${tall ? 800 : 710} ${s}px "Albert Sans Variable"`; c.letterSpacing = "-1px"; s = 100 * fit * w / Math.max(...lines.map((l) => c.measureText(l).width)); c.font = `${tall ? 800 : 710} ${s}px "Albert Sans Variable"`; c.letterSpacing = `${-s * .006}px`;
      const x0 = w * (tall ? .07 : .105), y0 = h * (tall ? .49 : .57); c.textAlign = "left"; lines.forEach((l, i) => { const x = x0 - s * (i ? 0 : .045), y = y0 + i * s * .98; c.fillText(l, x, y); });
      const px = c.getImageData(0, 0, w, h).data, inked = (a, b, d, e) => { const x1 = Math.min(w, d * w + 6), y1 = Math.min(h, (1 - b) * h + 6); for (let y = Math.max(0, (1 - e) * h - 6 | 0); y < y1; y += 5) for (let x = Math.max(0, a * w - 6 | 0); x < x1; x += 5) if (px[(y * w + x) * 4] > 40) return true; return false; };
      txtTex?.dispose(); txtTex = new THREE.CanvasTexture(txt); txtTex.colorSpace = THREE.NoColorSpace; txtTex.generateMipmaps = false; txtTex.minFilter = THREE.LinearFilter; U.uTxt.value = txtTex; grass.layField(probe, U.uTxtM.value, inked, LINE); const lay = path(1.54).h * rad; U.uLay.value.set(Math.cos(lay), Math.sin(lay));
    }
    const cols = [], lefts = [], wide = [];
    function layStones() {
      camAt(3.5, probe); stones.forEach((s, i) => { tmp.copy(s).setY(hgt(s.x, s.z)).project(probe); const x = (tmp.x * .5 + .5) * W, y = (-tmp.y * .5 + .5) * H; cols[i] = { x, y }; });
      groups.forEach((g, i) => { const { x } = cols[i]; const base = Math.max(...cols.map((c) => c.y));
        if (tall) { g.b.style.top = `${base + 26 + i * 41}px`; g.d.style.top = "60px"; return; }
        g.b.style.left = "0px"; const bw = g.b.offsetWidth; lefts[i] = x - bw / 2; wide[i] = bw; g.b.style.top = `${base + H * .042}px`;
        g.d.style.left = "var(--m)"; g.d.style.top = "clamp(60px,10.6vh,116px)"; });
      if (tall) return; const m = parseFloat(getComputedStyle(arts[0]).left) || 90, gap = 30; for (let i = 0; i < 6; i++) lefts[i] = Math.max(lefts[i], i ? lefts[i - 1] + wide[i - 1] + gap : m); lefts[5] = Math.min(lefts[5], W - m - wide[5]); for (let i = 4; i >= 0; i--) lefts[i] = Math.min(lefts[i], lefts[i + 1] - gap - wide[i]); groups.forEach((g, i) => (g.b.style.left = `${lefts[i]}px`));
    }
    function layout() { tall = W < H; things.name.fit(); path = cameraTracks(hgt, tall); layLine(); layStones(); }
    function setPalette(id) { id = SEASONS[id] ? id : palettes[0].id; root.dataset.season = id; season = SEASONS[id]; hours = hourTracks(id); U.uGA.value.set(season.ga); U.uGB.value.set(season.gb); U.uGC.value.set(season.gc); U.uPl.value.set(season.pl); U.uPress.value.set(season.press); U.uGrass.value.set(season.height, season.density, season.dry, season.snow); }
    function resize(w, h) { W = w; H = h; pr = Math.min(devicePixelRatio || 1, mobile ? 1.6 : 1.5); renderer.setPixelRatio(pr); renderer.setSize(W, H, false); const x = Math.round(W * pr), y = Math.round(H * pr); target?.depthTexture.dispose(); target?.dispose(); target = new THREE.WebGLRenderTarget(x, y, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter }); target.depthTexture = new THREE.DepthTexture(x, y, THREE.UnsignedIntType); mist.size(x, y, target.depthTexture); fin.material.uniforms.uMistT.value = mist.rt.texture; fin.material.uniforms.uSrc.value = target.texture; fin.material.uniforms.uRes.value.set(x, y); layout(); }

    // --- hand ---
    const trail = U.uTrail.value, hand = { on: false, px: .5, py: .5, yaw: 0, pit: 0, ring: 9, hover: -1, over: -1, rock: -1, wait: 0, pick: -1, pickU: 0, spotX: 0, spotZ: 0, spotR: 6.9, side: .5, spotOn: false }; const ray = new THREE.Vector3();
    function groundAt(px, py) { ray.set(px * 2 - 1, 1 - py * 2, .5).unproject(cam).sub(cam.position).normalize(); let t = 1.5, a = t; for (let i = 0; i < 70; i++) { const x = cam.position.x + ray.x * t, y = cam.position.y + ray.y * t, z = cam.position.z + ray.z * t; if (y < hgt(x, z) + (t < 60 ? .75 : .3)) { for (let k = 0; k < 6; k++) { const m = (a + t) / 2; cam.position.y + ray.y * m < hgt(cam.position.x + ray.x * m, cam.position.z + ray.z * m) + (t < 60 ? .75 : .3) ? (t = m) : (a = m); } return [cam.position.x + ray.x * t, cam.position.z + ray.z * t, t]; } a = t; t = t * 1.07 + .2; if (t > 260) break; } return null; }
    groups.forEach((g, i) => { g.b.addEventListener("click", () => { hand.pick = i; hand.pickU = cur; hand.hover = hand.rock = -1; }); g.b.addEventListener("pointerenter", () => (hand.hover = i)); g.b.addEventListener("pointerleave", () => (hand.hover = -1)); g.b.addEventListener("focus", () => { hand.pick = i; hand.pickU = cur; hand.hover = hand.rock = -1; }); });
    // which stone is under this point of the screen: its own outline, a little generous
    const foot = new THREE.Vector3(); function stoneAt(px, py) { const x = px * 2 - 1, y = 1 - py * 2; let b = -1, bd = 1; stones.forEach((s, i) => { tmp.copy(s).project(cam); foot.copy(s).setY(hgt(s.x, s.z)).project(cam); const h = tmp.y - foot.y, w = Math.max(h * H / W * .42, tall ? .09 : .028); if (y < tmp.y + .03 && y > foot.y - .05) { const d = Math.abs(x - (tmp.x + foot.x) / 2) / w; if (d < bd) { bd = d; b = i; } } }); return b; }
    // birds near the hand take off and come back when it leaves
    function scare(act, ease) { const s = birdMat.uniforms.uScare.value; let on = 0; if (act) { const p = tmp.copy(cam.position), d = ray.set(hand.px * 2 - 1, 1 - hand.py * 2, .5).unproject(cam).sub(p); const inv = birds.matrixWorld.clone().invert(); p.applyMatrix4(inv); d.transformDirection(inv); const t = -p.z / d.z; if (t > 0 && t < 120) { const x = p.x + d.x * t, y = p.y + d.y * t; if (y > 3 && y < 14) { on = 1; const e = s.z < .05 ? 1 : ease(5); s.x += (x - s.x) * e; s.y += (y - s.y) * e; } } } s.z += (on * .75 - s.z) * ease(on ? 2.4 : .9); }
    const show = (el, o) => { const k = o < .004; if (el._o === o) return; el._o = o; el.style.opacity = o.toFixed(3); el.style.visibility = k ? "hidden" : "visible"; };
    let cur = 0, openWas = -1, frames = 0, slow = 0, first = true; const col = new THREE.Vector3(), shC = new THREE.Vector3();

    function frame(u, time, dt, pointer) {
      cur = u; const t = reduced ? 3 : time; const ease = (k) => 1 - Math.exp(-dt * k);
      const act = pointer?.active && !reduced; hand.yaw += ((act ? (pointer.x - .5) * 1.1 : 0) - hand.yaw) * ease(2.2); hand.pit += ((act ? (pointer.y - .5) * -.5 : 0) - hand.pit) * ease(2.2);
      const k = path(u); const sway = reduced ? 0 : 1; cam.position.set(k.x, k.y + Math.sin(t * .31) * .05 * sway, k.z); cam.rotation.set(hand.pit * rad, -(k.h + hand.yaw) * rad, 0, "YXZ"); lens(cam, k);
      // hour
      const h = hours; dirOf(h.az(u), h.el(u), U.uSun.value); h.sun(u, U.uSunCol.value, h.si(u)); h.amb(u, U.uAmb.value, h.ai(u)); h.hor(u, U.uHor.value); h.mid(u, U.uMid.value); h.zen(u, U.uZen.value); h.glow(u, U.uGlow.value, h.gi(u));
      col.set(...new THREE.Color(season.bounce).toArray()); U.uBounce.value.copy(U.uAmb.value).multiplyScalar(.35).add(col.multiplyScalar(h.ai(u) * .35));
      U.uHaze.value.set(h.haze(u), .0055); const low = 1 - smooth(.6, 1.05, u); U.uMist.value.set(h.mist(u), .128 + (tall ? .9 : .50) * low, -1.5 + (tall ? 2.0 : 1.0) * low, .52 + .46 * low); mist.u.uBeam.value.set(tall ? .013 : .015, tall ? .12 : .10, 1, h.beam(u)); sky.u.uClear.value.set(tall ? 30 : -36, 9, (tall ? Math.max(1 - smooth(.6, .8, u), smooth(1.8, 2.1, u)) : smooth(2.58, 2.78, u)) * (1 - smooth(4.22, 4.28, u)), tall ? (u < 1 ? 14 : 7 + 4 * smooth(2.76, 3.0, u) * (1 - smooth(3.93, 4.04, u))) : 6 - 4 * smooth(3.93, 4.04, u));   // capped below the feet of the letters, lower on a phone where they are small
      const cover = h.cover(u); U.uCover.value.set(cover * (1 - .9 * smooth(1.05, 1.2, u) * (1 - smooth(1.8, 2.05, u))), .40, .17, t * 6 + u * 260); U.uWind.value.x = t; U.uWind.value.y = .8 - .5 * smooth(2.9, 3.1, u) * (1 - smooth(3.93, 4.0, u));
      sky.u.uMixW.value.set(h.w[0](u), h.w[1](u), h.w[2](u)); sky.u.uCSun.value.setRGB(U.uSunCol.value.x, U.uSunCol.value.y, U.uSunCol.value.z).multiplyScalar(.34);
      if (u > 4.38 && u < 5.3) sky.u.uCSun.value.setRGB(1, .42, .20).multiplyScalar(.75 * (1 - smooth(4.6, 5.2, u)) + .02);
      if (u < 1.2) { const q = smooth(.6, 1.15, u); sky.u.uCSun.value.lerp(new THREE.Color(1, .50, .28).multiplyScalar(.45 + Math.min(u, .5) * .7), 1 - q); }
      sky.u.uCAmb.value.setRGB(U.uMid.value.x, U.uMid.value.y, U.uMid.value.z).multiplyScalar(.92);
      const drift = t * .012; sky.u.uCum.value.set(h.cum(u), drift + CLOUD(u), .10, .40); sky.u.uSheet.value.set(h.sheet(u), drift * .6 + SHEET(u), .05, .42);
      sky.u.uFlip.value = u < 1.2 ? -1 : 1; sky.uStar.value = h.stars(u); sky.u.uMilk.value = smooth(5.0, 5.5, u); sky.u.uDisc.value = h.disc(u);

      // skills: which stone has the sun
      const skOn = smooth(2.86, 3.08, u) * (1 - smooth(3.93, 4.0, u)), [sa, sb] = HOLD.skills;
      if (act && skOn > .5) { const over = stoneAt(pointer.x, pointer.y); if (over !== hand.over) { hand.over = over; hand.wait = .09; } else if (hand.wait > 0 && (hand.wait -= dt) <= 0) hand.rock = over; } else hand.rock = hand.over = -1; root.style.cursor = hand.over >= 0 ? "pointer" : "";
      let open = clamp(Math.floor((u - 3 - sa) / (sb - sa) * 6), 0, 5); if (hand.pick >= 0 && Math.abs(u - hand.pickU) > .09) hand.pick = -1; if (hand.hover >= 0) open = hand.hover; else if (hand.rock >= 0) open = hand.rock; else if (hand.pick >= 0) open = hand.pick;
      const st = stones[open]; if (skOn < .01 || first || dt === 0) { hand.spotX = st.x; hand.spotZ = st.z; } else { const e = ease(reduced ? 60 : 4.6); hand.spotX += (st.x - hand.spotX) * e; hand.spotZ += (st.z - hand.spotZ) * e; }
      const sr = tall ? 6.9 : [6.1, 5.7, 6.9, 6.9, 6.9, 6.9][open]; hand.spotR += (sr - hand.spotR) * (skOn < .01 || first || dt === 0 ? 1 : ease(reduced ? 60 : 4.6));   // the first two titles stand close together: a narrower gap keeps the edge of the light between them
      const sg = tall || root.dataset.season === "snow" ? 1 : [1, 1, 1.3, 2.3, 3.1, 2.9][open] * (root.dataset.season === "summer" && open > 1 ? 1.3 : 1); U.uSpotG.value += (sg - U.uSpotG.value) * (skOn < .01 || first || dt === 0 ? 1 : ease(reduced ? 60 : 4.6));
      const se = open ? .5 + (6.9 - sr) * .3 : tall ? 2 : -.3; hand.side += (se - hand.side) * (skOn < .01 || first || dt === 0 ? 1 : ease(reduced ? 60 : 4.6)); const side = hand.side; U.uSpot.value.set(hand.spotX + side * Math.cos(hd * rad), hand.spotZ + side * Math.sin(hd * rad), hand.spotR, skOn); if (skOn > 0) { U.uCover.value.x = cover + (.95 - cover) * skOn; }

      // the gust and the line
      const sm = smooth(1.2, 1.9, u), so = smooth(1.0, 1.3, u) * (1 - smooth(1.9, 2.15, u)); if (tall) U.uShade.value.set(82 + 9 * sm, -374 - 6 * sm, 2.36, so); else U.uShade.value.set(178 - 13 * sm, -376, 1.25, so);
      const gOn = smooth(1.0, 1.1, u) * (1 - smooth(2.0, 2.12, u)); U.uGust.value.set(-170 + 430 * smooth(1.08, 1.40, u), gOn, -170 + 430 * smooth(1.72, 2.02, u), tall ? .75 : .95); U.uWave.value.set(t * 26, reduced ? 0 : .85 * smooth(1.36, 1.46, u) * (1 - smooth(1.72, 1.80, u)), 0, 0);
      // pointer wind
      if (act) { hand.px += (pointer.x - hand.px) * ease(7); hand.py += (pointer.y - hand.py) * ease(7); const g = groundAt(hand.px, hand.py); if (g) { const r = clamp(g[2] * .105, 1.0, 17), h = trail[0]; if (h.w > .02 && Math.hypot(h.x - g[0], h.y - g[1]) > r * .42) { trail.unshift(trail.pop()); trail[0].set(g[0], g[1], r, h.w); } else if (h.w <= .02) trail[0].set(g[0], g[1], r, h.w); else { trail[0].x = g[0]; trail[0].y = g[1]; trail[0].z = r; } trail[0].w += (1 - trail[0].w) * ease(9); hand.on = true;
          const e = 2, gx = (hgt(g[0] + e, g[1]) - hgt(g[0] - e, g[1])) / (2 * e), gz = (hgt(g[0], g[1] + e) - hgt(g[0], g[1] - e)) / (2 * e); const slant = -(ray.y - gx * ray.x - gz * ray.z) / Math.hypot(1, gx, gz); U.uHandK.value += (clamp(slant * 1.9, .16, 1) - U.uHandK.value) * ease(6);   // seen at a low angle the patch reaches further into the distance, or the grass in front would hide it
        } else hand.on = false; } else hand.on = false;
      { let any = 0; trail.forEach((q, i) => { if (i || !hand.on) q.w *= Math.exp(-dt * 1.7); if (q.w < .012) q.w = 0; any = Math.max(any, q.w); }); U.uHand.value = any; }
      if (hand.ring < 4) { hand.ring += dt; U.uRing.value.z = 26 * (1 - Math.exp(-hand.ring * 1.1)) + hand.ring * 6; U.uRing.value.w = Math.max(0, 1 - hand.ring / 2.6); } else U.uRing.value.w = 0;

      // structures
      let act2 = null, best = 1e9; for (const id in things) { const q = things[id]; q.g.visible = u > q.from && u < q.to; if (q.g.visible) { const m = Math.hypot(q.centre.x - cam.position.x, q.centre.z - cam.position.z); const fx = Math.sin(k.h * rad), fz = -Math.cos(k.h * rad); const ahead = (q.centre.x - cam.position.x) * fx + (q.centre.z - cam.position.z) * fz; const s = m + (ahead < -q.radius ? 1000 : 0); if (s < best) { best = s; act2 = q; } } }
      const lamp = smooth(4.16, 4.36, u); litMat.uniforms.uGlow2.value.setRGB(1.5, .80, .32).multiplyScalar(lamp); U.uLampC.value.set(1.0, .50, .17).multiplyScalar(lamp * (3 + 15 * smooth(4.7, 5.4, u))); puff.visible = u > 4.0; puff.material.uniforms.uAmt.value = .42 * smooth(4.0, 4.3, u) + .8 * smooth(4.9, 5.4, u); { const q = u < 3.975 ? wearA : wearB; U.uWear.value = q.t; U.uWearR.value.copy(q.r); if (u < 2.2) U.uWearR.value.w = 0; }
      birds.visible = u > 4.15 && u < 5.3; if (birds.visible) { birdMat.uniforms.uC.value.y = 16 - 44 * (1 - smooth(4.43, 4.53, u)); birdMat.uniforms.uB.value = t; birdMat.uniforms.uSettle.value = smooth(4.46, 4.72, u); scare(act, ease); }
      if (things.masts.g.visible) for (const c of cups) c.c.rotation.y = -(t * 3.1 * c.s + u * 40);
      land.sun(first); land.aim(cam, k.h * rad, Math.min(1.3, Math.atan(Math.tan(k.f * rad / 2) * Math.max(1, W / H)) + .16 + Math.max(0, -k.p * rad)));
      shadow.render(act2 ? act2.g : scene, act2 ? act2.centre : shC, act2 ? act2.radius : 1, !!act2 && U.uSunCol.value.length() > .02 && U.uSun.value.y > .002);
      grass.uPx.value = 2 * Math.tan(k.f * rad / 2) / (H * pr); grass.update(cam, u > 1.02 && u < 2.05 && gOn > .001);
      sky.aim(cam); sky.uPr.value = pr;

      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); fin.material.uniforms.uMistOn.value = mist.render(renderer, cam) ? 1 : 0; fin.material.uniforms.uSeed.value = reduced ? 1 : (frames % 61); renderer.render(finScene, flat); frames++; first = false;

      // words
      const win = (a, b, i = .1, o = .08) => smooth(a - i, a, u) * (1 - smooth(b, b + o, u)); show(sec.hero, 1 - smooth(.5, .64, u)); show(sec.about, win(2.26, 2.76, .16, .12)); const sk = win(3.1, 3.92, .1, .035); show(sec.skills, sk); show(sec.quote, u > 1.3 && u < 1.8 ? 1 : 0);
      if (open !== openWas || first) { openWas = open; groups.forEach((g, i) => { const on = i === open; g.b.setAttribute("aria-expanded", on); g.d.style.opacity = on ? 1 : 0; g.d.style.visibility = on ? "inherit" : "hidden"; g.d.style.transition = on ? "opacity .5s .12s" : "opacity .2s, visibility 0s .2s"; }); }
      show(sec.projects, u > 3.98 && u < 5.06 ? 1 : 0); let said = 1 - smooth(.5, .64, u); arts.forEach((a, i) => { const o = win(STOPS[i][0], STOPS[i][1], .05, .035); show(a, o); said = Math.max(said, o); }); const c = smooth(5.36, 5.5, u); show(sec.contact, c); said = Math.max(said, c); if (tall) sky.uQuiet.value.set(1.2, u > 5.2 ? .42 : .34, said); else sky.uQuiet.value.set(u > 5.2 ? -.06 : -.28, .14, said);
    }
    // azimuth shift of the cloud pictures, so each view gets the part that suits its words
    const CLOUD = track([0, 1.7, 2.2, 2.7, 3.05, 4.2, 4.3, 4.5, 6], [-6, -6, 62, 62, 51, 50, 31, 30, 14]), SHEET = track([0, .9, 1.25, 1.9, 2.3, 3.95, 4.3, 6], [-4, -4, 60, 60, 66, 66, 6, 4]);

    setPalette(palette); resize(W, H); for (const id in things) things[id].g.visible = true; birds.visible = true; U.uWear.value = wearA.t; sky.stars.visible = true;
    await renderer.compileAsync(scene, cam); await renderer.compileAsync(finScene, flat);
    renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(null);   // upload everything now, so the flight does not stumble later
    { const s = sec.contact.style; s.visibility = "visible"; s.opacity = .004; for (let i = 0; i < 2; i++) await new Promise((r) => { const id = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(id); r(); }); }); s.opacity = 0; s.visibility = "hidden"; }   // the closing words are painted once too
    return {
      frame, resize, setPalette,
      press(x, y) { if (reduced) return; const g = groundAt(x, y); if (g) { U.uRing.value.x = g[0]; U.uRing.value.y = g[1]; hand.ring = 0; } if (cur > 3.05 && cur < 3.96) { const b = stoneAt(x, y); if (b >= 0) { hand.pick = b; hand.pickU = cur; } } },
      dispose() { land.dispose(); grass.dispose(); sky.dispose(); shadow.dispose(); mist.dispose(); txtTex?.dispose(); wearA.t.dispose(); wearB.t.dispose(); puff.geometry.dispose(); puff.material.dispose(); tex.dispose(); target?.depthTexture.dispose(); target?.dispose(); fin.geometry.dispose(); fin.material.dispose(); birds.geometry.dispose(); birdMat.dispose(); for (const id in things) things[id].g.traverse((o) => o.geometry?.dispose()); mats.forEach((m) => m.dispose()); renderer.dispose(); renderer.forceContextLoss(); },
    };
  },
};
