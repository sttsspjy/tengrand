// CROWD: one plaza seen from high above, a few thousand people, and one of them in a red coat.
import * as THREE from "three";
import "@fontsource-variable/hanken-grotesk";
import "./style.css";
import { profile, projects } from "../content.js";
import { groundAt, FOV, chainAt, paveAt } from "./formations.js";
import { clamp, smooth, lerp } from "../util.js";
import { Crowd } from "./crowd.js";
import { materials } from "./gl.js";
import { Paving } from "./tiles.js";
import { prepare } from "./offload.js";
import { plinth, roundShape } from "./things.js";
import { flight, END } from "./flight.js";

const CONCRETE = new URL("../media/concrete.jpg", import.meta.url).href, CONCRETE_H = new URL("../media/concrete-height.jpg", import.meta.url).href;
const theme = { ground: "#cbbba5", ink: "#231c17", accent: "#c4321c" };
const LOOK = { stone: [0.528, 0.497, 0.45], stoneB: [0.36, 0.315, 0.265], sun: [2.95, 2.32, 1.62], sky: [0.36, 0.46, 0.68], bounce: [0.46, 0.38, 0.29], exp: 0.92, lo: [0.99, 0.985, 1.03], hi: [1.01, 1.0, 0.985], con: 0.30, sat: 1.0 };
// The afternoon: u, height of the sun, where it stands. It starts behind the left shoulder and swings over the far side.
const DAY = [[0.00, 31, -124], [0.60, 31, -124], [2.32, 24.5, -119], [2.80, 23.5, -118], [4.085, 16.6, -93], [4.27, 16.3, -91], [4.36, 15.8, -76], [4.50, 15.5, -73], [4.585, 15.2, -53], [4.71, 15, -50], [4.812, 14.6, -20], [4.935, 14.2, -16]];
// what the hour does to the light: colour of the sun, colour of the open sky, exposure, how much darker the far side is
const HOUR = [[0.6, 0.94, 1.05, 1.27, 1.0, 1.0, 1.0, 1.02, 0], [1.5, 0.96, 1.03, 1.17, 1, 1, 1, 1.0, 0], [2.5, 1.0, 1.0, 1.02, 0.98, 1, 1, 0.98, 0], [3.1, 1.03, 0.97, 0.88, 0.9, 0.95, 1, 0.96, 0], [3.92, 1.05, 0.95, 0.82, 0.86, 0.92, 1, 0.95, 0.03],
  [4.085, 1.03, 0.98, 0.74, 0.74, 0.86, 1, 0.95, 0.06], [4.5, 1.04, 0.97, 0.62, 0.66, 0.81, 1, 0.94, 0.08], [4.71, 1.06, 0.955, 0.56, 0.60, 0.77, 1, 0.92, 0.10], [4.83, 1.08, 0.93, 0.48, 0.55, 0.73, 1, 0.90, 0.22], [5.2, 1.1, 0.76, 0.38, 0.6, 0.75, 1, 0.92, 0.2]];
// buildings outside the frame: which way the edge of the shadow faces, and how far it has come (metres from the middle of that place)
const ROOF = [{ at: "hero", from: -1, n: [0.42, 0.907], h: [[0, -38], [0.6, -38]] }, { from: 2 }, { at: "mirae", from: 4.0, n: [-0.30, 0.954], h: [[3.92, -140], [4.0, -80], [4.085, -34], [4.27, -32], [4.34, -90]] }, { at: "home", from: 4.31, n: [0.52, 0.854], h: [[4.31, -70], [4.36, -38], [4.5, -36], [4.56, -70]] }, { from: 4.54 }];
// settled windows on the story line, and when each text comes and goes
const LAND = 5.3, FINE = 4; // where the flight comes out between the blocks; how much finer its lane is
const U = { hero: [0, 0.55], about: [2.32, 2.8], mirae: [4.085, 4.27], home: [4.36, 4.5], flow: [4.585, 4.71], meridian: [4.812, 4.935] };
const WIN = { hero: [-1, -0.9, 0.55, 0.72], about: [2.2, 2.32, 2.8, 2.9], mirae: [4.055, 4.085, 4.27, 4.29], home: [4.34, 4.365, 4.5, 4.52], flow: [4.565, 4.59, 4.71, 4.728], meridian: [4.79, 4.815, 4.935, 4.955] };

const row = (u, D) => { let i = 0; while (i < D.length - 2 && u >= D[i + 1][0]) i++; const a = D[i], b = D[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])); return a.map((v, j) => lerp(v, b[j], t)); };
const sunFrom = (u, v) => { const [, el, az] = row(u, DAY), E = (el * Math.PI) / 180, A = (az * Math.PI) / 180; return v.set(Math.cos(E) * Math.cos(A), Math.sin(E), Math.cos(E) * Math.sin(A)); };

function markup() {
  return `<canvas aria-hidden="true"></canvas><div class="cr-words">
  <section class="cr-hero"><h1 class="cr-sr">${profile.name}</h1><p class="cr-role" data-t="hero">${profile.role}</p><p class="cr-state" data-t="hero">${profile.statement}</p></section>
  <section class="cr-about" data-t="about">${profile.about.map((p) => `<p>${p}</p>`).join("")}</section>
  <section class="cr-projects"><h2 class="cr-sr">Projects</h2>${projects.map((p) => `<article data-t="${p.id === "flowstate" ? "flow" : p.id}" class="cr-p-${p.id}"><h3>${p.name}</h3><div><p class="cr-d">${p.desc}</p><p class="cr-k">${p.kind}, ${p.year}. ${p.stack.join(", ")}</p>${p.link ? `<a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a>` : p.status ? `<p class="cr-s">${p.status}</p>` : ""}</div></article>`).join("")}</section></div>`;
}

export default {
  theme,
  async mount(root, { reduced, width, height, quality, breathe }) {
    const { weak, strong, phone } = quality, N = phone ? 2700 : 4500, v3 = (a = [0, 0, 0]) => new THREE.Vector3(...a), v4 = () => new THREE.Vector4(), u_ = (value) => ({ value });
    let W = width, H = height, aspect = W / H;
    const tall = () => aspect < 0.85, ask = () => prepare("places", { N, aspect, portrait: tall(), U, coat: theme.accent });
    const jobs0 = [ask(), prepare("figures", weak ? 0.6 : phone ? 0.75 : 0.95)]; // both start now, in the worker
    root.classList.add("cr"); root.style.setProperty("--ink", theme.ink); root.style.setProperty("--accent", theme.accent); root.innerHTML = markup();
    const canvas = root.querySelector("canvas"), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    const SM = strong && !phone ? 4096 : 2048, DN = weak ? 512 : 1024;
    const shadowRT = new THREE.WebGLRenderTarget(SM, SM, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(SM, SM, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    shadowRT.depthTexture.minFilter = shadowRT.depthTexture.magFilter = THREE.NearestFilter;
    const denRT = new THREE.WebGLRenderTarget(DN, DN, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false });
    const load = (url) => new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY", colorSpaceConversion: "none", premultiplyAlpha: "none" }).loadAsync(url).then((b) => { const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; });
    const [tCon, tConH, , , plan0, fig] = await Promise.all([load(CONCRETE), load(CONCRETE_H), document.fonts.load('500 1em "Hanken Grotesk Variable"'), document.fonts.load('400 1em "Hanken Grotesk Variable"'), ...jobs0]);
    const data = (d, w, h, format, set) => { const t = new THREE.DataTexture(d, w, h, format); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; Object.assign(t, set); t.needsUpdate = true; return t; };
    const tNoise = data(fig.clouds.data, fig.clouds.n, fig.clouds.n, THREE.RGFormat, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }), tTree = data(fig.trees.data, fig.trees.w, fig.trees.h, THREE.RedFormat, {});
    const UN = {
      uSun: u_(v3()), uSunCol: u_(v3()), uSky: u_(v3()), uBounce: u_(v3(LOOK.bounce)), uShM: u_(new THREE.Matrix4()), uShI: u_(v4()), uShadow: u_(shadowRT.depthTexture), uDen: u_(denRT.texture), uDenR: u_(v4()), uDenPx: u_(20),
      uRoof: u_(v4()), uRoofC: u_(new THREE.Vector2()), uExp: u_(1), uTintLo: u_(v3(LOOK.lo)), uTintHi: u_(v3(LOOK.hi)), uContrast: u_(LOOK.con), uSat: u_(LOOK.sat), uWind: u_(0), uTr: u_([v4(), v4()]), uTm: u_([v4(), v4()]), tTree: u_(tTree), uFall: u_(v3()),
      uRing: u_(v4()), uTer: u_(v4()), uCut: u_(v3()), uHome: u_(new THREE.Vector2()), uLane: u_(v4()), uStrip: u_(v4()), uDrain: u_(0), uWay: u_(Array.from({ length: 4 }, () => new THREE.Vector4(9e3, 9e3, 9e3 + 1, 9e3))), uWayW: u_(new Float32Array(4).fill(1)),
      uAir: u_(v3()), uAirA: u_(v3([0.30, 0.31, 0.38])), uAirB: u_(v3([1.25, 0.74, 0.40])), uBackM: u_(new THREE.Matrix4()),
      uWear: u_(null), tCon: u_(tCon), tConH: u_(tConH), tNoise: u_(tNoise), uStone: u_(v3(LOOK.stone)), uStoneB: u_(v3(LOOK.stoneB)),
    };
    const ratio = () => Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.5) * (weak && !phone ? 0.9 : 1), density = () => (1.12 * H * ratio()) / 48 * (tall() ? 0.52 : 1);
    let keys, plan, crowd, words, zones = [], dpr = 1;
    // light and quiet zones of the place a tile belongs to
    const half2 = Math.tan((FOV * Math.PI) / 360) * 2, dist = (V) => V / 2 / Math.tan((FOV * Math.PI) / 360);
    const paving = new Paving(renderer, UN, { density: density(), layers: phone ? 200 : weak ? 480 : 900, farRect: [-90, -80, 680, 290], tune(x, z, u, far) {
      let k = keys[0], m = 1e18; for (const q of keys) { const d = (q.cam.x - x) ** 2 + (q.cam.z - z) ** 2; if (d < m) { m = d; k = q; } } if (far) k = keys[1];
      sunFrom((k.u0 + k.u1) / 2, u.uFrom.value); const d = dist(k.cam.V); u.uEye.value.set(k.cam.x, k.cam.z, half2 * aspect, half2); u.uFrame.value.set(d, Math.sin(k.cam.tilt), Math.cos(k.cam.tilt));
      const q = far ? [] : zones.filter((s) => !s.coat && s.w.id === k.name); for (let i = 0; i < 2; i++) q[i] ? u.uQuiet.value[i].set(q[i].cx, q[i].cy, q[i].a, q[i].b) : u.uQuiet.value[i].set(-9, -9, 1, 1);
    } });
    // finer stones for the lane the camera flies along
    const UL = { ...UN }, lane = new Paving(renderer, UL, { density: density() * FINE, layers: 240, tune: (x, z, u) => paving.tune(x, z, u) });
    const M = materials(UN, { find: weak ? 5 : 9, soft: weak ? 8 : 14 });
    const main = new THREE.Scene(), deep = new THREE.Scene(), den = new THREE.Scene(); for (const s of [main, deep, den]) s.matrixWorldAutoUpdate = false;
    const add = (scene, geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; scene.add(m); return m; };

    // ---- people: six figures, each drawn once per pass
    const F = 12, sets = fig.people.map((g, q) => {
      const cap = q === 5 ? 1 : N, buffer = (n) => new THREE.InstancedInterleavedBuffer(new Float32Array(n * F), F).setUsage(THREE.DynamicDrawUsage), ib = buffer(cap), fb = buffer(cap);
      const inst = (p, ib) => { const b = new THREE.InstancedBufferGeometry(); for (const n of ["position", "normal", "aPSA"]) b.setAttribute(n, new THREE.BufferAttribute(p[n], 3)); b.setIndex(new THREE.BufferAttribute(p.index, 1)); ["iA", "iB", "iC"].forEach((n, i) => b.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); b.instanceCount = 0; return b; };
      const hi = inst(g.hi, ib), lo = inst(g.lo, ib), far = inst(g.lo, fb); add(main, hi, M.body, 1); add(main, far, M.body, 1); add(deep, lo, M.depth, 0); return { ib, fb, hi, lo, far, n: 0, m: 0 }; // far: people a long way off, plainer and without a shadow
    });
    const dotPos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage), dotGeo = new THREE.BufferGeometry().setAttribute("position", dotPos), dots = new THREE.Points(dotGeo, M.density); dots.frustumCulled = false; den.add(dots);
    const like = (m) => new THREE.ShaderMaterial({ uniforms: m.uniforms, defines: m.defines, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader });
    const ground = add(main, paving.geo, M.ground, 5), close = add(main, lane.geo, like(M.floor), 4), sky = add(main, new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), M.sky, 9);
    const wideGeo = new THREE.BufferGeometry(); wideGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]), 3)); wideGeo.setAttribute("iT", new THREE.BufferAttribute(new Float32Array(Array(4).fill([-900, -1200, -1]).flat()), 3)); wideGeo.setIndex([0, 2, 1, 0, 3, 2]);
    const wide = add(main, wideGeo, like(M.floor), 6); close.material.uniforms = UL; wide.material.uniforms = { ...UN, uSpan: u_(2600) }; wide.matrix.makeTranslation(0, -0.03, 0); close.matrix.makeTranslation(0, 0.004, 0); for (const m of [close, wide, sky]) { m.matrixWorld.copy(m.matrix); m.visible = false; }

    // ---- stone and things people carry
    const all = [], solids = (geo, n, colour, cut = false) => {
      const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set(colour, i * 3); geo.setAttribute("iCol", new THREE.InstancedBufferAttribute(col, 3));
      const mesh = (mat, scene, order) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false; scene.add(m); return m; };
      const m = mesh(cut ? M.stone : M.solid, main, 2); m.shadow = mesh(M.solidDepth, deep, 0); m.shadow.instanceMatrix = m.instanceMatrix; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.n = 0; all.push(m); return m;
    };
    const wood = [0.40, 0.27, 0.15], pale = [0.62, 0.47, 0.29], cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s).translate(0, h / 2, 0), box = (w, h, d) => roundShape(w, h, d, 0.02);
    const bars = solids(plinth(3.75, 17), 24, [0.55, 0.505, 0.44], true), gaps = solids(new THREE.PlaneGeometry(3.93, 3.93).rotateX(-Math.PI / 2).translate(0, 0.005, 0), 24, [0.13, 0.115, 0.10]); // the dark joint each block stands in
    const crates = solids(box(0.7, 0.5, 0.6), 60, wood), planks = solids(box(0.36, 0.1, 6.4), 40, pale), slabs = solids(box(1.12, 0.11, 1.12), 60, [0.27, 0.28, 0.30]);
    const cloth = solids(new THREE.PlaneGeometry(1, 1, 56, 12).rotateX(-Math.PI / 2), 1, [0.115, 0.205, 0.34]), roll = solids(new THREE.CylinderGeometry(1, 1, 1, 24).rotateX(Math.PI / 2), 1, [0.11, 0.19, 0.32]), mast = solids(cyl(0.17, 0.27, 1, 18), 1, [0.58, 0.44, 0.28]), ropes = solids(cyl(0.045, 0.045, 1, 6), 6, [0.55, 0.47, 0.34]);
    const mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), va = v3(), vb = v3(), vs = v3([1, 1, 1]), eul = new THREE.Euler(), Y1 = v3([0, 1, 0]), tmp = v3();
    const set = (m, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { if (m.n >= m.instanceMatrix.count) return; quat.setFromEuler(eul.set(0, ry, 0, "YXZ")); m.setMatrixAt(m.n++, mtx.compose(va.set(x, y, z), quat, vs.set(sx, sy, sz))); };
    const rod = (m, ax, ay, az, bx, by, bz) => { vb.set(bx - ax, by - ay, bz - az); const L = vb.length(); quat.setFromUnitVectors(Y1, vb.divideScalar(L)); m.setMatrixAt(m.n++, mtx.compose(va.set(ax, ay, az), quat, vs.set(1, L, 1))); };
    const begin = (list) => { for (const m of list) m.n = 0; }, end = (list) => { for (const m of list) { m.count = m.shadow.count = m.n; m.visible = m.shadow.visible = m.n > 0; if (m.n) m.instanceMatrix.needsUpdate = true; } };

    const camera = new THREE.PerspectiveCamera(FOV, aspect, 20, 900), sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sunCam.matrixAutoUpdate = false;

    // ---- a finished plan goes in
    function take(p) {
      plan = p.plan; keys = p.keys; keys.portrait = p.portrait; const wear = p.wear; crowd = new Crowd(N, p); crowd.wear = wear; crowd.intro = arrive ?? 99;
      UN.uWear.value?.dispose(); const t = new THREE.DataTexture(wear.data, 8, N); t.needsUpdate = true; UN.uWear.value = t;
      UN.uRing.value.set(...plan.ring, 1); UN.uTer.value.set(...plan.terrace); UN.uCut.value.set(...plan.cuts); UN.uHome.value.set(...plan.home); UN.uLane.value.set(...plan.lanes); UN.uStrip.value.set(...plan.strip); UN.uDrain.value = plan.drain;
      for (let i = 0; i < 4; i++) { const w = plan.ways[i]; UN.uWay.value[i].set(...(w ? w.slice(0, 4) : [9e3, 9e3, 9001, 9e3])); UN.uWayW.value[i] = w ? w[4] : 1; }
      built = p.aspect; stops = null; measure(); paving.reset(density()); paving.bakeFar(); route();
    }
    let arrive = null, built = 0, stops = null, asking = null, lastU = 0, slow = 0;

    // ---- words
    words = [...root.querySelectorAll("[data-t]")].map((el) => ({ el, id: el.dataset.t, v: null }));
    // people walk round the words: their boxes on the screen
    function measure() {
      const z = root.getBoundingClientRect();
      zones = words.map((w) => { let l = 1e9, t = 1e9, r = -1e9, b = -1e9; const list = w.id === "about" ? [...w.el.children] : w.el.matches("article") ? [...w.el.querySelectorAll("h3,p,a")] : [w.el]; for (const e of list) { const q = e.getBoundingClientRect(); l = Math.min(l, q.left - z.left); t = Math.min(t, q.top - z.top); r = Math.max(r, q.right - z.left); b = Math.max(b, q.bottom - z.top); } l -= 58; t -= 78; r += 26; b += 34; return { w, cx: (l + r) / 2 / W, cy: (t + b) / 2 / H, a: (r - l) / 2 / W, b: (b - t) / 2 / H }; });
      const p = tall(); zones.push({ w: words[0], cx: (p ? 0.72 : 0.5) + 0.01, cy: p ? 0.735 : 0.795, a: p ? 0.14 : 0.066, b: p ? 0.045 : 0.105, coat: true });
    }

    const pt = { x: 0, z: 0, r: 5, on: 0, has: false, trail: [] }, foot = [], vp = new THREE.Matrix4();
    // ---- the flight at the end: which stones it needs, and how far along it is
    let fly = null; const last = () => keys[keys.length - 1];
    function route() {
      const k = last(); fly = flight(k, aspect, k.cam.V * (1.012 - 0.024), sunFrom(LAND, v3())); lane.reset(density() * FINE); const F = fly, s = paving.span, r = Math.min(85, 9 * s);
      F.tiles = paving.pick(F.cx, F.cz, r, 280, (x, z) => { const d = Math.hypot(x - F.cx, z - F.cz); return d < r ? d : null; });
      F.lane = lane.pick(F.cx, F.cz, 32, 112, (x, z) => { const l = (x - F.cx) * F.dx + (z - F.cz) * F.dz, w = Math.abs((x - F.cx) * F.ax + (z - F.cz) * F.az); return w < 1.4 + lane.span * 0.7 && l > -F.half - 7 && l < F.half + 15 ? w * 0.2 + Math.abs(l) * 0.1 : null; });
      const [lx, lz] = F.land[2], had = new Set(F.lane.map((q) => q.id)); F.lane.push(...lane.pick(lx, lz, 28, 124, (x, z) => { const d = Math.min(...F.land.map((p) => Math.hypot(x - p[0], z - p[1]))); return d < 10 ? d : null; }).filter((q) => !had.has(q.id))); // and where it comes down
    }
    const along = (u) => (reduced ? 0 : clamp((u - U.meridian[1]) / (LAND - U.meridian[1]), 0, END));
    const mixCam = (a, b, p) => { const t = smooth(p) * 0.4 + p * p * p * (p * (p * 6 - 15) + 10) * 0.6, far = clamp((Math.hypot(a.x - b.x, a.z - b.z) - 40) / 60); return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), V: Math.exp(lerp(Math.log(a.V), Math.log(b.V), t)) * (1 + far * 0.2 * Math.sin(Math.PI * t) ** 2), tilt: lerp(a.tilt, b.tilt, t) }; };
    const drift = (k, u) => ({ ...k.cam, V: k.cam.V * (1.012 - 0.024 * clamp((u - k.u0) / (k.u1 - k.u0))) });
    const cameraAt = (u) => { const { a, b, p } = crowd.segment(u); return a === b ? drift(keys[a], u) : mixCam(drift(keys[a], u), drift(keys[b], u), p); };
    // where the camera goes from here, for making the paving ahead of time
    function onward(u) {
      let from = keys.findIndex((k) => u <= k.u1 + 1e-6); if (from < 0) from = keys.length - 1; if (stops?.from === from) return stops; stops = []; stops.from = from;
      for (let i = from; i < keys.length; i++) { const k = keys[i]; if (i > 2) for (const p of [0.3, 0.5, 0.7]) stops.push([`${from}>${i}:${p}`, cameraAt(lerp(keys[i - 1].u1, k.u0, p))]); stops.push([`${from}>${i}`, drift(k, k.u0)]); }
      if (!reduced) stops.push([`${from}>dive`, fly.tiles]);
      return stops;
    }

    function frame(u, time, dt, pointer) {
      const T = reduced ? 40 : time;
      arrive = arrive == null ? (reduced || u > 0.02 ? 99 : 0) : Math.abs(u - lastU) > 0.06 ? 99 : arrive + dt * (u > 0.012 ? 7 : 1); crowd.intro = arrive; lastU = u;
      const cam = cameraAt(u), f = along(u), dive = f > 0 ? fly.at(f) : null, d = dive ? dive.d : dist(cam.V); camera.fov = dive ? dive.fov : FOV;
      if (dive) { camera.position.set(dive.x, dive.h, dive.z); camera.rotation.set(dive.tilt - Math.PI / 2, -dive.turn, dive.roll, "YXZ"); camera.near = clamp(d * 0.02, 0.25, 4); camera.far = 2600; } else {
      camera.position.set(cam.x, d * Math.cos(cam.tilt), cam.z + d * Math.sin(cam.tilt)); camera.lookAt(cam.x, 0, cam.z); camera.near = d * 0.6; camera.far = d * 2.2; }
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      ground.material = dive ? M.floor : M.ground; close.visible = wide.visible = sky.visible = !!dive; UN.uAir.value.set(dive ? dive.air : 0, d + 14, 1 / 150); if (dive) UN.uBackM.value.copy(vp).invert();
      // pointer on the ground, and the lane somebody leaves behind in a crowd, closing over about two seconds
      const wantOn = pointer.active && !reduced && !dive ? 1 : 0, [gx, gz] = groundAt(cam, aspect, pointer.x, pointer.y); if (!pt.has && wantOn) { pt.x = gx; pt.z = gz; pt.has = true; } const e = 1 - Math.exp(-dt * 6); pt.x += (gx - pt.x) * e; pt.z += (gz - pt.z) * e; pt.on += (wantOn * (pointer.down ? 1.2 : 1) - pt.on) * (1 - Math.exp(-dt * 3)); pt.r = cam.V * 0.088;
      { const last = foot.at(-1); if (wantOn && (!last || Math.hypot(last.x - pt.x, last.z - pt.z) > pt.r * 0.3)) foot.push({ x: pt.x, z: pt.z, t: time }); while (foot.length && (time - foot[0].t > 1.9 || time < foot[0].t || foot.length > 16)) foot.shift(); pt.trail.length = 0; pt.trail.push({ x: pt.x, z: pt.z, w: 1, r: 1 }); for (const m of foot) { const a = 1 - (time - m.t) / 1.9; pt.trail.push({ x: m.x, z: m.z, w: Math.min(1, a * 1.5), r: 0.55 + 0.4 * a }); } }
      crowd.update(u, T, dt, pt, cam, cam.V * Math.max(1, aspect) * 0.62 + 14, dive && fly, reduced);
      // the light of the hour
      const sun = sunFrom(u, UN.uSun.value), sinE = sun.y, el = (Math.asin(sinE) * 180) / Math.PI, hr = row(u, HOUR), low = clamp((33 - el) / 24) * 0.5, gain = (0.9 / Math.max(0.42, sinE * 1.6)) * (1 + low * 0.1);
      UN.uSunCol.value.set(LOOK.sun[0] * (1 + low * 0.05) * hr[1] * gain, LOOK.sun[1] * (1 - low * 0.15) * hr[2] * gain, LOOK.sun[2] * (1 - low * 0.40) * hr[3] * gain); UN.uSky.value.set(LOOK.sky[0] * hr[4], LOOK.sky[1] * hr[5], LOOK.sky[2] * hr[6]); UN.uFall.value.set(hr[8], -cam.z - cam.V * 0.15, -cam.z + cam.V * 1.1); UN.uExp.value = LOOK.exp * hr[7];
      { let R = ROOF[0]; for (const r of ROOF) if (u >= r.from) R = r; if (R.at) { let i = 0; while (i < R.h.length - 2 && u >= R.h[i + 1][0]) i++; const a = R.h[i], b = R.h[i + 1], c = keys.find((k) => k.name === R.at).cam; UN.uRoof.value.set(...R.n, lerp(a[1], b[1], clamp((u - a[0]) / (b[0] - a[0]))) - (tall() ? 14 : 0), (0.0055 * 26) / Math.max(0.1, sinE)); UN.uRoofC.value.set(c.x, c.z); } else UN.uRoof.value.set(0, 1, -1e4, 1); }
      UN.uWind.value = T * 0.8; plan.trees.forEach((q, i) => { const c = keys.find((k) => k.name === q.key).cam, on = Math.hypot(c.x - cam.x, c.z - cam.z) < 105, sx = -sun.x / sun.y, sz = -sun.z / sun.y, ux = Math.cos(q.dir) * q.len, uz = Math.sin(q.dir) * q.len, det = ux * sz - uz * sx; UN.uTr.value[i].set(q.x, q.z, on ? 0.94 : 0, q.from ?? 0); UN.uTm.value[i].set(sz / det, -sx / det, -uz / det / q.s, ux / det / q.s); });
      // who is in the picture, or throws a shadow into it
      const m = vp.elements, X = crowd.X, Y = crowd.Y, Z = crowd.Z, sl = 1.9 / sun.y, sx = -sun.x * sl, sz = -sun.z * sl, { kind, scale } = crowd.wear; for (const s of sets) s.n = s.m = 0; let nd = 0; const g = 1.05;
      const live = zones.filter((q) => (q.k = Math.abs(q.w.v ?? 1)) > 0.01 && Math.abs(q.w.v) !== 0);
      for (let q0 = 0; q0 < crowd.count; q0++) {
        const i = crowd.live[q0]; let x = X[i], z = Z[i]; const y = Y[i];
        if (live.length && y < 0.2 && i) { // round the words
          const w = m[3] * x + m[11] * z + m[15], ax = ((m[0] * x + m[8] * z + m[12]) / w) * 0.5 + 0.5, ay = 0.5 - ((m[1] * x + m[9] * z + m[13]) / w) * 0.5;
          if (ax > -0.1 && ax < 1.1 && ay > -0.1 && ay < 1.1) for (const q of live) { const dx = (ax - q.cx) / q.a, dy = (ay - q.cy) / q.b, x2 = dx * dx, y2 = dy * dy, r4 = x2 * x2 + y2 * y2; if (r4 < 2.4414 && r4 > 1e-12) { const r = Math.sqrt(Math.sqrt(r4)), f = lerp(1, (1 + r * r * 0.16) / r, smooth(q.k)), p = groundAt(cam, aspect, q.cx + dx * f * q.a, q.cy + dy * f * q.b); x = p[0]; z = p[1]; } }
        }
        const w0 = m[3] * x + m[7] * y + m[11] * z + m[15], x0 = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w0, y0 = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w0, xs = x + sx, zs = z + sz, w1 = m[3] * xs + m[11] * zs + m[15], x1 = (m[0] * xs + m[8] * zs + m[12]) / w1, y1 = (m[1] * xs + m[9] * zs + m[13]) / w1;
        if (dive && w0 < 0.2 && w1 < 0.2) continue;
        if ((x0 > g && x1 > g) || (x0 < -g && x1 < -g) || (y0 > g && y1 > g) || (y0 < -g && y1 < -g)) continue;
        const off = dive && i && (x - dive.x) ** 2 + (z - dive.z) ** 2 > FAR && Math.abs(x - fly.cx) + Math.abs(z - fly.cz) > 48;
        if (!off) { dotPos.array[nd * 3] = x; dotPos.array[nd * 3 + 1] = y; dotPos.array[nd * 3 + 2] = z; nd++; }
        const s = i === 0 ? sets[5] : sets[kind[i]], o = (off ? s.m++ : s.n++) * F, a = (off ? s.fb : s.ib).array; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = crowd.W[i]; a[o + 4] = crowd.P[i]; a[o + 5] = crowd.K[i]; a[o + 6] = crowd.A[i]; a[o + 7] = Math.floor((clamp(crowd.H[i], -1.45, 1.45) + 1.5) * 20 + 0.5) + clamp(crowd.S[i]) * 0.9; a[o + 8] = scale[i] * SIZE; a[o + 9] = crowd.L[i]; a[o + 10] = crowd.E[i]; a[o + 11] = i;
      }
      for (const s of sets) { s.hi.instanceCount = s.lo.instanceCount = s.n; s.ib.clearUpdateRanges(); s.ib.addUpdateRange(0, s.n * F); s.ib.needsUpdate = true; s.far.instanceCount = s.m; if (s.m) { s.fb.clearUpdateRanges(); s.fb.addUpdateRange(0, s.m * F); s.fb.needsUpdate = true; } }
      dotGeo.setDrawRange(0, nd); dotPos.clearUpdateRanges(); dotPos.addUpdateRange(0, nd * 3); dotPos.needsUpdate = true;
      const showBars = u > 4.7, work = u > 1.8 && u < 3.1;
      begin([bars, gaps]); if (showBars) { const k = keys[5], B = k.bars; for (let b = 0; b < B.nx * B.nz; b++) { set(bars, B.x[b], crowd.barHeight(k, b, T, u) + 0.012, B.z[b], B.th); set(gaps, B.x[b], 0, B.z[b], B.th); } } end([bars, gaps]); gaps.shadow.visible = false;
      jobs(work, T);

      // sun camera wraps the visible ground
      const hi = showBars ? (dive ? 17 : 12) : work ? 13 : 2.8, c = dive && f > 0.12 ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([p, q]) => [fly.cx + p * 38, fly.cz + q * 38]) : [groundAt(cam, aspect, -0.02, -0.02), groundAt(cam, aspect, 1.02, -0.02), groundAt(cam, aspect, -0.02, 1.02), groundAt(cam, aspect, 1.02, 1.02)];
      if (f > 0.7) { const s = fly.shade, k = s.long * 1.25 * smooth((f - 0.7) / 0.3); for (const e of [-6, 6]) c.push([s.x + s.ex * k - s.ez * e, s.z + s.ez * k + s.ex * e]); } // the whole shadow of the tower
      sunCam.position.set(cam.x + sun.x * 300, sun.y * 300, cam.z + sun.z * 300); sunCam.up.set(0, 1, 0); sunCam.updateMatrix(); sunCam.lookAt(cam.x, 0, cam.z); sunCam.updateMatrix(); sunCam.updateMatrixWorld(true);
      let ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9, az = 1e9, bz = -1e9;
      for (const [px, pz] of c) for (const y of showBars ? [0, dive ? 16 : 11] : work ? [0, 6] : [0]) { tmp.set(px, y, pz).applyMatrix4(sunCam.matrixWorldInverse); ax = Math.min(ax, tmp.x); bx = Math.max(bx, tmp.x); ay = Math.min(ay, tmp.y); by = Math.max(by, tmp.y); az = Math.min(az, -tmp.z); bz = Math.max(bz, -tmp.z); }
      Object.assign(sunCam, { left: ax - 0.4, right: bx + 0.4, bottom: ay - 0.4, top: by + 0.4, near: az - hi / sinE - 3, far: bz + 3 }); sunCam.updateProjectionMatrix();
      UN.uShM.value.multiplyMatrices(half, sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse); UN.uShI.value.set(1 / (bx - ax + 0.8), 1 / (by - ay + 0.8), sunCam.far - sunCam.near, 0.03);
      let gx0 = 1e9, gx1 = -1e9, gz0 = 1e9, gz1 = -1e9; for (const [px, pz] of c) { gx0 = Math.min(gx0, px); gx1 = Math.max(gx1, px); gz0 = Math.min(gz0, pz); gz1 = Math.max(gz1, pz); } const side = Math.max(gx1 - gx0, gz1 - gz0) + 4; UN.uDenR.value.set((gx0 + gx1) / 2, (gz0 + gz1) / 2, side, side); UN.uDenPx.value = (2.7 / side) * DN;

      const left = paving.show(cam, aspect, PER, dive ? fly.tiles : undefined); if (left > 0 && paving.later(onward(u), aspect, left) && u > 4 && !reduced) lane.fill(fly.lane, 2);
      if (dive) lane.show(cam, aspect, 4, fly.lane);
      renderer.info.reset(); renderer.setClearColor(0, 0);
      renderer.setRenderTarget(denRT); renderer.clear(); renderer.render(den, sunCam);
      renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(deep, sunCam);
      renderer.setRenderTarget(null); renderer.clear(); renderer.render(main, camera);
      type(u);
      // give way on slow machines
      if (!reduced && dt > 0.021) { if (++slow > 24 && dpr > 0.7) { slow = 0; sizeTo(Math.max(0.7, dpr * 0.85)); } } else slow = Math.max(0, slow - 0.5);
    }
    const half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), SIZE = 1.12, FAR = 55 ** 2, PER = weak || phone ? 3 : 8;

    // the six jobs: planks, crates, cloth, paving, a pole
    const kit = [crates, planks, slabs, cloth, roll, mast, ropes], CL = cloth.geometry.attributes.position, CN = cloth.geometry.attributes.normal, CU = cloth.geometry.attributes.uv; CL.setUsage(THREE.DynamicDrawUsage); CN.setUsage(THREE.DynamicDrawUsage);
    function jobs(on, T) {
      begin(kit); if (!on) { end(kit); return; }
      const k = keys[1], s = k.sz, wob = (n, a) => Math.sin(n * 12.9898) * a;
      if (k.teams) { const { x, z } = k.teams; for (let i = 0; i < 14; i++) set(planks, x + ((i % 5) - 2) * 0.42 + wob(i, 0.05), 0.05 + Math.floor(i / 5) * 0.11, z - 0.6 * s + wob(i + 3, 0.25), wob(i, 0.03), 1, 1, s); for (let i = 0; i < k.teams.n; i++) { const p = crowd.team(k.teams, i, T); set(planks, p.x + Math.cos(p.yaw) * 0.02, 1.47 * 1.08, p.z, p.yaw, 1, 1, s); } }
      { const c = k.chain; for (let i = 0; i < 9; i++) { const p = (T * 0.055 + i / 9) % 1, e = s * smooth((1 - p) * 30); if (e > 0.02) { const [x, z] = chainAt(c, p); set(crates, x, 1.06 + 0.07 * Math.sin(p * c.n * 6.28), z, 0.25 * Math.sin(p * 47) - Math.cos(p * 2.6) * 0.2, e, e, e); } } for (const [e, n] of [[0, 14], [1, 24]]) { const [x, z] = chainAt(c, e); for (let i = 0; i < n; i++) { const l = Math.floor(i / 8), a = i % 4, b = Math.floor((i % 8) / 4); set(crates, x + (e ? 1 : -1) * (1.5 + b * 0.68) * s, l * 0.51 * s, z + (a - 1.5) * 0.78 * s, wob(i, 0.06), s, s, s); } } }
      { const c = k.cloth, L = c.L; for (let i = 0; i < CL.count; i++) { const a = CU.getX(i), b = CU.getY(i) * 2 - 1, X = a * L - L / 2, Z = -b * c.w * 0.5, f = 0.09, w1 = X * 1.1 - T * 1.3 + b * 1.6, w2 = X * 0.45 + T * 0.7 - b; CL.setXYZ(i, X, 0.98 - 0.34 * (1 - b * b) + f * Math.sin(w1) * (0.35 + 0.65 * (1 - b * b)) + f * 0.8 * Math.sin(w2), Z); const dx = f * 1.1 * Math.cos(w1) + f * 0.36 * Math.cos(w2), dz = -(0.68 * b + f * 1.6 * Math.cos(w1)) / (c.w * 0.5), l = Math.hypot(dx, 1, dz); CN.setXYZ(i, -dx / l, 1 / l, -dz / l); } CL.needsUpdate = CN.needsUpdate = true; set(cloth, c.x, 0, c.z, -c.th); const e = L / 2 + 0.12; set(roll, c.x + Math.cos(c.th) * e, 1.0, c.z + Math.sin(c.th) * e, -c.th, 0.34, 0.34, c.w * 1.02); }
      if (k.pave) { const p = k.pave, n = Math.round(p.L / (1.16 * s)); for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) { if (i === n - 1 && r) continue; const [x, z] = paveAt(p, (i + 0.5) * 1.16 * s - p.L / 2, (r - 0.5) * 1.16 * s); set(slabs, x, 0.0, z, -p.th, s, 0.7, s); } const [sx, sz] = paveAt(p, -p.L * 0.5 - 1.6 * s, -1.4 * s); for (let i = 0; i < 12; i++) set(slabs, sx + (i % 2) * 1.2 * s * Math.cos(p.th), Math.floor(i / 2) * 0.12, sz + (i % 2) * 1.2 * s * Math.sin(p.th), -p.th + wob(i, 0.06), s, 1, s);
        for (const j of k.carry) { const i = k.who[j], w = crowd.W[i], S = 2 * Math.hypot(k.a[j] - k.x[j], k.b[j] - k.z[j]) + Math.PI * 2 * k.c[j], m = (((k.d[j] + k.e[j] * T) % S) + S) % S; if (m > S / 2 + 0.6 && m < S - 1) set(slabs, crowd.X[i] + Math.sin(w) * 0.5, 1.02, crowd.Z[i] + Math.cos(w) * 0.5, w, 0.72, 0.8, 0.62); } }
      { const p = k.pole, e = 1.02 + 0.03 * Math.sin(T * 0.4), dx = Math.cos(p.th), dz = Math.sin(p.th), at = (r) => [p.x + dx * Math.cos(e) * r, 0.1 + Math.sin(e) * r, p.z + dz * Math.cos(e) * r]; rod(mast, ...at(0), ...at(p.len)); const top = at(p.len * 0.86); for (const [a, b, c, d] of p.hands) { rod(ropes, ...top, a, 1.32, b); rod(ropes, a, 1.32, b, c, 1.32 * 0.92, d); } }
      end(kit);
    }
    // The browser prepares its text drawing the first time a line is wiped. That is done here, unseen, while the first scene stands still.
    let drill = reduced ? 9 : 0; const wipes = [["#000 40%", "transparent 60%"], ["transparent 40%", "#000 60%"]];
    function rehearse(u) {
      if (drill === 9 || ++drill > 8 || u > 0.5) { drill = 9; for (const w of words) { w.v = null; w.el.style.opacity = ""; } return; }
      for (const w of words) if (w.id !== "hero") { const g = `linear-gradient(97deg, ${wipes[drill >> 1 & 1]})`, st = w.el.style; w.v = null; st.opacity = 0.004; st.visibility = "inherit"; st.maskImage = st.webkitMaskImage = g; }
    }
    function type(u) {
      if (drill < 9 && !root.classList.contains("off")) { rehearse(u); if (drill < 9) return; }
      for (const w of words) { const [a, b, c, d] = reduced && w.id === "meridian" ? [4.79, 4.815, 5.7, 5.8] : WIN[w.id], v = reduced ? +(u >= (a + b) / 2 && u < (c + d) / 2) : Math.min(clamp((u - a) / (b - a)), 1 - clamp((u - c) / (d - c))), out = u > (b + c) / 2, key = v * (out ? -1 : 1); if (key === w.v) continue; w.v = key; const st = w.el.style; st.visibility = v > 0.001 ? "inherit" : "hidden"; const e0 = (out ? 1 - v : v) * 130, mk = !(v > 0 && v < 1) ? "none" : out ? `linear-gradient(97deg, transparent ${e0 - 30}%, #000 ${e0}%)` : `linear-gradient(97deg, #000 ${e0 - 30}%, transparent ${e0}%)`; st.maskImage = mk; st.webkitMaskImage = mk; }
    }
    function sizeTo(r) { dpr = r; renderer.setPixelRatio(r); renderer.setSize(W, H, false); }
    function resize(w, h) {
      W = w; H = h; aspect = W / H; camera.aspect = aspect; sizeTo(ratio()); slow = 0; root.classList.toggle("cr-tall", tall()); if (!keys) return; measure(); stops = null; paving.reset(density());
      if (Math.abs(built - aspect) > 0.02) { const want = (asking = ask().then((p) => { if (want === asking && !gone) take(p); })); } else { paving.bakeFar(); route(); }
    }
    let gone = false; resize(W, H); take(plan0); type(0);
    await breathe(); camera.updateMatrixWorld(); await Promise.all([renderer.compileAsync(main, camera), renderer.compileAsync(deep, sunCam), renderer.compileAsync(den, sunCam), renderer.compileAsync(paving.scene, paving.cam)]);
    return {
      frame, resize,
      rewind() { arrive = null; lastU = 0; },
      ahead(u) { if (keys) { paving.later(onward(u), aspect, PER, true); renderer.setRenderTarget(null); } },
      settled: async () => { await asking; },
      dispose() { gone = true; for (const s of sets) { s.hi.dispose(); s.lo.dispose(); s.far.dispose(); } for (const m of all) { m.geometry.dispose(); m.dispose(); m.shadow.dispose(); } dotGeo.dispose(); paving.dispose(); lane.dispose(); sky.geometry.dispose(); wideGeo.dispose(); close.material.dispose(); wide.material.dispose(); for (const m of Object.values(M)) m.dispose(); for (const t of [shadowRT, denRT, tCon, tConH, tNoise, tTree, UN.uWear.value]) t.dispose(); shadowRT.depthTexture?.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.innerHTML = ""; root.classList.remove("cr", "cr-tall"); },
    };
  },
};
