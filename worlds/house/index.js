// HOUSE: one walk through a sunlit house. See notes/house.md. Light comes from bake/ (sky and bounce) and light.glsl.js (sun).
import * as THREE from "three";
import "@fontsource-variable/albert-sans";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { M, WALLS, ZONES, MATS, PAINT, WATERS, WATER_Y, FINS, CUT, CUT_H, HERO_SUN, X0, SIX, RUN, runAt, sixEdge, sixLeft, sixPx, sixBeam, envAt, camAt, finAngles, srgb, EYE, skillAt } from "./plan.js";
import { buildCharts, packWalls } from "./geo.js";
import { sunNormals } from "./light.glsl.js";
import { HOUSE_VS, HOUSE_FS, SKY_VS, SKY_FS, WATER_VS, WATER_FS } from "./shaders.js";

const maps = import.meta.glob("./lm/*/*.webp", { eager: true, query: "?url", import: "default" });
const metas = import.meta.glob("./lm/*.json", { eager: true, import: "default" });
const T = { n: new URL("./tex/plaster_n.webp", import.meta.url).href, h: new URL("./tex/plaster_h.webp", import.meta.url).href, st: new URL("./tex/stone.webp", import.meta.url).href, tree: new URL("./tex/tree.webp", import.meta.url).href, ca: new URL("./tex/caustic.webp", import.meta.url).href, name: new URL("./tex/name.png", import.meta.url).href };

const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;
const FAMILY = '"Albert Sans Variable"';

const palettes = [
  { id: "pink", name: "Pink", ground: "#a02a5c", ink: "#fff6ec", accent: "#eba623" },
  { id: "lapis", name: "Lapis", ground: "#1b3a94", ink: "#fbfaf5", accent: "#8fc3dc" },
  { id: "evening", name: "Evening", ground: "#7d6220", ink: "#fff5df", accent: "#6b7a3e" },
];
const scenes = [
  { id: "hero", role: "hero", name: "Courtyard", len: 1.7, hold: [0, 0.56], still: 0.3 },
  { id: "quote", role: "quote", name: "Louvres", len: 2.4, hold: [0.43, 0.76], still: 0.55, theme: { ground: "#c98a1c", ink: "#241f4e" } },
  { id: "about", role: "about", name: "Water channel", len: 2.2, hold: [0.27, 0.73], still: 0.45, theme: { ground: "#efe9df", ink: "#26222c" } },
  { id: "skills", role: "skills", name: "Six walls", len: 4.4, hold: [0.13, 0.87], still: 0.3, theme: { ground: "#3a3590", ink: "#fff6ec" } },
  { id: "projects", role: "projects", name: "Four rooms", len: 6.6, hold: [0.13, 0.91], still: 0.18, theme: { ground: "#8f2450", ink: "#fff6ec" } },
  { id: "contact", role: "contact", name: "Pool at dusk", len: 1.8, hold: [0.38, 1], still: 0.6, theme: { ground: "#1d1b3d", ink: "#fff3e4" } },
];

// where each block of text sits: scene position of the settled camera, a point on the wall, and the span of u it is lit for
const ROOMS = [
  { u: 4.19, at: [62.2, 2.32, 8], in: [4.1, 4.14], out: [4.25, 4.275] },
  { u: 4.42, at: [84.2, 3.86, 8], in: [4.345, 4.39], out: [4.472, 4.497] },
  { u: 4.64, at: [93.2, 4.35, 20], in: [4.57, 4.615], out: [4.68, 4.705] },
  { u: 4.86, at: [104.0, 3.75, 2.4], in: [4.785, 4.83], out: [4.912, 4.937] },
];

const esc = (s) => s.replace(/&/g, "&amp;");
const html = () => `
<canvas class="hs-gl" aria-hidden="true"></canvas><canvas class="hs-hold" aria-hidden="true"></canvas>
<section class="hs-s hs-hero"><h1 class="hs-ghost">${profile.name}</h1><div class="hs-t hs-intro"><p class="hs-role">${profile.role}</p><p class="hs-state">${profile.statement}</p></div></section>
<section class="hs-s hs-quote"><blockquote class="hs-ghost">${quotes.motion}</blockquote></section>
<section class="hs-s hs-about"><div class="hs-t"><p class="hs-lead">${profile.about[0]}</p><p>${profile.about[1]}</p><p>${profile.about[2]}</p></div></section>
<section class="hs-s hs-skills"><h2 class="hs-ghost">Skills</h2>${skills.map((s, i) => `<div class="hs-col" data-i="${i}"><button type="button" class="hs-t" aria-expanded="false"><span class="hs-sh">${esc(s.title)}</span><span class="hs-li" aria-hidden="true">${esc(s.title)}</span></button><div class="hs-more"><div class="hs-in"><p>${s.line}</p><ul>${s.items.map((x) => `<li>${x}</li>`).join("")}</ul></div></div></div>`).join("")}</section>
<section class="hs-s hs-projects"><h2 class="hs-ghost">Projects</h2>${projects.map((p) => `<article class="hs-t hs-p" data-id="${p.id}"><h3>${p.name}</h3><p class="hs-kind">${p.kind}, ${p.year}</p><p class="hs-desc">${p.desc}</p><p class="hs-stack">${p.stack.join(", ")}</p>${p.link ? `<a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a>` : p.status ? `<p class="hs-status">${p.status}</p>` : ""}</article>`).join("")}</section>
<section class="hs-s hs-contact"><h2 class="hs-ghost">Contact</h2><div class="hs-t"><a class="hs-mail" href="mailto:${profile.email}">${profile.email}</a><a class="hs-git" href="${profile.github}" target="_blank" rel="noopener">GitHub</a></div></section>`;

async function mount(root, { palette, reduced }) {
  root.classList.add("hs"); root.innerHTML = html();
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const canvas = $(".hs-gl"), hold = $(".hs-hold");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.05, 300); scene.matrixAutoUpdate = false;
  let pal = PAINT[palette] ? palette : "pink", W = 1, H = 1, dead = false;

  // ---- textures
  const il = new THREE.ImageLoader();
  const tex = async (url, o = {}) => { const t = new THREE.Texture(await il.loadAsync(url)); t.colorSpace = THREE.NoColorSpace; t.flipY = false; if (o.tile) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } else { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } if (o.flat) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; return t; };
  const loadPal = async (id) => { const meta = metas[`./lm/${id}.json`]; return Promise.all(ZONES.map(async (z, zi) => ({ scale: meta[zi], tex: await Promise.all(z.keys.map((_, k) => tex(maps[`./lm/${id}/${zi}_${k}.webp`], { flat: true }))) }))); };
  const [tn, th, ts, tca, ttree, tname, lm0] = await Promise.all([tex(T.n, { tile: 1 }), tex(T.h, { tile: 1 }), tex(T.st, { tile: 1 }), tex(T.ca, { tile: 1 }), tex(T.tree), tex(T.name, { flat: true }), loadPal(pal), document.fonts.load(`600 40px ${FAMILY}`), document.fonts.load(`400 40px ${FAMILY}`)]);
  let lm = lm0;

  // ---- the line painted on the ochre wall
  const paint = document.createElement("canvas"), paintTex = new THREE.CanvasTexture(paint); paintTex.colorSpace = THREE.NoColorSpace; paintTex.anisotropy = 16;
  const paintR = new THREE.Vector4();
  function paintLine(portrait) {
    const lines = portrait ? ["Motion", "is the", "message."] : [quotes.motion], x = paint.getContext("2d", { willReadFrequently: false }), fs = 400;
    x.font = `620 ${fs}px ${FAMILY}`; x.letterSpacing = `${-0.022 * fs}px`; const wd = Math.max(...lines.map((l) => x.measureText(l).width)), lh = fs * 0.98;
    paint.width = Math.ceil(wd + 80); paint.height = Math.ceil(lh * lines.length + 140); x.fillStyle = "#000"; x.fillRect(0, 0, paint.width, paint.height); x.fillStyle = "#fff"; x.font = `620 ${fs}px ${FAMILY}`; x.letterSpacing = `${-0.022 * fs}px`; x.textBaseline = "alphabetic";
    lines.forEach((l, i) => x.fillText(l, 40, 40 + fs * 0.78 + i * lh));
    const width = portrait ? 3.95 : 8.5, m = width / wd; paintR.set((portrait ? 8.4 : 7.25) + width / 2 + 0, portrait ? 1.55 : 1.62, paint.width * m, paint.height * m); paintTex.dispose(); paintTex.needsUpdate = true;
  }

  // ---- shared uniforms
  const V3 = () => new THREE.Vector3(), u = {
    uL: { value: V3() }, uNx: { value: V3() }, uNy: { value: V3() }, uNz: { value: V3() }, uPen: { value: 0.0032 }, uSun: { value: V3() }, uSunD: { value: V3() }, uZen: { value: V3() }, uHor: { value: V3() }, uDusk: { value: 0 },
    uCut: { value: tname }, uCutR: { value: new THREE.Vector4(CUT.x, CUT.y, CUT.w, CUT.h) }, uCutRange: { value: 0.2 }, uCutFat: { value: 0 }, uCutK: { value: new THREE.Vector2(...HERO_SUN.k) }, uCutD: { value: new THREE.Vector2(...HERO_SUN.d) }, uCutX: { value: X0 }, uInkOn: { value: 0 }, uTreeK: { value: new THREE.Vector2() }, uJn: { value: new THREE.Vector2(-2, -1) }, uChalk: { value: new THREE.Vector4() }, uShade: { value: V3() }, uCa: { value: tca }, uCutOn: { value: 1 }, uFinA: { value: new Array(FINS.n).fill(0) }, uFinOn: { value: 1 },
    uExp: { value: 1 }, uWarm: { value: 0 }, uLinear: { value: 0 }, uTick: { value: 0 }, uMirror: { value: 0 }, uWy: { value: WATER_Y }, uTime: { value: 0 }, uWind: { value: 1 },
    uPn: { value: tn }, uPh: { value: th }, uSt: { value: ts }, uTree: { value: ttree }, uPaint: { value: paintTex }, uPaintR: { value: paintR }, uInk: { value: V3() }, uTreeP: { value: new THREE.Vector4(26.9, 0, 1, 0) },
    uRefl: { value: null }, uRes: { value: new THREE.Vector2() }, uAlb: { value: MATS.map(V3) }, uInvP: { value: new THREE.Matrix4() }, uCamR: { value: new THREE.Matrix3() },
  };
  const mat = (vs, fs, extra = {}, opt = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...u, ...extra }, side: THREE.DoubleSide, ...opt });
  const geoTex = (pick) => { const g = packWalls(pick), t = new THREE.DataTexture(g.data, g.width, g.height, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return { t, n: g.count, pick }; };

  // ---- the rooms. Each only looks at walls that can throw a shadow into it.
  const built = buildCharts(), rooms = built.map((z, zi) => {
    const pick = WALLS.map((_, i) => i).filter((i) => { const w = WALLS[i]; if (w.n === 1 && w.max[1] <= 0.01) return false; const a = [-15, -4, -14, -16, -3, -2, -3, -17, -3][zi], b = [3, 3, 4, 2, 3, 3, 3, 3, 3][zi]; return w.max[0] > z.min[0] + a && w.min[0] < z.max[0] + b; });
    const g = new THREE.BufferGeometry(), at = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    at("position", z.pos, 3); at("aN", z.nor, 3); at("aG", z.gn, 3); at("aM", z.mat, 1); at("aL", z.lm, 2); g.setIndex(z.idx);
    const gt = geoTex(pick), m = mat(HOUSE_VS, HOUSE_FS, { uGeo: { value: gt.t }, uNW: { value: gt.n }, uLmA: { value: null }, uLmB: { value: null }, uLmS: { value: new THREE.Vector2(z.W, z.H) }, uMix: { value: 0 }, uScale: { value: V3() }, uRel: { value: [2.1, 1.3, 2.4, 1.9, 3.2, 1.9, 1.2, 0.8, 2.4][zi] }, uBig: { value: [0.9, 0, 0.35, 0.5, 0.9, 0.5, 0, 0, 0.8][zi] }, uSlot: { value: new THREE.Vector4(SIX.gap, 0, 9, zi === 3 ? 1 : 0) }, uBar: { value: new THREE.Vector4() }, uCaus: { value: 0 }, uGloss: { value: 0 }, uTreeOn: { value: zi === 2 ? 1 : 0 }, uWat: { value: new THREE.Vector4() } });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData = { zi, gt }; scene.add(mesh); return mesh;
  });
  // ---- louvres
  const finG = new THREE.BufferGeometry(), SEC = []; { const r = FINS.thick / 2, d = FINS.depth / 2 - r; for (let e = 0; e < 2; e++) for (let k = 0; k <= 5; k++) { const a = (k / 5) * Math.PI + (e ? Math.PI : 0); SEC.push([Math.cos(a) * r, Math.sin(a) * r + (e ? -d : d), Math.cos(a), Math.sin(a)]); } }
  const NS = SEC.length, finPos = new Float32Array(FINS.n * NS * 6), finNor = new Float32Array(FINS.n * NS * 6); {
    const idx = [], lmA = [], gm = [], am = []; for (let i = 0; i < FINS.n; i++) for (let k = 0; k < NS; k++) { const a = (i * NS + k) * 2, b = (i * NS + ((k + 1) % NS)) * 2; idx.push(a, b, b + 1, a, b + 1, a + 1); for (let q = 0; q < 2; q++) { lmA.push(i, SEC[k][1] / FINS.depth + 0.5); gm.push(1, 0, 0); am.push(MATS.indexOf("louvre")); } }
    finG.setAttribute("position", new THREE.BufferAttribute(finPos, 3).setUsage(THREE.DynamicDrawUsage)); finG.setAttribute("aN", new THREE.BufferAttribute(finNor, 3).setUsage(THREE.DynamicDrawUsage)); finG.setAttribute("aG", finG.getAttribute("aN")); finG.setAttribute("aL", new THREE.BufferAttribute(new Float32Array(lmA), 2)); finG.setAttribute("aM", new THREE.BufferAttribute(new Float32Array(am), 1)); finG.setIndex(idx);
  }
  const r1 = rooms[1].material.uniforms, finM = mat(HOUSE_VS, HOUSE_FS, { ...r1, uFinE: { value: [V3(), V3()] }, uRel: { value: 0.45 }, uCaus: { value: 0 }, uTreeOn: { value: 0 } }, { defines: { FIN: 1 } });
  const fins = new THREE.Mesh(finG, finM); fins.frustumCulled = false; scene.add(fins);
  // ---- sky and water
  const skyG = new THREE.BufferGeometry(); skyG.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const sky = new THREE.Mesh(skyG, mat(SKY_VS, SKY_FS, {}, { depthWrite: false, depthFunc: THREE.LessEqualDepth })); sky.frustumCulled = false; sky.renderOrder = 9; scene.add(sky);
  const rip = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)); let ripN = 0;
  const waters = WATERS.map((w, i) => { const g = new THREE.BufferGeometry(), [a, b] = w.x, [c, d] = w.z, y = WATER_Y; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([a, y, c, b, y, c, b, y, d, a, y, d]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const host = rooms[[0, 2, 8][i]].material.uniforms, m = mat(WATER_VS, WATER_FS, { uGeo: host.uGeo, uNW: host.uNW, uDeep: { value: V3() }, uAmb: { value: V3() }, uRip: { value: rip }, uCalm: { value: 1 }, uBody: { value: new THREE.Vector2(...(i === 1 ? [1.0, 0.1] : [1.25, 0.1])) }, uSlot: host.uSlot, uBar: host.uBar, uRect: { value: new THREE.Vector4(a, b, c, d) } });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData = w; mesh.renderOrder = 5; scene.add(mesh); return mesh; });
  rooms[0].material.uniforms.uWat.value.set(X0, 9, 0, 10.2); rooms[2].material.uniforms.uWat.value.set(23.4, 41, -2.76, 1.02);

  let refl = null, portrait = false; const floorC = V3(), stoneC = V3();
  function setTree() { u.uTreeP.value.set(...(portrait ? [29.72, 1.3, 0.75, 0] : [26.45, 0, 1, 0])); const L = envAt(2.5, pal).L; u.uTreeK.value.set(L[0] / L[2], L[1] / L[2]); }
  // upright windows: a lower wall with a smaller name in it, so the top of the light still crosses the picture
  function setCut() {
    const h = portrait ? 7.0 : CUT_H, wi = WALLS.findIndex((w) => w.cut), g = rooms[0].userData.gt, i = g.pick.indexOf(wi), d = g.t.image.data, F = WALLS[wi].min[1]; d[i * 4 + 1] = (F + h) / 2; d[(256 + i) * 4 + 1] = (h - F) / 2; g.t.needsUpdate = true;
    const at = rooms[0].geometry.attributes, ps = at.position, base = (rooms[0].userData.y0 ??= Float32Array.from(ps.array)); for (let k = 0; k < ps.count; k++) if (at.aM.getX(k) === M.cut && base[k * 3 + 1] > 7.2) ps.array[k * 3 + 1] = base[k * 3 + 1] + h - CUT_H; ps.needsUpdate = true;
  }
  function applyPalette(id) {
    pal = id; const P = PAINT[id]; MATS.forEach((m, i) => u.uAlb.value[i].fromArray(srgb(P[m]))); floorC.copy(u.uAlb.value[M.floor]); stoneC.copy(u.uAlb.value[M.stone]);
    u.uInk.value.fromArray(srgb({ pink: "#33254f", lapis: "#21386f", evening: "#26301f" }[id])); { const [c, k, sh] = { pink: ["#ff8cc2", 0.42, [0.62, 0.62, 0.84]], lapis: ["#cfe0f0", 0.62, [0.8, 0.8, 0.8]], evening: ["#ffe2a0", 0.45, [0.74, 0.7, 0.66]] }[id]; u.uChalk.value.set(...srgb(c), k); u.uShade.value.set(...sh); } u.uWarm.value = { pink: 0.45, lapis: 0, evening: 1 }[id]; setTree();
    root.dataset.pal = id; waters.forEach((w, i) => w.material.uniforms.uDeep.value.fromArray(srgb(i === 1 ? { pink: "#1f74a8", lapis: "#1f5fa8", evening: "#3f6a63" }[id] : P.pool)));
  }
  applyPalette(pal);

  // ---- text placed from the plan
  const projCam = new THREE.PerspectiveCamera(), v = V3();
  const NAME = () => (portrait ? { x: X0 + 2.49, y: 2.95, k: 0.37 } : { x: CUT.x, y: CUT.y, k: 1 }); // where the name lands
  function aim(cam, uu) {
    const c = camAt(uu, portrait), asp = W / H; let fov = c.fov;
    if (portrait) { const t = Math.tan((fov * Math.PI) / 360) * (390 / 844); fov = (Math.atan(t / asp) * 360) / Math.PI; }
    else if (asp < 16 / 9) fov = (Math.atan((Math.tan((fov * Math.PI) / 360) * 16) / 9 / asp) * 360) / Math.PI;
    cam.fov = fov; cam.aspect = asp; cam.near = 0.05; cam.far = 300; cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = c.sx; cam.projectionMatrix.elements[9] = c.sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.position.set(c.x, EYE, c.z); cam.rotation.set(0, -c.yaw, 0); cam.updateMatrixWorld(); return c;
  }
  const screen = (uu, p) => { aim(projCam, uu); v.fromArray(p).project(projCam); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H]; };
  const six = { hx: 1 };
  const sixX = (v) => (0.5 + (0.5 * (v - SIX.sx) * SIX.half) / six.hx) * W; // a place on the six walls, in pixels
  const strip = (i, uu) => { const c = camAt(uu).z; return [i ? sixX(sixLeft(i, c)) : 0, sixX(sixEdge(i, c))]; }; // the part of wall i you can see
  function layout() {
    S.secs.forEach((x) => { x.style.display = ""; x._on = true; }); const css = (el, o) => { for (const k in o) el.style.setProperty(k, o[k]); }, px = (n) => `${n.toFixed(1)}px`;
    const N = NAME(), L = CUT.w * N.k, a = screen(0.3, [N.x - L * 0.4825, N.y, 0]), b = screen(0.3, [N.x + L * 0.4825, N.y, 0]), h1 = $(".hs-hero h1");
    css(h1, { left: px(a[0]), top: px(a[1]), width: px(b[0] - a[0]), "font-size": px((b[0] - a[0]) / 5.4) });
    const base = screen(0.3, [0, N.y - 0.76 * N.k, 0]); css($(".hs-intro"), { left: px(a[0] + (b[0] - a[0]) * 0.012), top: px(base[1] + (portrait ? 20 : Math.max(10, 34 - Math.max(0, 900 - H) * 0.09))) });
    const q0 = screen(1.55, [22, paintR.y, paintR.x - paintR.z / 2]), q1 = screen(1.55, [22, paintR.y, paintR.x + paintR.z / 2]); css($(".hs-quote blockquote"), { left: px(q0[0]), top: px(q0[1]), width: px(q1[0] - q0[0]), "font-size": px((q1[0] - q0[0]) / 9) });
    const ab = $(".hs-about .hs-t"), at = screen(2.5, [34.15, 3.5, -3]); css(ab, portrait ? { left: "", top: "", "max-width": "" } : { left: px(at[0]), top: px(at[1]), "max-width": px(W - at[0] - 28) });
    { aim(projCam, 3.5); six.hx = Math.tan((projCam.fov * Math.PI) / 360) * (W / H);  const top = screen(3.5, [SIX.walls[1].x, 3.36, 0])[1];
      S.cols.forEach((c, i) => { if (portrait) { css(c, { left: "", top: "", width: "" }); c.style.transform = ""; return; } const uu = 3.12 + (0.76 * (i + 0.5)) / 6, cz = camAt(uu).z, [l, r] = strip(i, uu), lit = i ? sixX(sixPx(SIX.walls[i].lit, i, cz)) : l, pad = W * (i ? 0.0125 : 0.0225); c._w = r - lit; c._in = lit - l + pad; css(c, { left: "0px", width: px(r - lit - pad - W * 0.0165), top: px(top) }); }); }
    $$(".hs-p").forEach((p, i) => { if (portrait) return css(p, { left: "", top: "", "max-width": "" }); const s = screen(ROOMS[i].u, ROOMS[i].at), fl = screen(ROOMS[i].u, [ROOMS[i].at[0], 0, ROOMS[i].at[2]])[1]; css(p, { left: px(s[0]), "max-width": px(W - s[0] - 28) }); css(p, { top: px(Math.min(s[1], fl - p.offsetHeight - 0.024 * H)) }); });
    const c = screen(5.6, [136, 3.1, 0.2]); css($(".hs-contact .hs-t"), portrait ? { left: "", top: "" } : { left: px(c[0]), top: px(c[1]) });
  }
  const lit = (el, a, b) => { // one soft edge of light passes over a text: in, later out
    const on = a > 0.001 && b < 0.999; if (el._on !== on) { el._on = on; el.style.visibility = on ? "visible" : "hidden"; } if (!on) return;
    const full = a > 0.999 && b < 0.001; if (full) { if (!el._full) { el._full = true; el.style.maskImage = "none"; } return; } el._full = false;
    const p = (x) => `${(x * 140 - 40).toFixed(2)}%`, q = (x) => `${(x * 140).toFixed(2)}%`;
    el.style.maskImage = `linear-gradient(97deg,transparent ${p(b)},#000 ${q(b)},#000 ${p(a)},transparent ${q(a)})`;
  };
  const INK = { pink: ["#33041a", "#2a1a08", "#fff6ec", "#2a2530", "#2e0414", "#220a30"], lapis: ["#fbfaf5", "#1c2a4c", "#10243f", "#fbfaf5", "#2b2408", "#081a30"], evening: ["#fff5df", "#2a1d05", "#1d2208", "#2c2614", "#1a2006", "#2a1d05"] };
  const DIM = { pink: ["", "", "", "#2b2230", "", ""], lapis: ["", "#1c2a4c", "#10243f", "", "#2b2408", ""], evening: ["", "", "", "#2c2614", "", ""] }; // titles in the shade: dark only on pale walls
  const S = { intro: $(".hs-intro"), about: $(".hs-about .hs-t"), cols: $$(".hs-col"), more: $$(".hs-more"), ps: $$(".hs-p"), contact: $(".hs-contact .hs-t"), h1: $(".hs-hero h1"), q: $(".hs-quote blockquote"), secs: $$(".hs-s") };

 S.cols.forEach((c) => { c._sh = c.querySelector(".hs-sh"); c._li = c.querySelector(".hs-li"); c._more = c.querySelector(".hs-more"); });
  // ---- skills: scroll opens them in turn, a pointer or a tap may open another
  let sunE = envAt(3.2, pal), open = -1, pick = -1, pickBase = -1, sunU = null, lastScroll = 0;
  S.cols.forEach((c, i) => { const go = () => { pick = i; pickBase = lastScroll; }; c.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && go()); c.querySelector("button").addEventListener("click", go); c.querySelector("button").addEventListener("focus", go); });

  // ---- per frame
  const ptr = { x: 0.5, y: 0.5, wind: 1 }; let lastU = 0, time = 0, tick = 0, first = true, lastRip = 0, slow = 0, dprCap = 2;
  const fa = u.uFinA.value, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function dropRipple(x, y, amp) { // only if the point is on water
    ndc.set(x * 2 - 1, 1 - y * 2); v.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position); if (v.y >= 0) return; const k = (WATER_Y - EYE) / v.y, X = camera.position.x + v.x * k, Z = camera.position.z + v.z * k;
    for (const w of waters) if (w.visible && X > w.userData.x[0] && X < w.userData.x[1] && Z > w.userData.z[0] && Z < w.userData.z[1]) { rip[ripN++ % 8].set(X, Z, time, amp); lastRip = time; return; }
  }
  const JN = (uu) => { const w = (a, b, c, d) => smooth((uu - a) / (b - a)) * (1 - smooth((uu - c) / (d - c))), k = Math.max(w(2.1, 2.2, 2.75, 2.88), w(3.0, 3.1, 3.88, 3.97), w(4.05, 4.1, 4.9, 4.97)), y = uu < 2.95 ? 0.3 : uu < 4 ? 0.46 : 0.42; return [lerp(-1, y, k), lerp(-0.9, y + 0.06, k)]; }; // where paving joints may show: not under words
  function setLight(uu, nudge) {
    const e = envAt(uu, pal, nudge), N = sunNormals(e.L); u.uL.value.fromArray(e.L); u.uSunD.value.fromArray(e.L); u.uNx.value.fromArray(N[0]); u.uNy.value.fromArray(N[1]); u.uNz.value.fromArray(N[2]);
    u.uSun.value.fromArray(e.sun); u.uZen.value.fromArray(e.zen); u.uHor.value.fromArray(e.hor); u.uDusk.value = e.dusk; u.uExp.value = e.exp;
    for (const w of waters) w.material.uniforms.uAmb.value.fromArray(e.fill); return e;
  }
  function setRooms(uu, camU) {
    rooms.forEach((r, zi) => {
      const k = ZONES[zi].keys, n = k.length; r.visible = camU > k[0] - 1.2 && camU < k[n - 1] + 0.12; if (!r.visible) return;
      let i = 0; while (i < n - 2 && k[i + 1] <= uu) i++; const m = r.material.uniforms; m.uMix.value = clamp((uu - k[i]) / (k[i + 1] - k[i])); m.uLmA.value = lm[zi].tex[i]; m.uLmB.value = lm[zi].tex[i + 1]; m.uScale.value.set(lm[zi].scale[i], lm[zi].scale[i + 1], 0);
    });
    rooms[2].material.uniforms.uCaus.value = 0.3; rooms[3].material.uniforms.uGloss.value = 0.55; for (const i of [1, 4, 5, 6, 7]) rooms[i].material.uniforms.uGloss.value = portrait && i > 3 && i < 6 ? 0.25 : 0.7; rooms[8].material.uniforms.uGloss.value = 0.5; rooms[0].material.uniforms.uGloss.value = 0.4; rooms[2].material.uniforms.uGloss.value = 0.25;
  }
  function setFins(uu, env, nudge) {
    fins.visible = uu > 0.9 && uu < 2.3; u.uFinOn.value = uu > 0.6 && uu < 2.95 ? 1 : 0; if (!u.uFinOn.value) return; finAngles(uu, env.az, nudge, fa, portrait ? 0.8 : 0.94);
    if (!fins.visible) return; let q = 0; for (let i = 0; i < FINS.n; i++) { const s = Math.sin(fa[i]), c = Math.cos(fa[i]), x = FINS.x0 + i * FINS.dx; for (let k = 0; k < NS; k++) { const [a, b, na, nb] = SEC[k], X = a * c + b * s, Z = -a * s + b * c, nX = na * c + nb * s, nZ = -na * s + nb * c; for (let y = 0; y < 2; y++) { finPos[q] = x + X; finPos[q + 1] = y ? FINS.h : -0.05; finPos[q + 2] = FINS.z + Z; finNor[q] = nX; finNor[q + 1] = 0; finNor[q + 2] = nZ; q += 3; } } }
    finG.attributes.position.needsUpdate = true; finG.attributes.aN.needsUpdate = true; const E = finM.uniforms.uFinE.value, o = clamp((uu - 1.13) / 0.29); E[0].copy(u.uAlb.value[M.quote]).multiplyScalar(0.12 + 0.95 * o).addScalar(0.05); E[1].fromArray(env.fill).multiplyScalar(0.8).add(v.fromArray(env.sun).multiplyScalar(0.07));
  }
  function render() {
    const needs = true; u.uWy.value = WATER_Y * (waters[0].visible || waters[1].visible ? 1 : clamp((lastU - 4.93) / 0.06)); u.uInvP.value.copy(camera.projectionMatrixInverse); u.uCamR.value.setFromMatrix4(camera.matrixWorld);
    if (needs && refl) { u.uMirror.value = 1; u.uLinear.value = 1; u.uRefl.value = null; const vis = waters.map((w) => w.visible); waters.forEach((w) => (w.visible = false)); renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null); waters.forEach((w, i) => (w.visible = vis[i])); u.uMirror.value = 0; u.uLinear.value = 0; u.uRefl.value = refl.texture; }
    renderer.clear(); renderer.render(scene, camera);
  }
  function text(uu) {
    lit(S.intro, 1, smooth((uu - 0.56) / 0.12)); S.h1.style.visibility = uu < 0.7 ? "visible" : "hidden"; S.q.style.visibility = uu > 1.3 && uu < 1.85 ? "visible" : "hidden";
    lit(S.about, smooth((uu - 2.17) / 0.1), smooth((uu - 2.73) / 0.055));
    const a = smooth((uu - 3.06) / 0.07), b = smooth((uu - 3.87) / 0.05); S.cols.forEach((c, i) => lit(c, smooth((uu - 3.085 - i * 0.003) / 0.05), b));
    S.ps.forEach((p, i) => lit(p, smooth((uu - ROOMS[i].in[0]) / (ROOMS[i].in[1] - ROOMS[i].in[0])), smooth((uu - ROOMS[i].out[0]) / (ROOMS[i].out[1] - ROOMS[i].out[0]))));
    if (!portrait && uu > 3 && uu < 4) { const cz = camAt(uu).z; S.cols.forEach((c, i) => { // the beam itself uncovers the words: dark letters in the sun, pale ones in the shade, cut at the edge of the light
      const x = strip(i, uu)[0] + c._in, [za, zb] = sixBeam(i, sunE), p = sixX(sixPx(za, i, cz)), q = Math.max(p, sixX(sixPx(zb, i, cz))), k = clamp((q - p) / c._w), l = p - x, r = q - x + (k > 0.98 ? 40 : 0); c.style.transform = `translateX(${x.toFixed(2)}px)`;
      const key = `${l.toFixed(1)},${r.toFixed(1)}`; if (c._k !== key) { c._k = key; const on = k > 0.005, f = (a) => a.toFixed(1) + "px"; c._sh.style.maskImage = on ? `linear-gradient(90deg,#000 ${f(l - 3)},transparent ${f(l + 3)},transparent ${f(r - 3)},#000 ${f(r + 3)})` : "none"; c._li.style.visibility = on ? "" : "hidden"; if (on) c._li.style.maskImage = c._more.style.maskImage = `linear-gradient(90deg,transparent ${f(l - 3)},#000 ${f(l + 3)},#000 ${f(r - 3)},transparent ${f(r + 3)})`; const o = smooth((k - 0.45) / 0.4).toFixed(3); c._more.style.opacity = o; c._more.style.visibility = o > 0 ? "" : "hidden"; } }); }
    lit(S.contact, smooth((uu - 5.26) / 0.12), 0); const now = Math.floor(uu); S.secs.forEach((s, i) => { const on = Math.abs(i - uu + 0.5) < 1.2; if (s._on !== on) { s._on = on; s.style.display = on ? "" : "none"; } });
    const su = sunU ?? uu, want = portrait && pick < 0 ? skillAt(uu) : skillAt(su); if (want !== open) { open = want; S.cols.forEach((c, i) => { c.classList.toggle("is-open", i === want); c.style.setProperty("--lit", INK[pal][i]); c.style.setProperty("--dim", DIM[pal][i] || "inherit"); c.querySelector("button").setAttribute("aria-expanded", String(i === want)); }); }
  }
  return {
    setPalette(id) {
      if (!PAINT[id] || id === pal) return; loadPal(id).then((n) => {
        if (dead) return; hold.width = canvas.width; hold.height = canvas.height; render(); hold.getContext("2d").drawImage(canvas, 0, 0); hold.style.transition = "none"; hold.style.opacity = 1; hold.getBoundingClientRect();
        const old = lm; lm = n; applyPalette(id); open = -1; setRooms(lastU, lastU); hold.style.transition = "opacity .7s cubic-bezier(.4,0,.2,1)"; hold.style.opacity = 0; for (const z of old) for (const t of z.tex) t.dispose();
      });
    },
    resize(w, h) {
      W = w; H = h; const was = portrait; portrait = w / h < 0.9; const dpr = Math.min(devicePixelRatio || 1, dprCap); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); root.classList.toggle("is-tall", portrait);
      const bw = Math.round(w * dpr), bh = Math.round(h * dpr); u.uRes.value.set(bw, bh); refl?.dispose(); const k = Math.min(1, 1100 / Math.max(bw, bh)) ;
      refl = new THREE.WebGLRenderTarget(Math.round(bw * k), Math.round(bh * k), { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      paintLine(portrait); setTree(); const s = NAME().k; u.uCutR.value.set(NAME().x, NAME().y, CUT.w * s, CUT.h * s); u.uCutRange.value = (0.2 * CUT.w * s) / 11; u.uCutFat.value = 0; setCut(); layout();
    },
    press(x, y) { if (!reduced) dropRipple(x, y, 1.5); },
    frame(uu, t, dt, pointer) {
      time = reduced ? 20 : t; u.uTime.value = time; u.uTick.value = reduced ? 0 : (tick = (tick + 1) % 61) * 1.37; lastScroll = uu;
      const k = 1 - Math.exp(-dt * 2.6), tx = pointer.active ? pointer.x : 0.5, ty = pointer.active ? pointer.y : 0.5; ptr.x += (tx - ptr.x) * k; ptr.y += (ty - ptr.y) * k;
      const sp = Math.hypot(pointer.dx, pointer.dy); ptr.wind += (1 + Math.min(5, sp * 22) - ptr.wind) * (1 - Math.exp(-dt * (sp > 0.02 ? 3 : 0.7))); u.uWind.value = reduced ? 1 : ptr.wind;
      aim(camera, uu); const prevU = lastU; lastU = uu; root.classList.toggle("hs-jump", reduced || Math.abs(uu - prevU) > 0.05);
      { const w = (a, b, c, d) => smooth((uu - a) / (b - a)) * (1 - smooth((uu - c) / (d - c))), d = portrait ? 1 - 0.6 * w(4.05, 4.12, 4.26, 4.31) + (pal === "evening" ? 0.35 : 0.1) * Math.max(w(3, 3.1, 3.9, 3.98), w(4.52, 4.58, 4.69, 4.74)) + (pal === "evening" ? 0.9 : 0.3) * w(4.32, 4.36, 4.47, 4.51) : 1; u.uAlb.value[M.floor].copy(floorC).multiplyScalar(d); u.uAlb.value[M.stone].copy(stoneC).multiplyScalar(portrait ? 1 + (pal === "evening" ? 0.6 : 0.35) * w(2.1, 2.25, 2.72, 2.85) : 1); }
      // the open skill decides where the sun is; everything else follows the scroll
      if (pick >= 0 && (uu < 3.1 || uu > 3.9 || skillAt(uu) !== skillAt(pickBase))) pick = -1;
      const target = pick >= 0 ? 3.12 + (0.76 * (pick + 0.5)) / 6 : uu; if (sunU == null || Math.abs(uu - 3.5) > 0.42 || first || reduced && pick < 0 || Math.abs(uu - prevU) > 0.3) sunU = uu; else sunU += (target - sunU) * (pick >= 0 || Math.abs(target - sunU) > 0.002 ? 1 - Math.exp(-dt * 4.2) : 1);
      const drift = reduced ? 0 : Math.sin(t * 0.11), px = (ptr.x - 0.5) * (reduced ? 0 : 1), py = (ptr.y - 0.5) * (reduced ? 0 : 1);
      const amp = uu < 1 ? [0.6 * (1 - smooth((uu - 0.7) / 0.3)), 0.25] : uu > 3 && uu < 4 ? [0, 0] : [0.7, 0.4]; const nudge = [(-px * 3.2 + drift * 0.8) * amp[0], (py * 1.3 + (reduced ? 0 : Math.sin(t * 0.083 + 1) * 0.12)) * amp[0]];
      const env = sunE = setLight(sunU, nudge); u.uPen.value = portrait ? lerp(0.0013, 0.0032, smooth((uu - 0.6) / 0.3)) : lerp(0.0026, 0.0032, smooth((uu - 0.6) / 0.3)); if (uu > 4 && uu < 4.35) u.uPen.value = lerp(0.0032, 0.0043, smooth((uu - 4.02) / 0.06) * (1 - smooth((uu - 4.27) / 0.05))); if (portrait) u.uJn.value.set(...JN(uu)); else u.uJn.value.set(-2, -1); rooms[3].material.uniforms.uBar.value.set(0, SIX.gap, 1.95, portrait ? 1 : 0); rooms[6].material.uniforms.uBar.value.set(2, 20.8, 2.3, portrait ? 2 : 0); rooms[4].material.uniforms.uBar.value.set(2, RUN.z, runAt(sunU), 3); { const m = rooms[0].material.uniforms, k = smooth((uu - 0.56) / 0.22); m.uRel.value = 2.1 - 1.4 * k; m.uBig.value = 0.9 - 0.75 * k; } u.uInkOn.value = smooth((uu - 1.36) / 0.09); rooms[3].material.uniforms.uSlot.value.set(SIX.gap, env.slot[0], env.slot[1], 1); setRooms(sunU, uu); setFins(uu, env, -px * 0.06);
      waters.forEach((w) => (w.visible = uu > w.userData.u[0] && uu < w.userData.u[1])); if (!reduced && sp > 0.012 && time - lastRip > 0.22 && pointer.active) dropRipple(pointer.x, pointer.y, Math.min(1, sp * 7));
      waters[1].material.uniforms.uCalm.value = 2.4; waters[2].material.uniforms.uCalm.value = 1.7; text(uu); render(); first = false;
      if (!reduced && dt > 1 / 45) { if (++slow > 90 && dprCap > 1) { dprCap = Math.max(1, dprCap - 0.5); slow = 0; this.resize(W, H); } } else if (slow > 0) slow -= 0.5;
    },
    dispose() {
      dead = true; scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); rooms.forEach((r) => r.userData.gt.t.dispose()); for (const z of lm) for (const t of z.tex) t.dispose(); [tn, th, ts, tca, ttree, tname, paintTex].forEach((t) => t.dispose()); refl?.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.innerHTML = ""; root.classList.remove("hs", "is-tall");
    },
    async _warm() { setLight(0, [0, 0]); setRooms(0, 0); await renderer.compileAsync(scene, camera); for (const z of lm) for (const t of z.tex) renderer.initTexture(t); [tn, th, ts, tca, ttree, tname].forEach((t) => renderer.initTexture(t));
      for (const x of [5.6, 4.86, 4.64, 4.42, 4.19, 3.5, 2.5, 1.95, 1.5, 0.9, 0.3]) { aim(camera, x); const e = setLight(x, [0, 0]); setRooms(x, x); setFins(x, e, 0); waters.forEach((w) => (w.visible = x > w.userData.u[0] && x < w.userData.u[1])); render(); } // draw every room once, so the walk never waits for the graphics driver
      // the browser prepares its own drawing of masked text the first time it meets it (a stall of 60 to 130 ms), so every text is met once here, too faint to see
      const all = [S.intro, S.about, ...S.cols, ...S.ps, S.contact], tick = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
      root.style.opacity = 0.01; S.secs.forEach((s) => (s.style.display = ""));
      for (const x of [0.3, 0.6, 0.9]) { for (const e of all) { e._on = undefined; e._full = false; lit(e, x, 0); } await tick(); await tick(); }
      for (const x of [3.09, 3.1, 3.115, 3.13, 3.9]) { text(x); await tick(); await tick(); }
      for (const e of all) { e._on = undefined; e._full = false; } for (const s of S.secs) s._on = undefined; root.style.opacity = ""; text(0);
      first = true; return this; },
  };
}

export default {
  id: "house", name: "House", line: "One walk through a sunlit house, from morning to dusk.",
  theme: { ground: "#a02a5c", ink: "#fff6ec", accent: "#eba623", dark: true }, palettes, scenes,
  async mount(root, o) { const inst = await mount(root, o); inst.resize(o.width ?? innerWidth, o.height ?? innerHeight); await inst._warm(); return inst; },
};
