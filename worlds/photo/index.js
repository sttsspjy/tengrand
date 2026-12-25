// PHOTO. One evening on one coast, in nine photographs. The camera trucks, tilts and pushes in; words live in the sky behind whatever passes.
import "@fontsource-variable/albert-sans/index.css";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { createStage } from "./gl.js";
import { files, place, skies, box, pivot, heads, lamp, shapes, hours, HERO, QUOTE, ABOUT, SKILLS, RADOME, SEA, TOWER, SILO, BEACH } from "./pictures.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
// a heavy camera on rails: slow away, long settle
const rail = (t) => { t = clamp(t); return t < 0.42 ? 0.5 * Math.pow(t / 0.42, 2.3) : 1 - 0.5 * Math.pow((1 - t) / 0.58, 2.6); };
// a smooth curve through given points that never runs back
const through = (...p) => { const n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (i === 0 || i === n - 1 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => { let i = 0; while (i < n - 2 && x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = clamp((x - p[i][0]) / h), u = 1 - t; return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u); }; };
// the near dish crosses: quickly into the frame, slowly while it uncovers the line, then to rest
const crossing = through([0, 0], [0.27, 0.47], [0.8, 0.89], [1, 1]);
const faint = (o) => Math.max(0, (o - 0.05) / 0.95).toFixed(3); // below this, browsers round light text to dark
// how much warmer and lighter the ground of the second photograph is than the first; steel takes the same light
const GROUND = [1.95, 1.08, 1.02], STEEL = [1.75, 0.98, 0.84];
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

const palettes = [
  { id: "blue", name: "Blue evening", ground: "#173a55", ink: "#f5f7f7", accent: "#f0b98a" },
  { id: "warm", name: "Last light", ground: "#5d3f38", ink: "#fff8f0", accent: "#ffd49a" },
  { id: "silver", name: "Silver", ground: "#35383b", ink: "#f6f6f4", accent: "#ffffff" },
];
const scenes = [
  { id: "hero", role: "hero", name: "One dish, evening sky", len: 1.7, hold: [0, 0.5], still: 0.2 },
  { id: "quote", role: "quote", name: "The dish uncovers the line", len: 2.1, hold: [0.34, 0.76], still: 0.55 },
  { id: "about", role: "about", name: "The house on the hill", len: 2.2, hold: [0.32, 0.8], still: 0.66 },
  { id: "skills", role: "skills", name: "Seven dishes, one bearing", len: 4.2, hold: [0.15, 0.91], still: 0.3 },
  { id: "projects", role: "projects", name: "Four structures", len: 6.6, hold: [0.08, 0.93], still: 0.4 },
  { id: "contact", role: "contact", name: "The lamp comes round", len: 1.9, hold: [0.38, 1], still: 0.7 },
];
const cum = scenes.reduce((a, s) => (a.push(a.at(-1) + s.len), a), [0]);
const yOf = (u) => { const i = clamp(Math.floor(u), 0, 5); return cum[i] + (u - i) * scenes[i].len; };
// where each of the nine pictures is at rest, in story positions
const stops = [[0, 0.5], [1.34, 1.76], [2.32, 2.8], [3.15, 3.91], [4.08, 4.22], [4.35, 4.46], [4.59, 4.7], [4.83, 4.93], [5.38, 6]].map(([a, b]) => [yOf(a), yOf(b)]);
const HZ = [0.94, 0.93, 0.98, 0.86, 0.95, 0.76, 1, 1.02, 0.76];
// The row turns one way through the six groups, from low over the trees to straight up: lean, width, depth, light.
const pose = (p) => [mix(-0.19, 0.225, p), mix(0.93, 1.0, p), mix(1.15, 0.8, p), mix(1.1, 0.84, p)];

const list = (a) => a.map((s) => s.replace(/ /g, "\u00a0")).join(", "); // names never break inside
const esc = (s) => s.replace(/&/g, "&amp;");
const set = (s) => s.replace(/'/g, "\u2019"); // real apostrophes
const html = () => `<canvas aria-hidden="true"></canvas>
<section class="b hero"><div><h1>${profile.name}</h1><p class="role">${profile.role}</p></div></section>
<section class="b quote"><p aria-label="${quotes.louder}"><span class="ln">Designs that speak</span><span class="ln">louder than words.</span></p></section>
<section class="b about"><div><p class="first split"></p><div class="rest"><p class="split"></p><p class="split"></p></div></div></section>
<section class="b skills"><div>${skills.map((s, i) => `<h3><button type="button" aria-expanded="false">${esc(s.title)}</button></h3><div class="d"><p>${s.line}</p><p></p></div>`).join("")}</div></section>
${projects.map((p, i) => `<section class="b proj ${i % 2 ? "r" : ""}"><div class="w"><div><h2>${p.name}</h2><p class="k">${p.kind}, ${p.year}</p><p class="t">${p.desc}</p><p class="s">${p.stack.join(", ")}</p>${p.link ? `<p class="l"><a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a></p>` : p.status ? `<p class="l">${p.status}</p>` : ""}</div></div></section>`).join("")}
<section class="b contact"><div class="m"><p class="e"><a href="mailto:${profile.email}">${profile.email}</a></p><p class="g"><a href="${profile.github}" target="_blank" rel="noopener">GitHub</a></p></div>
<p class="c">Photographs by Donald&nbsp;Giannatti, Yifu&nbsp;Wu, Tomás&nbsp;Robertson, Ben&nbsp;Wicks, Joshua&nbsp;Katt, Paul&nbsp;Einerhand, Timon&nbsp;Reinhard, Vadym&nbsp;Alyekseyenko and Evgeni&nbsp;Tcherkasski</p></section>`;

export default {
  id: "photo", name: "Photo", line: "One evening on one coast, from dusk to the lighthouse.",
  theme: { ground: palettes[0].ground, ink: palettes[0].ink, accent: palettes[0].accent, dark: true },
  palettes, scenes,

  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("w-photo");
    root.innerHTML = html();
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    const stage = createStage($("canvas"));
    let W = width || innerWidth, H = height || innerHeight, tall = W < H * 0.8, U = 1, dead = false;
    let hour = hours.blue;

    // ---- text ----
    const aboutText = profile.about;
    const splits = $$(".about .split");
    const widths = () => tall ? [W - 52, W - 52, W - 52] : [690, 322, 338].map((w) => w * U_f());
    const U_f = () => clamp(Math.min(W / 1600, H / 900), 0.72, 1.5);
    const meter = document.createElement("canvas").getContext("2d");
    // Lines are chosen the way a compositor would: all breaks tried, the evenest rag wins, short words do not hang at line ends.
    function setLines(el, text, max, even) { // even: a list, all lines alike, the last one too
      const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0;
      meter.font = `${cs.fontWeight} ${size}px "Albert Sans Variable"`;
      const w = text.split(" "), wid = (a, b) => { const t = w.slice(a, b).join(" "); return meter.measureText(t).width + ls * t.length; };
      const n = w.length, best = Array(n + 1).fill(Infinity), from = Array(n + 1).fill(0); best[0] = 0;
      for (let j = 1; j <= n; j++) for (let i = j - 1; i >= 0; i--) {
        const x = wid(i, j); if (x > max && j - i > 1) break;
        const last = j === n, slack = (max - x) / max;
        let c = best[i] + (even ? 0.6 + slack * slack : last ? (x < max * 0.33 ? 0.35 : 0) : slack * slack * 3 + 0.004) + (!last && w[j - 1].length <= 2 && !/[,.]$/.test(w[j - 1]) ? 0.05 : 0) - (!last && /[,.]$/.test(w[j - 1]) ? 0.02 : 0);
        if (c < best[j]) { best[j] = c; from[j] = i; }
      }
      const out = []; for (let j = n; j > 0; j = from[j]) out.unshift(w.slice(from[j], j).join(" "));
      el.innerHTML = out.map((l) => `<span class="ln">${l} </span>`).join("");
    }
    const blocks = {};
    function layoutText() {
      root.classList.toggle("tall", tall);
      root.style.setProperty("--f", U_f().toFixed(4));
      if (!tall) root.style.setProperty("--x", `${Math.round(W * 0.065)}px`); else root.style.removeProperty("--x");
      const m = widths(); splits.forEach((el, i) => setLines(el, set(aboutText[i]), m[i]));
      const pw = tall ? W - 52 : 470 * U_f();
      projDesc.forEach((el, i) => setLines(el, set(projects[i].desc), pw));
      dets.forEach((d, i) => (setLines(d.firstElementChild, set(skills[i].line), tall ? W - 52 : 660 * U_f()), setLines(d.lastElementChild, list(skills[i].items), tall ? W - 52 : 560 * U_f(), true)));
      projStack.forEach((el, i) => setLines(el, list(projects[i].stack), pw));
      const lines = (sel) => $$(sel);
      blocks.hero = { el: $(".hero"), ln: [$("h1"), $(".role")] };
      blocks.quote = { el: $(".quote"), ln: lines(".quote .ln") };
      blocks.about = { el: $(".about"), ln: lines(".about .ln") };
      blocks.skills = { el: $(".skills"), ln: [] };
      $$(".proj").forEach((el, i) => { blocks["p" + i] = { el, ln: [...el.querySelectorAll("h2,.k,.ln,.l")] }; });
      blocks.contact = { el: $(".contact"), ln: [$(".e"), $(".g"), $(".c")] };
      for (const b of Object.values(blocks)) b.last = null;
      // skills: heights for the list that opens in place
      dets.forEach((d) => { d.style.height = "auto"; });
      sk.th = heads3[0].offsetHeight + (tall ? 13 : 15 * U_f()); sk.dh = dets.map((d) => d.offsetHeight + (tall ? 14 : 22 * U_f())); sk.key = "";
    }
    const projDesc = $$(".proj .t"), projStack = $$(".proj .s");
    const heads3 = $$(".skills h3"), dets = $$(".skills .d"), btns = $$(".skills button");
    const sk = { th: 40, dh: [], key: "", w: skills.map((_, i) => +(i === 0)), over: null, at: 0, ang: heads.map(() => 0), vel: heads.map(() => 0), tgt: heads.map(() => 0), since: 0, hot: -1 };

    function show(name, a, { from = 1, clip = "" } = {}) {
      // a: 0..1 arrival, lines follow each other; `from` fades the whole block out
      const b = blocks[name], key = `${a.toFixed(3)}|${from.toFixed(3)}`;
      const vis = a > 0.001 && from > 0.001;
      if (b.vis !== vis) { b.vis = vis; b.el.style.visibility = vis ? "visible" : "hidden"; }
      if (!vis) return;
      if (b.last !== key) {
        b.last = key; const n = b.ln.length, st = Math.min(0.09, 0.5 / Math.max(1, n));
        b.ln.forEach((l, i) => { l.style.opacity = faint(sm(i * st, i * st + 1 - st * (n - 1), a) * from); });
        if (!n) b.el.style.opacity = faint(a * from);
      }
      if (b.clip !== clip) { b.clip = clip; b.el.style.clipPath = clip; }
    }
    // everything except the silhouettes stays visible: words stand in the sky behind the object
    function behind(list) {
      const r = (v) => v.toFixed(1); let d = `M-9 -9H${W + 9}V${H + 9}H-9Z`, hit = false;
      for (const { pts, v, rot = 0, pv } of list) for (const poly of pts) {
        const c = Math.cos(rot), s = Math.sin(rot); let seg = "";
        for (let [x, y] of poly) {
          if (rot) { const dx = x - pv[0], dy = y - pv[1]; x = pv[0] + c * dx - s * dy; y = pv[1] + s * dx + c * dy; }
          const px = v.x + (x - v.ax) * v.s, py = v.y + (y - v.ay) * v.s; if (px > 0 && px < W) hit = true;
          seg += `${seg ? "L" : "M"}${r(px)} ${r(py)}`;
        }
        d += seg + "Z";
      }
      return hit ? d : "";
    }
    // the side the dish has left behind: right of its trailing edge, row by row
    function behindEdge(poly, v, rot, pv, x0) {
      const c = Math.cos(rot), s = Math.sin(rot), q = poly.map(([x, y]) => { const dx = x - pv[0], dy = y - pv[1]; return [v.x + (pv[0] + c * dx - s * dy - v.ax) * v.s, v.y + (pv[1] + s * dx + c * dy - v.ay) * v.s]; });
      const step = 9, xs = []; for (let y = 0; y <= H + step; y += step) { let m = -1e9; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if (a[1] <= y !== b[1] <= y) m = Math.max(m, a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); }); xs.push(m); }
      const top = xs.findIndex((m) => m > -1e9), end = xs.findLastIndex((m) => m > -1e9); if (top < 0) return "";
      const row = xs.map((_, i) => xs[clamp(i, top, end)]); if (Math.max(...row.slice(0, Math.ceil((H * 0.56) / step))) < x0) return "";
      return `path("M${W + 9} -9L${row.map((m, i) => `${m.toFixed(1)} ${i * step}`).join("L")}L${W + 9} ${H + 9}Z")`;
    }
    const clipFor = (...lists) => { const p = lists.map(behind).filter(Boolean); return p.length ? `path(evenodd, "${p[0]}")` : ""; };

    // ---- stars over the silo ----
    const rnd = seeded(77), S = 1500, star = new Float32Array(S * 4);
    function makeStars() {
      const g = seeded(77), R = Math.hypot(W, H);
      for (let i = 0; i < S; i++) { const f = Math.pow(g(), 0.62); star[i * 4] = 10 + f * R * 1.02; star[i * 4 + 1] = g() * 6.2832; const m = g(); star[i * 4 + 2] = 0.2 + 0.8 * Math.pow(m, 7); star[i * 4 + 3] = g(); }
      stage.setStars(star);
    }

    // ---- birds: loose, then in formation ----
    const B = 15, bird = Array.from({ length: B }, (_, i) => {
      const side = i === 0 ? 0 : i % 2 ? 1 : -1, rank = Math.ceil(i / 2);
      return { lx: rnd(), ly: rnd(), side, rank, cell: [0, 1, 4, 5, 6, 7][Math.floor(rnd() * 6)], ph: rnd() * 6.28, sp: 0.7 + rnd() * 0.6, d: rnd() * 0.35, tilt: (rnd() - 0.5) * 0.5, sz: 0.85 + rnd() * 0.35 };
    });
    const birdData = new Float32Array(B * 8);

    // ---- pointer, eased ----
    const pt = { x: 0, y: 0, on: 0, bx: 0.3, by: 0.3, phi: null };
    let lampT = 0, time0 = null, lastU = -1, dprNow = 1, slow = 0, frames = 0;

    const setPalette = (id) => {
      const p = palettes.find((x) => x.id === id) ?? palettes[0]; hour = hours[p.id];
      root.style.setProperty("--ink", p.ink); root.style.setProperty("--ground", p.ground); root.style.setProperty("--accent", p.accent);
    };
    setPalette(palette);

    btns.forEach((b, i) => b.addEventListener("click", () => open(i)));
    function open(i) { sk.over = i; sk.at = lastU; sk.since = tNow; }

    // ---- load ----
    const first = Object.entries(files);
    await Promise.all([
      document.fonts.load('400 20px "Albert Sans Variable"'),
      ...first.map(([n, url]) => stage.load(n, url, { mips: !n.startsWith("sky-"), mirror: n.startsWith("sky-") })),
      stage.compiled(),
    ]);

    function resize(w, h) {
      W = w; H = h; tall = W < H * 0.8;
      U = tall ? Math.max(H / 844, W / 390 * 0.9) : Math.max(H / 900, W / 1640);
      dprNow = Math.min(devicePixelRatio || 1, 2); stage.resize(W, H, dprNow);
      layoutText(); makeStars(); pt.phi = null;
    }
    resize(W, H);

    const G = (g, dim = 1) => ({ a: [g[0] * dim, g[1], g[2], g[3]], b: [g[4], g[5], g[6], g[7]] });
    const gradeUniform = (n, g) => ({ [`${n}.a`]: g.a, [`${n}.b`]: g.b });
    const mixG = (p, q, t) => p.map((v, i) => mix(v, q[i], t));

    function view(k, dx, dy, z, dep) {
      const p = place[k][tall ? 1 : 0];
      return { ax: p.ax, ay: p.ay, s: p.k * U * z, x: p.sx * W + dx * W - pt.x * dep, y: p.sy * H + dy * H - pt.y * dep * 0.5 };
    }
    const uView = (v) => ({ uView: [v.ax, v.ay, v.x, v.y], uScale: v.s });

    function skyMap(k, drift) {
      const s = skies[k], p = place[k][tall ? 1 : 0];
      if (s.lock) { const sc = p.k * U; return [(p.ax - (p.sx * W) / sc) / s.lock[0], (p.ay - (p.sy * H) / sc) / s.lock[1], W / sc / s.lock[0], H / sc / s.lock[1]]; }
      const hs = [0.958, 0.962, 1, 0.93, 1, 0.76, 1, 1, 0.76][k];
      let vs = (s.hy / hs) * 0.97, us = (vs * (W / H)) / s.aspect; const over = 0.93; if (us > over) { us = over; }
      const cu = clamp(s.cu, us / 2, 1 - us / 2);
      return [cu - us / 2 - drift * us, s.hy - hs * vs, us, vs];
    }
    const sink = (m, dy) => (m[1] -= dy * m[3], m); // the sky goes down with its horizon

    function frame(u, time, dt, pointer) {
      if (dead) return;
      const qx = clamp(pointer.x), qy = clamp(pointer.y); time0 ??= time; const T = reduced ? 40 : time - time0 + 40;
      const y = yOf(u), jump = lastU < 0 || Math.abs(u - lastU) > 0.2; lastU = u;
      const ease = jump && lastU < 0 ? 1 : 1 - Math.exp(-dt * 3.2);
      const on = pointer.active && !reduced ? 1 : 0;
      pt.on = mix(pt.on, on, ease); pt.x = mix(pt.x, on * (qx - 0.5) * 2, ease); pt.y = mix(pt.y, on * (qy - 0.5) * 2, ease);
      pt.bx = mix(pt.bx, qx, ease); pt.by = mix(pt.by, qy, ease);

      // which pictures are on the rail
      let k = 0; while (k < 8 && y > stops[k + 1][0]) k++;
      const t = k < 8 ? clamp((y - stops[k][1]) / (stops[k + 1][0] - stops[k][1])) : 0;
      const e = k === HERO ? crossing(t) : rail(t), n = Math.min(8, k + 1), moving = t > 0;
      const life = (i) => { const c = (stops[i][0] + stops[i][1]) / 2; return reduced ? 0 : clamp(y - c, -1.6, 1.6); };
      const zf = (i, amt = 0.016) => 1 + amt * (life(i) + 1);
      const go = (i) => (i === k ? e : 1); // progress of leaving picture i
      const come = (i) => (i === k ? 0 : 1 - e); // distance still to travel into picture i
      const near1 = tall ? 1.25 : 0.97, near = 9 * U, mid = 6 * U, far = 3 * U;
      const P = hour.pics;
      // light carries over: while two pictures share the frame, their exposures lean towards each other
      const sub = (i, grey = 0) => { const o = i === k ? n : k; const f = k === HERO ? 1 : i === TOWER && o === SILO ? 0.1 : 0.55, w = i === k ? e * f : (1 - e) * f; const g = [...mixG(P[i].sub, P[o].sub, moving ? w : 0)]; g[1] *= 1 - grey; return gradeUniform("uG", G(g)); };

      stage.begin(reduced ? 0.37 : (Math.floor(time * 24) % 97) / 97 + 0.01, hour.tones);

      // sky
      const hv = (i) => (i === n && moving ? (i === SEA ? 0.3 : i === BEACH ? 0.56 : 0) * come(i) : i === k && i === SEA ? 0.52 * e : 0);
      const drift = (i) => (i === k ? -0.05 * e : 0.05 * (1 - e)) - pt.x * 0.0016;
      stage.sky(skies[k].tex, skies[n].tex, {
        uMapA: sink(skyMap(k, drift(k)), hv(k)), uMapB: sink(skyMap(n, drift(n)), hv(n)), uMix: moving ? sm(0.12, 0.92, t) : 0, uTime: T,
        uFlow: [skies[k].flow, skies[n].flow], uTop: [P[k].top, P[n].top], uAfterA: P[k].after, uAfterB: P[n].after, uHor: [HZ[k] + hv(k), HZ[n] + hv(n)],
        ...gradeUniform("uGA", G(P[k].sky)), ...gradeUniform("uGB", G(P[n].sky)),
      });

      const has = (i) => i === k || (moving && i === n);
      let dishV = null, dishRot = 0, siloV = null, towerV = null;

      // stars and the long exposure over the silo; the first stars already stand over the tower's last light
      const starAmt = k === TOWER ? sm(0.35, 1, t) : k === SILO ? 1 - sm(0.1, 0.8, t) : 0;
      if (starAmt > 0) {
        const p = place[SILO][tall ? 1 : 0], expo = clamp((y - (stops[SILO][0] - 0.62)) / (stops[SILO][1] - stops[SILO][0] + 0.75));
        stage.trails({ uPole: [p.sx * W + (k === TOWER ? 0.05 * (1 - e) : -0.05 * e) * W, tall ? H * 0.52 : H * 0.17], uArc: 0.012 + 0.62 * Math.pow(expo, 1.5), uTurn: (reduced ? 0 : T * 0.0012) + expo * 0.31, uGain: starAmt * 0.95, uFade: tall ? [H * 0.5, H * 0.95, -9999, 0.25] : [H * 0.45, H * 1.02, W * 0.74, 0.14] });
      }

      // 0 the far dish
      if (has(HERO)) {
        // The camera trucks right. The two grounds meet in one light and dissolve into each other over a wide zone around the near dish's foot.
        const g1 = go(HERO), v = view(HERO, -0.26 * (moving ? g1 : 0), 0, zf(HERO, 0.012), far), g = sub(HERO), warm = (x, m = GROUND) => m.map((c) => Math.pow(c, x));
        const hx = (pt.bx * W - (v.x + (pivot.hero[0] - v.ax) * v.s)) / W;
        const rot = reduced ? 0 : 0.012 * Math.sin(T * 0.11) + pt.on * clamp(hx, -0.5, 0.5) * 0.23 * (1 - e);
        const c = come(QUOTE), m = view(QUOTE, near1 * c, 0, 1 + 0.1 * c, near), foot = m.x + (600 - m.ax) * m.s - sm(0.72, 1, e) * 0.55 * W, soft = mix(75, Math.min(230, W * 0.3), sm(0.5, 0.68, e)), lift = sm(0, 0.62, e);
        stage.layer("hero-land", { uBox: box["hero-land"], ...uView(v), ...g, uGain: warm(lift), ...(moving ? { uSeam: [foot + soft * 0.05, soft * 0.32, -1, 0] } : {}) });
        if (moving) {
          const l = view(QUOTE, 0.08 * c, 0, zf(QUOTE, 0.01), far);
          stage.layer("quote-land", { uBox: box["quote-land"], ...uView(l), ...sub(QUOTE), uGain: warm(lift - 1), uSeam: [foot - soft * 0.8, soft, 1, 0] });
        }
        const gone = 1 - sm(0.905, 0.955, e), dish = { ...v, s: v.s * (1 - 0.3 * (moving ? g1 : 0)) }; // it falls back as the near one comes, and is behind its pedestal when it goes
        dish.x += (pivot.hero[0] - v.ax) * (v.s - dish.s); dish.y += (2000 - v.ay) * (v.s - dish.s);
        if (gone > 0) for (const p of ["hero-base", "hero-head"]) stage.layer(p, { uBox: box[p], ...uView(dish), ...sub(HERO, 0.5 * lift), uGain: warm(lift, STEEL), uAlpha: gone, uRot: p === "hero-head" ? [rot, ...pivot.hero] : [0, 0, 0] });
      }
      // 1 the near dish
      if (has(QUOTE)) {
        const c = come(QUOTE), g1 = k === QUOTE ? e : 0, s = sub(QUOTE);
        if (k === QUOTE) stage.layer("quote-land", { uBox: box["quote-land"], ...uView(view(QUOTE, -0.2 * g1, 0.26 * g1, zf(QUOTE, 0.01), far)), ...s });
        const v = view(QUOTE, near1 * c - (tall ? 1.25 : 0.98) * g1, 0.1 * g1, zf(QUOTE) * (tall ? 1 + 0.9 * c : 1 + 0.1 * c) * (1 + 0.1 * g1), near);
        // the head rests high, then comes down to face the line; it settles after the camera does
        const tilt = k === HERO ? 0.15 * (1 - sm(0.3, 0.92, t)) : 0;
        dishRot = -tilt + (reduced ? 0 : 0.004 * Math.sin(T * 0.23) + pt.on * (pt.by - 0.4) * 0.07) - 0.1 * g1;
        dishV = v;
        stage.layer("quote-mount", { uBox: box["quote-mount"], ...uView(v), ...s });
        stage.layer("quote-head", { uBox: box["quote-head"], ...uView(v), ...s, uRot: [dishRot, ...pivot.quote] });
      }
      // 3 the row lies behind the hill
      const drawRow = () => {
        const c = come(SKILLS), g1 = k === SKILLS ? e : 0, s = sub(SKILLS), prog = clamp((y - stops[SKILLS][0]) / (stops[SKILLS][1] - stops[SKILLS][0]));
        const v = view(SKILLS, 0, 0.18 * c + 0.4 * g1, zf(SKILLS, 0.006), mid);
        if (tall) v.ax = mix(620, 2560, sm(0, 1, prog));
        stage.layer("skills-land", { uBox: box["skills-land"], ...uView(v), ...s });
        heads.forEach(([x, yy, px, py], i) => {
          const [lean, wide, deep, sun] = pose(sk.ang[i]);
          stage.layer("skills-heads", { uBox: [x, yy, 360, 260], uUv: [(i % 4) / 4, Math.floor(i / 4) / 2, 0.25, 0.5], ...uView(v), ...s, uRot: [lean, px, py], uSq: [wide, deep, -0.21], uMode: 6, uFx: [sun, -0.5 + sk.ang[i] * 0.7, 0, 0] });
        });
        stage.layer("skills-mounts", { uBox: box["skills-mounts"], ...uView(v), ...s });
      };
      if (has(SKILLS)) { stepSkills(u, dt, jump); drawRow(); }
      // 2 the house
      if (has(ABOUT)) {
        const c = k === ABOUT ? 0 : 1 - rail(t * 1.22), g1 = k === ABOUT ? rail(t * 1.2) : 0, v = view(ABOUT, 0.95 * c + (tall ? 0.75 : 0.5) * g1, 0.1 * c + (tall ? 0.46 : 0.44) * g1, zf(ABOUT, 0.014) * (1 + 1.5 * g1), mid);
        const lit = k < ABOUT ? 0 : sm(-0.12, 1, (y - stops[ABOUT][0]) / (stops[ABOUT][1] - stops[ABOUT][0]) * 1.1);
        stage.layer("about-hill", { uBox: box["about-hill"], ...uView(v), ...sub(ABOUT), uMode: 1, uEBox: box["about-windows"], uFx: [lit, 1.4, 0.7, 0], uLight: hour.light }, "about-windows");
      }
      // 5 the sea lies behind the next hill
      if (has(SEA)) {
        const c = come(SEA), g1 = k === SEA ? e : 0, s = sub(SEA), v = view(SEA, 0.1 * c - 0.2 * g1, 0.3 * c + 0.52 * g1, zf(SEA, 0.012), far);
        stage.layer("sea", { uBox: box.sea, ...uView(v), ...s, uMode: 3, uTime: T, uFx: [reduced ? 0 : 1, 0, 0, 0], uLight: hour.glint });
        stage.layer("platform", { uBox: box.platform, ...uView(v), ...s });
      }
      // 4 the dome
      if (has(RADOME)) {
        const c = come(RADOME), g1 = k === RADOME ? e : 0, v = view(RADOME, 0.14 * c - 0.06 * g1, 1.02 * c + 1.0 * g1, zf(RADOME) * (1 + 0.22 * g1), mid);
        const run = clamp((y - stops[RADOME][0] + 0.35) / ((stops[RADOME][1] - stops[RADOME][0]) * 0.55 + 0.35));
        stage.layer("radome", { uBox: box.radome, ...uView(v), ...sub(RADOME), uMode: 2, uEBox: box["radome-windows"], uFx: [run, 1.1, 0.9, 0], uLight: hour.light }, "radome-windows");
      }
      // birds, then 6 the tower
      if (has(TOWER)) {
        const c = come(TOWER), g1 = k === TOWER ? e : 0;
        drawBirds(c, g1, y, T);
        towerV = view(TOWER, 0.95 * c - (tall ? 1.9 : 1.2) * g1, 0, zf(TOWER, 0.018), mid);
        stage.layer("tower", { uBox: box.tower, ...uView(towerV), ...sub(TOWER) });
      }
      // 7 the silo
      if (has(SILO)) {
        const c = 1 - rail(clamp(t * 1.12)), cc = k === SILO ? 0 : c, g1 = k === SILO ? e : 0;
        siloV = view(SILO, 1.3 * cc - (tall ? 1.15 : 0.95) * g1, 0.02 * g1, zf(SILO, 0.018) * (1 + 0.06 * g1), near);
      }
      // 8 the shore
      if (has(BEACH)) {
        const c = come(BEACH), v = view(BEACH, 0, 0.56 * c, 1 + 0.1 * c, 0), lx = v.x + (lamp[0] - v.ax) * v.s, ly = v.y + (lamp[1] - v.ay) * v.s;
        // the light is on from the first moment it is seen; the beam comes round once the tower stands
        const lampOn = k === BEACH ? 1 : sm(0.5, 1, t), horizon = v.y, f = 1.15 * Math.max(W, H * 0.9), cam = [W * 0.5, horizon], x0 = lx - cam[0], y0 = (horizon - ly) * 2.4; // the lamp stands higher than it looks, so the beam climbs over the viewer instead of lying flat
        lampT = lampOn > 0 && !jump ? lampT + dt : 0; let phi = 2.05 - 0.6 * (1 - lampOn) + (reduced ? 0 : lampT * 0.3);
        if (pt.on > 0.01) { // the beam comes round to the hand
          const px = pt.bx * W - lx, py = ly - pt.by * H; let aim;
          if (pt.by * H < horizon + 16) { const sK = py / y0; aim = Math.atan2(sK, (px - x0 * sK) / f); }
          else { const Z = 15 / (pt.by * H - horizon), X = ((pt.bx * W - cam[0]) / f) * Z; aim = Math.atan2(1 - Z, X - x0 / f); }
          pt.phi ??= phi; const d = Math.atan2(Math.sin(aim - pt.phi), Math.cos(aim - pt.phi)); pt.phi += d * (1 - Math.exp(-dt * 1.6)); 
          const back = Math.atan2(Math.sin(pt.phi - phi), Math.cos(pt.phi - phi)); phi += back * sm(0, 0.6, pt.on);
        } else pt.phi = null;
        const lampU = { uCam: cam, uLamp: [x0, y0, f, 15], uLamp2: [phi, 0, 0.02, 0] };
        stage.beam({ ...lampU, uL: [lx, ly], uLight: hour.beam, uAmt: 0.92 * lampOn, uHalo: 0.62 + 0.3 * lampOn, uTime: T });
        stage.layer("beach", { uBox: box.beach, ...uView(v), ...sub(BEACH), uMode: 4, ...lampU, uFx: [0.85 * lampOn, 1.05, lamp[0], lamp[1]], uLight: hour.beam });
      }
      if (siloV) stage.layer("silo", { uBox: box.silo, ...uView(siloV), ...sub(SILO), uMode: 5, uFx: [1.9, k === TOWER ? 1 + 1.1 * (1 - e) : 1, 0, 0] });

      words(k, t, e, y, { dishV, dishRot, siloV, towerV });
      root.classList.contains("tall") !== tall && layoutText();
    }

    function drawBirds(c, g1, y, T) {
      const s0 = stops[TOWER], form = clamp((y - s0[0] + 0.12) / (s0[1] - s0[0] + 0.05)), U0 = tall ? 1 : U;
      const ink = hour.tones[0].map((v) => v * 2.2 + 0.02);
      const ax = tall ? W * 0.2 : W * 0.5, ay = tall ? H * 0.475 : H * 0.2, gx = (tall ? 17 : 31) * U0, gy = (tall ? 7 : 13.5) * U0;
      bird.forEach((b, i) => {
        const f = sm(b.d, b.d + 0.65, form), w = T * b.sp;
        const lx = (tall ? 0.06 + b.lx * 0.9 : 0.44 + b.lx * 0.52) * W + Math.sin(w * 0.13 + b.ph) * 26 * U0, ly = (tall ? 0.42 + b.ly * 0.17 : 0.06 + b.ly * 0.36) * H + Math.cos(w * 0.17 + b.ph * 2) * 13 * U0;
        const fx = ax + b.rank * gx + Math.sin(w * 0.4 + b.ph) * 2 * U0, fy = ay + b.side * b.rank * gy - b.rank * gy * 0.35 + Math.cos(w * 0.5 + b.ph) * 1.6 * U0;
        // birds do not slide along straight lines
        const arc = Math.sin(f * Math.PI) * (b.side || 1) * 46 * U0;
        const flap = reduced ? 0.9 : 0.72 + 0.28 * Math.sin(T * 7.5 * b.sp + b.ph) * (Math.sin(T * 0.7 + b.ph * 3) > -0.35 ? 1 : 0.15);
        const sink = -(y - s0[0]) * 0.02 * W;
        birdData.set([mix(lx, fx, f) + 0.6 * c * W * (0.8 + b.lx * 0.4) - 0.5 * g1 * W * (0.9 + 0.2 * b.ly) + sink * (1 - f), mix(ly, fy, f) + arc * (1 - f * 0.4) * 0.6, 17.5 * U0 * b.sz, 0.9 * (1 - g1 * 0.6), b.cell, flap, -1, mix(b.tilt, -0.05, f)], i * 8);
      });
      stage.birds(birdData, ink);
    }

    function stepSkills(u, dt, jump) {
      const f = clamp((u - 3 - 0.13) / 0.8), g = f * skills.length, tw = skills.map((_, i) => 0);
      const a = clamp(Math.floor(g), 0, 5), r = g - a, b = Math.min(5, a + 1), x = b === a ? 0 : sm(0.9, 1.08, r); // changes over around the boundary
      const prev = a > 0 ? sm(0.9, 1.08, r + 1) : 1; tw[a] = Math.min(prev, 1 - x); if (b !== a) tw[b] = x; if (a > 0 && prev < 1) tw[a - 1] = 1 - prev;
      let lead = g - 0.96 + 0.0;
      if (sk.over != null) { if (Math.abs(u - sk.at) > 0.075 && !jump) sk.over = null; else if (jump && Math.abs(u - sk.at) > 0.075) sk.over = null; else { tw.fill(0); tw[sk.over] = 1; } }
      const soft = sk.over != null || sk.easing, kE = jump || !soft ? 1 : 1 - Math.exp(-dt * 6);
      let rest = 0; tw.forEach((v, i) => { sk.w[i] = mix(sk.w[i], v, kE); rest = Math.max(rest, Math.abs(sk.w[i] - v)); });
      sk.easing = sk.over != null || rest > 0.004;
      // the row turns together, the change runs from left to right
      heads.forEach((_, i) => {
        let to = sk.tgt[i];
        if (sk.over != null) { if (jump || tNow - sk.since > i * 0.09) to = sk.over / 5; }
        else { const gi = g - i * 0.045, a2 = clamp(Math.floor(gi), 0, 5); to = mix(a2, Math.min(5, a2 + 1), sm(0.86, 1.14, gi - a2)); if (a2 > 0) to = mix(a2 - 1, to, sm(0.86, 1.14, gi - a2 + 1)); to /= 5; }
        sk.tgt[i] = to; to += reduced ? 0 : pt.on * pt.x * 0.07 + 0.006 * Math.sin(tNow * 0.3 + i * 0.4);
        // tonnes of steel: a slow start, a long settle, no bounce
        if (jump || reduced) { sk.ang[i] = to; sk.vel[i] = 0; }
        else for (let h = dt; h > 0; h -= 0.012) { const q = Math.min(h, 0.012); sk.vel[i] += (34 * (to - sk.ang[i]) - 11.2 * sk.vel[i]) * q; sk.ang[i] += sk.vel[i] * q; }
      });
      const key = sk.w.map((w) => w.toFixed(3)).join();
      if (key !== sk.key) {
        sk.key = key; let yy = 0; const openIdx = sk.w.indexOf(Math.max(...sk.w));
        heads3.forEach((h, i) => {
          h.style.transform = `translateY(${yy.toFixed(1)}px)`; yy += sk.th;
          dets[i].style.transform = `translateY(${(yy - (tall ? 7 : 5 * U_f())).toFixed(1)}px)`; const o = sm(0.72, 1, sk.w[i]);
          dets[i].style.opacity = o.toFixed(3); dets[i].style.visibility = o > 0.004 ? "inherit" : "hidden";
          btns[i].style.opacity = (0.72 + 0.28 * sk.w[i]).toFixed(3); btns[i].setAttribute("aria-expanded", String(i === openIdx));
          yy += sk.w[i] * sk.dh[i];
        });
      }
    }
    let tNow = 0;

    function words(k, t, e, y, { dishV, dishRot, siloV, towerV }) {
      const inn = (i, a = 0.7) => (k === i ? 1 : k === i - 1 ? sm(a, 1, t) : 0), out = (i, b = 0.32) => (k === i ? 1 - sm(0, b, t) : k > i ? 0 : 1);
      const wake = dishV && !tall ? behindEdge(shapes.dishHead[0], dishV, dishRot, pivot.quote, k === HERO ? W * 0.53 : W * 0.06) : "";
      show("hero", 1, { from: out(HERO, 0.3) * (k > HERO ? 0 : 1) });
      // the dish passes, and only where it has passed is there a line in the sky
      show("quote", tall ? inn(QUOTE, 0.6) : k === HERO ? (t > 0.1 ? 1 : 0) : k === QUOTE ? 1 : 0, { from: out(QUOTE, 0.26), clip: k === HERO ? wake : "" });
      show("about", tall ? inn(ABOUT) : k === QUOTE ? sm(0.14, 0.34, t) : k === ABOUT ? 1 : 0, { from: out(ABOUT, 0.26), clip: k === QUOTE ? wake : "" });
      show("skills", inn(SKILLS, 0.68), { from: out(SKILLS, 0.28) });
      const silo = siloV && !tall ? clipFor([{ pts: shapes.silo, v: siloV }]) : "";
      show("p0", inn(RADOME), { from: out(RADOME) });
      show("p1", inn(SEA), { from: out(SEA, 0.4) });
      show("p2", inn(TOWER), { from: out(TOWER, 0.28) });
      const edge = siloV ? (siloV.x + (2600 - siloV.ax) * siloV.s) / W : 9; // Meridian speaks when the silo has cleared its lines
      show("p3", tall ? inn(SILO) : k === TOWER ? 1 - clamp((edge - 0.495) / 0.08) : k === SILO ? 1 : 0, { from: out(SILO, 0.26) });
      show("contact", tall ? inn(BEACH) : k === SILO ? (t > 0.03 ? 1 : 0) : k === BEACH ? 1 : 0, { from: 1, clip: k === SILO ? silo : "" });
      const cr = $(".contact .c"); cr.style.visibility = k === BEACH || (k === SILO && t > 0.75) ? "inherit" : "hidden"; cr.style.opacity = k === BEACH ? 0.82 : (0.82 * sm(0.78, 1, t)).toFixed(3);
    }

    return {
      setPalette, resize,
      frame(u, time, dt, pointer) {
        tNow = reduced ? 0 : time; frame(u, time, dt, pointer);
        // give up resolution before smoothness
        frames++; if (frames > 40 && dt > 0.024) slow++; else slow = Math.max(0, slow - 0.5);
        if (slow > 45 && dprNow > 1) { dprNow = Math.max(1, dprNow * 0.8); stage.resize(W, H, dprNow); slow = 0; }
      },
      press() {},
      dispose() { dead = true; stage.dispose(); root.classList.remove("w-photo", "tall"); root.innerHTML = ""; },
    };
  },
};
