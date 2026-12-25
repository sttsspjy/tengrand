import "@fontsource-variable/anybody/wdth.css";
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { profile, skills, projects } from "../../player/content.js";
import { Rig, N, S } from "./rig.js";
import { frame, after, back, horn, petals, makeTrumpet, trumpet, bell, lips, ring, rewind, winding, clamp01, smooth, mix, settle } from "./forms.js";

const palettes = [
  { id: "signal", name: "Signal red", ground: "#ff2a00", ink: "#0d0908", accent: "#fff4ea" },
  { id: "cobalt", name: "Cobalt and silver", ground: "#1537c4", ink: "#f1f4ff", accent: "#ffffff" },
  { id: "bone", name: "Bone and green", ground: "#ebe9e2", ink: "#0a3a2b", accent: "#0b6a50" },
];
// shade: the wall in full shadow. face/edge: slat paint. sky/box: light on the visitor's side. bounce: light off the wall.
const LOOK = {
  signal: { shade: "#8a1200", face: "#191514", edge: "#fff3e8", key: 2.7, sky: [0.5, 0.46, 0.44], box: 1.6, bounce: [1, 0.05, 0], spec: [0.05, 0.36, 0], deep: "#0b0504", sheen: 0.4, cap: 0.05, throat: 0.03, pool: 0.5 },
  cobalt: { shade: "#04104e", face: "#aeb9d6", edge: "#ffffff", key: 1.5, sky: [0.42, 0.47, 0.62], box: 1.3, bounce: [0.012, 0.06, 0.62], spec: [0.5, 0.3, 0.85], deep: "#040930", sheen: 0.12, cap: 0.7, throat: 0.42, pool: 0.5 },
  bone: { shade: "#8f8d80", face: "#0b6a50", edge: "#f4fff6", key: 2.1, sky: [0.66, 0.7, 0.68], box: 1.5, bounce: [0.8, 0.79, 0.74], spec: [0.05, 0.34, 0], deep: "#07301f", sheen: 0.3, cap: 0.12, throat: 0.03, pool: 0.65 },
};
const lin = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const raw = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const span = (u, a, b) => clamp01((u - a) / (b - a));

const scenes = [
  { id: "hero", role: "hero", name: "Opening", len: 1.6, hold: [0, 0.5], still: 0.2 },
  { id: "quote", role: "quote", name: "Quote", len: 2.4, hold: [0.5, 0.78], still: 0.62 },
  { id: "about", role: "about", name: "About", len: 2.2, hold: [0.32, 0.78], still: 0.55 },
  { id: "skills", role: "skills", name: "Skills", len: 4, hold: [0.14, 0.92], still: 0.2 },
  { id: "projects", role: "projects", name: "Projects", len: 6, hold: [0.08, 0.93], still: 0.15 },
  { id: "contact", role: "contact", name: "Contact", len: 1.8, hold: [0.42, 1], still: 0.7 },
];
// Projects: where each instrument has settled and where it starts to leave (fraction of the scene)
const PJ = [[0.08, 0.225], [0.335, 0.45], [0.54, 0.69], [0.78, 0.93]];
const SK = [0.14, 0.92], P0 = 4;

const html = () => `
<canvas aria-hidden="true"></canvas>
<section class="hero"><h1 class="big">${profile.name}</h1><p class="role">${profile.role}</p><p class="say body">${profile.statement}</p></section>
<section class="quote"><p class="big"><span class="row a">Designs that <span class="end">speak </span></span><span class="row b">louder </span><span class="row c">than words.</span></p></section>
<section class="about"><p class="first">${profile.about[0]}</p><div class="rest"><p class="body">${profile.about[1]}</p><p class="body">${profile.about[2]}</p></div></section>
<section class="skills" aria-label="Skills">${skills.map((s) => `<div class="grp"><h3><button type="button">${s.title}</button></h3><div class="more"><p class="line">${s.line}</p><ul class="list body">${s.items.map((i) => `<li>${i.replace(/LLM Wiki|\(.*\)/g, (t) => `<span class="nb">${t}</span>`)}</li>`).join("")}</ul></div></div>`).join("")}</section>
<section class="projects" aria-label="Projects">${projects.map((p) => `<article><div class="col"><h3 class="big">${p.name}</h3><p class="kind">${p.kind}, ${p.year}</p><p class="body">${p.desc}</p><ul class="list body">${p.stack.map((i) => `<li>${i}</li>`).join("")}</ul>${p.link ? `<p class="link body"><a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a></p>` : p.status ? `<p class="link body">${p.status}</p>` : ""}</div></article>`).join("")}</section>
<section class="contact"><div class="col"><h2 class="big">Contact</h2><a class="mail" href="mailto:${profile.email}">${profile.email}</a><a href="${profile.github}" target="_blank" rel="noopener">GitHub</a></div></section>`;

export default {
  id: "loud", name: "Loud", line: "One ribbon of slats, wound into everything that speaks and listens.",
  theme: { ground: "#ff2a00", ink: "#0d0908", accent: "#fff4ea", dark: false }, palettes, scenes,
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("loud");
    root.innerHTML = html();
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    const rig = new Rig($("canvas"), { width, height, mobile: width < 700 });
    const sec = Object.fromEntries(scenes.map((s) => [s.id, $("." + s.id)]));
    const broken = $$(".about p, .skills button").map((el) => ({ el, text: el.textContent }));
    const rows = $$(".quote .row"), grps = $$(".grp").map((el) => ({ el, btn: el.querySelector("button"), more: el.querySelector(".more") })), arts = $$("article");
    const bufs = [0, 1].map(() => new Float32Array(N * S)), turns = [0, 1].map(() => new Float32Array(N * 8));
    const lag = Array.from({ length: 7 }, () => ({ x: 0, y: 0, on: 0 })); // the choir turns one after another

    let sheen = 0.4; // how much of the room the staves of the bell take
    const setPalette = (id) => {
      const p = palettes.find((q) => q.id === id) ?? palettes[0], k = LOOK[p.id], u = rig.u; sheen = k.sheen;
      u.uGround.value.fromArray(raw(p.ground)); u.uShade.value.fromArray(raw(k.shade));
      u.uFace.value.fromArray(lin(k.face)); u.uEdgeC.value.fromArray(lin(k.edge)); u.uKey.value.setScalar(k.key); u.uSky.value.fromArray(k.sky);
      u.uBox.value.setScalar(k.box); u.uCap.value = k.cap; u.uThroat.value = k.throat; u.uPool.value = k.pool; u.uBounce.value.fromArray(k.bounce); u.uDeep.value.fromArray(lin(k.deep)); u.uSpec.value.set(k.spec[0], k.spec[1], k.spec[2], 0);
      root.style.setProperty("--ink", p.ink);
    };
    setPalette(palette);
    await document.fonts.load('500 1em "Archivo Variable"');
    await Promise.all(["400", "600", "800"].map((w) => document.fonts.load(`${w} 1em "Anybody Variable"`)));
    await rig.compile();

    let hang = 0, W = width, H = height, tall = false, hw = 8.9, fit = { b: 100, a: 60 };
    let dpr = 1.5, slow = 0, seen = 0, px = 0, py = 0, time = 0, lastU = -1;
    const pulses = [], live = [];
    let swing = 0, swingV = 0, touchK = 0;
    let pick = -1, pickBase = -1;
    const open = [1, 0, 0, 0, 0, 0];
    grps.forEach((g, i) => g.btn.addEventListener("click", () => { pick = i; pickBase = scrolled; strike(); }));
    let scrolled = 0;
    const strike = (k = 1) => { if (pulses.length > 4) pulses.shift(); pulses.push({ t: time, k }); };

    // text: a line is either away, opening, or set. Opening = narrow to set width, in place.
    const show = (el, on, wd = 0, from = 62, to = 100) => {
      const o = on <= 0.001 ? 0 : on;
      el.style.visibility = o ? "inherit" : "hidden";
      el.style.opacity = o >= 0.999 ? "" : o.toFixed(3);
      if (wd) el.style.fontStretch = mix(from, to, wd).toFixed(1) + "%";
    };

    const sig = () => (reduced ? 2 : time * 0.8);
    const MR = { r: 1.7, gap: 1, drop: 0, delay: 0.2, rise: 1.35, lean: 0, amp: 1.8, pitch: 0.65, depth: 0.2, T: 0.018, th0: 0.3, less: 0.06 };
    const MF = () => (tall ? { x: 1.3, y: 1.8, z: -0.8, yaw: -0.25 + px * 0.14, pit: -0.95 + py * 0.1, s: 0.9 } : { x: hw - 3.55, y: -1.6, z: -0.8, yaw: -0.25 + px * 0.16, pit: -0.95 + py * 0.1, s: 1.6 });
    // Mirae: the points of the tube, bell first. The bell opens to the words, the tip ends at the lower right.
    const TW = makeTrumpet([[-3.6, 1.95, 1.5], [-1.5, 1.35, 0.3], [0.45, 0.1, -0.6], [1.75, -1.35, -0.7], [3.9, -1.95, -0.3]], 2.45, { at: 0.6, r: 1.5, gap: 0.03, dz: 0, yaw: -0.2, pit: 0.1 });
    const TT = makeTrumpet([[-2.7, 2.5, 1.4], [-1.35, 1.6, 0.2], [0.15, 0.0, -0.6], [1.15, -1.75, -0.7], [2.9, -2.6, -0.3]], 2.3, { at: 0.58, r: 1.35, gap: 0.03, dz: 0, yaw: -0.2, pit: 0.1 });
    const tube = () => (tall ? TT : TW);
    const trumpetAt = () => (tall ? frame(0.32, 2.05, -1, px * 0.1, py * 0.08, 0, 0.64) : frame(hw - 4.6, -0.35, -0.8, px * 0.1, py * 0.08, 0, 1.1));
    // ---- stations
    const QUOTE = { zk: 1, sh: 0, sc: 0.75, r0: 0.3, r1: 2.7, len: 6.2, k: 2.2, L0: 0.3, L1: 1.5, D0: 0.9, D1: 0.85, T: 0.062, pitch: 0.72, lean: 0.1, th0: 3.35, openK: 2.2, breath: 0.012, tail: 0, wv: 0, cl: 0, pitch0: 0.72, turns: 6, dens: 1.75, flare: 0.1 };
    const HK = () => (tall
      ? [{ x: 0.95, y: 1.95, z: 0.2, yaw: 0.02, pit: 0.06, s: 0.6 }, { x: -7, y: 0.6, z: -1, yaw: -1.42, pit: 0.05, s: 0.6 }, { x: 0.85, y: 1.85, z: 0, yaw: -0.5, pit: 0.28, s: 0.75 }]
      : [{ x: hw * 0.52, y: -0.35, z: 0.3, yaw: -0.1, pit: 0.05, s: 1 }, { x: -12.4, y: 0.3, z: -1.4, yaw: -1.4, pit: 0.06, s: 1 }, { x: hw - 3.15, y: 1.92, z: -0.4, yaw: -0.56, pit: 0.28, s: 0.77 }]);
    // speaking pushes the horn back, up and to the right; it comes to rest with the word
    const kick = (t) => (t <= 0 ? 0 : (t / 0.16) * Math.exp(1 - t / 0.16) * (1 - smooth((t - 0.6) / 0.4)));
    const speakAt = (f, u) => {
      let k = kick(span(u, 1.352, 1.5)); for (const p of pulses) k += 0.5 * p.k * kick((time - p.t - 0.78) / 0.9);
      const s = tall ? 0.55 : 1; f.x += 0.34 * k * s; f.y += 0.2 * k * s; f.z -= 0.5 * k * s; f.pit -= 0.05 * k; return f;
    };
    const F = {
      // the big horn, drawn out into a wave, gathered again as the horn that speaks
      hero(o, u) {
        const K = HK();
        const A = { zk: 1, sh: 0, r0: 0.16, r1: 5.6, len: 11.5, k: 2.3, L0: 0.4, L1: 2.1, D0: 1.15, D1: 1.15, T: 0.06, pitch: 0.55, lean: 0, th0: 0.6, openK: 2.4, breath: 0.02, tail: 0, wv: 0, cl: 0, pitch0: 0.55, turns: 8.4, dens: 1, flare: 0.075 };
        const M = { zk: 1, sh: 0, r0: 0.2, r1: 4, len: 9, k: 2.3, L0: 0.35, L1: 1.6, D0: 0.5, D1: 0.95, T: 0.05, pitch: 0.75, lean: 0.1, th0: 1.9, openK: 2.3, breath: 0.03, tail: 4, wv: 1, cl: 0, pitch0: 0.75, turns: 8.4, dens: 1, flare: 0.03 };
        const first = u < 0.92, e = first ? settle(span(u, 0.5, 0.92)) : settle(span(u, 0.88, 1.27)), g = first ? smooth(span(u, 0.5, 0.94)) : smooth(span(u, 0.9, 1.26));
        const P = first ? A : M, Q = first ? M : QUOTE, k0 = K[first ? 0 : 1], k1 = K[first ? 1 : 2], p = {}, f = {};
        for (const k in P) p[k] = mix(P[k], Q[k], k === "wv" ? (first ? span(u, 0.5, 0.92) : span(u, 0.88, 1.27)) : e);
        for (const k in k0) f[k] = mix(k0[k], k1[k], g);
        if (!first) speakAt(f, u);
        p.bend = 0.05; p.throat = 0; p.plug = 1; p.wl = tall ? 22 : 25; p.wr = 2.5;
        horn(o, 0, N, frame(f.x, f.y, f.z, f.yaw + px * 0.14, f.pit + py * 0.1, 0, f.s), p, time, live);
      },
      quote(o, u) { F.hero(o, u); },
      about(o) { for (let k = 0; k < 7; k++) choir(o, k); },
      // seven horns come forward into a row of six; the seventh joins whichever one is speaking
      skills(o) { const c = cells(); for (let k = 0; k < 7; k++) one(o, k, k < 6 ? cell(c, k, open[k]) : seventh(c)); level(o); },
      mirae(o, draw = 1) { trumpet(o, tube(), trumpetAt(), time, live, -1, -1, draw); },
      home(o) {
        const c = tall ? { x: 0.35, y: 3.1, z: -1.2, s: 1.06 } : { x: hw - 4.7, y: 1.75, z: -1.2, s: 1.2 }, Lc = 4.6, yaw = 0, pit = -0.32, q = frame(0, 0, 0, yaw, pit, 0, c.s);
        bell(o, frame(c.x + q.m[1] * Lc * c.s, c.y + q.m[4] * Lc * c.s, c.z + q.m[7] * Lc * c.s, yaw, pit, swing * 0.5 + (tall ? 0 : -0.05), c.s), { cord: Lc, sheen, clap: swing * 0.5 }, time, live);
      },
      // the ribbon at rest: one plain open coil. Instruments pass through it on the way to the next.
      coil(o) {
        const f = tall ? frame(0.05, 2.5, -0.4, px * 0.1 - 0.25, 0.22 + py * 0.08, 0, 0.62) : frame(hw - 4.8, 0.1, -0.2, px * 0.12 - 0.42, 0.24 + py * 0.08, 0, 1.05);
        horn(o, 0, N, f, { r0: 1.35, r1: 1.9, len: 4.6, k: 1.4, turns: 6, L0: 0.7, L1: 0.95, D0: 0.7, D1: 0.7, T: 0.04, pitch: 0.75, tail: 14, openK: 2, throat: 0.03, bend: 0.05, th0: -1.9 }, time, live);
      },
      flow(o) {
        const sp = reduced ? 0.7 : 0.66 + 0.16 * Math.sin(time * 1.9) * Math.sin(time * 0.53 + 1) + 0.09 * Math.sin(time * 3.7) * Math.sin(time * 0.9);
        const f = tall ? { x: 0.3, y: 2.2, z: -0.6, yaw: px * 0.16 - 0.2, pit: 0.04 + py * 0.12, r: -0.04, s: 0.88 } : { x: hw - 4.2, y: -0.45, z: -1.2, yaw: px * 0.2 - 0.3, pit: 0.06 + py * 0.14, r: -0.05, s: 1.86 };
        let b = 0; for (const p of live) b += p.k * Math.exp(-((p.a - 0.7) ** 2) / 0.08);
        lips(o, frame(f.x, f.y, f.z, f.yaw, f.pit, f.r, f.s), { open: Math.max(0.45, Math.min(0.9, sp + 0.25 * b)), th0: -1.9 }, time, live);
      },
      meridian(o, u) {
        const f = MF(), calm = 1 - 0.86 * settle(span(u, 4.93, 5.06)); // before it leaves, the signal dies down to three even rounds
        ring(o, frame(f.x, f.y, f.z, f.yaw, f.pit, 0, f.s), { ...MR, amp: MR.amp * calm, touch: { th: Math.atan2(-(py * 5 + f.y) / Math.cos(f.pit), px * hw - f.x), k: 0.4 * touchK } }, sig(), live);
      },
      // the big horn from behind
      contact(o) {
        const near = tall ? 0 : touchK * Math.exp(-(((px + 0.62) / 0.4) ** 2) - (((py - 0.1) / 0.5) ** 2)); // near the address the mouthpiece leans over to it
        const f = tall ? { x: 1.55, y: 2.9, z: -3, yaw: Math.PI - 0.55 + px * 0.1, pit: -0.17 - py * 0.08, s: 0.47 } : { x: hw * 0.93, y: 0.3, z: -4.4, yaw: Math.PI - 0.68 + px * 0.1 - 0.06 * near, pit: -0.05 - py * 0.08, s: 1 };
        horn(o, 0, N, frame(f.x, f.y, f.z, f.yaw, f.pit, 0, f.s), { mp: 240, md: 80, rim: 0.72, rimL: 0.42, r0: 0.4, cup: 0.3, r1: 5.4, len: 11, k: 3.3, turns: 11, cl: 1, dens: 0.75, sh: 1, sc: -0.8, L0: 0.24, L1: 2, D0: 0.95, D1: 1.25, T: 0.055, pitch: -1.1, lean: 0, bend: 0.05, th0: 0.6, back: 0.05, out: 0.8, breath: 0.012, tail: 0, edge: 0.6, edgeT: 0.9 }, time, live);
      },
    };
    const M7 = N / 7;
    const one = (o, k, q) => { // one horn of the choir or the row
      let l = live;
      if (q.w !== undefined) { l = live.map((p) => ({ a: p.a, k: p.k * q.w })); if (!reduced && q.w > 0.3) { const a = (time * 0.42) % 0.75; for (let j = 0; j < 3; j++) l.push({ a: a + 0.75 * (j - 0.5), k: 0.5 * q.w }); } }
      horn(o, k * M7, (k + 1) * M7, frame(q.x, q.y, q.z, q.yaw, q.pit, 0, q.s), q, time, l);
    };
    // the choir: four small horns behind, two in the middle, one large in front. All of them listen to one point, where the paragraph begins.
    const CH = [[1.1, 3.35, -1.4, 0.7], [3.25, 3.75, -1.6, 0.68], [5.35, 3.4, -1.5, 0.7], [7.25, 2.35, -1.2, 0.78], [0.95, 0.85, -0.6, 1.12], [5.1, 0.45, -0.2, 1.24], [2.5, -2.3, 0.8, 1.85]];
    const CT = [[-1.62, 3.85, -1.4, 0.42], [-0.62, 4.2, -1.6, 0.4], [0.42, 4.1, -1.5, 0.42], [1.52, 3.86, -1.2, 0.4], [-1.36, 2.4, -0.6, 0.58], [0.12, 2.62, -0.4, 0.56], [0.58, 0.96, 0.6, 0.84]];
    const ORD = [3, 4, 5, 6, 1, 2, 0]; // who answers when: the large one leads
    const listen = (k) => {
      const g = lag[k], lx = tall ? -4.5 + g.x * 1.4 : -hw * 0.9 + (g.x + 0.9 * g.on) * hw * 0.32, ly = tall ? -1.6 - g.y * 1.5 : 2.6 - g.y * 2.6, lz = tall ? 5 : 7.5;
      const [x0, y, z, s] = (tall ? CT : CH)[k], x = tall ? x0 : x0 + (hw - 8.89) * 0.8, dx = lx - x, dy = Math.min(ly - y, k === 6 && !tall ? 3.9 : 99), dz = lz - z;
      return { x, y, z, yaw: Math.atan2(dx, dz), pit: -Math.atan2(dy, Math.hypot(dx, dz)), s };
    };
    const at = (q) => frame(q.x, q.y, q.z, q.yaw, q.pit, 0, q.s);
    const choir = (o, k, q = listen(k), draw = 1) => petals(o, k * M7, at(q), { len: 3.4, draw, tw: -0.3, T: 0.036 / Math.sqrt(q.s), breath: reduced ? 0 : 0.5 * draw }, time - 0.3 * ORD[k], reduced ? live : live.concat({ a: ((time - 0.3 * ORD[k]) % 6) / 1.5, k: 0.8 * draw }));
    const cell = (c, k, w, shut = 1) => { // shut: how far a quiet horn has folded
      const q = c[k], a1 = mix(1, 0.5, w), v = 1 - w, side = tall ? c.cy - q.y : c.cx - q.x, to = v * 0.85 * Math.tanh(side / 1.2); // the quiet ones turn to the one that is sounding
      return { x: q.x, y: q.y, fold: v * shut, belly: 0.62, z: -0.6, yaw: px * 0.16 * mix(0.5, 1, w) - 0.05 + (tall ? -0.5 * v : to), pit: 0.05 + py * 0.14 * mix(0.5, 1, w) - (tall ? to : 0), s: q.s, dens: 1, flare: 0.03, wv: 0, cl: 0, zk: 1, sh: 0, sc: 0.75, pitch0: mix(1.22, 0.68, w), w,
        r0: mix(0.24, 0.09, w), r1: mix(0.34, 1.7, w), len: mix(0.42, 3.8, w), k: 1.8, round: mix(1, 0.35, w), turns: 3 / a1, L0: mix(1.95 * mix(0.2, 1, shut), 0.16, w), L1: mix(1.2 * mix(0.35, 1, shut), 1.32, w), D0: mix(0.2, 0.4, w), D1: mix(0.23, 0.72, w), T: mix(0.026, 0.048, w), plug: w, pitch: mix(1.22, 0.68, w), tail: 0, lean: 0, bend: 0.05, th0: 2.6, openK: mix(0.3, 1.6, w), throat: mix(0.95, 0.02, w), breath: mix(0.002, 0.012, w), a0: 0, a1 };
    };
    const seventh = (c) => {
      let a = 0; for (let k = 1; k < 6; k++) if (open[k] > open[a]) a = k;
      let b = a === 0 ? 1 : 0; for (let k = 0; k < 6; k++) if (k !== a && open[k] > open[b]) b = k;
      return mixS({ ...cell(c, a, 1), a0: 0.5, a1: 1 }, { ...cell(c, b, 1), a0: 0.5, a1: 1 }, open[b] / (open[a] + open[b]));
    };
    const mixS = (A, B, t) => { const o = {}; for (const k in B) o[k] = mix(A[k], B[k], t); return o; };
    const place = (A, B, t) => { const o = {}; for (const k of ["x", "y", "z", "yaw", "pit", "s"]) o[k] = mix(A[k], B[k], t); return o; };
    const cells = () => {
      const out = []; let x = 0; // the left edge of each horn is set to its title afterwards, in level()
      if (tall) {
        let y = 4.62; const cl = 0.92, op = 9.24 - 5 * cl;
        for (let k = 0; k < 6; k++) { const h = mix(cl, op, open[k]); out.push({ x: mix(hw - 0.72, hw + 0.3, open[k]), y: mix(y - 0.14, y - 2.1, open[k]), top: y, s: mix(0.44, 0.72, open[k]) }); y -= h; }
        return centre(out);
      }
      const m = hw * 0.928, total = 2 * m + 0.25, cl = Math.min(2.18, total * 0.13), op = total - 5 * cl;
      for (let k = 0; k < 6; k++) { const w = mix(cl, op, open[k]), s = mix(1, Math.min(1, op / 5.5), open[k]); out.push({ x: (-m + x) / 0.973 + mix(0.72, 2.28, open[k]) * s, y: 1.42, left: -m + x, s }); x += w; } // the left edge of each horn stands over the left edge of its title
      return centre(out);
    };
    // shift every quiet horn so that its outline, as the visitor sees it, begins where its title begins
    const level = (o, amt = 1) => {
      if (tall) return;
      const c = cells();
      for (let k = 0; k < 6; k++) {
        const n = amt * (1 - open[k]); if (n < 0.001) continue; let lo = 1e9, D = 1;
        for (let i = k * M7; i < (k + 1) * M7; i++) { const a = i * S, L = o[a + 7] * 0.5, bx = 2 * (o[a + 3] * o[a + 4] - o[a + 6] * o[a + 5]) * o[a + 10] * o[a + 7], ex = 1 - 2 * (o[a + 4] ** 2 + o[a + 5] ** 2), ez = 2 * (o[a + 3] * o[a + 5] - o[a + 6] * o[a + 4]), w = o[a + 8] * 0.5 * Math.abs(2 * (o[a + 3] * o[a + 5] + o[a + 6] * o[a + 4])); // both ends and the middle, where the leaf is widest
          for (const [e, b, h] of [[-1, 1.9, 0], [-0.5, 1.4, 0.19], [0, 1, 0.25], [0.5, 0.5, 0.19], [1, 0.1, 0]]) { const zc = rig.dist - (o[a + 2] + ez * L * e), v = ((o[a] + ex * L * e - w * b - bx * h) / zc) * rig.dist; if (v < lo) { lo = v; D = zc / rig.dist; } } }
        const dx = (c[k].left - lo) * D * n; for (let i = k * M7; i < (k + 1) * M7; i++) o[i * S] += dx;
      }
    };
    const centre = (o) => { o.cx = o.cy = 0; o.forEach((q, k) => { o.cx += q.x * open[k]; o.cy += q.y * open[k]; }); return o; };

    // u ranges in which each move happens: [from, to, A, B, options], or [from, to, function]
    const each = [0, 0, 0, 0, 0, 0, 0];
    const parts = (o, u, mkA, mkB) => { winding(turns[0], () => mkA(bufs[0])); winding(turns[1], () => mkB(bufs[1])); return rewind(o, bufs[0], turns[0], bufs[1], turns[1], 0, { parts: 7, each }); };
    // the horn that spoke parts into seven flat round coils, they fan out to their places, and only there each one is drawn out into a horn
    function part(o, u) {
      const p = span(u, 1.78, 2.33), K = HK()[2], Q = { x: K.x, y: K.y, z: K.z, yaw: K.yaw + px * 0.14, pit: K.pit + py * 0.1, s: K.s }, G = frame(Q.x, Q.y, Q.z, Q.yaw, Q.pit, 0, Q.s);
      return parts(o, u, (b) => F.quote(b, u), (b) => {
        for (let k = 0; k < 7; k++) {
          const d = 0.045 * (6 - k), w = p - d, a = (k + 0.6) / 7, L = listen(k), z = -QUOTE.len * (1 - a) * 0.5, m = settle(span(w, 0.14, 0.6));
          each[k] = settle(span(w, 0, 0.3));
          const S = { x: G.x + G.s * G.m[2] * z, y: G.y + G.s * G.m[5] * z, z: G.z + G.s * G.m[8] * z, yaw: Q.yaw, pit: Q.pit, s: Q.s * (0.75 + 2.6 * a ** 2.2) }, q = place(S, L, m);
          q.z += 0.9 * Math.sin(Math.PI * m) * (k === 6 ? 1.4 : 0.3);
          choir(b, k, q, 0.12 + 0.88 * settle(span(w, 0.4, 0.73)));
        }
      });
    }
    // the choir is drawn in to flat rounds, the rounds move over into the row, and there they fold shut or open
    function gather(o, u) {
      const p = span(u, 2.78, 3.13), c = cells(), draw = (w) => 1 - 0.88 * settle(span(w, 0, 0.34)), m = (w) => settle(span(w, 0.16, 0.74)), at = [], S = seventh(c);
      for (let k = 0; k < 7; k++) { const w = p - [0, 0.05, 0.08, 0.12, 0.15, 0.18, 0.02][k], t = m(w), C = k < 6 ? cell(c, k, open[k], settle(span(w, 0.52, 0.82))) : S; at[k] = place(listen(k), { ...C, s: C.s * mix(0.62, 1.25, k < 6 ? open[k] : 1) }, t); at[k].t = t; at[k].w = w; at[k].C = C; at[k].z += 1.2 * Math.sin(Math.PI * t) * (k === 6 || k === 0 ? 1 : 0.2); each[k] = settle(span(w, 0.4, 0.72)); }
      return parts(o, u, (b) => { for (let k = 0; k < 7; k++) choir(b, k, at[k], draw(at[k].w)); }, (b) => { for (let k = 0; k < 7; k++) { const C = at[k].C, H = place(at[k], C, at[k].t); one(b, k, { ...C, x: H.x, y: H.y, z: H.z, yaw: H.yaw, pit: H.pit }); } level(b, smooth(span(p, 0.6, 1))); });
    }
    // the two at the sounding end drop behind and become the reel; the others line up along the curve of the tube, apart, and then close up
    function thread(o, u) {
      const p = span(u, 3.92, 4.08), c = cells(), S = seventh(c), G = tube(), T = trumpetAt(), pos = [];
      const big = open.indexOf(Math.max(...open)), order = [0, 1, 2, 3, 4, 5].filter((k) => k !== big).concat(big, 6), slot = []; order.forEach((k, i) => (slot[k] = i));
      for (let k = 0; k < 7; k++) {
        const i = slot[k], g = G.seg[i], reel = i > 4, w = reel ? p : p - [0.24, 0.2, 0.16, 0.12, 0.08][i], t = settle(span(w, 0, reel ? 0.46 : 0.6)), apart = 1 - settle(span(p, 0.62, 1));
        const f = after(T, frame(g.x, g.y, g.z, g.yaw, g.pit, 0)), C = k < 6 ? cell(c, k, open[k]) : S, e = reel ? [0, 0, 0] : [0, 1, 2].map((q) => -(g.T[q]) * (i - 1.6) * 0.55 * apart);
        const q = place(C, { x: f.x + e[0], y: f.y + e[1], z: f.z + e[2], yaw: g.yaw + px * 0.1, pit: g.pit + py * 0.08, s: f.s }, t);
        if (reel) { q.z -= 1.8 * Math.sin(Math.PI * t); q.y -= 0.8 * Math.sin(Math.PI * t); } else if (i > 2) q.y += (tall ? 0.4 : 1.1) * Math.sin(Math.PI * t); each[k] = settle(reel ? span(w, 0.1, 0.5) : span(w, 0.22, 0.62)); pos[k] = { q, C, t, f, i };
      }
      return parts(o, u, (b) => { for (let k = 0; k < 7; k++) { const { q, C, t } = pos[k]; one(b, k, { ...C, x: q.x, y: q.y, z: q.z, yaw: q.yaw, pit: q.pit, s: mix(C.s, C.s * 0.8, t) }); } level(b, 1 - smooth(span(p, 0, 0.3))); },
        (b) => { for (let k = 0; k < 7; k++) { const { q, f, i } = pos[k]; trumpet(b, G, after(frame(q.x, q.y, q.z, q.yaw, q.pit, 0, q.s), after(back(f), T)), time, live, i, k); } });
    }
    // the tube slides together, ring inside ring, with the reel behind it; then the cup is one coil
    function cup(o, u) {
      const p = span(u, P0 + PJ[0][1], 4.29); winding(turns[0], () => F.mirae(bufs[0], 1 - 0.95 * smooth(span(p, 0, 0.6)))); winding(turns[1], () => F.coil(bufs[1]));
      return rewind(o, bufs[0], turns[0], bufs[1], turns[1], span(p, 0.38, 1), { spread: 0, rigid: true, ease: (t) => t * t * (1.6 - 0.6 * t) });
    }
    const moves = [
      [1.78, 2.33, part, "about"],
      [2.78, 3.13, gather, "skills"],
      [3.92, 4.08, thread, "mirae"],
      [P0 + PJ[0][1], 4.29, cup, "coil"],
      [4.29, P0 + PJ[1][0], "coil", "home", { from: 0, spread: 0.12, ease: (t) => 1 - (1 - t) ** 2 * (1.6 - 0.6 * (1 - t)) }],
      [P0 + PJ[1][1], P0 + PJ[2][0], "home", "flow", { via: "coil", from: 1, spread: 0.12, rigid: true }],
      [P0 + PJ[2][1], P0 + PJ[3][0], "flow", "meridian", { via: "coil", from: 1, spread: 0.05, rigid: true }],
      [4.93, 5.42, "meridian", "contact", { spread: 0, rigid: true, ease: (t) => settle((t - 0.08) / 0.92) }],
    ];
    // where the wall stands, and where the light comes from
    const wallAt = [[0.5, -12], [0.95, -4], [1.78, -3.6], [2.3, -3.2], [2.78, -3.2], [3.14, -2], [3.9, -2], [4.08, -3.4], [4.24, -3.4], [4.33, -2.3], [4.45, -2.3], [4.54, -3], [4.93, -3.4], [5.4, -7]];
    const SUN = [-0.5, 0.62, 0.62], sunAt = [[1.0, SUN], [1.25, [-0.7, 0.22, 0.72]], [1.8, [-0.7, 0.22, 0.72]], [2.2, [-0.52, 0.5, 0.7]], [2.8, [-0.52, 0.5, 0.7]], [3.1, [-0.36, 0.42, 0.84]], [3.9, [-0.36, 0.42, 0.84]], [4.1, [-0.5, 0.5, 0.72]], [4.93, [-0.5, 0.5, 0.72]], [5.4, SUN]];
    const along = (tab, u) => { let i = 0; while (i < tab.length - 1 && u >= tab[i + 1][0]) i++; const A = tab[i], B = tab[Math.min(i + 1, tab.length - 1)], t = A === B ? 0 : smooth(span(u, A[0], B[0])); return Array.isArray(A[1]) ? A[1].map((v, c) => mix(v, B[1][c], t)) : mix(A[1], B[1], t); };

    function pose(u) {
      const out = rig.data;
      if (u < 1.78) return F.hero(out, u);
      let now = "quote";
      for (const [a, b, A, B, o] of moves) {
        if (u < a) return now === "mirae" ? F.mirae(out) : F[now](out, u);
        if (u < b) {
          if (typeof A === "function") return A(out, u);
          let p = span(u, a, b), P = A, Q = B, q = o;
          if (o.via) { const one = p < 0.5; P = one ? A : o.via; Q = one ? o.via : B; p = one ? p * 2 : p * 2 - 1; q = { ...o, from: one ? 1 : 0, ease: one ? (t) => t * t * (1.6 - 0.6 * t) : (t) => 1 - (1 - t) ** 2 * (1.6 - 0.6 * (1 - t)) }; }
          winding(turns[0], () => F[P](bufs[0], u)); winding(turns[1], () => F[Q](bufs[1], u)); return rewind(out, bufs[0], turns[0], bufs[1], turns[1], p, q);
        }
        now = B;
      }
      return F.contact(out, u);
    }

    function words(u, now) {
      const s = sec;
      // hero
      const h = 1 - smooth(span(u, 0.5, 0.64));
      show(s.hero, h);
      // quote: narrow first, then the push opens it
      const q = smooth(span(u, 1.19, 1.27)) * (1 - smooth(span(u, 1.8, 1.92)));
      show(s.quote, q);
      if (q > 0) {
        const push = (d) => { const t = span(u, 1.357 + d, 1.357 + d + 0.115); return 1 - (1 - t) ** 3.4; }; // nothing opens before the push has left the lip
        let gust = 0; for (const p of pulses) { const a = (now - p.t) / 0.95 - 0.95; if (a > 0) gust += 2.4 * Math.sin(Math.min(1, a / 0.38) * Math.PI) ** 2; } // a press: the line feels it when the pulse reaches the lip
        const wide = tall ? 112 : 147.5;
        rows[0].style.fontStretch = (mix(50, 78, push(0.012)) + Math.min(3, gust)).toFixed(1) + "%";
        rows[1].style.fontStretch = (mix(50, wide, push(0)) + Math.min(2.5, gust)).toFixed(1) + "%";
        rows[1].style.marginLeft = (-hang * mix(0.012, tall ? 0.056 : 0.092, push(0))).toFixed(1) + "px";
        rows[2].style.fontStretch = (mix(50, 78, push(0.022)) + Math.min(3, gust)).toFixed(1) + "%";
      }
      const ab = smooth(span(u, 2.16, 2.3)) * (1 - smooth(span(u, 2.78, 2.9)));
      show(s.about, ab, smooth(span(u, 2.14, 2.32)), 84, 100);
      // skills
      const sk = smooth(span(u, 3.0, 3.13)) * (1 - smooth(span(u, 3.92, 3.99)));
      show(s.skills, sk);
      if (sk > 0) {
        const c = cells();
        grps.forEach((g, k) => {
          const w = open[k], x = tall ? 22 : ((c[k].left / hw) * 0.5 + 0.5) * W, y = tall ? (0.5 - c[k].top / 10) * H : H * 0.645;
          const tr = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
          if (g.tr === tr && g.w === w) return;
          g.btn.style.fontSize = `calc(var(--t0) + (var(--t1) - var(--t0))*${w.toFixed(4)})`; g.btn.style.fontWeight = Math.round(640 + 80 * w);
          g.tr = g.el.style.transform = tr; g.w = w;
          g.btn.setAttribute("aria-expanded", w > 0.5);
          const t = smooth(span(w, 0.55, 1));
          g.more.style.opacity = t.toFixed(3); g.more.style.visibility = t > 0.001 ? "inherit" : "hidden";
        });
      }
      // projects
      const f = u - P0; let any = 0;
      arts.forEach((el, k) => {
        const [a, b] = PJ[k], on = smooth(span(f, a - 0.045, a)) * (1 - smooth(span(f, b, b + 0.03)));
        any = Math.max(any, on);
        show(el, on);
        if (on > 0) el.querySelector("h3").style.fontStretch = mix(60, 112, 1 - (1 - span(f, a - 0.045, a + 0.01)) ** 3).toFixed(1) + "%";
      });
      s.projects.style.visibility = any > 0 ? "inherit" : "hidden";
      const co = smooth(span(u, 5.28, 5.42));
      show(s.contact, co);
      if (co > 0) $(".contact h2").style.fontStretch = mix(60, 100, 1 - (1 - span(u, 5.28, 5.44)) ** 3).toFixed(1) + "%";
    }

    return {
      setPalette,
      resize(w, h) {
        W = w; H = h; tall = w / h < 0.95; root.classList.toggle("tall", tall); root.style.setProperty("--k", tall ? Math.max(1, Math.min(1.5, w / 540)).toFixed(3) : 1);
        dpr = tall ? Math.min(2, devicePixelRatio) : Math.min(2, Math.max(1.5, devicePixelRatio)); rig.resize(w, h, dpr); slow = seen = 0; hw = rig.halfW;
        // lines are broken once, at their final width, then stay as they are
        root.style.setProperty("--n", 0);
        for (const { el, text } of broken) { el.textContent = text; }
        const sets = broken.map(({ el, text }) => {
          const tn = el.firstChild, rg = document.createRange(), out = []; let top = -1e9, from = 0;
          for (const m of text.matchAll(/\S+/g)) { rg.setStart(tn, m.index); rg.setEnd(tn, m.index + m[0].length); const y = rg.getClientRects()[0]?.top ?? 0; if (y > top + 4) { if (m.index) out.push(text.slice(from, m.index)); from = m.index; top = y; } }
          return out.concat(text.slice(from));
        });
        broken.forEach(({ el }, i) => el.replaceChildren(...sets[i].map((l) => { const n = document.createElement("span"); n.className = "ln"; n.textContent = l; return n; })));
        grps.forEach((g) => (g.w = -1));
        // set the quote so that "louder" runs margin to margin
        const m = tall ? 22 : w * 0.036, b = rows[1], wide = tall ? 112 : 147.5;
        b.style.cssText = `font-size:100px;font-stretch:${wide}%`; const r = b.getBoundingClientRect().width / 100;
        const qw = tall ? w : Math.min(w, h * 1.8), word = (qw - 2 * m) / (r - (tall ? 0.112 : 0.184)), small = tall ? w * 0.097 : qw * 0.067; // on a very wide screen the line stops beside the horn, not under it
        b.style.fontSize = word + "px"; rows[0].style.fontSize = rows[2].style.fontSize = small + "px";
        // set by the letters, not by the line boxes: ascenders 0.796, descenders 0.234 of the size. The same clear space above and below the big word.
        const gap = small * (tall ? 0.5 : 0.36), top = (base, size) => base - 0.7475 * size + "px", b2 = h - (tall ? 48 : h * 0.062), b1 = b2 - 0.796 * small - gap, b0 = b1 - 0.796 * word - gap - 0.1 * small; hang = word;
        rows[2].style.top = top(b2, small); b.style.top = top(b1, word); rows[0].style.top = top(b0, small);
      },
      frame(u, t, dt, pointer) {
        // if this machine cannot keep up, draw fewer pixels rather than fewer frames
        if (dt < 0.1) { slow += dt; if (++seen === 90) { if (slow / seen > 0.0185 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); rig.resize(W, H, dpr); } slow = seen = 0; } }
        const jump = Math.abs(u - lastU) > 0.25 || lastU < 0; lastU = u;
        time = reduced ? 3.2 : t;
        const k = 1 - Math.exp(-dt * 3.2), tx = pointer.active && !reduced ? (pointer.x - 0.5) * 2 : 0, ty = pointer.active && !reduced ? (pointer.y - 0.5) * 2 : 0;
        px += (tx - px) * k; py += (ty - py) * k;
        const on = pointer.active && !reduced ? 1 : 0; // the horn nearest to the pointer turns first, the farthest last
        lag.forEach((g, i) => { const c = (tall ? CT : CH)[i], far = Math.hypot(tx * hw - c[0], -ty * 5 - c[1]), q = 1 - Math.exp((-dt * 9) / (1 + 0.45 * far)); g.x += (tx - g.x) * q; g.y += (ty - g.y) * q; g.on += (on - g.on) * q; }); touchK += ((pointer.active && !reduced ? 1 : 0) - touchK) * k;
        // the bell is a pendulum: passing by sets it swinging
        if (!reduced) { swingV += (pointer.dx * 26 - swing * 9 - swingV * 0.9) * dt; swing = Math.max(-0.5, Math.min(0.5, swing + swingV * dt)); }
        live.length = 0;
        for (let i = pulses.length - 1; i >= 0; i--) { const a = (t - pulses[i].t) / 0.95; if (a > 1.45 || a < 0) pulses.splice(i, 1); else live.push({ a: 0.1 + 0.95 * a, k: pulses[i].k }); }
        if (u > 1.2 && u < 1.6) live.push({ a: (u - 1.26) / 0.1, k: 1.15 }); // the one time it speaks
        // skills: which cell is sounding
        const sf = clamp01((u - 3 - SK[0]) / (SK[1] - SK[0])) * 6, idx = Math.min(5, Math.floor(sf)); scrolled = idx;
        if (pick >= 0 && idx !== pickBase) pick = -1;
        const now = pick >= 0 ? pick : idx, ko = jump || reduced ? 1 : 1 - Math.exp(-dt * 5.5);
        let sum = 0; for (let i = 0; i < 6; i++) { const to = i === now ? 1 : 0; open[i] += (to - open[i]) * ko; if (Math.abs(to - open[i]) < 0.0008) open[i] = to; sum += open[i]; } for (let i = 0; i < 6; i++) open[i] /= sum;
        rig.wallZ = along(wallAt, u); const L = along(sunAt, u); if (tall) { const q = smooth(span(u, 1, 1.25)) * (1 - 0.6 * smooth(span(u, 5, 5.4))); L[1] = mix(L[1], 0.08, q); } rig.u.uSun.value.fromArray(L).normalize();
        const m = tall ? Math.max(smooth(span(u, 1.05, 1.25)) * (1 - smooth(span(u, 2.85, 3))), smooth(span(u, 3.95, 4.05))) : 0; const lq = 0.24 * (1 - smooth(span(u, 1.85, 2.1))); rig.wallMat.uniforms.uClear.value.set(mix(-1, 0.47 - lq, m), mix(-0.5, 0.6 - lq, m)); // on a phone the words stand below: no shadow there
        pose(u); words(u, t); rig.render();
      },
      press() { strike(); swingV += 1.2; },
      dispose() { rig.dispose(); root.replaceChildren(); root.classList.remove("loud", "tall"); },
    };
  },
};
