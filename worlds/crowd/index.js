// CROWD: one plaza seen from high above, a few thousand people, and one of them in a bright coat.
import * as THREE from "three";
import "@fontsource-variable/hanken-grotesk";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { person, onePerson, wardrobe, KINDS } from "./people.js";
import { buildKeys, groundAt, FOV, rng, clamp, smooth, lerp } from "./formations.js";
import { Crowd } from "./crowd.js";
import { materials } from "./gl.js";
import { treeTexture, stairs, plinth, roundShape } from "./things.js";

const CONCRETE = new URL("../../assets/mat/concrete_smooth/color.jpg", import.meta.url).href;
const CONCRETE_H = new URL("../../assets/mat/concrete_smooth/height.jpg", import.meta.url).href;

const palettes = [
  { id: "stone", name: "Late sun", ground: "#cbbba5", ink: "#231c17", accent: "#c4321c" },
  { id: "rain", name: "After rain", ground: "#8d9ca7", ink: "#0d151c", accent: "#f0b400" },
  { id: "snow", name: "Snow", ground: "#dde3ea", ink: "#172030", accent: "#c0262d" },
];
const LOOK = {
  stone: { stone: [0.528, 0.497, 0.45], stoneB: [0.36, 0.315, 0.265], sun: [2.95, 2.32, 1.62], sky: [0.36, 0.46, 0.68], bounce: [0.46, 0.38, 0.29], exp: 0.92, dusk: [0.0125, 0.0225, 0.056], lamp: [1.0, 0.60, 0.27], hour: 1, elev: 1, wet: 0, snow: 0, lo: [0.99, 0.985, 1.03], hi: [1.01, 1.0, 0.985], con: 0.30, sat: 1.0 },
  rain: { stone: [0.37, 0.385, 0.40], stoneB: [0.27, 0.30, 0.34], sun: [2.62, 2.56, 2.40], sky: [0.30, 0.42, 0.62], bounce: [0.18, 0.23, 0.30], exp: 1.03, dusk: [0.0125, 0.026, 0.066], lamp: [1.4, 0.83, 0.38], elev: 0.93, wet: 1, snow: 0, lo: [0.95, 0.99, 1.05], hi: [0.99, 1.0, 1.015], con: 0.34, sat: 0.98, mirror: [0.60, 0.72, 0.86], hour: 0.2 },
  snow: { stone: [0.40, 0.39, 0.38], stoneB: [0.30, 0.30, 0.31], sun: [1.62, 1.36, 1.06], sky: [0.30, 0.41, 0.62], bounce: [0.42, 0.47, 0.57], exp: 1.02, dusk: [0.010, 0.0195, 0.048], lamp: [0.62, 0.37, 0.17], hour: 0.28, elev: 0.84, wet: 0, snow: 1, lo: [0.96, 0.99, 1.05], hi: [1.0, 1.0, 1.0], con: 0.26, sat: 1.0 },
};
// The afternoon. The sun starts behind the left shoulder, swings over the far side and goes down on the right.
//            u     elev  azim  sun  dusk lamps
const DAY = [[0.00, 31, -124, 1.00, 0, 0], [0.60, 31, -124, 1, 0, 0], [1.32, 29, -122, 1, 0, 0], [1.80, 28.5, -121, 1, 0, 0], [2.32, 24.5, -119, 1, 0, 0], [2.80, 23.5, -118, 1, 0, 0], [3.12, 20.5, -115, 1, 0, 0], [3.92, 19, -110, 1, 0, 0],
  [4.085, 16.6, -93, 1, 0, 0], [4.27, 16.3, -91, 1, 0, 0], [4.36, 15.8, -76, 1, 0, 0], [4.50, 15.5, -73, 1, 0, 0], [4.585, 15.2, -53, 1, 0, 0], [4.71, 15, -50, 1, 0, 0], [4.812, 14.6, -20, 1, 0, 0], [4.935, 14.2, -16, 1, 0, 0],
  [5.03, 11, -14, 0.95, 0.12, 0], [5.18, 8, -12, 0.72, 0.42, 0.10], [5.34, 6, -11, 0.35, 0.78, 0.7], [5.46, 5, -10, 0, 1, 1], [6, 5, -10, 0, 1, 1]];
// what the hour does to the light: colour of the sun, colour of the open sky, exposure, how much darker the far side is
const HOUR = [[0.6, 0.94, 1.05, 1.27, 1.0, 1.0, 1.0, 1.02, 0], [1.5, 0.96, 1.03, 1.17, 1, 1, 1, 1.0, 0], [2.5, 1.0, 1.0, 1.02, 0.98, 1, 1, 0.98, 0], [3.1, 1.03, 0.97, 0.88, 0.9, 0.95, 1, 0.96, 0], [3.92, 1.05, 0.95, 0.82, 0.86, 0.92, 1, 0.95, 0.03],
  [4.085, 1.03, 0.98, 0.74, 0.74, 0.86, 1, 0.95, 0.06], [4.5, 1.04, 0.97, 0.62, 0.66, 0.81, 1, 0.94, 0.08], [4.71, 1.06, 0.955, 0.56, 0.60, 0.77, 1, 0.92, 0.10], [4.83, 1.08, 0.93, 0.48, 0.55, 0.73, 1, 0.90, 0.22], [5.2, 1.1, 0.76, 0.38, 0.6, 0.75, 1, 0.92, 0.2], [5.4, 1, 0.7, 0.4, 1, 1, 1, 1, 0]];
// buildings outside the frame: which way the edge of the shadow faces, and how far it has come (metres from the middle of that place)
const ROOF = [{ at: "hero", from: -1, n: [0.42, 0.907], h: [[0, -38], [0.6, -38], [1.25, -80]] }, { at: "skills", from: 2.6, n: [-0.905, 0.425], h: [[2.6, -150], [2.86, -90], [3.12, -31], [3.92, -26], [4.0, -90]] }, { at: "mirae", from: 4.0, n: [-0.30, 0.954], h: [[3.92, -140], [4.0, -80], [4.085, -34], [4.27, -32], [4.34, -90]] },
  { at: "home", from: 4.31, n: [0.52, 0.854], h: [[4.31, -70], [4.36, -38], [4.5, -36], [4.56, -70]] }, { at: "contact", from: 4.54, n: [-0.86, 0.51], h: [[4.9, -46], [5.03, -34], [5.18, 2], [5.34, 52], [5.46, 100], [6, 120]] }];

// settled windows on the story line
const U = { hero: [0, 0.55], quote: [1.32, 1.8], about: [2.32, 2.8], skills: [3.12, 3.92], mirae: [4.085, 4.27], home: [4.36, 4.5], flow: [4.585, 4.71], meridian: [4.812, 4.935], contact: [5.46, 6] };

// soft tiling cloud noise for stains, puddles and drifts
function cloudTexture(n) {
  const out = new Float32Array(n * n), soft = new Float32Array(n * n), rnd = rng(31); let amp = 1;
  for (let c = 4; c <= 128; c *= 2, amp *= 0.56) {
    const g = Float32Array.from({ length: c * c }, rnd), w = new Float32Array(n), i0 = new Int32Array(n), i1 = new Int32Array(n);
    for (let i = 0; i < n; i++) { const f = (i / n) * c, k = Math.floor(f), t = f - k; i0[i] = k; i1[i] = (k + 1) % c; w[i] = t * t * t * (t * (t * 6 - 15) + 10); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = g[i0[y] * c + i0[x]], b = g[i0[y] * c + i1[x]], d = g[i1[y] * c + i0[x]], e = g[i1[y] * c + i1[x]], p = a + (b - a) * w[x], q = d + (e - d) * w[x]; const v = (p + (q - p) * w[y] - 0.5) * amp; out[y * n + x] += v; if (c <= 16) soft[y * n + x] += v; }
  }
  const px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { px[i * 4] = Math.max(0, Math.min(255, (0.5 + out[i] * 0.62 + (rnd() - 0.5) / 255) * 255)); px[i * 4 + 1] = Math.max(0, Math.min(255, (0.5 + soft[i] * 0.7 + (rnd() - 0.5) / 255) * 255)); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function markup() {
  const sentence = quotes.louder.replace("speak louder", "speak<br>louder");
  return `<canvas aria-hidden="true"></canvas><div class="cr-words">
  <section class="cr-hero"><h1 class="cr-sr">${profile.name}</h1><p class="cr-role" data-t="hero">${profile.role}</p><p class="cr-state" data-t="hero">${profile.statement}</p></section>
  <section class="cr-quote"><p data-t="quote">${sentence}</p></section>
  <section class="cr-about" data-t="about"><p>${profile.about[0]}</p><p>${profile.about[1]}</p><p>${profile.about[2]}</p></section>
  <section class="cr-skills" data-t="skills"><h2 class="cr-sr">Skills</h2>${skills.map((s, i) => `<div class="cr-sk"><button type="button" data-i="${i}" aria-expanded="false">${s.title}</button><div class="cr-in"><p class="cr-l">${s.line}</p><p class="cr-i">${s.items.join(", ")}</p></div></div>`).join("")}</section>
  <section class="cr-projects"><h2 class="cr-sr">Projects</h2>${projects.map((p) => `<article data-t="${p.id === "flowstate" ? "flow" : p.id}" class="cr-p-${p.id}"><h3>${p.name}</h3><div><p class="cr-d">${p.desc}</p><p class="cr-k">${p.kind}, ${p.year}. ${p.stack.join(", ")}</p>${p.link ? `<a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a>` : p.status ? `<p class="cr-s">${p.status}</p>` : ""}</div></article>`).join("")}</section>
  <section class="cr-contact" data-t="contact"><h2 class="cr-sr">Contact</h2><a class="cr-mail" href="mailto:${profile.email}">${profile.email}</a><a class="cr-git" href="${profile.github}" target="_blank" rel="noopener">GitHub</a></section></div>`;
}

export default {
  id: "crowd", name: "Crowd", line: "A few thousand people on a plaza, one intention.",
  theme: { ground: "#cbbba5", ink: "#231c17", accent: "#c4321c", dark: false },
  palettes,
  scenes: [
    { id: "hero", role: "hero", name: "The name", len: 1.7, hold: [0, 0.55], still: 0.3 },
    { id: "quote", role: "quote", name: "Louder", len: 2, hold: [0.32, 0.8], still: 0.55 },
    { id: "about", role: "about", name: "One in the middle", len: 2, hold: [0.32, 0.8], still: 0.55 },
    { id: "skills", role: "skills", name: "Six groups", len: 4.6, hold: [0.12, 0.92], still: 0.2 },
    { id: "projects", role: "projects", name: "Four formations", len: 8.6, hold: [0.085, 0.93], still: 0.16 },
    { id: "contact", role: "contact", name: "One left", len: 1.8, hold: [0.48, 1], still: 0.8, theme: { ground: "#1c2438", ink: "#f3ece2", dark: true } },
  ],
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("cr"); root.innerHTML = markup();
    const $ = (s) => root.querySelector(s), canvas = $("canvas");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
    const phone = Math.min(width, height) < 600, N = phone ? 2700 : 4500;
    const v3 = (a = [0, 0, 0]) => new THREE.Vector3(...a), v4 = () => new THREE.Vector4();
    const SM = phone ? 2048 : 4096, LS = 1024;
    const shadowRT = new THREE.WebGLRenderTarget(SM, SM, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(SM, SM, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    shadowRT.depthTexture.minFilter = shadowRT.depthTexture.magFilter = THREE.NearestFilter;
    const denRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false });
    const lampRT = new THREE.WebGLRenderTarget(LS, LS, { depthBuffer: false, generateMipmaps: false });
    const load = (url) => new THREE.TextureLoader().loadAsync(url).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; });
    const [tCon, tConH] = await Promise.all([load(CONCRETE), load(CONCRETE_H), document.fonts.load('500 1em "Hanken Grotesk Variable"'), document.fonts.load('400 1em "Hanken Grotesk Variable"')]);
    const tNoise = cloudTexture(512);
    const u_ = (value) => ({ value });
    const UN = {
      uSun: u_(v3()), uSunCol: u_(v3()), uSky: u_(v3()), uBounce: u_(v3()), uLampCol: u_(v3()), uShM: u_(new THREE.Matrix4()), uShI: u_(v4()), uShadow: u_(shadowRT.depthTexture), uDen: u_(denRT.texture), uDenR: u_(v4()), uDenPx: u_(20),
      uRoof: u_(v4()), uExp: u_(1), uLampOn: u_(0), uLamps: u_(Array.from({ length: 5 }, v4)), uLampSh: u_(lampRT.texture), uLampR: u_(v4()), uTintLo: u_(v3([1, 1, 1])), uTintHi: u_(v3([1, 1, 1])), uContrast: u_(0.2), uSat: u_(1),
      uRoofC: u_(new THREE.Vector2()), uWind: u_(0), uTr: u_([v4(), v4()]), uTm: u_([v4(), v4()]), tTree: u_(null), uCards: u_(0), uClose: u_(new THREE.Vector2()), uRes: u_(v3([1, 1, 0])), uQuiet: u_([v4(), v4()]), uFall: u_(v4()), uRing: u_(v4()), uStage: u_(v4()), uTer: u_(v4()), uCut: u_(v3()), uHome: u_(new THREE.Vector2()), uLane: u_(v4()), uStrip: u_(v4()), uDrain: u_(v4()), uWay: u_(Array.from({ length: 12 }, v4)), uWayW: u_(Array.from({ length: 12 }, () => v3())), uPud: u_(Array.from({ length: 8 }, v4)), uPudR: u_(new Float32Array(8)),
      uSnow: u_(0), uMirror: u_(0), uWear: u_(null), tCon: u_(tCon), tConH: u_(tConH), tNoise: u_(tNoise), uStone: u_(v3()), uStoneB: u_(v3()), uWet: u_(0), uBump: u_(0.5),
    };
    const M = materials(UN);
    const main = new THREE.Scene(), deep = new THREE.Scene(), den = new THREE.Scene(), lampScene = new THREE.Scene();
    for (const s of [main, deep, den, lampScene]) s.matrixWorldAutoUpdate = false;
    const add = (scene, geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; scene.add(m); return m; };

    // ---- people: five figures, each drawn once per pass
    let wear, crowd = null, keys = null;
    const F = 12, sets = [...KINDS, "one", "close"].map((kind, k) => {
      const one = kind === "one" || kind === "close", cap = one ? 1 : N, data = new Float32Array(cap * F), ib = new THREE.InstancedInterleavedBuffer(data, F).setUsage(THREE.DynamicDrawUsage);
      const inst = (g) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); ["iA", "iB", "iC"].forEach((n, i) => q.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); q.instanceCount = 0; return q; };
      const close = kind === "close", hi = inst(close ? onePerson(1.5) : person(one ? "coat" : kind, one ? 2.4 : phone ? 0.75 : 0.95)), lo = inst(close ? onePerson(0.7) : person(one ? "coat" : kind, one ? 1.4 : 0.6));
      const mir = add(main, hi, M.mirror, 0); add(main, hi, M.body, 1); add(deep, lo, M.depth, 0); add(lampScene, one ? hi : lo, M.lampShade, 0);
      return { data, ib, hi, lo, mir, n: 0 };
    });
    const dotPos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage), dotGeo = new THREE.BufferGeometry().setAttribute("position", dotPos);
    const dots = new THREE.Points(dotGeo, M.density); dots.frustumCulled = false; den.add(dots);

    // ---- stone, platforms, lamps
    const ground = add(main, new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), M.ground, 5), heaven = add(main, new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), M.heaven, -5);
    const solids = (geo, n, colour, cut = false) => {
      const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set(colour, i * 3); geo.setAttribute("iCol", new THREE.InstancedBufferAttribute(col, 3));
      const mesh = (mat, scene, order) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false; scene.add(m); return m; };
      const m = mesh(cut ? M.stone : M.solid, main, 2); m.shadow = mesh(M.solidDepth, deep, 0); m.twin = mesh(cut ? M.stoneMirror : M.solidMirror, main, 0); m.shadow.instanceMatrix = m.twin.instanceMatrix = m.instanceMatrix; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.n = 0; return m;
    };
    const wood = [0.40, 0.27, 0.15], pale = [0.62, 0.47, 0.29], cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s).translate(0, h / 2, 0), box = (w, h, d, b = 0.02) => roundShape(w, h, d, b);
    const bars = solids(plinth(3.75, 13), 24, [0.55, 0.505, 0.44], true);
    const gaps = solids(new THREE.PlaneGeometry(3.93, 3.93).rotateX(-Math.PI / 2).translate(0, 0.005, 0), 24, [0.13, 0.115, 0.10]); // the dark joint each block stands in
    let steps = null;
    const crates = solids(box(0.7, 0.5, 0.6), 420, wood), planks = solids(box(0.36, 0.1, 6.4), 40, pale), slabs = solids(box(1.12, 0.11, 1.12), 60, [0.27, 0.28, 0.30]);
    const cloth = solids(new THREE.PlaneGeometry(1, 1, 56, 12).rotateX(-Math.PI / 2), 1, [0.115, 0.205, 0.34]), roll = solids(new THREE.CylinderGeometry(1, 1, 1, 24).rotateX(Math.PI / 2), 1, [0.11, 0.19, 0.32]);
    const mast = solids(cyl(0.17, 0.27, 1, 18), 1, [0.58, 0.44, 0.28]), ropes = solids(cyl(0.045, 0.045, 1, 6), 6, [0.55, 0.47, 0.34]);
    const horn = solids(new THREE.CylinderGeometry(0.37, 0.06, 1.15, 32, 1).rotateX(Math.PI / 2).translate(0, 0, 0.575), 1, [0.88, 0.87, 0.84]), stage = solids(new THREE.CylinderGeometry(1.42, 1.5, 0.72, 64).translate(0, 0.36, 0), 1, [0.17, 0.165, 0.16]);
    const LAMP_H = 3.7, iron = [0.045, 0.05, 0.055], turned = (pts, s) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), s);
    const pole = solids(turned([[0.0, 0], [0.15, 0], [0.15, 0.06], [0.085, 0.12], [0.075, 0.7], [0.052, 0.78], [0.042, LAMP_H - 0.36], [0.075, LAMP_H - 0.33], [0.085, LAMP_H - 0.28], [0, LAMP_H - 0.28]], 20), 5, iron);
    const hat = solids(turned([[0.0, LAMP_H - 0.28], [0.10, LAMP_H - 0.28], [0.13, LAMP_H - 0.24], [0.17, LAMP_H + 0.02], [0.18, LAMP_H + 0.16]], 28), 5, [2, 2, 2]), cap_ = solids(turned([[0.18, LAMP_H + 0.10], [0.37, LAMP_H + 0.08], [0.385, LAMP_H + 0.10], [0.36, LAMP_H + 0.14], [0.17, LAMP_H + 0.235], [0.075, LAMP_H + 0.27], [0.06, LAMP_H + 0.34], [0, LAMP_H + 0.36]], 36), 5, iron);
    const all = [bars, gaps, crates, planks, slabs, cloth, roll, mast, ropes, horn, stage, pole, hat, cap_], mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), va = v3(), vb = v3(), vs = v3([1, 1, 1]), eul = new THREE.Euler(), Y1 = v3([0, 1, 0]);
    const set = (m, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => { if (m.n >= m.instanceMatrix.count) return; quat.setFromEuler(eul.set(rx, ry, rz, "YXZ")); m.setMatrixAt(m.n++, mtx.compose(va.set(x, y, z), quat, vs.set(sx, sy, sz))); };
    const rod = (m, ax, ay, az, bx, by, bz) => { vb.set(bx - ax, by - ay, bz - az); const L = vb.length(); quat.setFromUnitVectors(Y1, vb.divideScalar(L)); m.setMatrixAt(m.n++, mtx.compose(va.set(ax, ay, az), quat, vs.set(1, L, 1))); };
    const begin = (list, on) => { for (const m of list) { m.n = 0; m.visible = m.shadow.visible = on; } }, end = (list) => { for (const m of list) { m.count = m.shadow.count = m.twin.count = m.n; if (!m.n) m.visible = m.shadow.visible = false; m.instanceMatrix.needsUpdate = true; } };

    const camera = new THREE.PerspectiveCamera(FOV, 1, 20, 900), sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    sunCam.matrixAutoUpdate = false;
    let W = width, H = height, aspect = W / H, portrait = aspect < 0.85, dpr = 1, look = LOOK.stone, pal = palettes[0], t0 = null, slow = 0;

    function build() {
      portrait = aspect < 0.85; keys = buildKeys({ N, aspect, portrait, U });
      const old = crowd; crowd = new Crowd(N, wear.tribe); if (old) crowd.shout = old.shout; crowd.setKeys(keys); built = aspect;
      const c = keys.at(-1).one, s = portrait ? 11 : 15.5, p = keys.plan, st = keys.find((k) => k.steps).steps;
      begin([pole, hat, cap_], false); p.lamps.forEach(([x, z], i) => { UN.uLamps.value[i].set(x, LAMP_H - 0.05, z, i ? 0.5 : 1); for (const m of [pole, hat, cap_]) set(m, x, 0, z); }); end([pole, hat, cap_]);
      UN.uLampR.value.set(c[0] + (portrait ? 0 : 4), c[1], s * 2, s * 2);
      if (steps) { all.splice(all.indexOf(steps), 1); main.remove(steps, steps.twin); deep.remove(steps.shadow); steps.geometry.dispose(); }
      steps = solids(stairs(st), 1, [0.555, 0.52, 0.46], true); steps.setMatrixAt(0, mtx.makeTranslation(st.x, 0, st.z)); all.push(steps);
      UN.uStage.value.set(st.x, st.z, st.r0, 0); UN.uRing.value.set(...p.ring, 1); UN.uTer.value.set(...p.terrace); UN.uCut.value.set(...p.cuts); UN.uHome.value.set(...p.home); UN.uLane.value.set(...p.lanes); UN.uStrip.value.set(...p.strip); UN.uDrain.value.set(p.drain, 0, 0, 0);
    }
    // the shader knows a dozen ways and eight puddles at a time: the nearest ones
    function nearby(cam) {
      const reach = cam.V * Math.max(1, aspect) * 0.75 + 12, near = (list, dist) => list.map((w) => [dist(w), w]).filter((q) => q[0] < reach).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
      const W = near(keys.plan.ways, ([a, b, c, d]) => { const dx = c - a, dz = d - b, t = clamp(((cam.x - a) * dx + (cam.z - b) * dz) / (dx * dx + dz * dz)); return Math.hypot(a + dx * t - cam.x, b + dz * t - cam.z); }), P = near(keys.plan.puddles, ([a, b]) => Math.hypot(a - cam.x, b - cam.z));
      for (let i = 0; i < 12; i++) { const w = W[i]; w ? (UN.uWay.value[i].set(w[0], w[1], w[2], w[3]), UN.uWayW.value[i].set(w[4], w[5], w[6])) : (UN.uWay.value[i].set(9e3, 9e3, 9e3 + 1, 9e3), UN.uWayW.value[i].set(1, 0, 0)); }
      for (let i = 0; i < 8; i++) { const p = P[i]; p ? (UN.uPud.value[i].set(p[0], p[1], p[2], p[3]), (UN.uPudR.value[i] = p[4])) : UN.uPud.value[i].set(9e3, 9e3, 1, 1); }
    }
    let built = 0;
    function dress() {
      const p = pal; wear = wardrobe(N, rng, { coat: p.accent, snow: look.snow }); UN.uWear.value?.dispose();
      const t = new THREE.DataTexture(wear.data, 8, N); t.needsUpdate = true; UN.uWear.value = t;
      UN.tTree.value?.dispose(); UN.tTree.value = treeTexture(rng(pal.id === "snow" ? 12 : 11), pal.id === "snow");
    }
    function setPalette(id) {
      pal = palettes.find((x) => x.id === id) ?? palettes[0]; look = LOOK[pal.id]; const had = !!wear; dress(); if (had && crowd) crowd.tribe = wear.tribe;
      UN.uStone.value.set(...look.stone); UN.uStoneB.value.set(...look.stoneB); UN.uWet.value = look.wet; UN.uSnow.value = look.snow; UN.uContrast.value = look.con; UN.uSat.value = look.sat; UN.uTintLo.value.set(...look.lo); UN.uTintHi.value.set(...look.hi);
      root.style.setProperty("--ink", pal.ink); root.style.setProperty("--accent", pal.accent); for (const s of sets) s.mir.visible = !!look.wet;
    }

    // ---- words
    const words = [...root.querySelectorAll("[data-t]")].map((el) => ({ el, id: el.dataset.t, v: -1 }));
    const WIN = { hero: [-1, -0.9, 0.55, 0.72], quote: [1.2, 1.32, 1.8, 1.9], about: [2.2, 2.32, 2.8, 2.9], skills: [3.07, 3.12, 3.92, 3.96], mirae: [4.055, 4.085, 4.27, 4.29], home: [4.34, 4.365, 4.5, 4.52], flow: [4.565, 4.59, 4.71, 4.728], meridian: [4.79, 4.815, 4.935, 4.955], contact: [5.38, 5.48, 9, 10] };
    const sk = [...root.querySelectorAll(".cr-sk")].map((el) => ({ el, btn: el.querySelector("button"), body: el.querySelector(".cr-in"), h: 0, b: 0, v: -1 }));
    let pick = -1, pickU = 0;
    const onPick = (e) => { const b = e.target.closest?.("button[data-i]"); if (b) { pick = +b.dataset.i; pickU = lastU; } };
    root.addEventListener("click", onPick); root.addEventListener("focusin", onPick);
    const measure = () => { for (const s of sk) { s.b = s.btn.offsetHeight; s.h = s.body.offsetHeight; s.v = -1; } zone(); };

    let lastU = 0; const pt = { x: 0, z: 0, r: 5, on: 0, has: false, trail: [] }, foot = [], vp = new THREE.Matrix4();
    const day = (u, D = DAY) => { let i = 0; while (i < D.length - 2 && u >= D[i + 1][0]) i++; const a = D[i], b = D[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])); return a.map((v, j) => lerp(v, b[j], t)); };
    const mixCam = (a, b, p) => { const t = smooth(p) * 0.4 + p * p * p * (p * (p * 6 - 15) + 10) * 0.6; const far = clamp((Math.hypot(a.x - b.x, a.z - b.z) - 40) / 60); return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), V: Math.exp(lerp(Math.log(a.V), Math.log(b.V), t)) * (1 + far * 0.2 * Math.sin(Math.PI * t) ** 2), tilt: lerp(a.tilt, b.tilt, t) }; };
    function cameraAt(u) {
      const { a, b, p } = crowd.segment(u), ka = keys[a], kb = keys[b], drift = (k) => { const q = clamp((u - k.u0) / (k.u1 - k.u0)); return { ...k.cam, V: k.cam.V * (1.012 - 0.024 * q) }; };
      return a === b ? drift(ka) : mixCam(drift(ka), drift(kb), ka.name === "about" ? p ** 0.74 : p); // here the camera goes ahead and lets the files come to it
    }

    function frame(u, time, dt, pointer) {
      const T = reduced ? 40 : time; if (t0 == null) t0 = time;
      arrive = arrive == null ? (reduced || u > 0.02 ? 99 : 0) : Math.abs(u - lastU) > 0.06 ? 99 : arrive + dt * (u > 0.012 ? 7 : 1); crowd.intro = arrive; lastU = u;
      // skills: which group is out front
      const q = clamp((u - 3.1) / 0.835, 0, 0.9999) * 6, cur = Math.floor(q), f = q - cur;
      if (pick >= 0 && (Math.abs(u - pickU) > 0.07 || u < 3.05 || u > 3.95)) pick = -1;
      for (let i = 0; i < 6; i++) {
        let o = i === cur ? 1 - (i < 5 ? smooth((f - 0.8) / 0.2) * 0.5 : 0) : i === cur + 1 ? smooth((f - 0.8) / 0.2) * 0.5 : 0; if (i === cur && i > 0) o = Math.min(o, 0.5 + 0.5 * smooth(f / 0.2)); if (i === cur - 1) o = 0.5 - 0.5 * smooth(f / 0.2);
        if (pick >= 0) { o = i === pick ? 1 : 0; crowd.open[i] += (o - crowd.open[i]) * (1 - Math.exp(-dt * 2.6)); } else if (u > 3 && u < 4 && Math.abs(crowd.open[i] - o) > 0.12 && Math.abs(u - lastSk) < 0.03) crowd.open[i] += (o - crowd.open[i]) * (1 - Math.exp(-dt * 5)); else crowd.open[i] = o;
      }
      list(cur, f, dt, Math.abs(u - lastSk) > 0.05); lastSk = u;
      // camera
      const cam = cameraAt(u), d = cam.V / 2 / Math.tan((FOV * Math.PI) / 360);
      camera.position.set(cam.x, d * Math.cos(cam.tilt), cam.z + d * Math.sin(cam.tilt)); camera.up.set(0, 1, 0); camera.lookAt(cam.x, 0, cam.z); camera.near = d * 0.6; camera.far = d * 2.2; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      // pointer on the ground
      const wantOn = pointer.active && !reduced ? 1 : 0; const [gx, gz] = groundAt(cam, aspect, pointer.x, pointer.y); if (!pt.has && wantOn) { pt.x = gx; pt.z = gz; pt.has = true; } const e = 1 - Math.exp(-dt * 6); pt.x += (gx - pt.x) * e; pt.z += (gz - pt.z) * e; pt.on += (wantOn * (pointer.down ? 1.2 : 1) - pt.on) * (1 - Math.exp(-dt * 3)); pt.r = cam.V * 0.088;
      // the lane somebody leaves behind in a crowd, closing over about two seconds
      { const last = foot.at(-1); if (wantOn && (!last || Math.hypot(last.x - pt.x, last.z - pt.z) > pt.r * 0.3)) foot.push({ x: pt.x, z: pt.z, t: time }); while (foot.length && (time - foot[0].t > 1.9 || time < foot[0].t || foot.length > 16)) foot.shift(); pt.trail.length = 0; pt.trail.push({ x: pt.x, z: pt.z, w: 1, r: 1 }); for (const m of foot) { const a = 1 - (time - m.t) / 1.9; pt.trail.push({ x: m.x, z: m.z, w: Math.min(1, a * 1.5), r: 0.55 + 0.4 * a }); } }
      const one = keys.at(-1).one; { const to = Math.atan2(pt.x - one[0], pt.z - one[1]) - (Math.PI + 1.45), w = Math.atan2(Math.sin(to), Math.cos(to)); crowd.gaze = clamp(w, -1.4, 1.4) * pt.on; } crowd.wave = Math.max(0, Math.min(1, (time - (waveAt ?? -9)) * 3, 2.4 - (time - (waveAt ?? -9)) * 1.4)) * (0.92 + 0.08 * Math.sin(time * 11));
      crowd.update(u, T, dt, pt);
      // the light of the hour
      const [, el, az, sunK, dusk, lampK] = day(u), E = (el * lerp(look.elev, 1, dusk) * Math.PI) / 180, A = (az * Math.PI) / 180, sun = UN.uSun.value.set(Math.cos(E) * Math.cos(A), Math.sin(E), Math.cos(E) * Math.sin(A));
      const hr = day(u, HOUR).map((v, i) => (i === 8 ? v * (0.4 + 0.6 * look.hour) : lerp(1, v, look.hour))), low = clamp((33 - el) / 24) * 0.5, warm = [(1 + low * 0.05) * hr[1], (1 - low * 0.15) * hr[2], (1 - low * 0.40) * hr[3]]; UN.uSunCol.value.set(look.sun[0] * warm[0], look.sun[1] * warm[1], look.sun[2] * warm[2]).multiplyScalar(sunK * (0.9 / Math.max(0.42, Math.sin(E) * 1.6)) * (1 + low * 0.1));
      const sky = UN.uSky.value; sky.set(look.sky[0] * hr[4], look.sky[1] * hr[5], look.sky[2] * hr[6]); UN.uFall.value.set(hr[8], -cam.z - cam.V * 0.15, -cam.z + cam.V * 1.1, 0); sky.lerp(v3(look.dusk), dusk); UN.uBounce.value.set(...look.bounce).multiplyScalar(lerp(1, 0.1, dusk)); UN.uLampOn.value = lampK; UN.uLampCol.value.set(...look.lamp); UN.uExp.value = look.exp * hr[7] * lerp(1, 1.4, dusk);
      { let R = ROOF[0]; for (const r of ROOF) if (u >= r.from) R = r; let i = 0; while (i < R.h.length - 2 && u >= R.h[i + 1][0]) i++; const [a, b] = [R.h[i], R.h[i + 1]], h = lerp(a[1], b[1], clamp((u - a[0]) / (b[0] - a[0]))), c = keys.find((k) => k.name === R.at).cam; UN.uRoof.value.set(...R.n, h + (portrait ? (R.at === "skills" ? -400 : R.at !== "contact" ? -14 : 0) : 0), 0.0055 * 26 / Math.max(0.1, Math.sin(E))); UN.uRoofC.value.set(c.x, c.z); }
      UN.uWind.value = T * 0.8; keys.plan.trees.map((q) => { const c = keys.find((k) => k.name === q.key).cam; return [Math.hypot(c.x - cam.x, c.z - cam.z), q]; }).sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(([far, q], i) => { const on = far < 105 && sunK > 0, sx = -sun.x / sun.y, sz = -sun.z / sun.y, ux = Math.cos(q.dir) * q.len, uz = Math.sin(q.dir) * q.len, det = ux * sz - uz * sx; UN.uTr.value[i].set(q.x, q.z, on ? 0.94 : 0, q.from ?? 0); UN.uTm.value[i].set(sz / det, -sx / det, -uz / det / q.s, ux / det / q.s); });
      UN.uClose.value.set(smooth((u - 5.12) / 0.22), T); { const q = zones.filter((z) => !z.coat && Math.abs(z.w.v) > 0.01 && z.w.v !== -1.5).sort((a, b) => Math.abs(b.w.v) - Math.abs(a.w.v)); UN.uRes.value.set(W * dpr, H * dpr, q[0] ? smooth(Math.abs(q[0].w.v)) : 0); for (let i = 0; i < 2; i++) q[i] ? UN.uQuiet.value[i].set(q[i].cx, q[i].cy, q[i].a, q[i].b) : UN.uQuiet.value[i].set(-9, -9, 1, 1); }
      UN.uCards.value = smooth((u - 1.15) / 0.12) * (1 - smooth((u - 1.84) / 0.1)); nearby(cam);
      // who is in the picture
      const m = vp.elements, X = crowd.X, Y = crowd.Y, Z = crowd.Z, sl = 1.9 / Math.tan(E), sx = -Math.cos(A) * sl, sz = -Math.sin(A) * sl; for (const s of sets) s.n = 0; let nd = 0;
      const px = (x, y, z) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return (m[0] * x + m[4] * y + m[8] * z + m[12]) / w; }, py = (x, y, z) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return (m[1] * x + m[5] * y + m[9] * z + m[13]) / w; };
      const live = zones.filter((q) => (q.k = Math.abs(q.w.v)) > 0.01 && q.w.v !== -1.5);
      for (let i = 0; i < N; i++) {
        if (live.length && Y[i] < 0.2 && i) { const sx0 = px(X[i], 0, Z[i]) * 0.5 + 0.5, sy0 = 0.5 - py(X[i], 0, Z[i]) * 0.5; if (sx0 > -0.1 && sx0 < 1.1 && sy0 > -0.1 && sy0 < 1.1) for (const q of live) { const dx = (sx0 - q.cx) / q.a, dy = (sy0 - q.cy) / q.b, r = (dx ** 4 + dy ** 4) ** 0.25; if (r < 1.25 && r > 1e-3) { const f = lerp(1, (1 + r * r * 0.16) / r, smooth(q.k)), [gx3, gz3] = groundAt(cam, aspect, q.cx + dx * f * q.a, q.cy + dy * f * q.b); X[i] = gx3; Z[i] = gz3; } } }
        const x = X[i], y = Y[i], z = Z[i], x0 = px(x, y, z), y0 = py(x, y, z), x1 = px(x + sx, 0, z + sz), y1 = py(x + sx, 0, z + sz), g = 1.05;
        if ((x0 > g && x1 > g) || (x0 < -g && x1 < -g) || (y0 > g && y1 > g) || (y0 < -g && y1 < -g)) continue;
        dotPos.array[nd * 3] = x; dotPos.array[nd * 3 + 1] = y; dotPos.array[nd * 3 + 2] = z; nd++;
        const s = i === 0 ? sets[u > 5 ? 6 : 5] : sets[wear.kind[i]], o = s.n++ * F, a = s.data; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = crowd.W[i]; a[o + 4] = crowd.P[i]; a[o + 5] = crowd.K[i]; a[o + 6] = crowd.A[i]; a[o + 7] = Math.floor((clamp(crowd.H[i], -1.45, 1.45) + 1.5) * 20 + 0.5) + clamp(crowd.S[i]) * 0.9; a[o + 8] = wear.scale[i] * SIZE; a[o + 9] = crowd.L[i]; a[o + 10] = crowd.E[i]; a[o + 11] = i;
      }
      for (const s of sets) { s.hi.instanceCount = s.lo.instanceCount = s.n; s.ib.clearUpdateRanges(); s.ib.addUpdateRange(0, s.n * F); s.ib.needsUpdate = true; }
      dotGeo.setDrawRange(0, nd); dotPos.clearUpdateRanges(); dotPos.addUpdateRange(0, nd * 3); dotPos.needsUpdate = true;
      // platforms, props
      const mer = keys.find((k) => k.name === "meridian"), showBars = u > 4.7 && u < 5.4, showSteps = Math.hypot(cam.x - keys.plan.stage[0], cam.z - keys.plan.stage[1]) < 130; steps.visible = steps.shadow.visible = showSteps;
      begin([bars], showBars); if (showBars) { const B = mer.bars; for (let b = 0; b < B.nx * B.nz; b++) set(bars, B.x[b], crowd.barHeight(mer, b, T, u) + 0.012, B.z[b], B.th); } end([bars]); begin([gaps], showBars); if (showBars) { const B = mer.bars; for (let b = 0; b < B.nx * B.nz; b++) set(gaps, B.x[b], 0, B.z[b], B.th); } end([gaps]); gaps.shadow.visible = false;
      jobs(u, T); placeSpeaker(u);
      const lampsNear = u > 4.7; for (const l of [pole, hat, cap_]) l.visible = l.shadow.visible = lampsNear;

      // sun camera wraps the visible ground
      const work = u > 1.85 && u < 3.1, hi = showBars ? 12 : work ? 13 : lampsNear ? 5 : showSteps ? 5 : 2.8, c = [groundAt(cam, aspect, -0.02, -0.02), groundAt(cam, aspect, 1.02, -0.02), groundAt(cam, aspect, -0.02, 1.02), groundAt(cam, aspect, 1.02, 1.02)];
      sunCam.position.set(cam.x + sun.x * 300, sun.y * 300, cam.z + sun.z * 300); sunCam.up.set(0, 1, 0); sunCam.lookAt(cam.x, 0, cam.z); sunCam.updateMatrix(); sunCam.updateMatrixWorld(true);
      let ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9, az_ = 1e9, bz = -1e9; const v = tmp;
      for (const [gx2, gz2] of c) for (const y of showBars ? [0, 11] : showSteps ? [0, 4] : work ? [0, 6] : [0]) { v.set(gx2, y, gz2).applyMatrix4(sunCam.matrixWorldInverse); ax = Math.min(ax, v.x); bx = Math.max(bx, v.x); ay = Math.min(ay, v.y); by = Math.max(by, v.y); az_ = Math.min(az_, -v.z); bz = Math.max(bz, -v.z); }
      Object.assign(sunCam, { left: ax - 0.4, right: bx + 0.4, bottom: ay - 0.4, top: by + 0.4, near: az_ - hi / Math.sin(E) - 3, far: bz + 3 }); sunCam.updateProjectionMatrix();
      UN.uShM.value.multiplyMatrices(half, sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse); UN.uShI.value.set(1 / (bx - ax + 0.8), 1 / (by - ay + 0.8), sunCam.far - sunCam.near, 0.03);
      let gx0 = 1e9, gx1 = -1e9, gz0 = 1e9, gz1 = -1e9; for (const [x, z] of c) { gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gz0 = Math.min(gz0, z); gz1 = Math.max(gz1, z); } const side = Math.max(gx1 - gx0, gz1 - gz0) + 4; UN.uDenR.value.set((gx0 + gx1) / 2, (gz0 + gz1) / 2, side, side); UN.uDenPx.value = (2.7 / side) * 1024;

      ground.position.set(Math.round(cam.x), 0, Math.round(cam.z)); ground.updateMatrix(); ground.updateMatrixWorld(true); heaven.visible = !!look.wet; if (look.wet) { heaven.position.set(cam.x, -Math.min(90, d * 0.6), cam.z); heaven.updateMatrix(); heaven.updateMatrixWorld(true); }
      for (const q of all) q.twin.visible = q.visible && !!look.wet;
      renderer.info.reset();
      renderer.setRenderTarget(denRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(den, sunCam);
      if (sunK > 0.002) { renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(deep, sunCam); }
      if (lampK > 0) { renderer.setRenderTarget(lampRT); renderer.clear(); for (let i = 0; i < 4; i++) { const L = UN.uLamps.value[i]; M.lampShade.uniforms.uLP.value.set(L.x, L.y, L.z); M.lampShade.uniforms.uCh.value.set(+(i === 0), +(i === 1), +(i === 2), +(i === 3)); renderer.render(lampScene, sunCam); } }
      renderer.setRenderTarget(null); const mirrorSky = look.mirror ?? [0.7, 0.75, 0.8], s0 = mirrorSky.map((x, i) => lerp(x, [0.06, 0.12, 0.27][i], dusk)); renderer.setClearColor(new THREE.Color(...s0), 1); M.heaven.uniforms.uHi.value.set(...[0.88, 0.92, 0.95].map((x, q) => lerp(x, [0.27, 0.34, 0.50][q], dusk))); M.heaven.uniforms.uLo.value.set(...[0.36, 0.54, 0.74].map((x, q) => lerp(x, [0.05, 0.095, 0.22][q], dusk))); renderer.clear(); renderer.render(main, camera);
      type(u);
      // give way on slow machines
      if (!reduced && dt > 0.026) { if (++slow > 50 && dpr > 0.8) { slow = 0; dpr = Math.max(0.8, dpr * 0.82); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); } } else slow = Math.max(0, slow - 1);
    }
    let lastSk = 0, waveAt = null, arrive = null; const tmp = v3(), half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), SIZE = 1.12;

    function placeSpeaker(u) {
      const k = keys[1], on = u > 0.55 && u < 2.3; begin([horn, stage], on); if (on) {
        const [x, z] = k.origin; set(stage, x, 0, z);
        const w = crowd.W[0], a = u < 1.95 ? Math.max(0.001, clamp(-crowd.A[0])) : 0.001; set(horn, crowd.X[0] + Math.sin(w) * 0.22, crowd.Y[0] + 1.96, crowd.Z[0] + Math.cos(w) * 0.22, w, a, a, a, -0.13);
      } end([horn, stage]);
    }
    // boxes for the ones who ship
    function haul(u) {
      const ki = keys.findIndex((x) => x.steps), k = keys[ki], up = smooth(crowd.open[5] * 1.6 - 0.1), far = keys.portrait ? 0.82 : 1; if (up < 0.01) return;
      { const [x, z, f] = k.stack; for (let l = 0; l < 6; l++) for (let q = 0; q < 4; q++) for (let r = 0; r < 7; r++) { const n = q * 7 + r, s = f * smooth(up * 3 - l * 0.3 - (n % 9) * 0.03); if (s < 0.01 || (l === 5 && (r > 5 || (q === 3 && r > 3)))) continue; set(crates, x + (q - 1.5) * 0.725 * f, l * 0.505 * f, z + (r - 3) * 0.625 * f, 0.03 * Math.sin(q * 5 + r * 3 + l * 7), s, s, s); } }
      for (const j of k.haul) { const i = k.who[j], h = smooth((-crowd.A[i] - 0.25) / 0.45), w = crowd.W[i]; if (h > 0.02) set(crates, crowd.X[i] + Math.sin(w) * 0.5, crowd.Y[i] + 0.98, crowd.Z[i] + Math.cos(w) * 0.5, w + Math.PI / 2, h * 0.92 * far, h * 0.9 * far, h * 0.92 * far); }
    }
    // the six jobs: planks, crates, cloth, paving, a pole. The things are there before the people come and stay when they go.
    const CL = cloth.geometry.attributes.position, CN = cloth.geometry.attributes.normal, CU = cloth.geometry.attributes.uv;
    function jobs(u, T) {
      const kit = [crates, planks, slabs, cloth, roll, mast, ropes], on = u > 1.84 && u < 3.1; begin(kit, on || (u > 2.9 && u < 4.1)); if (u > 2.98 && u < 4.1) haul(u); if (!on) { end(kit); return; }
      const ki = keys.findIndex((x) => x.name === "about"), k = keys[ki], s = k.sz, arr = smooth((u - 2.2) / 0.1), show = arr * (1 - smooth((u - 2.8) / 0.07)), leave = clamp((u - 2.8) / 0.09), wob = (n, a) => Math.sin(n * 12.9898) * a;
      if (k.teams) { const { x, z } = k.teams, show = arr; for (let i = 0; i < 14; i++) set(planks, x + ((i % 5) - 2) * 0.42 + wob(i, 0.05), 0.05 + Math.floor(i / 5) * 0.11, z - 0.6 * s + wob(i + 3, 0.25), wob(i, 0.03), 1, 1, s); for (let i = 0; i < k.teams.n; i++) { const p = crowd.team(k.teams, i, T); if (show > 0.02) set(planks, lerp(x, p.x + Math.cos(p.yaw) * 0.02, show), lerp(0.4, 1.47 * 1.08, show), lerp(z, p.z, show), p.yaw, 1, 1, s); } }
      { const c = k.chain, at = c.at; for (let i = 0; i < 9; i++) { const p0 = (T * 0.055 + i / 9) % 1, p = p0 + (1 - p0) * smooth(leave), e = s * smooth((1 - p) * 30); if (i < arr * 9 && e > 0.02) { const [x, z] = at(p); set(crates, x, 1.06 + 0.07 * Math.sin(p * c.n * 6.28), z, 0.25 * Math.sin(p * 47) - Math.cos(p * 2.6) * 0.2, e, e, e); } } for (const [e, n] of [[0, 14], [1, 24]]) { const [x, z] = at(e); for (let i = 0; i < n; i++) { const l = Math.floor(i / 8), a = i % 4, b = Math.floor((i % 8) / 4); set(crates, x + (e ? 1 : -1) * (1.5 + b * 0.68) * s, (l * 0.51) * s, z + (a - 1.5) * 0.78 * s, wob(i, 0.06), s, s, s); } } }
      { const q = crowd.clothAt(u), c = { ...k.cloth, x: k.cloth.x + q.dx, z: k.cloth.z + q.dz }, open = q.open, L = c.L * open, ux = Math.cos(c.th), uz = Math.sin(c.th), show = arr, lift = lerp(0.03, 0.98, show); if (q.go < 0.999) { for (let i = 0; i < CL.count; i++) { const a = CU.getX(i), b = CU.getY(i) * 2 - 1, X = (a * L) - c.L / 2, Z = -b * c.w * 0.5, f = 0.09 * show, w1 = X * 1.1 - T * 1.3 + b * 1.6, w2 = X * 0.45 + T * 0.7 - b; CL.setXYZ(i, X, lift - 0.34 * show * (1 - b * b) + f * Math.sin(w1) * (0.35 + 0.65 * (1 - b * b)) + f * 0.8 * Math.sin(w2), Z); const dx = f * 1.1 * Math.cos(w1) + f * 0.36 * Math.cos(w2), dz = -(0.68 * show * b + f * 1.6 * Math.cos(w1)) / (c.w * 0.5), l = Math.hypot(dx, 1, dz); CN.setXYZ(i, -dx / l, 1 / l, -dz / l); } CL.needsUpdate = CN.needsUpdate = true; set(cloth, c.x, 0, c.z, -c.th); const e = L - c.L / 2 + 0.12, R = lerp(0.62, 0.34, open); set(roll, c.x + ux * e, lerp(R, 1.0, show), c.z + uz * e, -c.th, R, R, c.w * 1.02); } }
      if (k.pave) { const p = k.pave, show = arr, n = Math.round(p.L / (1.16 * s)); for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) { if (i === n - 1 && r) continue; const [x, z] = p.at((i + 0.5) * 1.16 * s - p.L / 2, (r - 0.5) * 1.16 * s); set(slabs, x, 0.0, z, -p.th, s, 0.7, s); } const [sx, sz] = p.at(-p.L * 0.5 - 1.6 * s, -1.4 * s); for (let i = 0; i < 12; i++) set(slabs, sx + (i % 2) * 1.2 * s * Math.cos(p.th), Math.floor(i / 2) * 0.12, sz + (i % 2) * 1.2 * s * Math.sin(p.th), -p.th + wob(i, 0.06), s, 1, s);
        if (show > 0.3) for (const j of k.carry) { const i = k.who[j], w = crowd.W[i], S = 2 * Math.hypot(k.a[j] - k.x[j], k.b[j] - k.z[j]) + Math.PI * 2 * k.c[j], m = (((k.d[j] + k.e[j] * T) % S) + S) % S; if (m > S / 2 + 0.6 && m < S - 1) set(slabs, crowd.X[i] + Math.sin(w) * 0.5, 1.02, crowd.Z[i] + Math.cos(w) * 0.5, w, 0.72, 0.8, 0.62, 0.5); } }
      { const p = k.pole, e = lerp(0.035, 1.02, smooth((u - 2.0) / 0.32) * (1 - smooth((u - 2.8) / 0.085))) + 0.03 * show * Math.sin(T * 0.4), dx = Math.cos(p.th), dz = Math.sin(p.th), at = (r) => [p.x + dx * Math.cos(e) * r, 0.1 + Math.sin(e) * r, p.z + dz * Math.cos(e) * r]; rod(mast, ...at(0), ...at(p.len)); const top = at(p.len * 0.86); for (const [a, b, c, d] of p.hands) { const y = lerp(0.05, 1.32, show); rod(ropes, ...top, a, y, b); rod(ropes, a, y, b, c, y * 0.92, d); } }
      end(kit);
    }
    function type(u) {
      for (const w of words) { const [a, b, c, d] = WIN[w.id], v = reduced ? +(u >= (a + b) / 2 && u < (c + d) / 2) : Math.min(clamp((u - a) / (b - a)), 1 - clamp((u - c) / (d - c))), out = u > (b + c) / 2; const key = v * (out ? -1 : 1); if (key === w.v) continue; w.v = key; const st = w.el.style; st.visibility = v > 0.001 ? "visible" : "hidden"; const on = v > 0 && v < 1; const p = out ? 1 - v : v; const e0 = p * 130; const mk = !on ? "none" : out ? `linear-gradient(97deg, transparent ${e0 - 30}%, #000 ${e0}%)` : `linear-gradient(97deg, #000 ${e0 - 30}%, transparent ${e0}%)`; st.maskImage = mk; st.webkitMaskImage = mk; }
      if (u > 3 && u < 4) { let y = 0; sk.forEach((s, i) => { const o = tx.a[i], m = tx.h[i]; if (o !== s.v || s.y !== y) { s.el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; s.body.style.opacity = o.toFixed(3); s.body.style.visibility = o > 0.004 ? "inherit" : "hidden"; s.btn.style.opacity = (0.8 + 0.2 * o).toFixed(3); s.btn.setAttribute("aria-expanded", m > 0.5); s.v = o; s.y = y; } y += s.b + s.h * m; }); }
    }
    // The list of skills changes in three steps, so nothing is ever on top of anything: the open text goes, the titles move, the next text comes.
    const tx = { a: new Float32Array(6), h: new Float32Array(6), free: false };
    function list(cur, f, dt, jump) {
      let from = cur, to = cur, c = 0; if (f > 0.8 && cur < 5) { to = cur + 1; c = (f - 0.8) / 0.4; } else if (f < 0.2 && cur > 0) { from = cur - 1; c = 0.5 + f / 0.4; }
      if (pick >= 0) tx.free = true; else if (jump) tx.free = false;
      if (!tx.free) { tx.a.fill(0); tx.h.fill(0); const m = smooth((c - 0.3) / 0.4); if (from === to) tx.a[cur] = tx.h[cur] = 1; else { tx.h[from] = 1 - m; tx.h[to] = m; tx.a[from] = 1 - smooth(c / 0.28); tx.a[to] = smooth((c - 0.72) / 0.28); } return; }
      const want = pick >= 0 ? pick : c < 0.5 ? from : to; let busy = false; for (let i = 0; i < 6; i++) if (i !== want && tx.a[i] > 0) { tx.a[i] = reduced ? 0 : Math.max(0, tx.a[i] - dt / 0.16); busy ||= tx.a[i] > 0; } if (busy) return;
      const k = reduced ? 1 : 1 - Math.exp(-dt * 11); for (let i = 0; i < 6; i++) { const g = +(i === want); tx.h[i] += (g - tx.h[i]) * k; if (Math.abs(g - tx.h[i]) < 0.006) tx.h[i] = g; else busy = true; } if (busy && tx.h[want] < 0.97) return;
      tx.a[want] = reduced ? 1 : Math.min(1, tx.a[want] + dt / 0.22); if (pick < 0 && tx.a[want] === 1 && !busy && from === to) tx.free = false;
    }
    // people walk round the words
    let zones = [];
    const zone = () => { zones = words.map((w) => { let l = 1e9, t = 1e9, r = -1e9, b = -1e9; if (w.id === "skills") return null; const list = w.id === "about" || w.id === "contact" ? [...w.el.children] : w.el.matches("article") ? [...w.el.querySelectorAll("h3,p,a")] : [w.el]; for (const e of list) { const q = e.getBoundingClientRect(), z = root.getBoundingClientRect(); l = Math.min(l, q.left - z.left); t = Math.min(t, q.top - z.top); r = Math.max(r, q.right - z.left); b = Math.max(b, q.bottom - z.top); } l -= 58; t -= 78; r += 26; b += 34; return { w, cx: (l + r) / 2 / W, cy: (t + b) / 2 / H, a: (r - l) / 2 / W, b: (b - t) / 2 / H }; }).filter(Boolean); const h0 = portrait ? [0.72, 0.735] : [0.5, 0.795], q0 = words.find((w) => w.id === "hero"); zones.push({ w: q0, cx: h0[0] + 0.01, cy: h0[1], a: portrait ? 0.14 : 0.066, b: portrait ? 0.045 : 0.105, coat: true }); };
    function resize(w, hh) {
      W = w; H = hh; aspect = W / H; dpr = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); camera.aspect = aspect;
      root.classList.toggle("cr-tall", aspect < 0.85); if (Math.abs(built - aspect) > 0.02) build(); measure();
    }
    setPalette(palette); resize(W, H);
    camera.updateMatrixWorld(); await Promise.all([renderer.compileAsync(main, camera), renderer.compileAsync(deep, sunCam), renderer.compileAsync(den, sunCam), renderer.compileAsync(lampScene, sunCam)]);
    return {
      frame, resize, setPalette,
      press(x, y) { if (lastU > 1.1 && lastU < 1.95) crowd.shout = reduced ? -99 : performance.now() / 1000; if (lastU > 5.3) waveAt = performance.now() / 1000; },
      dispose() { root.removeEventListener("click", onPick); root.removeEventListener("focusin", onPick); for (const s of sets) { s.hi.dispose(); s.lo.dispose(); } for (const m of all) { m.geometry.dispose(); m.dispose(); m.shadow.dispose(); m.twin.dispose(); } dotGeo.dispose(); ground.geometry.dispose(); heaven.geometry.dispose(); for (const m of Object.values(M)) m.dispose(); for (const t of [shadowRT, denRT, lampRT, tCon, tConH, tNoise, UN.uWear.value, UN.tTree.value]) t.dispose(); shadowRT.depthTexture?.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.innerHTML = ""; root.classList.remove("cr", "cr-tall"); },
    };
  },
};
