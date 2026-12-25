// The skills, as an open pop-up book: six paper rings, and the one being read stands up. Drawn again only when something in it moves.
import * as THREE from "three";
import "@fontsource-variable/host-grotesk";
import "./style.css";
import { skills } from "../content.js";
import { Stage } from "./stage.js";
import { V, poly, rect, sheet, box, merge, mesh, put, clamp, lerp, smooth } from "./fold.js";
import { buildRings } from "./rings.js";
import { buildFigures } from "./figures.js";
import { fibresAside } from "./aside.js";

const PI = Math.PI, R = PI / 180, W = 2.35, Z0 = -2.15, Z1 = 2.15; // page width, far and near edge
const PL = 0.024, PP = 0.026, HB = 0.2, BT = 0.04, LIP = 0.055; // a leaf is two sheets of stock pasted together; pitch in the block; half the book; the cover board
const blue = "#2c40cf", pink = "#ff5257", white = "#f1f1ef", navy = "#0d1346";
const PAGES = [white, pink, white, pink, white, pink, white, pink, pink], RINGS = ["#ff9c9a", "#ffb0ad", "#ffc4c1", "#fbd6d3", "#f5e5e3", white];
// The camera goes once round the book, a sixth of the way for every skill; the table changes its blue a little each time.
const ROUND = PI / 3, FOLLOW = 0.5, TABLE = ["#2c40cf", "#2456d2", "#186bc6", "#137aa8", "#2360ac", "#2b3a94"];
const LIGHT = { sun: [1.0, 0.95, 0.77], sunK: 1.34, sky: [0.57, 0.63, 1.1], skyK: 0.34, fill: [1, 0.86, 0.84], fillK: 0.1, tint: "#eef0ff", around: [0.42, 0.46, 1.35], belowK: 0.42 };
const CAMS = { wide: { t: [0, 0.45, 0], az: 10, el: 41, d: 9.7, s: [0.38, 0.0], sun: [-66, 24] }, tall: { t: [0, 0.4, 0], az: 10, el: 36, d: 17.6, s: [0, 0.47], sun: [-66, 24] } }; // one long lens, shifted instead of tilted

export default {
  theme: { ground: blue, ink: white, accent: pink, dark: true },
  async mount(root, { reduced, width, height, quality, breathe }) {
    const { weak, strong, phone } = quality; root.classList.add("w-paper"); root.style.setProperty("--ink", white);
    const hy = (t) => t.replace(/-/g, `<span class="hy">-</span>`); // this face draws its hyphen as wide as a dash
    root.innerHTML = `<canvas aria-hidden="true"></canvas><section class="skills" style="--dt:1"><h2 class="vh">Skills</h2><ul>${skills.map((s, i) => `<li><button type="button" data-k="${i}"><span class="ln"><span>${hy(s.title)}</span></span></button><div class="dt"><p>${s.line}</p><p>${s.items.join(", ").replace(/\S+-\S+/g, (x) => `<span class="nb">${x}</span>`)}</p></div></li>`).join("")}</ul></section>`;
    const st = new Stage(root.querySelector("canvas"), { light: phone, strong, weak }); st.camera.fov = 24;
    const ready = Promise.all([fibresAside().then((b) => st.setFibre(b)), document.fonts.load('400 1em "Host Grotesk Variable"'), document.fonts.load('500 1em "Host Grotesk Variable"'),
      new THREE.TextureLoader().loadAsync(new URL("../media/paper-normal.jpg", import.meta.url).href).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = st.aniso; st.tooth = t; st.u.uTooth.value = t; })]);

    // ---- the book, open in the middle ----
    const table = mesh(box(240, 0.02, 240), st.mat("table")); table.matrix.setPosition(0, -HB - 0.01, 0); table.renderOrder = 9; st.scene.add(table);
    { const uv = table.geometry.attributes.uv, p = table.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); table.geometry.attributes.aSide.array.fill(0); }
    const leaves = []; for (let j = -7; j < 13; j++) {
      const q = (n) => (((Math.sin(j * 91.7 + n * 37.3) * 4375.5) % 1) + 1) % 1; // stack is never perfectly flush
      const s = poly([[0, -Z1 + q(1) * 0.012], [W - q(2) * 0.02, -Z1 + q(4) * 0.018], [W - q(5) * 0.02, -Z0 - q(3) * 0.018], [0, -Z0 - q(6) * 0.012]]), a = sheet(s, { t: PL / 2, z: PL / 4 }), b = sheet(s, { t: PL / 2, z: -PL / 4 }), e = b.attributes.aSide;
      for (let i = 0; i < e.count; i++) if (e.getX(i) === 2) e.setX(i, 3); // each half keeps its own cut edge
      const m = mesh(merge([a, b]), st.mat("leaf" + j, { stack: 0.14, crease: 1.1 })); m.renderOrder = 5; st.scene.add(m); leaves.push([m, j]);
    }
    await breathe();
    const boards = [0, 1].map(() => { const m = mesh(sheet(poly(rect(0, -Z1 - LIP, W + LIP, -Z0 + LIP)), { t: BT }), st.mat("cover", { crease: 0 })); st.scene.add(m); return m; });
    const spine = mesh(box(0.05, 0.004, Z1 - Z0 - 0.05), st.mat("spine")); st.scene.add(spine); // binding cloth under the fold, so no light comes up through it
    const rings = buildRings(st); st.scene.add(rings.group); rings.group.position.set(0, PL / 2, 0);
    const figures = await buildFigures(st, rings.rings, breathe); rings.group.add(figures.group); let orbit = 0, idle = 0;
    let portrait = null;
    const lay = () => { // two stacks of leaves, left and right of the fold
      const p = height > width; if (p === portrait) return; portrait = p; const sq = p ? 0.884 : 1, dz = p ? -0.25 : 0;
      const page = (m, left, off) => put(m, V(0, left ? -off : off, dz), V(left ? -1 : 1, 0, 0), V(0, 0, -sq), V(0, left ? -1 : 1, 0));
      for (const [m, j] of leaves) { const left = j < 3, deep = left ? 2 - j : j - 3; m.visible = deep * PP < HB - BT - 0.004; if (m.visible) page(m, left, (left ? 1 : -1) * deep * PP); }
      page(boards[0], true, HB - BT / 2); page(boards[1], false, -HB + BT / 2); put(spine, V(0, -PL * 0.75, p ? -0.27 : 0), V(1, 0, 0), V(0, 1, 0), V(0, 0, p ? 0.87 : 0.99));
      st.u.uBook.value.set(-W - LIP, W + LIP, (Z0 - LIP) * sq + dz, (Z1 + LIP) * sq + dz);
    };
    const pg = (j) => (j < 8 && PAGES[j]) || PAGES[(j & 1) + (j < 0 ? 0 : 6)];
    st.setColours((name) => { if (name === "table") return [blue]; if (name === "cover") return [pink, pink, null, 0.12]; if (name === "spine") return [navy, navy]; if (name === "figure") return [white]; if (name === "spring") return [blue, blue]; if (name.startsWith("ring")) return [RINGS[+name[4]]]; const j = +name.slice(4); return [pg(j), pg(j + 1), pg(j), 0.14, pg(j + 1)]; });
    { const l = LIGHT, u = st.u, mul = (c, k) => new THREE.Color().setRGB(...c).multiplyScalar(k); u.uSunCol.value.copy(mul(l.sun, l.sunK)); u.uSky.value.copy(mul(l.sky, l.skyK)); u.uAround.value.copy(mul(l.around, l.skyK)); u.uFill.value.copy(mul(l.fill, l.fillK)); u.uBelow.value.copy(new THREE.Color(PAGES[3]).lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(l.belowK)); st.grade.uniforms.uShadowTint.value.set(l.tint); }
    const bases = RINGS.map((c) => new THREE.Color(c)), tables = TABLE.map((c) => new THREE.Color(c)), accent = tables[0].clone(), cloth = [st.mat("table"), st.mat("spring")], fill = st.u.uFillDir.value.clone(), UP = V(0, 1, 0);
    const dye = () => { for (const m of cloth) for (const n of ["uFront", "uBack"]) m.uniforms[n].value.copy(accent); };

    const hand = { x: 0.5, y: 0.5 }, lift = new Float32Array(6), sunDir = V(), focus = V(0, 0.3, 0); let auto = -1, pick = null;
    const C0 = () => CAMS[portrait ? "tall" : "wide"];
    const place = () => {
      const C = C0(), c = st.camera; let d = C.d, [sx, sy] = C.s; if (!portrait) { const f = Math.max(1, (1.62 * height) / width), q = 1 - 1 / f; d *= f; sx += Math.sign(sx) * q * 0.3; } // narrower windows step back instead of cropping
      const az = C.az * R + orbit, el = C.el * R; { const q = 0.5 - 0.5 * Math.cos(4 * az); if (portrait) sy += 0.03 + 0.075 * q; else sx += 0.12 * q * q / Math.max(1, (1.62 * height) / width) ** 3; d *= 1 + 0.035 * q * q; } // while a corner of the book points at the words, the picture gives way
      c.aspect = width / height; c.position.set(C.t[0] + Math.sin(az) * Math.cos(el) * d, C.t[1] + Math.sin(el) * d, C.t[2] + Math.cos(az) * Math.cos(el) * d); c.up.set(0, 1, 0); c.lookAt(...C.t); c.updateProjectionMatrix();
      c.projectionMatrix.elements[8] = -sx; c.projectionMatrix.elements[9] = -sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
    };
    // ---- the list ----
    const items = [...root.querySelectorAll(".skills li")], open = new Float32Array(6).fill(-1); let rowH = 0, detH = [], texts = true;
    const measure = () => { rowH = items[0].querySelector("button").offsetHeight; detH = items.map((l) => l.querySelector(".dt").offsetHeight); items[0].parentNode.style.height = `${rowH * 6 + Math.max(...detH)}px`; open.fill(-1); texts = true; };
    const list = (k, dt) => { // only while a row is opening or closing
      let y = 0, busy = false; const f = reduced ? 1 : 1 - Math.exp(-dt * 7);
      items.forEach((l, i) => { const want = +(i === k); let v = open[i] < 0 ? want : open[i] + (want - open[i]) * f; if (Math.abs(v - want) < 0.002) v = want; else busy = true; if (v !== open[i]) texts = true; open[i] = v; });
      if (!texts) return; texts = busy; items.forEach((l, i) => { const v = open[i], d = l.lastElementChild; l.style.transform = `translateY(${y.toFixed(2)}px)`; d.style.opacity = smooth((v - 0.45) / 0.55); d.style.clipPath = `inset(0 0 ${((1 - v) * 100).toFixed(1)}% 0)`; d.style.visibility = v > 0.01 ? "" : "hidden"; if (l._on !== (i === k)) { l._on = i === k; l.classList.toggle("on", i === k); l.firstElementChild.setAttribute("aria-expanded", i === k); } y += rowH + detH[i] * v; });
    };
    items.forEach((l, i) => { const b = l.firstElementChild, go = () => (pick = i); b.addEventListener("click", go); b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && go()); b.addEventListener("focus", () => b.matches(":focus-visible") && go()); });

    let dirty = true, slow = 0, k = 1, rough = false, seen = -1; const lamp = !weak; // the lamp stands still on slow machines
    const fit = () => { const shown = Math.min(devicePixelRatio || 1, portrait ? 2 : 1.5), px = strong ? Math.max(1.5, shown) : phone ? Math.max(1.5, Math.min(shown, 1.75)) : weak ? shown * 0.9 : shown; st.resize(width, height, shown, px, strong ? px : px * (weak ? 0.62 : 0.7) * k); place(); dirty = true; };
    const resize = (w, h) => { width = w; height = h; lay(); fit(); measure(); };
    await ready; await breathe(); resize(width, height); rings.pose({ lift, accent, bases }); sunDir.set(-0.5, 0.5, 0.7).normalize(); st.setSun(sunDir, focus, 3.4);
    await st.renderer.compileAsync(st.scene, st.camera); await breathe(); figures.pose(new Float32Array(6).fill(1), rings.top); st.render(); figures.pose(lift, rings.top); st.fresh = true; // every figure once, so none is sent to the chip later
    return {
      resize,
      frame(u, time, dt, pointer) {
        const now = Math.floor(clamp((u - 3.1) / 0.8, 0, 0.9999) * 6); if (now !== auto) { auto = now; pick = null; } const on = pick ?? auto, first = st.fresh, ke = first || reduced ? 1 : 1 - Math.exp(-dt * 4.5); let moving = false, sway = false;
        for (let i = 0; i < 6; i++) { const want = +(i === on); if (lift[i] === want) continue;
          if (want && lift[i] < 0.02) figures.face[i] = C0().az * R + (reduced ? 0 : i === auto ? (i + 0.5) * ROUND + idle * 0.035 : orbit); // a ring that opens turns its figures to where it will be read from
          lift[i] += (want - lift[i]) * ke; if (Math.abs(want - lift[i]) < 0.0015) lift[i] = want; moving = true; }
        // the hand moves the lamp
        const e = 1 - Math.exp(-dt * 3.2), hx = pointer.active && lamp && !reduced ? pointer.x : 0.5, hy2 = pointer.active && lamp && !reduced ? pointer.y : 0.5; if (Math.abs(hx - hand.x) + Math.abs(hy2 - hand.y) > 0.0015) { hand.x += (hx - hand.x) * e; hand.y += (hy2 - hand.y) * e; sway = true; }
        // the camera goes round as the page moves on, and slowly by itself where the machine can afford it
        if (strong && !reduced) { idle += dt; moving = true; } const to = reduced ? 0 : ((u - 3.1) / 0.8) * 6 * ROUND + idle * 0.035; if (Math.abs(to - orbit) > 1e-5) { orbit = to; place(); moving = true; }
        { let far = 0; for (const n of ["r", "g", "b"]) { const d = tables[on][n] - accent[n]; far = Math.max(far, Math.abs(d)); accent[n] += d * (first || reduced ? 1 : 1 - Math.exp(-dt * 2.6)); } if (far > 0.002) moving = true; else accent.copy(tables[on]); dye(); }
        list(on, dt); const rests = u === seen; seen = u; if (!moving && !sway && !dirty && !(rough && rests)) return;
        slow = dt > 0.021 && !first ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 16 && !strong && k > 0.7) { k *= 0.87; slow = 0; fit(); } // gives way on slow machines
        const C = C0(), sa = (C.sun[0] + (hand.x - 0.5) * 22) * R + orbit * FOLLOW, se = (C.sun[1] - (hand.y - 0.5) * 9) * R; sunDir.set(Math.sin(sa) * Math.cos(se), Math.sin(se), Math.cos(sa) * Math.cos(se));
        st.u.uFillDir.value.copy(fill).applyAxisAngle(UP, orbit); rings.pose({ lift, accent, bases }); figures.pose(lift, rings.top); st.setSun(sunDir, focus, 3.4); rough = (moving || sway) && !first; st.render(rough); dirty = false; // sharp again as soon as everything rests
      },
      dispose() { st.dispose(); root.classList.remove("w-paper"); },
    };
  },
};
