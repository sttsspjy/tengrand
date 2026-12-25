// Paper: one pop-up book. Every chapter is a spread, every move is a page turn.
import * as THREE from "three";
import "@fontsource-variable/host-grotesk";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { Stage } from "./stage.js";
import { V, poly, rect, sheet, box, merge, mesh, put, clamp, lerp, smooth, smoother, span } from "./fold.js";
import { looks, palettes } from "./palettes.js";
import { buildHero } from "./hero.js";
import { buildHorn, buildSlices, buildRings, buildRecorder, buildHouse, buildStairs, buildTerrain, buildEnvelope } from "./spreads.js";

const PI = Math.PI, W = 2.35, Z0 = -2.15, Z1 = 2.15; // page width, far and near edge
const PL = 0.024, PP = 0.026, HB = 0.2, BT = 0.04; // a leaf is two sheets of stock pasted together; pitch in the block; half the book; the cover board
const scenes = [
  { id: "hero", role: "hero", name: "Paper arcade", len: 1.6, hold: [0, 0.6], still: 0.35 },
  { id: "quote", role: "quote", name: "Pleated horn", len: 2.2, hold: [0.28, 0.8], still: 0.55 },
  { id: "about", role: "about", name: "Interlocked planes", len: 2, hold: [0.24, 0.78], still: 0.5 },
  { id: "skills", role: "skills", name: "Six layers", len: 4.4, hold: [0.1, 0.9], still: 0.18 },
  { id: "projects", role: "projects", name: "Four pop-ups", len: 7.5, hold: [0.06, 0.95], still: 0.13 },
  { id: "contact", role: "contact", name: "Envelope", len: 1.8, hold: [0.4, 1], still: 0.75 },
];
// Turns in story position. Projects holds four spreads, so three turns happen inside it.
const TURNS = [[0.6, 1.28], [1.8, 2.24], [2.78, 3.1], [3.9, 4.06], [4.205, 4.315], [4.455, 4.565], [4.705, 4.815], [4.95, 5.4]];
const TUCK = [0.86, 0.9, 0.66, 0.95, 0.9, 0.78, 0.95, 0.58];
const toY = (() => { const acc = [0]; scenes.forEach((s) => acc.push(acc.at(-1) + s.len)); return (u) => { const i = clamp(Math.floor(u), 0, 5); return acc[i] + (u - i) * scenes[i].len; }; })();
const turnAt = (k, u) => span(toY(u), toY(TURNS[k][0]), toY(TURNS[k][1]));
// A heavy page: slow to lift, falls past the top, lands softly.
const fall = (p) => { p = clamp(p); const a = p * p * (3 - 2 * p), b = smoother(p); return lerp(a, b, 0.5); };

export default {
  id: "paper", name: "Paper", line: "A pop-up book where every page turn folds one scene flat and raises the next.",
  theme: { ground: palettes[0].ground, ink: palettes[0].ink, accent: palettes[0].accent, dark: true },
  palettes, scenes,
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("w-paper");
    const hy = (t) => t.replace(/-/g, `<span class="hy">-</span>`); // this face draws its hyphen as wide as a dash
    const project = (p) => `<section class="proj ${p.id}"><div class="col"><h2 class="nm" data-l>${p.name}</h2><p class="kd" data-l>${p.kind}, ${p.year}</p><p class="ds" data-l>${p.desc}</p><p class="sk" data-l>${p.stack.join(", ")}</p>${p.link ? `<p class="go" data-l><a href="${p.link}" target="_blank" rel="noreferrer">${p.link.replace("https://", "")}</a></p>` : p.status ? `<p class="go" data-l>${p.status}</p>` : ""}</div></section>`;
    root.innerHTML = `<canvas aria-hidden="true"></canvas>
      <section class="hero"><h1 class="vh">${profile.name}</h1><p class="role" data-l>${hy(profile.role)}</p><p class="st" data-l>${profile.statement}</p></section>
      <section class="quote"><p class="q" data-l>${quotes.louder}</p></section>
      <section class="about"><h2 class="vh">About</h2><div class="col"><p class="a1" data-l>${profile.about[0]}</p><p class="a2" data-l>${profile.about[1]}</p><p class="a2" data-l>${profile.about[2]}</p></div></section>
      <section class="skills"><h2 class="vh">Skills</h2><ul>${skills.map((s, i) => `<li><button type="button" data-k="${i}"><span class="ln"><span>${hy(s.title)}</span></span></button><div class="dt"><p>${s.line}</p><p>${s.items.join(", ").replace(/\S+-\S+/g, (x) => `<span class="nb">${x}</span>`)}</p></div></li>`).join("")}</ul></section>
      ${projects.map(project).join("")}
      <section class="contact"><h2 class="vh">Contact</h2><div class="col"><p class="em" data-l><a href="mailto:${profile.email}">${profile.email}</a></p><p class="gh" data-l><a href="${profile.github}" target="_blank" rel="noreferrer">GitHub</a></p></div></section>`;
    const st = new Stage(root.querySelector("canvas"), { light: Math.min(width, height) < 600 });
    st.camera.fov = 24;
    const texReady = new THREE.TextureLoader().loadAsync(new URL("../../assets/mat/paper_uncoated/normal.jpg", import.meta.url).href).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; st.tooth = t; for (const m of st.mats.values()) m.uniforms.uTooth.value = t; st.u.uTooth.value = t; });

    // ---- the book ----
    const table = mesh(box(240, 0.02, 240), st.mat("table")); table.matrix.setPosition(0, -HB - 0.01, 0); table.renderOrder = 9; st.scene.add(table);
    { const uv = table.geometry.attributes.uv, p = table.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); table.geometry.attributes.aSide.array.fill(0); }
    const EO0 = { wide: V(-0.76, 0, -0.06), tall: V(-W / 2, 0, 0.2) }; // middle of the envelope's top fold on the closed book
    const leaves = [], J0 = -7, J1 = 13;
    for (let j = J0; j < J1; j++) {
      const q = (n) => (((Math.sin(j * 91.7 + n * 37.3) * 4375.5) % 1) + 1) % 1; // stack is never perfectly flush
      const s = poly([[0, -Z1 + q(1) * 0.012], [W - q(2) * 0.02, -Z1 + q(4) * 0.018], [W - q(5) * 0.02, -Z0 - q(3) * 0.018], [0, -Z0 - q(6) * 0.012]]);
      const a = sheet(s, { t: PL / 2, z: PL / 4 }), b = sheet(s, { t: PL / 2, z: -PL / 4 }), e = b.attributes.aSide; for (let i = 0; i < e.count; i++) if (e.getX(i) === 2) e.setX(i, 3); // each half keeps its own cut edge
      const m = mesh(merge([a, b]), st.mat("leaf" + j, { stack: 0.14, crease: 1.1 })); m.renderOrder = 5; st.scene.add(m); leaves.push(m);
    }
    const lip = 0.055, boards = [0, 1].map(() => { const m = mesh(sheet(poly(rect(0, -Z1 - lip, W + lip, -Z0 + lip)), { t: BT }), st.mat("cover", { crease: 0 })); st.scene.add(m); return m; });
    const spine = mesh(box(0.05, 0.004, Z1 - Z0 - 0.05), st.mat("spine")); st.scene.add(spine); // binding cloth under the fold, so no light comes up through it
    // the round back of the cover: it runs from one board to the other and shows only while the book closes
    const backN = 16, back = (() => { const g = new THREE.CylinderGeometry(1, 1, 1, backN, 1, true).toNonIndexed(), n = g.attributes.position.count; g.setAttribute("aSide", new THREE.BufferAttribute(new Float32Array(n), 1)); const p = g.attributes.position; g.userData.k = Array.from({ length: n }, (_, i) => [0, p.getY(i)]); for (let f = 0; f < backN; f++) { [[f, 1], [f, 0], [f + 1, 1], [f, 0], [f + 1, 0], [f + 1, 1]].forEach(([k, y], c) => { g.userData.k[f * 6 + c] = [k / backN, y]; }); } const m = mesh(g, st.mat("cover")); m.material.side; st.scene.add(m); return m; })();
    const poseBack = (th, sq, dz) => { back.visible = th > 0.05; if (!back.visible) return; const g = back.geometry, P = g.attributes.position, Nn = g.attributes.normal, r0 = HB - 0.001; g.userData.k.forEach(([k, y], i) => { const a = k * th, f = 1 - 0.5 * Math.sin(PI * k) * (th / PI); P.setXYZ(i, r0 * Math.sin(a) * f, -r0 * Math.cos(a), ((y ? Z1 + lip : Z0 - lip) * sq + dz)); const l = Math.hypot(Math.sin(a), Math.cos(a) * f); Nn.setXYZ(i, Math.sin(a) / l, (-Math.cos(a) * f) / l, 0); }); P.needsUpdate = Nn.needsUpdate = true; };
    const R = PI / 180;
    let portrait = height > width, spreads = [], built = null, env = null;
    const build = () => {
      if (built === portrait) return; built = portrait; put(spine, V(0, -PL * 0.75, portrait ? -0.27 : 0), V(1, 0, 0), V(0, 1, 0), V(0, 0, portrait ? 0.87 : 0.99));
      for (const s of spreads) { s.group.traverse((o) => o.geometry?.dispose()); st.scene.remove(s.group); }
      spreads = [buildHero(st, { tall: portrait ? 1.7 : 1, eye: portrait ? 19.9 : 9.5 }), buildHorn(st, { scale: 1.12 }), buildSlices(st), buildRings(st), buildRecorder(st, { reach: portrait ? 1.3 : 1.52 }), buildHouse(st), buildStairs(st), buildTerrain(st)];
      if (env) { env.group.traverse((o) => o.geometry?.dispose()); st.scene.remove(env.group); }
      env = buildEnvelope(st, portrait ? { W: 2.06, H: 1.36, FL: 1.22, reach: 0.7, tilt: 40 * R } : { tilt: (90 - cams.wide[8].el) * R }); st.scene.add(env.group);
      for (const s of spreads) st.scene.add(s.group);
    };

    let look = looks[palette] ? palette : "ultramarine";
    let below = [], ringBase = null; let sunK = 1; const sunRGB = new THREE.Color(), ringOn = new THREE.Color();
    const setPalette = (id) => {
      look = looks[id] ? id : "ultramarine"; const L = looks[look];
      st.setColours((name) => {
        if (name === "table") return [L.table]; if (name === "cover") return [L.pages[8], L.pages[8], L.coverEdge ?? null, 0.12];
        const m = name.match(/^leaf(-?\d+)$/), pg = (j) => (j < 0 && j & 1 && L.under) || (j < 8 && L.pages[j]) || L.pages[(j & 1) + (j < 0 ? 0 : 6)]; if (m) { const j = +m[1]; return [pg(j), pg(j + 1), pg(j), 0.14, pg(j + 1)]; }
        if (portrait && (name === "env.in" || name === "env.top")) return [L.lining, L.parts["env.flap"], L.core]; // on a phone the flap lies against the cover, not the table
        if (name.startsWith("ring")) return [L.rings[+name[4]]]; const c = L.parts[name] ?? ["#ff00ff"], r = Array.isArray(c) ? c : [c]; return [r[0], r[1] ?? r[0], name === "rec.tape" ? r[0] : L.core];
      });
      ringBase = L.rings.map((c) => new THREE.Color(c)); ringOn.set(L.ringOn);
      const l = L.light, u = st.u; sunK = l.sunK; sunRGB.setRGB(...l.sun); u.uSky.value.setRGB(...l.sky).multiplyScalar(l.skyK); u.uAround.value.setRGB(...l.around).multiplyScalar(l.skyK); below = L.pages.map((c) => new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), l.belowMix ?? 0.25).multiply(new THREE.Color().setRGB(...(l.belowTint ?? [1, 1, 1]))).multiplyScalar(l.belowK)); u.uFill.value.setRGB(...l.fill).multiplyScalar(l.fillK);
      st.grade.uniforms.uShadowTint.value.set(l.tint); u.uTableDim.value = l.dim ?? 0.42; u.uClean.value = l.clean ?? 0;
      root.querySelectorAll("section").forEach((s, i) => s.style.setProperty("--ink", L.inks[i] ?? L.contactInk));
    };

    // ---- camera: one long lens, shifted instead of tilted ----
    // t target, az, el degrees, d distance, s lens shift (fraction of half frame)
    const cams = {
      wide: [
        { t: [0, 0.62, -0.1], az: 0, el: 15, d: 9.8, s: [0, 0.18], fl: 1, sun: [-38, 27] },
        { t: [0, 0.68, 0.1], az: 50, el: 20, d: 7.6, s: [0.36, -0.06], sun: [-62, 30], soft: 0.6 },
        { t: [0, 0.72, 0], az: -8, el: 20, d: 7.4, s: [0.4, -0.04], sun: [-70, 26] },
        { t: [0, 0.45, 0], az: 10, el: 41, d: 9.7, s: [0.38, 0.0], sun: [-66, 24] },
        { t: [0, 0.6, 0.1], az: -12, el: 20, d: 7.5, s: [0.42, 0], sun: [-48, 30] },
        { t: [0, 0.5, 0], az: 8, el: 25, d: 7.7, s: [-0.42, 0.02], sun: [-125, 20], soft: 0.5 },
        { t: [0, 0.78, 0.05], az: -30, el: 21, d: 7.9, s: [0.36, -0.03], sun: [-58, 27] },
        { t: [0, 0.5, 0], az: -12, el: 25, d: 7.5, s: [0.35, 0.02], sun: [-52, 28] },
        { t: [-W / 2, 0.3, 0], az: -82, el: 40, d: 9.2, s: [0.14, 0], sun: [-146, 19], i: 1.3 },
      ],
      tall: [
        { t: [0, 0.8, 0], az: 0, el: 17, d: 19.9, s: [0, 0.2], sun: [-38, 27] },
        { t: [0, 0.6, 0.1], az: 38, el: 23, d: 16.6, s: [0.1, 0.32], sun: [-62, 30], soft: 0.6 },
        { t: [0, 0.6, 0], az: -8, el: 22, d: 13.6, s: [0, 0.47], sun: [-70, 26] },
        { t: [0, 0.4, 0], az: 10, el: 36, d: 17.6, s: [0, 0.47], sun: [-66, 24] },
        { t: [0, 0.6, 0.1], az: -10, el: 22, d: 15, s: [0, 0.42], sun: [-48, 30] },
        { t: [0.42, 0.45, 0.1], az: 8, el: 28, d: 15, s: [0, 0.4], sun: [-125, 20], soft: 0.5 },
        { t: [0, 0.7, 0.05], az: -26, el: 24, d: 16.8, s: [0.05, 0.47], sun: [-58, 27] },
        { t: [0, 0.6, 0], az: -10, el: 27, d: 16.6, s: [0, 0.42], sun: [-52, 28] },
        { t: [-W / 2, 0.2, -0.2], az: -7, el: 50, d: 14.8, s: [0.02, 0.1], sun: [-66, 19], i: 1.3 },
      ],
    };
    let w = width, h = height;
    const K = { t: V(), az: 0, el: 0, d: 0, sx: 0, sy: 0, saz: 0, sel: 0 };
    const cam = (a, b, k) => {
      for (const [i, q] of ["x", "y", "z"].entries()) K.t[q] = lerp(a.t[i], b.t[i], k);
      for (const q of ["az", "el", "d"]) K[q] = lerp(a[q], b[q], k);
      K.i = lerp(a.i ?? 1, b.i ?? 1, k); K.fl = lerp(a.fl ?? 0, b.fl ?? 0, k); K.sx = lerp(a.s[0], b.s[0], k); K.sy = lerp(a.s[1], b.s[1], k); K.saz = lerp(a.sun[0], b.sun[0], k); K.sel = lerp(a.sun[1], b.sun[1], k); st.softness = lerp(a.soft ?? 1.1, b.soft ?? 1.1, k);
    };
    const hand = { x: 0.5, y: 0.5, on: 0 }, lift = new Float32Array(6), rise = new Float32Array(6); let lastAuto = -1, pick = null; let born = null;
    const sunDir = V(), focus = V();

    const place = () => {
      if (!portrait) { const f = Math.max(1, 1.62 * h / w), q = 1 - 1 / f; K.d *= f; K.sx += Math.sign(K.sx) * q * 0.3; K.sy -= K.fl * q * 0.8; } // narrower windows step back instead of cropping
      const az = K.az * R, el = K.el * R, c = st.camera;
      c.position.set(K.t.x + Math.sin(az) * Math.cos(el) * K.d, K.t.y + Math.sin(el) * K.d, K.t.z + Math.cos(az) * Math.cos(el) * K.d);
      c.up.set(0, 1, 0); if (K.el > 80) c.up.set(0, 0, -1); c.lookAt(K.t); c.updateProjectionMatrix();
      c.projectionMatrix.elements[8] = -K.sx; c.projectionMatrix.elements[9] = -K.sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      c.updateMatrixWorld();
    };
    // ---- words ----
    const splitLines = () => {
      for (const el of root.querySelectorAll("[data-l]")) {
        const src = (el.dataset.src ??= el.innerHTML); el.innerHTML = src;
        if (el.children.length) { el.innerHTML = `<span class="ln"><span>${src}</span></span>`; continue; }
        const words = src.split(" "); el.innerHTML = words.map((x) => `<span>${x}</span>`).join(" ");
        const rows = []; let top = null; for (const s of el.children) { const y = s.offsetTop; if (top === null || Math.abs(y - top) > 4) { rows.push([]); top = y; } rows.at(-1).push(s.textContent); }
        el.innerHTML = rows.map((r) => `<span class="ln"><span>${r.join(" ")}</span></span>`).join(" ");
      }
    };
    const show = (sec, a, b) => { // a: arrival 0..1, b: departure 0..1
      const on = a > 0 && b < 1; if (sec.hidden === on) sec.hidden = !on; if (!on) return;
      const ls = sec._ls ??= [...sec.querySelectorAll(".ln>span")], n = ls.length;
      ls.forEach((s, i) => { const d = Math.min(0.045 * i, 0.5), x = clamp((a - d) / 0.5), y = clamp((b - d * 0.4) / 0.7); const v = reduced ? 0 : (1 - x) ** 3 * 112 - y * y * 112; if (s._v !== v) { s._v = v; s.style.transform = v ? `translateY(${v.toFixed(2)}%)` : ""; } });
      const o = reduced ? smooth(a) * (1 - smooth(b)) : 1; if (sec._o !== o) { sec._o = o; sec.style.opacity = o; }
    };
    const S = [...root.querySelectorAll("section")];

    const EO = V(), E1 = V(), E2 = V(), EN = V();
    const items = [...root.querySelectorAll(".skills li")]; let rowH = 0, detH = [0]; const openA = new Float32Array(6);
    const measureSkills = () => { rowH = items[0].querySelector("button").offsetHeight; detH = items.map((l) => l.querySelector(".dt").offsetHeight); items[0].parentNode.style.height = `${rowH * 6 + Math.max(...detH)}px`; openA.fill(-1); };
    const skillText = (k, dt) => { let y = 0, f = reduced ? 1 : 1 - Math.exp(-dt * 7); items.forEach((l, i) => { const v = openA[i] < 0 ? +(i === k) : openA[i] + ((i === k ? 1 : 0) - openA[i]) * f; openA[i] = v; l.style.transform = `translateY(${y.toFixed(2)}px)`; const d = l.lastElementChild; d.style.opacity = smooth((v - 0.45) / 0.55); d.style.clipPath = `inset(0 0 ${((1 - v) * 100).toFixed(1)}% 0)`; l.classList.toggle("on", i === k); l.firstElementChild.setAttribute("aria-expanded", i === k); y += rowH + detH[i] * v; }); };
    items.forEach((l, i) => { const b = l.firstElementChild, go = () => (pick = i); b.addEventListener("click", go); b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && go()); b.addEventListener("focus", () => b.matches(":focus-visible") && go()); });
    // the address is set on the letter itself: size and place come from where the paper ends up
    // where the envelope lies on the turning cover: square to the reader, whatever way the book lies
    const poseEnv = (th, open, out) => { const c = Math.cos(th), s = Math.sin(th), a = (portrait ? cams.tall : cams.wide)[8].az * R, eo = portrait ? EO0.tall : EO0.wide; EN.set(s, -c, 0); EO.set(-c * eo.x, -s * eo.x, eo.z).addScaledVector(EN, HB);
      env.pose(EO, E1.set(-c * Math.cos(a), -s * Math.cos(a), -Math.sin(a)), E2.set(c * Math.sin(a), s * Math.sin(a), -Math.cos(a)), EN, open, out); };
    const setLetter = () => { const C = portrait ? cams.tall : cams.wide; cam(C[8], C[8], 0); place(); poseEnv(PI, 1, 1); const p = (x, y) => { const v = env.spot(x, y).project(st.camera); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h]; };
      const [x0, top] = p(-env.LW / 2, env.reach), [x1, edge] = p(env.LW / 2, 0), L = x1 - x0, y = S[8].style; y.setProperty("--fs", `${(L * 0.098).toFixed(2)}px`); y.setProperty("--top", `${(top + (edge - top) * 0.2).toFixed(1)}px`); y.setProperty("--x", `${((x0 + x1) / 2).toFixed(1)}px`); };
    build(); setPalette(look);
    const relayout = () => { S.forEach((s) => { s.hidden = false; }); splitLines(); S.forEach((s) => { s._ls = null; s._o = null; }); measureSkills(); setLetter(); };
    let ratio = 1.5, shown = 1, slow = 0.008, seen = 0;
    const resize = (nw, nh) => { w = nw; h = nh; portrait = h > w; build(); setPalette(look); st.camera.aspect = w / h; shown = Math.min(devicePixelRatio || 1, portrait ? 2 : 1.5); ratio = Math.max(1.5, shown); st.resize(w, h, shown, ratio); relayout(); };
    await Promise.all([texReady, document.fonts.load('400 1em "Host Grotesk Variable"'), document.fonts.load('500 1em "Host Grotesk Variable"')]);
    resize(width, height);

    // upload every spread and build the shaders now, so no page turn has to wait for them
    { const info = { time: 0, hand, still: true, lift: rise, run: 0 }; for (const s of spreads) { s.group.visible = true; s.pose(PI, info); } await st.renderer.compileAsync(st.scene, st.camera); cam(cams.wide[0], cams.wide[0], 0); place(); st.setSun(sunDir.set(-0.5, 0.5, 0.7).normalize(), focus.set(0, 0.3, 0), 3.4); st.render(); st.fresh = true; }
    const theta = new Float32Array(9);
    const frame = (u, time, dt, pointer) => {
      born ??= { t: time, on: u < 0.3 && !reduced };
      const age = born.on && u < 0.6 ? clamp((time - born.t) / 2.3) : 1;
      theta[0] = PI * lerp(0.5, 1, 1 - (1 - age) ** 4); // cover falling open, once, on arrival
      let turned = 0, k0 = 0;
      for (let k = 0; k < 8; k++) { const p = turnAt(k, u); theta[k + 1] = PI * fall(p); turned += p; if (p >= 1) k0 = k + 1; }
      const sq = portrait ? 0.884 : 1, dz = portrait ? -0.25 : 0, t7 = Math.min(turned, 7);
      const page = (m, th, off) => { const c = Math.cos(th), s = Math.sin(th); put(m, V(-s * off, c * off, dz), V(c, s, 0), V(0, 0, -sq), V(-s, c, 0)); };
      leaves.forEach((m, i) => { const j = i + J0;
        // the last leaf, the leaves under it and the cover board turn together as one block
        const th = j >= 7 ? theta[8] : j < -1 ? PI : theta[j + 1], deep = j >= 7 ? j - t7 : th <= 0 ? Math.max(0, j - turned) : th >= PI ? Math.max(0, turned - 1 - j) : 0;
        m.visible = deep * PP < HB - BT - 0.004; if (m.visible) page(m, th, (j < 7 && th >= PI ? 1 : -1) * deep * PP); });
      page(boards[0], PI, HB - BT / 2); page(boards[1], theta[8], -HB + BT / 2); poseBack(theta[8], sq, dz);
      st.u.uBook.value.set(-W - lip, (W + lip) * Math.max(Math.cos(theta[8]), 0.04), (Z0 - lip) * sq + dz, (Z1 + lip) * sq + dz);
      hand.on += ((pointer.active ? 1 : 0) - hand.on) * (1 - Math.exp(-dt * 2)); if (reduced) hand.on = 0;
      const su = clamp((u - 3 - 0.1) / 0.8, 0, 0.9999), auto = Math.floor(su * 6); if (auto !== lastAuto) { lastAuto = auto; pick = null; } const openK = pick ?? auto;
      const ke = u < 3 || u > 3.95 ? 1 : 1 - Math.exp(-dt * 4.5); for (let k = 0; k < 6; k++) lift[k] += ((k === openK ? 1 : 0) - lift[k]) * ke;
      const t2 = turnAt(2, u), t3 = turnAt(3, u), sink = smooth(span(t2, 0.86, 1)) * (1 - smooth(span(t3, 0, 0.3))); for (let k = 0; k < 6; k++) rise[k] = lift[k] * sink; // the raised layer settles before the page goes
      const info = { time, hand, still: reduced, lift: rise, accent: ringOn, bases: ringBase, run: clamp(u - 4, 0, 0.35) / 0.35 };
      spreads.forEach((s, i) => {
        const L = theta[i], Rr = theta[i + 1] ?? 0, phi = L - Rr, on = phi > 0.1; s.group.visible = on; if (!on) return;
        // sit on the two page surfaces; the largest pieces tuck in a little as the book shuts, as they would behind the leaf
        const bis = (L + Rr) / 2, lift0 = PL / 2 / Math.max(Math.sin(phi / 2), 0.03); s.group.position.set(Math.cos(bis) * lift0, Math.sin(bis) * lift0, 0); s.group.rotation.z = bis - PI / 2;
        s.group.scale.setScalar(lerp(TUCK[i], 1, smooth((phi - 0.25) / (i === 7 ? 1.9 : 1.15)))); s.pose(phi, info);
      });
      const e = 1 - Math.exp(-dt * 3.2); hand.x += ((pointer.active ? pointer.x : 0.5) - hand.x) * e; hand.y += ((pointer.active ? pointer.y : 0.5) - hand.y) * e;

      const C = portrait ? cams.tall : cams.wide, a = Math.min(k0, C.length - 1), b = Math.min(k0 + 1, C.length - 1);
      { const k = smoother(turnAt(Math.min(k0, 7), u)); cam(C[a], C[b], k); st.u.uBelow.value.copy(below[a]).lerp(below[b], k); const s = looks[look].light.suns; if (s) { const x = s[a] ?? C[a].sun, y = s[b] ?? C[b].sun; K.saz = lerp(x[0], y[0], k); K.sel = lerp(x[1], y[1], k); } }
      // seen from higher while things fold, so no open underside shows and every glue line stays in view
      K.el += 26 * Math.sin(PI * t3 ** 0.75) ** 1.5 + 24 * Math.sin(PI * t2 ** 2.2) ** 1.5; for (const [q, e] of [[1, 20], [4, 24], [5, 24], [6, 26]]) K.el += e * Math.sin(PI * turnAt(q, u)) ** 1.2;
      place();
      // the hand moves the lamp
      const sa = (K.saz + (hand.x - 0.5) * 22) * R, se = (K.sel - (hand.y - 0.5) * 9) * R;
      sunDir.set(Math.sin(sa) * Math.cos(se), Math.sin(se), Math.cos(sa) * Math.cos(se)); focus.set(K.t.x, 0.3, K.t.z);
      st.u.uSunCol.value.copy(sunRGB).multiplyScalar(sunK * K.i); st.setSun(sunDir, focus, 3.4);
      show(S[0], age > 0.25 ? span(age, 0.25, 0.9) : 0.001, span(turnAt(0, u), 0, 0.2));
      for (let k = 1; k < 9; k++) show(S[k], span(turnAt(k - 1, u), k === 8 ? 0.91 : 0.76, 1), k < 8 ? span(turnAt(k, u), 0, 0.2) : 0);
      if (!S[3].hidden) { S[3].style.setProperty("--dt", (span(turnAt(2, u), 0.88, 1) * (1 - span(turnAt(3, u), 0, 0.09))).toFixed(3)); skillText(openK, dt); }
      const tl = turnAt(7, u); env.group.visible = theta[8] > 0.05; if (env.group.visible) poseEnv(theta[8], smoother(span(tl, 0.46, 0.8)), smoother(span(tl, 0.7, 0.94)));
      // steady slowness lowers the pixel ratio one step, never back up during a visit
      if (dt < 0.05) { slow = lerp(slow, dt, 0.02); if (++seen > 240 && slow > 0.0125 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.84); shown = Math.min(shown, ratio); st.resize(w, h, shown, ratio); seen = 0; slow = 0.008; } }
      st.render();
    };
    return { frame, resize, setPalette, press() {}, dispose() { st.dispose(); root.classList.remove("w-paper"); } };
  },
};
