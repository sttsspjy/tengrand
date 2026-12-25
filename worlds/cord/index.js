import * as THREE from "three";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import "@fontsource-variable/wix-madefor-display";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { createEngine } from "./engine.js";
import { createLine, createString, at, clamp, ss, sss } from "./line.js";
import { raw } from "./data.js";
import { createCan } from "./can.js";

gsap.registerPlugin(SplitText);
const palettes = [ // light: level in the window light, level in the far corner, share of the window that reaches the shaded side; paper: relief, tone, clouds
  { id: "coral", name: "Coral", ground: "#0f4233", ink: "#fbe9e1", accent: "#ff8274", dark: true, light: [1.24, 0.86, 0.42], paper: [0.82, 0.32, 0.2] },
  { id: "cobalt", name: "Cobalt", ground: "#e9eff2", ink: "#101a40", accent: "#1a3cad", dark: false, light: [1.1, 0.98, 0.7], paper: [0.5, 0.14, 0.09] },
  { id: "yellow", name: "Yellow", ground: "#46525f", ink: "#f8f4e6", accent: "#f6bd12", dark: true, light: [1.2, 0.88, 0.46], paper: [0.85, 0.28, 0.2] },
];
const P0 = 0.07, PS = 0.225, K0 = 0.12, KS = 0.13; // when each project and each knot takes its turn

// ---- camera keys: u, target x, y, z, visible height, tilt, turn
function keysFor(wide) {
  const { X1, YK, DK, yp, x0, canX, canZ } = at, k = [];
  const off = (x, y, h, frac) => x - (frac - 0.5) * h * 1.7778;
  if (wide) {
    k.push([0, 33.9, 1.2, 0, 83, 0.42, 0], [0.6, 33.9, 1.2, 0, 83, 0.42, 0], [0.97, 168, 3.6, 0, 29, 0.68, 0], [1.28, 236, 8.5, 0, 50, 0.5, 0], [1.72, 244, 8.5, 0, 50, 0.5, 0]);
    k.push([2.26, 392, -13.5, 0, 51, 0.36, 0], [2.72, 392, -13.5, 0, 51, 0.36, 0], [2.92, X1 - 3, -52, 0, 15, 0.78, 0]);
    for (let i = 0; i < 6; i++) { const h = [38, 41, 51, 47, 33, 41][i], y = YK - DK * i - (i === 2 ? 1.5 : 0), x = off(X1, 0, h, 0.67); k.push([3 + K0 + KS * i, x, y, 0, h, 0.4, 0], [3 + K0 + KS * (i + 0.62), x, y, 0, h, 0.4, 0]); }
    k.push([3.955, X1 + 9, yp + 9, 0, 16, 0.74, 0], [4.02, X1 + 38, yp + 7.5, 0, 31, 0.62, 0]); const V = [[-27, 25, 70], [24, 21, 66], [-3, 15.5, 67], [-15, 22, 68]];
    V.forEach(([dx, dy, h], i) => { const x = x0 + 75 + 150 * i + dx, y = yp + dy, c = 4 + P0 + PS * i; k.push([c + 0.045, x, y, 0, h, 0.4, 0], [c + PS - 0.055, x, y, 0, h, 0.4, 0]); });
    k.push([5.45, canX + 8, at.yp - 19, 9.5, 50, 1.08, 1.4], [5.99, canX + 8, at.yp - 19, 9.5, 50, 1.08, 1.4]);
  } else {
    k.push([0, 30.4, -6, 0, 224, 0.3, 0], [0.6, 30.4, -6, 0, 224, 0.3, 0], [1.28, 244, 12, 0, 88, 0.42, 0], [1.72, 244, 12, 0, 88, 0.42, 0]);
    k.push([2.26, 401, -34, 0, 108, 0.3, 0], [2.72, 401, -34, 0, 108, 0.3, 0]);
    for (let i = 0; i < 6; i++) { const y = YK - DK * i + (i === 2 ? -0.5 : 0), h = [84, 94, 112, 104, 72, 84][i], x = X1 - h * 0.235 - [0, 0, -3.5, 0, 0, 0][i]; k.push([3 + K0 + KS * i, x, y, 0, h, 0.32, -Math.PI / 2], [3 + K0 + KS * (i + 0.62), x, y, 0, h, 0.32, -Math.PI / 2]); }
    k.push([3.985, X1 + 20, yp + 6, 0, 104, 0.3, -0.7]);
    for (let i = 0; i < 4; i++) { const x = x0 + 75 + 150 * i + [0, 1, 5, 0][i], h = [120, 122, 170, 152][i], y = yp + [-7, -8, -19, -2][i]; k.push([4 + P0 + PS * i + 0.045, x, y, 0, h, 0.26, 0], [4 + P0 + PS * (i + 1) - 0.055, x, y, 0, h, 0.26, 0]); }
    k.push([5.45, canX + 21, at.yp - 13, 0, 111, 0.98, 1.05], [5.99, canX + 21, at.yp - 13, 0, 111, 0.98, 1.05]);
  }
  return k;
}
// ---- where the window light ends: u, direction of the edge (degrees, towards the shade), distance from the middle, softness
const lightFor = (wide) => wide
  ? [[0, 36, 0.60, 0.1], [0.6, 36, 0.60, 0.1], [1.28, 20, 0.42, 0.12], [1.72, 20, 0.42, 0.12], [2.26, 28, 0.53, 0.09], [2.72, 28, 0.53, 0.09], [3.12, -34, 0.58, 0.12], [3.86, -28, 0.54, 0.12], [4.12, 30, 0.56, 0.1], [4.24, 30, 0.56, 0.1], [4.34, 38, 0.52, 0.1], [4.46, 38, 0.52, 0.1], [4.57, 48, 0.52, 0.1], [4.69, 48, 0.52, 0.1], [4.8, 26, 0.64, 0.12], [4.92, 26, 0.64, 0.12], [5.45, 76, 0.24, 0.08], [5.99, 76, 0.24, 0.08]]
  : [[0, 50, 0.22, 0.08], [0.6, 50, 0.22, 0.08], [1.28, 32, 0.1, 0.09], [1.72, 32, 0.1, 0.09], [2.26, 44, 0.2, 0.08], [2.72, 44, 0.2, 0.08], [3.12, 54, 0.26, 0.09], [3.86, 42, 0.2, 0.09], [4.12, 42, 0.2, 0.08], [4.92, 34, 0.16, 0.08], [5.45, 70, 0.24, 0.07], [5.99, 70, 0.24, 0.07]];
// Smooth path through the keys that never overshoots and rests where two keys agree.
function pchip(keys) {
  const n = keys.length, c = keys[0].length - 1, m = keys.map(() => new Float64Array(c));
  for (let q = 0; q < c; q++) for (let i = 1; i < n - 1; i++) { const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], d0 = (keys[i][q + 1] - keys[i - 1][q + 1]) / h0, d1 = (keys[i + 1][q + 1] - keys[i][q + 1]) / h1; m[i][q] = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1); }
  const o = new Float64Array(c);
  return (u) => { u = clamp(u, keys[0][0], keys[n - 1][0]); let i = 0; while (i < n - 2 && keys[i + 1][0] < u) i++; const h = keys[i + 1][0] - keys[i][0], t = (u - keys[i][0]) / h, e = t * t * (3 - 2 * t), rest = m[i], next = m[i + 1];
    for (let q = 0; q < c; q++) { const a = keys[i][q + 1], b = keys[i + 1][q + 1], ma = rest[q] * h, mb = next[q] * h; const flat = !ma && !mb; if (flat) { const s = t * t * t * (t * (t * 6 - 15) + 10); o[q] = a + (b - a) * s; } else { const t2 = t * t, t3 = t2 * t; o[q] = (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * b + (t3 - t2) * mb; } } return o; };
}

const keep = (s) => s.replaceAll(" ", "\u00a0"); // names of tools stay in one piece
const html = () => `
<canvas aria-hidden="true"></canvas>
<section class="hero"><h1 class="sr">${profile.name}</h1><p class="role t">${profile.role}</p><p class="state t">${profile.statement}</p></section>
<section class="quote"><blockquote class="t">${quotes.alive}</blockquote></section>
<section class="about"><h2 class="sr">About</h2><p class="big t">${profile.about[0]}</p><div class="two"><p class="t">${profile.about[1]}</p><p class="t">${profile.about[2]}</p></div></section>
<section class="skills"><h2 class="sr">Skills</h2><ul>${skills.map((s, i) => `<li><button type="button" data-k="${i}" aria-expanded="false"><span>${s.title}</span></button><div class="more"><div class="in"><p>${s.line}</p><p class="items">${s.items.map(keep).join(", ")}</p></div></div></li>`).join("")}</ul></section>
<section class="projects"><h2 class="sr">Projects</h2>${projects.map((p) => `<article class="${p.id}"><h3 class="t">${p.name}</h3><p class="desc t">${p.desc}</p><div class="meta"><p class="t">${p.kind}, ${p.year}</p><p class="t stack">${p.stack.map((x, n) => { const c = n < p.stack.length - 1 ? "," : ""; return x.includes(" ") ? `<span class="one">${x}${c}</span>` : x + c; }).join(" ")}</p>${p.link ? `<p class="t"><a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a></p>` : ""}${p.status ? `<p class="t">${p.status}</p>` : ""}</div></article>`).join("")}</section>
<section class="contact"><h2 class="sr">Contact</h2><p class="mail"><a href="mailto:${profile.email}"><span class="t1">${profile.email}</span></a></p><p class="git"><a href="${profile.github}" target="_blank" rel="noopener"><span class="t1">GitHub</span></a></p></section>`;

export default {
  id: "cord", name: "Cord", line: "One cord, from the first letter to the last word.",
  theme: { ground: "#0f4233", ink: "#fbe9e1", accent: "#ff8274", dark: true }, palettes,
  scenes: [
    { id: "hero", role: "hero", name: "Name", len: 1.6, hold: [0, 0.6], still: 0.2 },
    { id: "quote", role: "quote", name: "Quote", len: 2, hold: [0.3, 0.72], still: 0.5 },
    { id: "about", role: "about", name: "About", len: 2, hold: [0.28, 0.74], still: 0.5 },
    { id: "skills", role: "skills", name: "Skills", len: 4.4, hold: [K0, 0.88], still: 0.46 },
    { id: "projects", role: "projects", name: "Projects", len: 6.6, hold: [0.17, 0.9], still: 0.42 },
    { id: "contact", role: "contact", name: "Contact", len: 1.6, hold: [0.46, 1], still: 0.8 },
  ],
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("cord"); root.innerHTML = html();
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    let W = width, H = height, wide = W / H > 0.9, cam = pchip(keysFor(wide)), sun = pchip(lightFor(wide));
    const E = await createEngine($("canvas"), { light: [-0.55, 0.5, 0.72] });
    const lines = { wide: createLine(), tall: raw._name2 ? createLine({ name: raw._name2, bubble: raw._bubble2, bars: raw._bars2 }) : null };
    const LX = [176, 292], AX = 251, string = createString(LX[0], LX[1]); let wasU = 0;
    const can = createCan(E, at.canX - 0.6, at.yp, at.canZ); E.U.uCan.value.set(at.canX, at.yp, at.canZ, 25);
    const lightDir = E.U.uL.value.clone();

    const setPalette = (id) => { const p = palettes.find((x) => x.id === id) ?? palettes[0]; E.setColours(p); E.U.uGrade.value.set(p.light[0], p.light[1], p.light[2], 0); E.U.uGnd.value.set(...p.paper); root.style.background = p.ground; root.style.color = p.ink; root.style.setProperty("--ground", p.ground); root.classList.toggle("dark", p.dark); };

    // ---- words: every block is split into lines that rise from behind their own baseline
    let splits = [], blocks = [];
    const B = (sel, a0, a1, b0, b1, lag = 0) => $$(sel).map((el, i) => ({ el, a0: a0 + lag * i, a1: a1 + lag * i, b0, b1 }));
    const split = () => {
      splits.forEach((s) => s.revert()); splits = []; const p = (i, x) => 4 + P0 + PS * i + x;
      blocks = [...B(".hero .t", -1, -0.5, 0.6, 0.78), ...B(".quote .t", 1.14, 1.3, 1.74, 1.88), ...B(".about .t", 2.1, 2.32, 2.72, 2.88, 0.03),
        ...projects.flatMap((q, i) => B(`.${q.id} .t`, p(i, 0.045), p(i, 0.095), i < 3 ? p(i + 1, -0.075) : 4.92, i < 3 ? p(i + 1, -0.035) : 5.02, 0.004)), ...B(".contact .t1", 5.3, 5.5, 9, 10, 0.05)];
      for (const b of blocks) { const link = b.el.classList.contains("t1") || b.el.querySelector("a"); if (link) { b.lines = [b.el]; b.el.classList.add("ln1"); } else { const s = new SplitText(b.el, { type: "lines", mask: "lines", linesClass: "ln", aria: "none" }); splits.push(s); b.lines = s.lines; } b.key = null; }
    };
    const ease = (t) => 1 - Math.pow(1 - t, 3.2), sec = {}; for (const s of $$("section")) sec[s.className] = s;
    const words = (u) => {
      for (const b of blocks) {
        const i = (u - b.a0) / (b.a1 - b.a0), o = (u - b.b0) / (b.b1 - b.b0), n = b.lines.length, key = i >= 1.0 && o <= 0 ? 0 : o > 0 ? (o >= 1 ? 2 : 1 + o) : i <= 0 ? -1 : i - 1; if (key === b.key) continue; b.key = key;
        const hid = key === -1 || key === 2; (b.el.classList.contains("t1") ? b.el.parentElement : b.el).style.visibility = hid ? "hidden" : ""; if (hid) continue;
        b.lines.forEach((l, j) => { const lag = n > 1 ? (j / n) * 0.45 : 0, y = key === 0 ? 0 : key < 0 ? 138 * (1 - ease(clamp((i - lag) / 0.55))) : -138 * Math.pow(clamp((o - lag) / 0.55), 2.2); l.style.transform = y ? `translate3d(0,${y.toFixed(2)}%,0)` : ""; if (n === 1 && b.el.classList.contains("ln1")) l.style.clipPath = ""; });
      }
      sec.skills.style.visibility = u > 2.98 && u < 3.985 ? "" : "hidden";
    };

    // ---- skills list
    const items = $$(".skills li").map((li) => ({ li, btn: li.querySelector("button"), more: li.querySelector(".more"), inn: li.querySelector(".in"), h: 0, o: -1 }));
    let pick = null, bias = 0, lastU = 0;
    const onPick = (e) => { const b = e.target.closest?.("button[data-k]"); if (b) pick = { k: +b.dataset.k, u: lastU }; };
    root.addEventListener("click", onPick);
    const measure = () => { for (const it of items) it.h = it.inn.offsetHeight; };
    const list = (u, pos) => {
      const inn = ss(2.98, 3.13, u), out = ss(3.87, 3.96, u);
      items.forEach((it, i) => { const o = ss(0.18, 0.82, 1 - Math.abs(pos - i)), v = clamp(inn * 1.6 - i * 0.1), w = clamp(out * 1.6 - i * 0.1), mv = clamp(inn * 1.6 - 0.45), y = 150 * (1 - ease(v)) - 150 * w * w;
        const key = o + v * 10 + w * 100 + mv * 1000; if (key === it.o) return; it.o = key; it.more.style.height = `${(it.h * o).toFixed(1)}px`; it.inn.style.transform = `translate3d(0,${((1 - o) * -14 + it.h * ((1 - ease(mv)) - w * w) * 1.05).toFixed(1)}px,0)`; it.btn.firstChild.style.transform = y ? `translate3d(0,${y.toFixed(1)}%,0)` : ""; it.btn.style.opacity = (0.62 + 0.38 * o).toFixed(3); it.more.style.visibility = o < 0.02 ? "hidden" : ""; const ex = String(o > 0.5); if (it.btn.getAttribute("aria-expanded") !== ex) it.btn.setAttribute("aria-expanded", ex); });
    };

    // ---- the hand
    const hand = { x: 0, y: 0, k: 0, ready: false }, ray = new THREE.Vector3(), wave = { t: 9, x: 0, y: 0 };
    const onGround = (px, py, z) => { ray.set(px * 2 - 1, 1 - py * 2, 0.5).unproject(E.cam).sub(E.cam.position); const t = (z - E.cam.position.z) / ray.z; return [E.cam.position.x + ray.x * t, E.cam.position.y + ray.y * t]; };

    const drawnAt = (u) => { const o = { name: 1 - ss(0.6, 1.14, u) }; ["mic", "house", "bubble", "bars"].forEach((id, i) => { const c = 4 + P0 + PS * i; const t = clamp((u - (c - 0.06)) / 0.115); o[id] = 0.5 * t + 0.5 * t * t * (3 - 2 * t); }); return o; };
    const rp = [], rl = new Float32Array(400), R3 = 80; // the third strand, walked backwards from where the cord closes
    const roundabout = (a, up) => { const X1 = at.X1, on = Math.min(a, 47.1), h = on / 30, cx = X1 - 30 + 30 * Math.sin(h), cy = -30 + 30 * Math.cos(h) - (a - on), tx = Math.cos(h), ty = -Math.sin(h), r = 27, ox = cx - ty * r, oy = cy + tx * r; rp.length = 0;
      const a0 = Math.atan2(cy - oy, cx - ox); const pts = []; for (let i = 0; i <= 5; i++) { const q = a0 - (i / 5) * 1.75; pts.push([ox + r * Math.cos(q), oy + r * Math.sin(q)]); }
      const e = pts[5]; pts.push([e[0] + 26, e[1] + 3], [e[0] + 50, e[1] + 14], [e[0] + 52, 28], [e[0] + 24, 42], [X1 - 30 + a - R3 + 12, up(12)], [X1 - 30 + a - R3, up(0)], [X1 - 30 + a - R3 - 12, up(-12)]);
      const P = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]], ...pts]; let L = 0, n = 0; for (let i = 1; i < P.length - 2; i++) for (let j = 0; j < 12; j++) { const t = j / 12, A = P[i - 1], B = P[i], C = P[i + 1], D = P[i + 2], l0 = Math.hypot(B[0] - A[0], B[1] - A[1]), l1 = Math.hypot(C[0] - B[0], C[1] - B[1]), l2 = Math.hypot(D[0] - C[0], D[1] - C[1]);
        const f = (k) => { const m1 = l1 * ((B[k] - A[k]) / l0 - (C[k] - A[k]) / (l0 + l1) + (C[k] - B[k]) / l1), m2 = l1 * ((C[k] - B[k]) / l1 - (D[k] - B[k]) / (l1 + l2) + (D[k] - C[k]) / l2), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * B[k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * C[k] + (t3 - t2) * m2; }, x = f(0), y = f(1); if (n) L += Math.hypot(x - rp[n - 1][0], y - rp[n - 1][1]); rp.push([x, y]); rl[n++] = L; }
      let c = 0; return { reach: R3, at(d, q) { const t = d / R3, v = Math.min(L - 0.01, d + (L - R3) * t * t); while (c > 0 && rl[c] > v) c--; while (c < n - 2 && rl[c + 1] < v) c++; const w = (v - rl[c]) / (rl[c + 1] - rl[c] || 1); q[0] = rp[c][0] + (rp[c + 1][0] - rp[c][0]) * w; q[2] = rp[c][1] + (rp[c + 1][1] - rp[c][1]) * w; q[4] = v; } }; };
    let dpr = 1;
    const setSize = () => { dpr = Math.min(2, Math.max(1, devicePixelRatio) * (wide && devicePixelRatio < 1.3 ? 1.25 : 1)); E.resize(W, H, dpr); };

    const api = {
      setPalette,
      resize(w, h) { W = w; H = h; wide = W / H > 0.9; root.classList.toggle("tall", !wide); cam = pchip(keysFor(wide)); sun = pchip(lightFor(wide)); setSize(); split(); measure(); },
      press(x, y) { const [gx, gy] = onGround(x, y, 1); wave.t = 0; wave.x = gx; wave.y = gy; if (lastU > 1.1 && lastU < 1.8) { const [sx, sy] = onGround(x, y, 7); string.pluck(clamp(sx, LX[0] + 10, LX[1] - 10), (sy > 0 ? 1 : -1) * 7); } },
      frame(u, time, dt, pointer) {
        const T = reduced ? 0 : time; if (pick && Math.abs(u - pick.u) > 0.012) pick = null; lastU = u;
        // camera
        const c = cam(u); let [x, y, z, h, tilt, yaw] = c; const aspect = W / H; if (wide) h *= Math.max(1, 1.72 / aspect);
        let pos = clamp((at.YK - y) / at.DK, 0, 5); if (u < 3) pos = 0; if (u > 4) pos = 5;
        const want = pick && u > 3 && u < 4 ? pick.k - pos : 0; bias += (want - bias) * (reduced ? 1 : 1 - Math.exp(-dt * 5)); if (Math.abs(bias - want) < 1e-3) bias = want;
        const inSk = ss(3.0, 3.1, u) * (1 - ss(3.92, 4, u)); pos += bias * inSk; y -= at.DK * bias * inSk;
        E.look(x, y, z, h, tilt, yaw); const ly = yaw > 0 ? yaw * 0.75 : yaw, cy = Math.cos(ly), sy = Math.sin(ly); E.U.uL.value.set(lightDir.x * cy - lightDir.y * sy, lightDir.x * sy + lightDir.y * cy, lightDir.z);
        { const [a, d, q] = sun(u), r = (a * Math.PI) / 180; E.U.uEdge.value.set(Math.cos(r), Math.sin(r), d, q); }
        // the line near the camera
        const line = wide || !lines.tall ? lines.wide : lines.tall, drawn = drawnAt(u), w = h * aspect, far = yaw > 0.01 ? 40 + yaw * 70 : 0;
        const cw = Math.abs(Math.cos(yaw)), sw = Math.abs(Math.sin(yaw)); let [i0, i1] = yaw > 0.01 ? line.window(x - far * 0.6, y, w * 0.5 + 12 + far, h * 0.62 + 52) : line.window(x, y, w * 0.5 * cw + h * 0.62 * sw + 12, h * 0.62 * cw + w * 0.5 * sw + 12); if (u < 0.9) i0 = 0; if (u > 1.7 && u < 2.99) i0 = Math.min(i0, line.part.line.a + 200);
        const b = line.build(i0, i1, drawn); i0 = b.i0; i1 = b.i1; const out = line.out;
        // taut string
        const lift = ss(0.78, 1.1, u) * (1 - ss(1.76, 2.02, u)), strung = u > 1 && u < 2; let ringing = false;
        if (strung) { // drawn aside while the words come in, let go; it rings, and dies away in about six seconds unless a hand or the scroll wakes it
          const big = wide ? 1 : 1.25, let_go = 1.27, aside = reduced ? -9 * big * ss(1.06, 1.22, u) * (1 - ss(1.76, 1.92, u)) : u < let_go ? -9 * big * sss(1.07, 1.23, u) : 0, ax = wide ? AX : 247, tone = wide ? 1.75 : 0.88, mode = wide ? 3 : 6, free = !reduced && u >= let_go;
          if (free && (wasU < 1.23 || wasU >= 1.76) && u < 1.76) string.pluck(ax, -9); else if (free && wasU >= let_go) string.stir(Math.min(0.3, Math.abs(u - wasU) * 5));
          const fade = 1 - ss(1.74, 1.93, u), [px, py] = pointer.active ? onGround(pointer.x, pointer.y, 7) : [0, 0]; string.tempo(tone); string.step(dt, aside, ax, px, py, pointer.active && !reduced && u > 1.3 && u < 1.74, wide ? 9 : 11);
          ringing = free && !string.held(); const span = ringing ? 0.58 / (tone * mode) : 0; for (let r = 0; r < (ringing ? E.rows : 1); r++) string.write(E.str, r, (span * r) / (E.rows - 1), T, (wide ? 5.6 : 6) * fade, (wide ? 0.5 : 0.7) * fade, mode, ax);
        } wasU = u; E.strung(LX[0], LX[1], strung && !ringing);
        if (lift > 0) { const a = Math.max(i0, 0), e = Math.min(i1, line.part.down.a); for (let i = a; i < e; i++) { const o = i * 3, X = out[o], k = lift * ss(40, 120, X) * (1 - ss(318, 392, X)); out[o + 2] += 6 * k; } }
        // the bars of the chart stand up from the table one after another, towards the eye; their shadows grow with them
        { const p = line.part.bars, c = 4 + P0 + PS * 3; if (u > c && p.b > i0 && p.a < i1) { const X = wide ? 15.2 : 12.9, x0b = at.x0 + 75 + 450 - (wide ? 40 : 30.5) - (wide ? 2.6 : 2.45), top = wide ? 0.47 : 0.36; for (let i = Math.max(p.a, i0); i < Math.min(p.b, i1); i++) { const o = i * 3, hy = out[o + 1] - at.yp; if (hy < 0.02) continue; const k = clamp(Math.floor((out[o] - x0b) / X), 0, 4), f = top * sss(c + 0.034 + 0.011 * k, c + 0.088 + 0.011 * k, u); out[o + 1] = at.yp + hy * Math.cos(f); out[o + 2] += hy * Math.sin(f); } } }
        // a finger moves the cord a little out of its way
        if (pointer.active && !reduced && !(u > 1.1 && u < 1.85)) { const [px, py] = onGround(pointer.x, pointer.y, 1), k = 1 - Math.exp(-dt * 9); if (!hand.ready) { hand.x = px; hand.y = py; hand.ready = true; } hand.x += (px - hand.x) * k; hand.y += (py - hand.y) * k; hand.k += (1 - hand.k) * (1 - Math.exp(-dt * 4)); } else { hand.k *= Math.exp(-dt * 4); if (hand.k < 0.01) hand.ready = false; }
        wave.t += dt; const wk = wave.t < 1.6 && !reduced ? Math.exp(-wave.t * 2.6) : 0;
        if (hand.k > 0.01 || wk > 0.01) { const r = 5.2; for (let i = i0; i < i1; i++) { const o = i * 3; let dx = out[o] - hand.x, dy = out[o + 1] - hand.y, d = Math.hypot(dx, dy); if (hand.k > 0.01 && d < 16) { const f = (hand.k * 2.1 * Math.exp(-(d * d) / (r * r)) * d) / (d + 0.9) / (d + 1e-4); out[o] += dx * f; out[o + 1] += dy * f; }
          if (wk > 0.01) { d = Math.hypot(out[o] - wave.x, out[o + 1] - wave.y); const q = d - wave.t * 46; if (q > -14 && q < 8) out[o + 2] += wk * 2.4 * Math.exp(-(q * q) / 18); } } }
        // about: the strands lie apart, and are laid together at a point that travels up the cord. Two come from the left; the third
        // goes round the outside, past the edge of the picture, and comes in from the right.
        let spread = null; if (u > 1.5 && u < 3.2) { const turnS = line.S[line.part.turn.a], sh = b.shift, open = line.S[line.part.line.a] + (312 - 127) + sh, at0 = 80 - 45 * sss(1.86, 2.34, u), close = turnS + sh + at0; const far3 = roundabout(at0, (d) => 41 * (1 - Math.exp(-((Math.max(0, close - R3 - open + d) / 21) ** 2))));
          spread = (s, k, q) => { const d1 = s - open, d2 = close - s; if (d1 <= 0 || d2 <= 0) return 0; const g = (1 - Math.exp(-((d1 / 24) ** 2))) * (1 - Math.exp(-((d2 / 23) ** 2))), wob = Math.sin(s * 0.075 + k * 2.1) * 1.6; q[1] = 0.6; q[3] = 0;
            if (k === 2 && d2 < far3.reach) { far3.at(d2, q); q[4] = close - q[4]; q[3] = 1; } else q[0] = ([-11, 3.5, 41][k] + (k === 2 ? 0 : wob)) * (k === 2 ? 1 - Math.exp(-((d1 / 21) ** 2)) : g);
            return Math.min(ss(0, 13, d1), ss(0, 13, d2)); }; }
        E.setPath(out.subarray(i0 * 3, i1 * 3), i1 - i0, { s0: b.s0, theta0: b.theta0, cut0: i0 === 0, cut1: i1 === line.n, spread, tight: lift, pivot: line.S[line.part.line.a] + 113 + b.shift });
        can.show(u > 4.9); const laying = Object.values(drawn).some((f) => f > 0 && f < 1); E.render(yaw > 0.01 || (u > 4.74 && u < 5.1) ? 24 : laying ? 20 : 9 + 6 * ss(3.7, 3.76, u) * (1 - ss(3.95, 4.05, u)), ringing);
        words(u); if (u > 2.9 && u < 4.1) list(u, pos);
      },
      dispose() { root.removeEventListener("click", onPick); splits.forEach((s) => s.revert()); can.dispose(); E.dispose(); root.innerHTML = ""; root.classList.remove("cord", "tall", "dark"); root.removeAttribute("style"); },
    };
    setPalette(palette);
    await Promise.all(["500 40px", "400 18px", "600 60px"].map((f) => document.fonts.load(`${f} "Wix Madefor Display Variable"`)));
    api.resize(W, H); api.frame(0, 0, 0, { x: 0.5, y: 0.5, active: false }); await E.compile();
    return api;
  },
};
