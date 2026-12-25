// Traces the capitals of the name from Albert Sans (OFL) into outlines for the stone letters. Units: cap height = 1.
import { chromium } from "playwright-core"; import fs from "node:fs";
const b = await chromium.launch({ channel: "msedge", headless: true }); const p = await b.newPage(); await p.goto("http://127.0.0.1:3217/catalog.html");
const r = await p.evaluate(async () => {
  const f = new FontFace("T", "url(/node_modules/@fontsource-variable/albert-sans/files/albert-sans-latin-wght-normal.woff2)", { weight: "100 900" }); await f.load(); document.fonts.add(f);
  const S = 1400, c = document.createElement("canvas"); c.width = 2200; c.height = 2000; const x = c.getContext("2d", { willReadFrequently: true }); x.font = `640 ${S}px T`; x.textBaseline = "alphabetic";
  const cap = x.measureText("E").actualBoundingBoxAscent; const out = [];
  for (const ch of "JAEYOUNG") { x.fillStyle = "#000"; x.fillRect(0, 0, 2200, 2000); x.fillStyle = "#fff"; x.fillText(ch, 300, 1600); const d = x.getImageData(0, 0, 2200, 2000).data; const V = (i, j) => d[(j * 2200 + i) * 4] / 255;
    // marching squares, linked by edge keys
    const seg = new Map(); const L = .5, ip = (a, b) => (L - a) / (b - a); const key = (q) => Math.round(q[0] * 1e5) + "," + Math.round(q[1] * 1e5);
    for (let j = 0; j < 1999; j++) for (let i = 0; i < 2199; i++) { const a = V(i, j), b2 = V(i + 1, j), c2 = V(i + 1, j + 1), e = V(i, j + 1); const k = (a > L) | ((b2 > L) << 1) | ((c2 > L) << 2) | ((e > L) << 3); if (!k || k === 15) continue;
      const T = () => [i + ip(a, b2), j], R = () => [i + 1, j + ip(b2, c2)], B = () => [i + ip(e, c2), j + 1], Lf = () => [i, j + ip(a, e)]; const add = (p, q) => seg.set(key(p), [p, q]);
      ({ 1: () => add(Lf(), T()), 2: () => add(T(), R()), 3: () => add(Lf(), R()), 4: () => add(R(), B()), 6: () => add(T(), B()), 7: () => add(Lf(), B()), 8: () => add(B(), Lf()), 9: () => add(B(), T()), 11: () => add(B(), R()), 12: () => add(R(), Lf()), 13: () => add(R(), T()), 14: () => add(T(), Lf()), 5: () => { add(Lf(), T()); add(R(), B()); }, 10: () => { add(T(), R()); add(B(), Lf()); } })[k](); }
    const loops = []; while (seg.size) { let [k0, s] = seg.entries().next().value; const lp = []; while (s) { seg.delete(key(s[0])); lp.push(s[0]); s = seg.get(key(s[1])); } if (lp.length > 40) loops.push(lp); }
    const rdp = (P, e) => { if (P.length < 3) return P; const [a, z] = [P[0], P.at(-1)]; const dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy); let m = 0, mi = 0; for (let i = 1; i < P.length - 1; i++) { const q = l < 1e-6 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs(dy * (P[i][0] - a[0]) - dx * (P[i][1] - a[1])) / l; if (q > m) { m = q; mi = i; } } return m > e ? [...rdp(P.slice(0, mi + 1), e).slice(0, -1), ...rdp(P.slice(mi), e)] : [a, z]; };
    const cont = loops.map((l) => { const h = Math.floor(l.length / 2); const q = [...rdp(l.slice(0, h + 1), 1.25).slice(0, -1), ...rdp([...l.slice(h), l[0]], 1.25).slice(0, -1)]; return q.map(([X, Y]) => [+((X - 300) / cap).toFixed(4), +((1600 - Y) / cap).toFixed(4)]); });
    out.push({ ch, adv: +(x.measureText(ch).width / cap).toFixed(4), cont }); }
  const kern = [..."JAEYOUN"].map((a, i) => { const n = "JAEYOUNG"[i + 1]; return +((x.measureText(a + n).width - x.measureText(a).width - x.measureText(n).width) / cap).toFixed(4); });
  return { out, kern }; });
await b.close(); fs.writeFileSync("worlds/steppe/letters.json", JSON.stringify({ kern: r.kern, glyphs: r.out })); console.log(r.kern, r.out.map((g) => [g.ch, g.adv, g.cont.map((c) => c.length)]).join(" | "));
