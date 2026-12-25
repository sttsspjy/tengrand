// SILK. One cloth covers and uncovers everything.
import * as THREE from "three";
import "@fontsource-variable/wix-madefor-display";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { loadClip, clipTextures, loadFloors, Sheet, Blend } from "./cloth.js";
import { shared, silkMaterial, depthMaterial, sweepMaterial, Finish, KeyShadow } from "./look.js";
import { CURTAIN_MOVE, BANNER_MOVE, DRAPE_MOVE, FOLD_MOVE, FOLD_SIZE } from "./curtain.js";
import { makeObjects, COLS, PL } from "./objects.js";
import { PALETTES } from "./palettes.js";

const DATA = {
  hang: new URL("./data/hang.bin", import.meta.url).href,
  curtain: new URL("./data/curtain.bin", import.meta.url).href, letters: new URL("./data/letters.bin", import.meta.url).href,
  lettersM: new URL("./data/letters-m.bin", import.meta.url).href, hand: new URL("./data/hand.bin", import.meta.url).href,
  banner: [new URL("./data/banner0.bin", import.meta.url).href, new URL("./data/banner1.bin", import.meta.url).href, new URL("./data/banner2.bin", import.meta.url).href], fold: new URL("./data/fold.bin", import.meta.url).href, floor: new URL("./data/floor.bin", import.meta.url).href,
  drape: [new URL("./data/drape0.bin", import.meta.url).href, new URL("./data/drape1.bin", import.meta.url).href, new URL("./data/drape2.bin", import.meta.url).href, new URL("./data/drape3.bin", import.meta.url).href],
};
const KIND = [0, 1, 2, 0, 1, 2], WIDE = [1, 1.04, .98, 1.05, .97, 1.02], FACE = [.10, -.12, .05, .16, -.08, -.16], LONG = [1, 1.02, .985, 1.01, .99, 1.025], DEEP = [-.52, -.02, -.44, .04, -.56, -.06]; // the six banners: which cloth, width, turn, length, distance
const PX = [7.6, 13.8, 20, 26.2], CX = 30.3; // where the plinths stand along the studio
const QN = (i) => [4 + .08 + i * .215, 4 + .08 + (i + 1) * .215];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const seg = (a, b, x) => clamp((x - a) / (b - a)), ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), sm = (a, b, x) => { const t = seg(a, b, x); return t * t * (3 - 2 * t); }, es = (a, b, x) => ease(seg(a, b, x));
const KF = 5; // curtain keyframes per second
// the last words of a paragraph stay together, so none stands alone on a line
const tie = (t, n = 2) => t.split(" ").reduceRight((a, w, i, all) => (i === all.length - 1 ? w : w + (i >= all.length - 1 - n ? "\u00a0" : " ") + a), "");
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export default {
  id: "silk", name: "Silk", line: "One heavy cloth covers and uncovers everything.",
  theme: { ground: PALETTES[0].ground, ink: PALETTES[0].ink, accent: PALETTES[0].accent, dark: true },
  palettes: PALETTES.map(({ id, name, ground, ink, accent }) => ({ id, name, ground, ink, accent })),
  scenes: [
    { id: "hero", role: "hero", name: "Name under silk", len: 1.8, hold: [0, .56], still: .2 },
    { id: "quote", role: "quote", name: "A hand behind the cloth", len: 2.2, hold: [.36, .7], still: .5 },
    { id: "about", role: "about", name: "The curtain drawn", len: 2.2, hold: [.36, .7], still: .5 },
    { id: "skills", role: "skills", name: "Six banners", len: 4.2, hold: [.2, .9], still: .3 },
    { id: "projects", role: "projects", name: "Four unveilings", len: 6.4, hold: [.08, .94], still: .2 },
    { id: "contact", role: "contact", name: "Folded", len: 1.8, hold: [.5, 1], still: .8 },
  ],
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("silk");
    root.innerHTML = `<canvas aria-hidden="true"></canvas>
<section class="hero"><h1 class="sr">${profile.name}</h1><div class="foot"><p class="role w">${profile.role}</p><p class="say w">${profile.statement}</p></div></section>
<section class="quote"><p>${quotes.alive.replace("Interactions ", "Interactions|").split("|").map((s) => `<span class="w" style="display:block">${s}</span>`).join("")}</p></section>
<section class="about"><div class="txt"><p class="lead w">${profile.about[0].replace(/\. /g, ".|").replace(/\bI /g, "I\u00a0").split("|").map((s) => `<span>${s}</span>`).join(" ")}</p><div class="rest"><p class="w">${tie(profile.about[1], 1)}</p><p class="w">${tie(profile.about[2])}</p></div></div></section>
<section class="skills"><h2 class="sr">Skills</h2>${skills.map((k, i) => `<div class="col" data-i="${i}"><h3><button type="button" class="w" aria-expanded="false">${k.title.replace(" &", "\u00a0&")}</button></h3><div class="more"><p class="line">${k.line}</p><ul>${k.items.map((t) => `<li>${t}</li>`).join("")}</ul></div></div>`).join("")}</section>
<section class="projects"><h2 class="sr">Projects</h2>${projects.map((p) => `<article><h3 class="w">${p.name}</h3><p class="kind w">${p.kind}, ${p.year}</p><p class="desc w">${p.desc}</p><p class="stack w">${p.stack.join(", ")}</p>${p.link ? `<p class="end w"><a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a></p>` : p.status ? `<p class="end w">${p.status}</p>` : ""}</article>`).join("")}</section>
<section class="contact"><div class="txt"><h2 class="w">Contact</h2><p class="mail w"><a href="mailto:${profile.email}">${profile.email}</a></p><p class="git w"><a href="${profile.github}" target="_blank" rel="noopener">GitHub</a></p></div></section>`;
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    let W = width || root.clientWidth || 1600, H = height || root.clientHeight || 900, phone = W / H < .8;
    const renderer = new THREE.WebGLRenderer({ canvas: $("canvas"), antialias: false, powerPreference: "high-performance" });
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = true;
    const [floors, ...raw] = await Promise.all([loadFloors(DATA.floor), ...[DATA.curtain, phone ? DATA.lettersM : DATA.letters, DATA.hand, DATA.hang, DATA.fold, ...DATA.banner, ...DATA.drape].map(loadClip)]);
    const clips = raw.map(clipTextures), [clipC, clipL, clipH, clipR, clipF, ...more] = clips, clipB = more.slice(0, 3), clipD = more.slice(3);

    const sh = shared(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .5, 80), fin = new Finish(renderer, 4), shadow = new KeyShadow(renderer, sh, 4096);
    const letterBlend = new Blend(renderer, clipL), handBlend = new Blend(renderer, clipH), restBlend = new Blend(renderer, clipR); letterBlend.seek(0); restBlend.seek(0); const letterSets = { [phone]: [clipL, letterBlend] }; let gone = false;
    const cu = { uRest: { value: restBlend.rt.texture }, uRestS: { value: clipR.s }, uRestN: { value: new THREE.Vector2(clipR.nx, clipR.ny) }, uRestW: { value: 1 },
      uLet: { value: letterBlend.rt.texture }, uLetS: { value: clipL.s }, uLetUV: { value: new THREE.Vector4(...clipL.uv) }, uLetN: { value: new THREE.Vector2(clipL.nx, clipL.ny) }, uLetW: { value: 1 },
      uHand: { value: handBlend.rt.texture }, uHandS: { value: clipH.s }, uHandN: { value: new THREE.Vector2(clipH.nx, clipH.ny) }, uHandAt: { value: new THREE.Vector4(.7, .5, 1, 0) }, uHandLean: { value: new THREE.Vector2() },
      uPress: { value: new THREE.Vector4(0, 3, 0, .5) }, uWind: { value: 1 }, uHang: { value: 1 } };
    const curtain = new Sheet(renderer, clipC, { rw: phone ? 2560 : 2048, rh: 1024, seg: 2, uniforms: cu, move: CURTAIN_MOVE });
    const silkOwn = { uSilk: { value: new THREE.Color() }, uLining: { value: new THREE.Color() }, uSheen: { value: new THREE.Color() }, uSheen2: { value: new THREE.Color() }, uPale: { value: new THREE.Color() }, uGlow: { value: 1 }, uLift: { value: 0 }, uBounce: { value: 1 } };
    const turn0 = new THREE.Matrix3();
    const addSheet = (sheet, size, bead, turn = turn0, back = [1, 1], thread = 1) => { bead = { value: bead }; const lit = { value: 1 }, m = new THREE.Mesh(sheet.geo, silkMaterial(sh, sheet, { ...silkOwn, uHem: { value: new THREE.Vector4(size[0], size[1], .07, 1) }, uTurn: { value: turn }, uBead: bead, uLit: lit, uThread: { value: thread }, uBackDim: { value: new THREE.Vector2(...back) } })), d = new THREE.Mesh(sheet.geo, depthMaterial(sheet, bead)); m.frustumCulled = d.frustumCulled = false; scene.add(m); shadow.scene.add(d); d.matrixAutoUpdate = false; d.matrix = m.matrix; return { m, d, lit, show(v) { m.visible = d.visible = v; } }; };
    const curtainM = addSheet(curtain, [13.8, 5.62], .008, turn0, [.50, .30]);

    // banners
    const banners = skills.map((_, i) => { const u = { uSway: { value: new THREE.Vector4(0, i * 1.7, 1, 0) } }, t = new THREE.Matrix3(), sheet = new Sheet(renderer, clipB[KIND[i]], { rw: 224, rh: 384, seg: 2, uniforms: u, move: BANNER_MOVE }); return { sheet, u, t, o: i === 0 ? 1 : 0, x: 0, ...addSheet(sheet, [2.5, 4.2], .006, t, [1, 1], .5) }; });
    // draped plinths and the folded sheet
    const bounce = { value: new THREE.Vector4(0, 0, 0, 1) }, things = makeObjects(sh, { bounce }), blockG = things.plinth(1.24, PL);
    const solid = (o, x) => { o.position.x = x; scene.add(o); return o; };
    const drapes = PX.map((x, i) => { const u = { uTouch: { value: new THREE.Vector4(0, 0, .3, 0) }, uAir: { value: 1 } }, sheet = new Sheet(renderer, clipD[i], { rw: 416, rh: 416, seg: 2, uniforms: u, move: DRAPE_MOVE }); const c = addSheet(sheet, i === 3 ? [3.3, 3.3] : [2.9, 2.9], .0065); c.m.position.x = x; const obj = solid(things.groups[i], x), pl = solid(new THREE.Mesh(blockG, things.pms[i]), x); return { sheet, u, c, obj, pl, show(v) { c.show(v); obj.visible = pl.visible = v; } }; });
    const foldU = { uTouch: { value: new THREE.Vector4(0, 0, .3, 0) }, uFold: { value: 0 } }, foldS = new Sheet(renderer, clipF, { rw: 641, rh: 641, seg: 2, uniforms: foldU, move: FOLD_MOVE }), foldC = addSheet(foldS, [FOLD_SIZE, FOLD_SIZE], .002, turn0, [1, 1], .25); foldC.m.position.x = CX;
    // the same solids cast shadows
    const caster = new THREE.MeshBasicMaterial({ colorWrite: false }), shadowOf = []; for (const o of [...drapes.flatMap((d) => [d.obj, d.pl])]) o.traverse((m) => { if (!m.isMesh) return; let k; if (m.isInstancedMesh) { k = new THREE.InstancedMesh(m.geometry, caster, m.count); k.instanceMatrix = m.instanceMatrix; } else k = new THREE.Mesh(m.geometry, caster); k.matrixAutoUpdate = false; k.frustumCulled = false; shadow.scene.add(k); shadowOf.push([k, m, o]); });

    // sweep: floor, a wide curve, wall
    const pts = []; pts.push([24, 0, 0, 1]); const R = 5, zc = -4.2; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI / 2; pts.push([zc - Math.sin(a) * R, R - Math.cos(a) * R, Math.sin(a), Math.cos(a)]); } pts.push([zc - R, 16, 1, 0]);
    const sp = [], sn = [], si = []; pts.forEach(([z, y, nz, ny], i) => { for (const x of [-40, 60]) { sp.push(x, y, z); sn.push(0, ny, nz); } if (i) { const a = i * 2; si.push(a - 2, a - 1, a, a - 1, a + 1, a); } });
    const sweepG = new THREE.BufferGeometry(); sweepG.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sweepG.setAttribute("normal", new THREE.Float32BufferAttribute(sn, 3)); sweepG.setIndex(si);
    const sweepU = { uGround: { value: new THREE.Color() }, uPool: { value: new THREE.Vector4(-2, 1.5, -4, 9) }, uBg: { value: .3 }, uFloorKey: { value: 1.25 }, uPool2: { value: new THREE.Vector3(1, 1, 1) }, uFloors: { value: floors.t }, uF0: { value: new THREE.Vector4() }, uF1: { value: new THREE.Vector4() }, uCurtainAO: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const sweep = new THREE.Mesh(sweepG, sweepMaterial(sh, sweepU)); sweep.frustumCulled = false; scene.add(sweep);

    const base = { key: new THREE.Color(), fill: new THREE.Color(), box: new THREE.Color(), back: new THREE.Color(), rim: new THREE.Color() };
    let pal = PALETTES[0];
    const setPalette = (id) => { pal = PALETTES.find((p) => p.id === id) ?? PALETTES[0]; const c = (v) => (Array.isArray(v) ? new THREE.Color().setRGB(...v) : new THREE.Color(v)); const L = pal.look;
      silkOwn.uSilk.value.copy(c(L.silk)); silkOwn.uLining.value.copy(c(L.lining)); silkOwn.uSheen.value.copy(c(L.sheen)); silkOwn.uSheen2.value.copy(c(L.sheen2 ?? L.sheen)); silkOwn.uPale.value.copy(c(L.pale)); silkOwn.uBounce.value = L.bounce; silkOwn.uGlow.value = L.glow; silkOwn.uLift.value = L.lift; sweepU.uGround.value.copy(c(L.ground)); sweepU.uPool2.value.set(...L.groundLight);
      sh.uKeyCol.value.copy(c(L.key)); sh.uBackCol.value.copy(c(L.back)); sh.uFill.value.copy(c(L.fill)); sh.uLow.value.copy(c(L.low)); sh.uBoxCol.value.copy(c(L.box)); sh.uRimCol.value.copy(c(L.rim));
      fin.u.uExp.value = L.exposure; fin.u.uSat.value = L.sat; fin.u.uVig.value = L.vig; fin.u.uTintLo.value.copy(c(L.lo)); fin.u.uTintHi.value.copy(c(L.hi)); things.setColours(pal.objects); bounce.value.set(sweepU.uGround.value.r, sweepU.uGround.value.g, sweepU.uGround.value.b, 1.1); base.key.copy(sh.uKeyCol.value); base.fill.copy(sh.uFill.value); base.box.copy(sh.uBoxCol.value); base.back.copy(sh.uBackCol.value); base.rim.copy(sh.uRimCol.value); root.style.setProperty("--ink", pal.ink); root.style.setProperty("--ground", pal.ground); };
    setPalette(palette);

    // Words: every .w is uncovered by --a (0..1).
    const S = Object.fromEntries(["hero", "quote", "about", "contact"].map((k) => [k, { el: $("section." + k), w: $$(`section.${k} .w`), last: -1 }]));
    $$(".projects article").forEach((el, i) => (S["p" + i] = { el, w: [...el.querySelectorAll(".w")], last: -1 })); S.skills = { el: $("section.skills"), w: $$(".skills .w"), last: -1 };
    const words = (k, a, gap = .5 / (S[k].w.length + 1)) => { const s = S[k], on = a > .001; if (Math.abs(a - s.last) < .0005) return; s.last = a; s.el.style.visibility = on ? "visible" : "hidden"; s.el.inert = a < .5; const n = s.w.length, span = 1 - gap * (n - 1); s.w.forEach((e, i) => { const t = clamp((a - gap * i) / span); e.style.setProperty("--a", (t * (2 - t)).toFixed(4)); e.classList.toggle("on", t >= .999); }); };

    // ---- story ----
    const eye = V3(), at = V3(), tmp = V3(), pt = { x: .5, y: .5, on: 0, wx: 0, wy: 3, hx: phone ? .22 : 1.95, hy: phone ? 2.5 : 2.72, vx: 0, vy: 0, fx: CX, fz: 0 };
    const camP = [ // the same path, framed for a phone
      [0, [0, 2.86, 10.9], [0, 2.86, 0]], [.55, [0, 2.86, 10.7], [0, 2.86, 0]], [1.3, [.12, 3.14, 10.0], [.12, 3.14, 0]], [1.68, [.12, 3.14, 9.9], [.12, 3.14, 0]], [2.32, [1.40, 2.3, 13], [1.40, 2.75, 0]], [2.72, [1.40, 2.3, 12.9], [1.40, 2.75, 0]], [3.02, [0, 1.6, 13], [0, 1.32, 0]], [3.92, [0, 1.6, 13], [0, 1.32, 0]],
      ...PX.flatMap((x, i) => [[QN(i)[0] + (i ? .012 : -.03), [x + .06, .78, 8.9], [x + .06, -.04, 0]], [QN(i)[1] - .03, [x + .06, .78, 8.6], [x + .06, -.04, 0]]]),
      [5.40, [CX - .02, 4.7, 7.3], [CX - .02, -.36, 0]], [6, [CX - .02, 4.6, 7.0], [CX - .02, -.36, 0]],
    ];
    const camW = [ // u, eye, target
      [0, [0, 3.06, 10.35], [0, 3.06, 0]], [.55, [0, 3.06, 10.2], [0, 3.06, 0]], [1.3, [0, 2.95, 9.6], [0, 2.95, 0]], [1.68, [0, 2.95, 9.55], [0, 2.95, 0]], [2.32, [.95, 2.0, 13], [.95, 2.36, 0]], [2.70, [.95, 2.0, 12.9], [.95, 2.36, 0]], [2.86, [.2, 2.75, 10.4], [.2, 3.02, 0]], [3.10, [0, 2.0, 13], [0, 2.36, 0]], [3.88, [0, 2.0, 13], [0, 2.36, 0]],
      // each piece has its own distance and height
      ...[[.78, 1.12, 5.1, .80], [.84, 1.80, 4.8, .62], [.80, 1.40, 5.1, .76], [.98, .86, 6.0, .98]].flatMap(([o, y, z, t], i) => [[QN(i)[0] + (i ? .02 : .02), [PX[i] - o, y, z + .12], [PX[i] - o, t, 0]], [QN(i)[1] - .035, [PX[i] - o, y, z - .12], [PX[i] - o, t, 0]]]),
      [5.40, [CX - .70, 1.50, 3.70], [CX - .70, .17, -.05]], [6, [CX - .70, 1.42, 3.58], [CX - .70, .17, -.05]],
    ];
    const shot = (u) => { const cam = phone ? camP : camW; let i = 0; while (i < cam.length - 2 && u > cam[i + 1][0]) i++; const a = cam[i], b = cam[i + 1], t = ease(seg(a[0], b[0], u)); eye.set(...a[1]).lerp(tmp.set(...b[1]), t); at.set(...a[2]).lerp(tmp.set(...b[2]), t); };
    // where the key lamp is aimed: u, x, y, half width, half height, light outside it, strength
    const aims = [[0, .8, 3.05, 6.3, 1.42, .12, 1.25], [.56, .8, 3.05, 6.3, 1.42, .12, 1.25], [1.3, 0, 0, 2.5, 2.3, .13, 1.08], [1.7, 0, 0, 2.5, 2.3, .13, 1.08], [2.3, 4.2, 3.0, 3.4, 3.4, .22, 1], [2.72, 4.2, 3.0, 3.4, 3.4, .22, 1], [2.95, 0, 3, 7, 4, .5, 1], [3.2, 0, 2.8, 1.5, 2.9, .24, 1], [3.9, 0, 2.8, 1.5, 2.9, .24, 1], [4.08, 0, .9, 2.4, 1.7, .22, 1], [4.94, 0, .9, 2.4, 1.7, .22, 1], [5.2, CX, .5, 2.4, 1.7, .22, 1.1], [5.48, CX, .1, 2.1, .66, .07, 1.7], [6, CX, .1, 2.1, .62, .05, 1.7]];
    const aimAt = [0, 0, 0, 0, 0, 0]; const aim = (u) => { let i = 0; while (i < aims.length - 2 && u > aims[i + 1][0]) i++; const a = aims[i], b = aims[i + 1], t = ease(seg(a[0], b[0], u)); for (let k = 0; k < 6; k++) aimAt[k] = lerp(a[k + 1], b[k + 1], t); return t; };
    let litX = 0;
    const cols = $$(".skills .col"), M4 = new THREE.Matrix4(); banners.forEach((b, i) => (b.i = i)); let pick = -1, pickU = 0, openNow = 0, uNow = 0, first = true;
    cols.forEach((el, i) => { const open = () => { pick = i; pickU = uNow; }; el.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && open()); el.addEventListener("click", open); el.addEventListener("focusin", open); });
    const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), plane = new THREE.Plane(V3(0, 0, 1), 0), top = new THREE.Plane(V3(0, 1, 0), -.2);

    const OFF = () => (phone ? 0 : 1);
    function frame(u, time, dt, pointer) {
      uNow = u; const T = reduced ? 3 : time, k = reduced ? 1 : 1 - Math.exp(-dt * 5);
      sh.uTime.value = curtain.u.uTime.value = T;
      shot(u); const fit = phone ? 1 : Math.max(1, 1.62 / (W / H)); eye.z = at.z + (eye.z - at.z) * fit; { const up = (fit - 1) * 1.1 * (1 - es(1.7, 2.3, u)); eye.y += up; at.y += up; } camera.position.copy(eye); camera.lookAt(at); camera.updateMatrixWorld(); sh.uEye.value.copy(eye);

      // pointer on the cloth plane
      pt.on = lerp(pt.on, pointer?.active ? 1 : 0, k); nd.set((pointer?.x ?? .5) * 2 - 1, 1 - (pointer?.y ?? .5) * 2); ray.setFromCamera(nd, camera); if (ray.ray.intersectPlane(plane, tmp)) { const kx = pt.wx, ky = pt.wy; pt.wx = lerp(pt.wx, tmp.x, k); pt.wy = lerp(pt.wy, tmp.y, k); pt.vx = lerp(pt.vx, (pt.wx - kx) / Math.max(dt, .004), k); pt.vy = lerp(pt.vy, (pt.wy - ky) / Math.max(dt, .004), k); }

      if (u > 5.2 && ray.ray.intersectPlane(top, tmp)) { pt.fx = lerp(pt.fx, tmp.x, k); pt.fz = lerp(pt.fz, tmp.z, k); }

      const front = u < 3.34; curtainM.show(front);
      if (front) {
        // letters step back, left to right
        cu.uLetW.value = 1 - seg(.56, .98, u);
        const hero = 1 - sm(.55, .9, u); cu.uPress.value.set(pt.wx, pt.wy, pt.on * hero, .72);
        // the hand
        const up = es(.92, 1.34, u) * (1 - es(1.7, 1.94, u)); handBlend.seek(up * (clipH.nf - 2) + sm(.98, 1, up) * (.5 + .48 * Math.sin(T * 1.05)));
        const hx = lerp(phone ? .22 : 1.95, phone ? clamp(pt.wx, -.3, .5) : clamp(pt.wx, .75, 2.5), pt.on), hy = lerp(phone ? 2.5 : 2.72, clamp(pt.wy, 2.1, phone ? 2.9 : 3.3), pt.on), kk = reduced ? 1 : 1 - Math.exp(-dt * 3.2); pt.hx = lerp(pt.hx, hx, kk); pt.hy = lerp(pt.hy, hy, kk);
        const idle = reduced ? 0 : 1; const px = pt.hx + Math.sin(T * .37) * .05 * idle, py = pt.hy + Math.sin(T * .53 + 1) * .04 * idle;
        cu.uHandAt.value.set((px - 1.95) / 11.6, (2.72 - py) / 5.62, sm(0, .2, up), Math.min(handBlend.t, clipH.nf - 1.001));
        cu.uHandLean.value.set(clamp((hx - pt.hx) * .16, -.12, .12), clamp((hy - pt.hy) * .16, -.12, .12));
        // the curtain on its rail
        const open = es(1.72, 2.36, u), run = seg(2.72, 3.26, u); const f = open * 4.35 * KF + run * (14 - 4.35) * KF * .72; curtain.seek(Math.min(f, clipC.nf - 1));
        cu.uHang.value = 1 - sm(1.7, 1.9, u); cu.uRestW.value = 1 - es(1.71, 1.92, u); cu.uWind.value = 1;
        curtain.update(); { const s = 1 + .003 * open * (1 - run); curtainM.m.scale.y = s; curtainM.m.position.y = 5.62 * (1 - s); curtainM.m.position.x = -1.8 * es(2.96, 3.2, u); curtainM.m.updateMatrix(); }
      }

      // six banners follow the curtain in along the rail
      const inn = u > 2.77 && u < 4.10; for (const b of banners) b.show(inn);
      if (inn) {
        const f = u - 3, live = clamp((f - .2) / .7) * 5.999; let want = Math.floor(live); if (pick >= 0 && Math.abs(u - pickU) < .03) want = pick; else pick = -1; openNow = want;
        const kk = reduced || first ? 1 : 1 - Math.exp(-dt * 4.2), m = phone ? W * .056 : clamp(W * .056, 22, 104), avail = W - m * 2, big = phone ? 2.6 : 1.0; let sum = 0; for (const b of banners) { b.o = lerp(b.o, b.i === want ? 1 : 0, kk); sum += 1 + big * b.o; }
        const fw = 2 * Math.tan(13 * Math.PI / 180) * (eye.z - at.z) * camera.aspect; let x = m, drag = 0;
        for (const b of banners) { const w = avail * (1 + big * b.o) / sum, sc = phone ? lerp(.46, .62, b.o) : lerp(.94, 1.0, b.o) * Math.min(1, W / H / 1.72), left = x; x += w;
          // each one is let down from the rail as the trailing edge of the curtain passes it
          const t0 = 2.785 + (5 - b.i) * .021, fall = (v) => { const q = seg(t0, t0 + .14, v); return q * q * (3 - 2 * q) * .4 + (1 - (1 - q) ** 3) * .6; }, t = fall(u), dv = (fall(u + .008) - t) * 12, cxp = left + (phone ? w * .5 : lerp(w * .5, w * .54, b.o)); const wx = (cxp / W - .5) * fw, own = lerp(WIDE[b.i], 1, b.o); b.m.scale.set(sc * own, 1, sc * own); const len = lerp(LONG[b.i], 1, b.o); b.m.scale.y = len;
          b.m.position.set(wx, 5.62 * (1 - len) + .40 + 4.6 * (1 - t), lerp(DEEP[b.i], .36, ease(clamp(b.o))) - 1.1 * (1 - es(2.87, 3.0, u))); { const go = es(3.9, 4.0, u) * (1 - es(4.0, 4.1, u)); b.m.position.x += phone ? at.x * (1 + .03 * b.i - .75 * es(3.975, 4.07, u)) : go * (2.5 + .22 * b.i); b.m.position.z += go * .5; drag = -go * .55 * Math.sin(Math.PI * seg(3.9, 4.07, u)); } b.m.rotation.y = FACE[b.i] * (1 - ease(clamp(b.o))) + (1 - t) * .5 * (b.i % 2 ? 1 : -1); b.lit.value = lerp(.85, .72, b.o);
          b.u.uSway.value.set(drag, b.i * 1.7, (reduced ? .5 : 1 + b.o * .5) + clamp(dv, 0, 1.2), pt.on * .26 * Math.exp(-(((pt.wx - wx) / .7) ** 2)) * -1);
          b.sheet.seek(lerp((b.i * 1.1) % 2.2, 22, ease(clamp(b.o))) + (b.o > .97 && !reduced ? .5 + .45 * Math.sin(T * .9 + b.i) : .5 * sm(.9, 1, b.o))); b.sheet.u.uTime.value = T; b.sheet.update(); b.m.updateMatrix(); b.m.updateMatrixWorld(true); b.t.getNormalMatrix(b.m.matrixWorld); if (b.i === 0) litX = 0; litX += wx * b.o / Math.max(.001, banners.reduce((t, q) => t + q.o, 0));
          const el = cols[b.i]; el.style.setProperty("--o", b.o.toFixed(3)); el.style.transform = phone ? "" : `translateX(${left.toFixed(1)}px)`; el.style.width = phone ? "" : `${(w - 16).toFixed(1)}px`; }
        cols.forEach((el, i) => { const on = i === want; if (el._on !== on) { el._on = on; el.classList.toggle("open", on); el.firstElementChild.firstElementChild.setAttribute("aria-expanded", on); } });
      }
      { const a = sm(3.06, 3.24, u) * (1 - sm(3.88, 3.97, u)); words("skills", a); S.skills.el.style.setProperty("--all", a.toFixed(3)); }

      // four unveilings
      const shown = []; drapes.forEach((d, i) => { const [a, b] = QN(i), q = (u - a) / (b - a), on = u > 3.88 && Math.abs(PX[i] - (at.x + OFF())) < 6.2; d.show(on); if (i === 3) d.c.m.position.x = PX[3] - 2.6 * es(5.08, 5.42, u);
        const fr = 25 * clamp((q - .10) / .40) ; d.fr = fr; if (on) { shown.push(i); d.sheet.u.uTime.value = T; const near = Math.exp(-(((at.x + OFF() - PX[i]) / 1.5) ** 2)); d.u.uTouch.value.set(pt.wx - PX[i], pt.wy, .30, pt.on * near); d.sheet.seek(fr); d.sheet.update(); }
        words("p" + i, u < 3.9 ? 0 : sm(.24, .46, q) * (1 - sm(.79, .885, q))); });
      if (drapes[2].obj.visible) { const q = (u - QN(2)[0]) / .215; things.discs.spec.forEach((s, n) => { const o = seg(.30 + (s.s === 0 ? s.k * .018 : -.4), .40 + (s.s === 0 ? s.k * .018 : -.4), q), y = lerp(.70, s.y, o * o); M4.makeTranslation(s.x, y, s.z); things.discs.im.setMatrixAt(n, M4); }); things.discs.im.instanceMatrix.needsUpdate = true; }
      if (drapes[3].obj.visible) { const q = (u - QN(3)[0]) / .215; COLS.forEach(([x, z, , , h], j) => { const wx = PX[3] + x * Math.cos(.44) - z * Math.sin(.44), d2 = (pt.wx - wx) ** 2 + (pt.wy - 1) ** 2 * .2, y = h * lerp(.88, 1, sm(.32 + j * .012, .58 + j * .012, q)) + (reduced ? 0 : .010 * Math.sin(T * .7 + j * 1.9)) + pt.on * .07 * Math.exp(-d2 / .05); things.cols[j].position.y = y; things.colH[j] = y; }); things.groups[3].updateMatrixWorld(true); things.colInv.copy(things.groups[3].matrixWorld).invert(); }

      // the last sheet folds itself
      const last = u > 4.86; foldC.show(last); foldC.lit.value = pal.look.stack ?? 1; const fq = seg(4.97, 5.54, u), ff = (clipF.nf - 1) * fq; foldU.uFold.value = fq; if (last) { foldS.u.uTime.value = T; foldU.uTouch.value.set(pt.fx - CX, pt.fz, .20, pt.on * sm(5.3, 5.45, u)); foldS.seek(ff); foldS.update(); }
      words("contact", sm(5.34, 5.5, u));

      // ground occlusion under whatever is near
      const FM = floors.maps, slot = (v, i, fr) => (i == null ? v.set(0, 0, 0, 0) : v.set(PX[i] + FM[i].x, FM[i].z, FM[i].size, FM[i].layer + Math.min(fr, FM[i].n - 1.001))); slot(sweepU.uF0.value, shown[0], drapes[shown[0]]?.fr); slot(sweepU.uF1.value, shown[1], drapes[shown[1]]?.fr); if (last && shown.length < 2) { const f = FM[4]; sweepU[shown.length ? "uF1" : "uF0"].value.set(CX + f.x, f.z, f.size, f.layer + Math.min(fq * (f.n - 1), f.n - 1.001)); }
      const oc = es(1.72, 2.36, u); sweepU.uCurtainAO.value.set(lerp(-6, 2.6, oc), 7, front ? .55 * (1 - sm(2.74, 2.9, u)) : 0, 0);

      // the lamp follows the hand, the open banner and the plinths
      aim(u); { const q = es(.9, 1.3, u) * (1 - es(1.7, 2.1, u)); let bx = lerp(aimAt[0], pt.hx, q), by = lerp(aimAt[1], pt.hy + (phone ? -1.05 : .05), q); if (phone) aimAt[3] = lerp(aimAt[3], 1.7, q); const s = es(3.0, 3.2, u) * (1 - es(3.9, 4.05, u)); bx = lerp(bx, litX, s); const p = es(3.94, 4.08, u) * (1 - es(4.94, 5.16, u)); bx = lerp(bx, at.x + OFF(), p); sh.uBeam.value.set(bx, by, 0, aimAt[4]); sh.uBeamR.value.set(aimAt[2], aimAt[3], .62, aimAt[5]); }
      // light: raking for the hanging cloth, rounder for the plinths, low at the end
      const pj = es(3.9, 4.08, u), end = es(5.0, 5.42, u); const hr = 1 - es(.6, 1.2, u); sh.uKeyDir.value.set(lerp(lerp(-.8, -.66, pj), -.62, end), lerp(lerp(.45, .62, pj), .37, end) + .55 * Math.sin(Math.PI * end), lerp(lerp(lerp(.40, .32, hr), .46, pj), -.62, end)).normalize(); const dim = lerp(1, 1.25, end);
      sh.uKeyCol.value.copy(base.key).multiplyScalar(dim); sh.uKeyCol.value.r *= lerp(1, 1.13, end); sh.uKeyCol.value.b *= lerp(1, .92, end); sh.uFill.value.copy(base.fill).multiplyScalar(lerp(1, .7, end) * (1 + .45 * es(.9, 1.3, u) * (1 - es(1.7, 2.1, u)))); sh.uBoxCol.value.copy(base.box).multiplyScalar(lerp(1, .85, end)); sh.uBackCol.value.copy(base.back).multiplyScalar(lerp(1, .6, end));
      sweepU.uPool2.value.set(...pal.look.groundLight); sweepU.uPool2.value.z = lerp(pal.look.groundLight[2], .78, sm(2.75, 2.95, u) * (1 - sm(3.86, 3.98, u))); sweepU.uPool2.value.x *= lerp(1, pal.look.dusk, end); sweepU.uFloorKey.value = lerp(1.25, .62, sm(2.75, 2.95, u) * (1 - sm(3.9, 4.05, u))); sweepU.uPool.value.set(at.x + lerp(-2, phone ? -.3 : .6, pj), lerp(1.2, .2, end), lerp(-4, lerp(-1.5, -.6, end), pj), lerp(9, lerp(4.6, 3.0, end), pj));
      const near = u > 4.07; shadow.fit(tmp.set(near ? at.x + OFF() - .1 : u > 3.84 ? eye.x + 2 : 0, near ? 1.1 : 2.7, near ? 0 : 0), near ? 3.5 : 6.8, 16, near ? .07 : lerp(.08, .24, es(.9, 1.25, u) * (1 - es(1.7, 1.95, u))));
      for (const [k, m, o] of shadowOf) { k.visible = o.visible; if (o.visible) { m.updateWorldMatrix(true, false); k.matrix.copy(m.matrixWorld); } } shadow.render(); renderer.setRenderTarget(null); first = false;
      words("hero", u < .02 ? 1 : 1 - sm(.6, .86, u)); words("quote", sm(1.12, 1.36, u) * (1 - sm(1.7, 1.86, u))); words("about", sm(2.1, 2.36, u) * (1 - sm(2.66, 2.79, u)));
      fin.render(scene, camera);
    }
    // the wide name, or the name on two lines; the other one is fetched only if the window changes shape
    const letterFor = async (ph) => { if (!letterSets[ph]) { const c = clipTextures(await loadClip(ph ? DATA.lettersM : DATA.letters)); if (gone) return c.dispose(); const b = new Blend(renderer, c); b.seek(0); letterSets[ph] = [c, b]; clips.push(c); } if (ph !== phone) return; const [c, b] = letterSets[ph]; cu.uLet.value = b.rt.texture; cu.uLetS.value = c.s; cu.uLetUV.value.set(...c.uv); cu.uLetN.value.set(c.nx, c.ny); };
    function resize(w, h) { W = w; H = h; phone = w / h < .8; const pr = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); fin.size(Math.round(w * pr), Math.round(h * pr)); camera.aspect = w / h; camera.fov = 26; camera.updateProjectionMatrix(); root.classList.toggle("ph", phone); letterFor(phone); }
    resize(W, H);
    await Promise.all([document.fonts.load('460 1em "Wix Madefor Display Variable"', "Aa"), renderer.compileAsync(scene, camera), renderer.compileAsync(shadow.scene, camera)]);
    frame(0, 0, .016, { x: .5, y: .5, active: false });
    return { frame, resize, setPalette, press() {}, dispose() { gone = true; for (const x of [...clips, floors.t, ...Object.values(letterSets).map((s) => s[1]), handBlend, restBlend, curtain, ...banners.map((b) => b.sheet), ...drapes.map((d) => d.sheet), foldS, things, blockG, caster, fin, shadow, sweepG, sweep.material]) x.dispose(); scene.traverse((o) => o.material?.dispose?.()); renderer.dispose(); renderer.forceContextLoss(); } };
  },
};
