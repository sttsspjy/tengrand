import * as THREE from "three";
import "@fontsource-variable/bodoni-moda/opsz.css";
import "@fontsource-variable/albert-sans";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { engrave } from "./geo.js";
import { makeKit, Picture } from "./metal.js";
import { buildCalibre, SLOT, POS } from "./calibre.js";
import { palettes, LOOK } from "./look.js";
import { CAM, CAM_M, AIM, LIGHTS, FLAGS, FLAGS_M, curve } from "./shots.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const TAU = Math.PI * 2, D = Math.PI / 180;
const HOLD = { hero: [0, 0.55], quote: [0.42, 0.78], about: [0.4, 0.72], skills: [0.16, 0.88], projects: [0.2, 0.86], contact: [0.5, 1] };
const text = (s) => s.replace(/&/g, "&amp;");

export default {
  id: "movement", name: "Movement", line: "A mechanical watch movement: one mainspring, one train, every part in reach of the light.",
  theme: { ground: palettes[0].ground, ink: palettes[0].ink, accent: palettes[0].accent, dark: true },
  palettes,
  scenes: [
    { id: "hero", role: "hero", name: "Engraved bridge", len: 1.7, hold: HOLD.hero, still: 0.3 },
    { id: "quote", role: "quote", name: "Balance", len: 2.2, hold: HOLD.quote, still: 0.6 },
    { id: "about", role: "about", name: "One mainspring", len: 2.2, hold: HOLD.about, still: 0.56 },
    { id: "skills", role: "skills", name: "Going train", len: 5, hold: HOLD.skills, still: 0.22 },
    { id: "projects", role: "projects", name: "Four mechanisms", len: 6.4, hold: HOLD.projects, still: 0.26 },
    { id: "contact", role: "contact", name: "Case back", len: 2.4, hold: HOLD.contact, still: 0.9 },
  ],
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("mv");
    root.innerHTML = `<canvas></canvas><h1 class="mv-sr">${profile.name}</h1><p class="mv-sr">${profile.role}</p>
      <p class="mv-q">${[[0, 1], [1, 3], [3, 4]].map(([a, b]) => `<span>${quotes.motion.split(" ").slice(a, b).join(" ")}</span>`).join(" ")}</p>
      <div class="mv-about"><p class="a mv-t">${profile.about[0]}</p><p class="b mv-t">${profile.about[1]}</p><p class="b mv-t">${profile.about[2]}</p></div>
      <div class="mv-skills"><h2 class="mv-t">Skills</h2><ul>${skills.map((s, i) => `<li class="mv-t"><button type="button" data-i="${i}" aria-expanded="false">${text(s.title)}</button><div class="d"><div class="in"><p class="l">${s.line}</p><p class="i">${s.items.map((x) => `<span>${x}</span>`).join(", ")}</p></div></div></li>`).join("")}</ul></div>
      <div class="mv-projects"><h2 class="mv-sr">Projects</h2>${projects.map((p) => `<article><h3 class="mv-t">${p.name}</h3><p class="k mv-t">${p.kind}, ${p.year}</p><p class="d mv-t">${p.desc}</p><p class="s mv-t">${p.stack.join(", ")}</p>${p.link ? `<p class="o mv-t"><a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a></p>` : p.status ? `<p class="o mv-t">${p.status}</p>` : ""}</article>`).join("")}</div>
      <div class="mv-contact"><a class="hit" href="mailto:${profile.email}"><span class="mv-sr">Email ${profile.email}</span></a><a class="hit" href="${profile.github}" target="_blank" rel="noopener"><span class="mv-sr">GitHub</span></a></div>`;
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    await Promise.all(['400 40px "Bodoni Moda Variable"', '600 40px "Bodoni Moda Variable"', '400 20px "Albert Sans Variable"', '500 20px "Albert Sans Variable"'].map((f) => document.fonts.load(f, profile.name + profile.email + "&")));

    const renderer = new THREE.WebGLRenderer({ canvas: $("canvas"), antialias: false, powerPreference: "high-performance", stencil: false });
    renderer.autoClear = false; renderer.setClearColor(0, 1); renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = true;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, 4, 260), kit = makeKit(), pic = new Picture(renderer, kit.S);
    const name = engrave([{ text: profile.name, font: '600 $ "Bodoni Moda Variable"', size: 3.42, y: 0.12, track: 0.012, opsz: 11 }, { text: profile.role, font: '580 $ "Albert Sans Variable"', size: 0.98, y: -0.3, track: 0.012, opsz: 40, span: 0.55, soft: 3 }], 17.6, 6.2, 2048);
    const mail = engrave([{ text: profile.email, font: '600 $ "Albert Sans Variable"', size: 2.12, y: -0.55, track: 0.045, opsz: 40, soft: 3 }, { text: "GitHub", font: '580 $ "Albert Sans Variable"', size: 1.3, y: -0.4, track: 0.02, opsz: 40, span: 0.32, soft: 3 }], 21.6, 3.2, 2048);
    const cal = buildCalibre(kit, { name, mail }), { parts: P, T } = cal;
    const NA = [0.6, 6.62]; T.plateA.uniforms.uER.value.set(...NA, name.w, name.h); T.plateA.uniforms.uER2.value.set(NA[0], NA[1] - 1.72, name.w * 0.55, name.h * 0.55); T.backM.uniforms.uER.value.set(0, 0.55, mail.w, mail.h); T.backM.uniforms.uER2.value.set(0, -2.05, mail.w * 0.32, mail.h * 0.32);
    const spin = new THREE.Group(), flip = new THREE.Group(); spin.add(flip); flip.add(cal.root); scene.add(spin);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), kit.ground()); gm.position.z = -70; gm.frustumCulled = false; const gn = gm.geometry.attributes.position.count; gm.geometry.setAttribute("aReg", new THREE.BufferAttribute(new Float32Array(gn), 1)); scene.add(gm);

    let W = width, H = height, mobile = W / H < 0.8, dpr = 1, look = LOOK[0], clock = 0, lastU = 0;
    const setPalette = (id) => {
      const i = Math.max(0, palettes.findIndex((p) => p.id === id)); look = LOOK[i]; const p = palettes[i]; root.style.setProperty("--ink", p.ink); root.style.setProperty("--accent", p.accent); root.style.setProperty("--ground", p.ground);
      kit.apply(look.metal); const o = pic.mOut.uniforms; { const h = parseInt(p.ground.slice(1), 16); o.uGnd.value.setRGB((h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255); } o.uLo.value.setRGB(...look.lo); o.uHi.value.setRGB(...look.hi); o.uCS.value.set(look.contrast, look.sat); T.plateA.uniforms.uDeep.value = look.deep; T.plateA.uniforms.uInk.value.set(...look.ink); T.backM.uniforms.uDeep.value = 0.3; T.backM.uniforms.uInk.value.set(...look.inkBack, look.inkBack[0] * 0.6, look.inkBack[1]); kit.S.uAmbUp.value.setRGB(...look.up); kit.S.uAmbLo.value.setRGB(...look.down);
    };
    setPalette(palette);

    /* light and camera */
    const px = { x: 0, y: 0, on: 0 }, tgt = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), key = new THREE.Vector3(), aim = new THREE.Vector3(), hinge = new THREE.Vector3(1, 0, 0), BARREL = new THREE.Vector3(POS.BAR[0], POS.BAR[1], 1);
    const sph = (o, a, e, r) => o.set(r * Math.cos(e) * Math.sin(a), -r * Math.cos(e) * Math.cos(a), r * Math.sin(e));
    let view = { focus: 40, span: 10, ap: 0 };
    function place(u) {
      const k = curve(mobile ? CAM_M : CAM, u); const az = k[3] * D + px.x * 0.035, el = clamp(k[4] * D - px.y * 0.03, 0.02, 1.565), dist = k[5];
      tgt.set(k[0], k[1], k[2]); sph(dir, az, el, 1); cam.position.copy(tgt).addScaledVector(dir, dist); up.set(-Math.sin(el) * Math.sin(az), Math.sin(el) * Math.cos(az), Math.cos(el));
      if (k[6]) up.applyAxisAngle(dir, k[6] * D); cam.up.copy(up); cam.lookAt(tgt); cam.fov = k[9]; cam.aspect = W / H; cam.near = Math.max(2, dist * 0.25); cam.far = 700; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = -k[7]; cam.projectionMatrix.elements[9] = -k[8]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
      kit.S.uCam.value.copy(cam.position); const half = Math.tan((k[9] * D) / 2) * dist; view = { focus: dist - k[10], span: Math.min(24, half * Math.max(1, W / H) * 1.25 + 2), ap: k[11], half };
      // the main strip can be aimed at another part than the camera is: its mirror image then lies there
      const tilt = flip.rotation.x; hinge.set(Math.cos(spin.rotation.z), Math.sin(spin.rotation.z), 0);
      const ak = curve(AIM, u)[0]; aim.copy(tgt).lerp(BARREL, ak); v.copy(cam.position).sub(aim); const aAz = Math.atan2(v.x, -v.y), aEl = Math.asin(v.z / v.length()); let dAz = aAz - az; dAz -= TAU * Math.round(dAz / TAU);
      const near = 1 - ss(0.55, 1.1, u), reachX = mobile ? 14 : 21, back = ss(5.4, 5.7, u); // over the name the strip lies under the hand itself
      const at = mix(-9 + 18 * clamp(u / 0.5), px.x * 10, px.on); // where on the name the low lamps are heard, mm
      LIGHTS.forEach((L, i) => {
        const l = curve(L, u), S = kit.S, cut = i === 2 || i === 3; if (cut) { l[1] = mix(l[1], 24 + (i === 2 ? 1 : -1) * (mobile ? 1.3 : 2.2) * at, near); l[4] = mix(l[4], 3, near); }
        const a = az + (i ? 0 : dAz) + Math.PI + l[0] * (i === 0 ? 1 - px.on * near : 1) * D - (i === 1 ? px.x * 0.1 : 0), e = l[1] * D + (i === 0 ? aEl - el - px.y * 0.16 : 0); sph(v, a, clamp(e, -1.5, 1.565), l[2]); const rides = i === 0 || i === 1 || i === 4; if (rides) v.applyAxisAngle(hinge, 2 * tilt); // the lamp goes round with the plate, so its mirror image stays on the metal
        S.uLP.value[i].copy(i ? tgt : aim).add(v); const ox = l[7] * (i === 0 && mobile ? 0.72 : 1) + px.x * (i === 0 ? mix(mix(6.5, reachX, near), 18, back) : cut ? 6 * (1 - near) : 0); S.uLP.value[i].x += Math.cos(az) * ox - Math.sin(az) * l[8]; S.uLP.value[i].y += Math.sin(az) * ox + Math.cos(az) * l[8]; const n = S.uLN.value[i].copy(v).normalize().negate(); if (i === 0) key.copy(n).negate(); U.set(Math.cos(a), Math.sin(a), 0); if (rides) U.applyAxisAngle(hinge, 2 * tilt); V.crossVectors(U, n).negate(); const c = Math.cos(l[5] * D), s = Math.sin(l[5] * D);
        S.uLU.value[i].copy(U).multiplyScalar(c).addScaledVector(V, s); S.uLV.value[i].copy(V).multiplyScalar(c).addScaledVector(U, -s); S.uLH.value[i].set(l[3], l[4], cut ? 2 : 0.35, 0); const w = look.lamps[i] ?? [1, 1, 1]; S.uLC.value[i].setRGB(w[0] * l[6], w[1] * l[6], w[2] * l[6]);
      });
      const f = curve(mobile ? FLAGS_M : FLAGS, u), o = pic.mOut.uniforms; o.uFlagA.value.set(f[0], f[1], f[6], f[2]); o.uFlagB.value.set(f[3], f[4], 0.45, f[5]); o.uExp.value = look.exposure * f[7];
    }

    /* words */
    const show = (el, a, b = 1) => { el.style.setProperty("--a", a.toFixed(4)); el.style.setProperty("--b", b.toFixed(4)); const on = a > 0.002 && b > 0.002; el.style.visibility = on ? "visible" : "hidden"; };
    const els = { q: $(".mv-q"), qs: $$(".mv-q span"), about: $$(".mv-about p"), sh: $(".mv-skills h2"), li: $$(".mv-skills li"), sd: $$(".mv-skills .d"), btn: $$(".mv-skills button"), art: $$(".mv-projects article"), hit: $$(".hit") };
    let manual = -1, manualU = 0, open = 0, hx = -9, hy = -9, hi = -1, ht = 0; const detail = [];
    const measure = () => els.sd.forEach((d, i) => (detail[i] = d.firstElementChild.offsetHeight));
    const pick = (i) => { manual = i; manualU = lastU; };
    els.btn.forEach((b, i) => { b.addEventListener("click", () => pick(i)); b.addEventListener("focus", () => pick(i)); b.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || (Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) < 2)) return; hx = e.clientX; hy = e.clientY; if (i === open || i === hi) return; hi = i; clearTimeout(ht); ht = setTimeout(() => { hi = -1; pick(i); }, 130); }); b.addEventListener("pointerleave", () => { clearTimeout(ht); hi = -1; }); });
    // a chosen skill takes the camera along the train to its wheel; scrolling takes it back
    let off = 0, offV = 0;
    const walk = (u, dt) => {
      const [a, b] = HOLD.skills, to = manual >= 0 && u > 3 + a && u < 3 + b ? 3 + a + ((b - a) * (manual + 0.5)) / 6 - u : 0;
      if (reduced || dt > 0.2) { off = to; offV = 0; } else { const w = 3.4, n = Math.min(4, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { offV += (w * w * (to - off) - 2 * w * offV) * h; off += offV * h; } if (Math.abs(to - off) < 1e-5 && Math.abs(offV) < 1e-5) { off = to; offV = 0; } }
      return u > 3 && u < 4 ? clamp(u + off, Math.min(u, 3 + a), Math.max(u, 3 + b)) : u;
    };
    const sx = (u) => ((u - 3.16) / 0.72) * 6;
    const openW = Array(6).fill(0); openW[0] = 1;
    const skillAt = (u) => clamp(sx(u), 0, 5.999);
    const step = (x, w = 0.34) => { const i = Math.floor(x), f = x - i; return i + ss(1 - w, 1, f); }; // rest, then a weighty move
    let projPos = 0;

    function words(u, dt) {
      const on = (n, a, b) => ss(a, b, u - n);
      els.qs.forEach((e, i) => show(e, ss(0.2 + i * 0.05, 0.32 + i * 0.05, u - 1), 1 - on(1, 0.8, 0.93)));
      els.about.forEach((e, i) => show(e, ss(0.22 + i * 0.05, 0.36 + i * 0.05, u - 2), 1 - on(2, 0.73, 0.86)));
      const sa = (i) => ss(0.02 + i * 0.012, 0.11 + i * 0.012, u - 3), so = 1 - on(3, 0.89, 0.97); show(els.sh, sa(0), so);
      if (manual >= 0 && Math.abs(u - manualU) > 0.02) manual = -1;
      const want = u >= 3 && u < 4 ? (manual >= 0 ? manual : Math.floor(skillAt(u))) : u < 3 ? 0 : 5; if (open !== want) { open = want; els.btn.forEach((b, i) => b.setAttribute("aria-expanded", i === open)); }
      els.li.forEach((e, i) => { show(e, sa(i + 1), so); const t = i === open ? 1 : 0; openW[i] = reduced || dt > 0.2 ? t : openW[i] + (t - openW[i]) * (1 - Math.exp(-dt * 9)); if (Math.abs(openW[i] - t) < 0.002) openW[i] = t; const w = openW[i]; els.sd[i].style.height = `${(detail[i] * w).toFixed(1)}px`; els.sd[i].style.setProperty("--o", clamp(w * 1.6 - 0.6).toFixed(3)); els.btn[i].style.setProperty("--o", mix(0.62, 1, w).toFixed(3)); els.sd[i].style.visibility = w > 0.01 ? "inherit" : "hidden"; });
      const [pa, pb] = HOLD.projects, pr = clamp(((u - 4 - pa) / (pb - pa)) * 4, 0, 3.999);
      els.art.forEach((a, i) => { const inn = i === 0 ? ss(0.12, 0.2, u - 4) : ss(i - 0.14, i + 0.04, pr), out = i === 3 ? 1 - ss(0.86, 0.93, u - 4) : 1 - ss(i + 0.62, i + 0.8, pr), vis = inn > 0.002 && out > 0.002 && u > 4; a.style.visibility = vis ? "visible" : "hidden"; a.style.pointerEvents = vis && out > 0.6 ? "auto" : "none"; if (vis) [...a.children].forEach((c, j) => show(c, clamp(inn * 1.6 - j * 0.12), out)); else [...a.children].forEach((c) => (c.style.visibility = "hidden")); });
      projPos = u < 4 ? 0 : Math.min(3, step(pr, 0.36));
      const c = ss(0.4, 0.56, u - 5); els.hit.forEach((e) => (e.style.visibility = c > 0.3 ? "visible" : "hidden"));
    }

    /* parts */
    // skills: which wheel is up, from the same position that opens the text
    const RISE = [ // bar, cen, thi, fou, esc, bal: whatever lies over the open wheel rises clear of it
      [0.9, 2.3, 0, 2.5, 0, 0], [0, 1.1, 0, 2.7, 0, 0], [0, 2.5, 1, 2.7, 0, 0], [0, 0, 0, 1.4, 0, 0], [0, 0, 0, 2.7, 1, 0], [0, 0, 0, 0, 0, 1.2]], KEYS = ["bar", "cen", "thi", "fou", "esc", "bal"], lift = {}, wt = Array(6).fill(0);
    const turn = (x, k) => ss(k - 0.3, k + 0.3, x);
    function pose(u) {
      const x = sx(u), inn = ss(3.0, 3.18, u), out = ss(3.87, 3.97, u); for (let k = 0; k < 6; k++) wt[k] = (k ? turn(x, k) : inn) - (k < 5 ? turn(x, k + 1) : out);
      KEYS.forEach((k, j) => (lift[k] = wt.reduce((a, w, i) => a + w * RISE[i][j], 0))); cal.raise(lift, 46 * ss(2.74, 3.06, u) * (1 - turn(x, 5)));
      const g = curve(GAINS, u), on = clamp(wt.reduce((a, w) => a + w)); KEYS.forEach((k, j) => cal.gain(k, mix(g[j], mix(0.5, 1.12, wt[j]), on))); cal.gain("pal", mix(g[4], mix(0.5, 1, wt[4]), on)); cal.gain("plate", mix(g[6], 0.55, on)); cal.gain("drum", 0.4); cal.gain("br", g[7]); cal.gain("A", g[8]); cal.gain("snail", g[9]);
    }
    const LIFT = [["A", 1], ["B", 1], ["C", 1], ["D", 1], ["E", 1], ["rat", 1.12], ["cro", 1.12]];
    function assemble(u, time, dt) {
      const wake = ss(1.02, 1.36, u), rate = reduced ? 0 : wake * 2.6; clock += dt * rate;
      const beats = 0.5 + clock + u * 14 + clamp(u - 3) * 70; const wind = ss(1.9, 2.6, u) * 1.6 + clamp(u - 2, 0, 1) * 0.6;
      cal.drive(beats, wake, { wind });
      const ex = curve(LIFTS, u); LIFT.forEach(([k, f]) => { P[k].position.z = ex[0] * f; });
      P.posts.position.z = ex[0];
      T.screws.forEach((s, i) => { s.position.z = s.userData.z + ex[0] + ex[1]; s.rotation.z = SLOT[i] + ex[1] * 2.4; }); // turned out, each stays over its own hole
      const dialSide = u > 3.86 && u < 5.3, trainSide = !(u > 4.2 && u < 4.86), fl = curve(FLIP, u)[0]; P.dial.visible = dialSide; P.train.visible = true; for (const k of ["A", "B", "C", "D", "E", "rat", "cro", "screws", "bar", "cen", "thi", "fou", "esc", "pal", "bal", "hair"]) P[k].visible = trainSide;
      if (u > 3.1 && u < 4.3) for (const k of ["A", "B", "C", "D", "E", "rat", "cro", "screws", "posts"]) P[k].visible = false; // they come home unseen, behind the plate
      else P.posts.visible = trainSide;
      flip.rotation.x = fl * Math.PI; spin.rotation.z = -(projPos + ss(4.9, 5.3, u)) * (Math.PI / 2);
      const m = reduced ? u * 9 : time; T.comps.forEach((_, i) => { if (dialSide) cal.comps[i](m + 3 + i * 5 + (u - 4) * 6, i === 3 ? hov : null); });
      const cs = curve(CASE, u); P.case.visible = u > 5.08; P.ring.position.z = cs[0]; P.back.position.z = cs[1]; P.back.rotation.z = cs[2]; P.back.visible = u > 5.25;
      if (u > 5.55) for (const k of ["plate", "bar", "cen", "thi", "fou", "esc", "pal", "bal", "hair", "A", "B", "C", "D", "E", "rat", "cro", "screws", "posts"]) P[k].visible = false; else P.plate.visible = true;
    }
    const LIFTS = [[0, 0, 0], [1.8, 0, 0], [2.4, 14.4, 0.95], [2.74, 15, 1], [3.1, 46, 1.6], [4.2, 46, 1.6], [4.3, 0, 0], [6, 0, 0]]; // bridges, screws
    // light on each part: bar cen thi fou esc bal plate bridges name plate
    const GAINS = [[0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1.4, 1, 1, 1, 1, 1.9, 1, 1, 1, 1, 1], [1.8, 1, 1, 1, 1, 1.9, 1, 1, 1, 1, 1], [2.08, 1.1, 1, 1, 1, 1, 1, 0.9, 1, 1, 0.9], [2.4, 1.4, 1.1, 0.86, 0.62, 0.52, 0.44, 0.5, 0.34, 0.3, 0.34], [2.8, 1.4, 1.1, 0.86, 0.62, 0.52, 0.44, 0.5, 0.34, 0.3, 0.34], [3.9, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]];
    const FLIP = [[0, 0], [3.88, 0], [4.18, 1], [4.86, 1], [5.26, 2], [6, 2]];
    const CASE = [[0, -40, 60, 2.6], [5.06, -44, 60, 2.6], [5.32, 0, 40, 2.4], [5.52, 0, 0, 0], [6, 0, 0, 0]];
    const HOVER = ["A", "B", "C", "D", "E", "rat", "cro", "screws"].map((k) => P[k]), shd = new THREE.Vector3(), hov = { p: [0, 0], k: 0 }, ray = new THREE.Vector3(), skip = [gm, P.hair], wp = new THREE.Vector3(), zq = new THREE.Vector3();
    // the columns of the last mechanism rise under the pointer
    function reach(u, dt, pointer) {
      const on = pointer.active && !reduced && u > 4.66 && u < 4.9; hov.k += ((on ? 1 : 0) - hov.k) * (1 - Math.exp(-dt * 5)); if (!on) return;
      const g = T.comps[3]; ray.set(((pointer.x * 2 - 1)), 1 - pointer.y * 2, 0.5).unproject(cam).sub(cam.position); g.getWorldPosition(wp); const t = (wp.z + 1.6 - cam.position.z) / ray.z; zq.copy(cam.position).addScaledVector(ray, t); g.worldToLocal(zq);
      const q = 1 - Math.exp(-dt * 9); hov.p[0] += (zq.x - hov.p[0]) * q; hov.p[1] += (zq.y - hov.p[1]) * q;
    }

    let fine = 1, slow = 0; // a slow machine gets fewer pixels; a steady 30 is a power-saving lock, not slowness
    const size = (w, h) => { W = w; H = h; mobile = w / h < 0.8; dpr = clamp(devicePixelRatio || 1, 1.25, 1.5) * fine; renderer.setPixelRatio(1); const a = Math.round(w * dpr), b = Math.round(h * dpr); renderer.setSize(a, b, false); pic.size(a, b); root.classList.toggle("m", mobile); measure(); };
    size(W, H);
    const draw = (u, time, dt) => {
      // hovering parts must not darken what they uncover: once clear they cast no shadow. The shadow is weakest at the moment that changes
      const ex = curve(LIFTS, u)[0], bz = P.back.position.z, off = [...(ex > 0.6 ? HOVER : []), ...(bz > 2.5 ? [P.back] : [])], dip = (x, a, w) => { const t = clamp(Math.abs(x - a) / w); return t * t * (3 - 2 * t); };
      place(u); scene.updateMatrixWorld(); { const f = flip.rotation.x, s = Math.sin(f), z = spin.rotation.z; T.comps[3].userData.im.visible = -s * Math.sin(z) * dir.x + s * Math.cos(z) * dir.y - Math.cos(f) * dir.z > -0.2; } // columns stand deeper than the plate: only there while their side is seen
      pic.shadow(scene, tgt, shd.copy(key).lerp(v.set(0, 0, 1), 0.45).lerp(dir, Math.min(1, Math.sin(flip.rotation.x) ** 2 * 1.6)).normalize(), view.span, 0.55, [...skip, ...off], Math.min(dip(ex, 0.6, 0.6), dip(bz, 2.5, 2.5))); pic.render(scene, cam, view.focus, view.ap, reduced ? 0 : (time % 10));
    };
    // compile everything behind the first frame
    P.dial.visible = P.case.visible = true; await renderer.compileAsync(scene, cam);
    for (const u of [5.9, 5.3, 4.3, 3.7, 3.33, 0]) { words(u, 1); assemble(u, 0, 0); pose(u); draw(u, 0, 0); } // every scene has been drawn once before the first is shown

    return {
      setPalette(id) { setPalette(id); },
      resize(w, h) { size(w, h); },

      frame(u, time, dt, pointer) {
        slow = dt > 0.021 && Math.abs(dt - 1 / 30) > 0.002 ? slow + 1 : Math.max(0, slow - 2); if (slow > 70 && fine > 0.6) { fine *= 0.82; slow = 0; size(W, H); }
        const tx = pointer.active ? pointer.x * 2 - 1 : 0, ty = pointer.active ? pointer.y * 2 - 1 : 0, k = 1 - Math.exp(-dt * 3.2); px.on += ((pointer.active ? 1 : 0) - px.on) * k; px.x += (tx - px.x) * k; px.y += (ty - px.y) * k; lastU = u;
        words(u, dt); const w = walk(u, dt); assemble(u, time, dt); pose(w); reach(u, dt, pointer); draw(w, time, dt);
        if (u > 5.3) els.hit.forEach((el, i) => { const [w, y0, y1] = i ? [2.9, -0.95, W < 700 ? -3.7 : -2.95] : [10.1, 1.95, -0.85], c = [[-w, y0], [w, y0], [-w, y1], [w, y1]].map(([x, y]) => ray.set(x, y, 5.46).project(cam).clone()); const xs = c.map((q) => (q.x * 0.5 + 0.5) * W), ys = c.map((q) => (0.5 - q.y * 0.5) * H); Object.assign(el.style, { left: `${Math.min(...xs)}px`, top: `${Math.min(...ys)}px`, width: `${Math.max(...xs) - Math.min(...xs)}px`, height: `${Math.max(...ys) - Math.min(...ys)}px` }); });
      },
      dispose() { clearTimeout(ht); cal.dispose(); kit.dispose(); pic.dispose(); name.tex.dispose(); mail.tex.dispose(); gm.geometry.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.replaceChildren(); root.classList.remove("mv", "m"); },
    };
  },
};
