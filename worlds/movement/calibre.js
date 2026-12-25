// The calibre: one going train with true tooth counts, its bridges, four dial-side mechanisms, and the case.
import * as THREE from "three";
import { TAU, circle, capsule, box, uni, inter, sub, solid, extrude, contour, ring, disc, lathe, wheel, pinion, toothLoop, windows, spiral, band, bez, screw, jewel, chaton, arbor, merge, at, PINION } from "./geo.js";

export const SLOT = [0.5, 2.0, 2.75, 0.15, 1.6, 2.35];
const D = Math.PI / 180, polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)], ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const mesh = (ang, zA, zB, dir) => (-(ang - dir) * zA) / zB + dir + Math.PI + Math.PI / zB;

// centres
const rel = (p, d, a) => [p[0] + d * Math.cos(a * D), p[1] + d * Math.sin(a * D)];
const CEN = [0, 0], BAR = [-6, 0];
export const Z = { bar: 78, cenP: 12, cen: 80, thiP: 10, thi: 75, fouP: 10, fou: 70, escP: 7, esc: 15 };
const M = { b: 0.13333, c: 0.11, t: 0.1, f: 0.095 };
const THI = rel(CEN, ((Z.cen + Z.thiP) * M.c) / 2, 35), FOU = rel(THI, ((Z.thi + Z.fouP) * M.t) / 2, -60), ESC = rel(FOU, ((Z.fou + Z.escP) * M.f) / 2, -125);
const ER = 2.1, PAL = rel(ESC, ER / Math.cos(30 * D), 235), BAL = rel(PAL, 3.2, 215);
export const POS = { CEN, BAR, THI, FOU, ESC, PAL, BAL };
const dirOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

export function buildCalibre(kit, { name, mail }) {
  const root = new THREE.Group(), geos = [], parts = {}, T = {};
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, key) => { geos.push(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); m.frustumCulled = false; if (key) parts[key] = m; return m; };
  const G = (parent, key, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.userData.z = z; parent.add(g); if (key) parts[key] = g; return g; };
  const train = G(root, "train"), dial = G(root, "dial", 0, 0, -1.5), kase = G(root, "case"); dial.rotation.x = Math.PI;

  /* materials */
  const K = {
    base: kit.metal("base", 5, [0.74, 0.46, 0, 0], { grain: 1, rough: [0.07, 0.22], wells: [[...BAR, 5.75], [...BAL, 4.75]] }), baseLow: kit.metal("floor", 2, [1, 0, ...BAL], { rough: [0.05, 0.24] }), side: kit.metal("steel", 2, [1, 0, 0, 0], { rough: [0.04, 0.2], side: [0.05, 0.2] }),
    wheel: (o = {}) => kit.metal("wheel", 2, [1, 0, 0, 0], { rough: [0.05, 0.22], ...o }), sun: kit.metal("wheel", 3, [5, 0, 0, 0]), steel: kit.metal("steel", 0), steelBr: kit.metal("steel", 1, [1, 0.6, 0, 0]), steelCir: kit.metal("steel", 2, [1, 0, 0, 0], { rough: [0.04, 0.2] }),
    snail: kit.metal("steel", 7, [4, 1.05, 0, 0], { rough: [0.03, 0.15], grain: 1.7 }), blue: kit.metal("blue", 2, [1, 0, 0, 0], { rough: [0.035, 0.2], bevel: [0.03, 0.05] }), gold: kit.metal("gold", 0), goldBr: kit.metal("gold", 2, [1, 0, 0, 0]), ruby: kit.ruby(),
  };
  // every wheel owns its metal, so the light can be given to one and taken from the rest
  T.mats = {}; const own = (key, m) => { (T.mats[key] ??= []).push(m); return m; }, wm = (key, o) => own(key, K.wheel(o)), st = (key) => own(key, kit.metal("steel", 0)), sb = (key) => own(key, kit.metal("steel", 1, [1, 0.6, 0, 0]));
  own("plate", K.base); own("plate", K.baseLow); own("plate", K.side); const lowRuby = own("plate", kit.ruby()), lowGold = own("plate", kit.metal("gold", 0));
  const gain = (key, g) => T.mats[key].forEach((m) => (m.uniforms.uGain.value = g));
  const span = (m, a, b, h = 1) => { m.position.z = a; m.scale.z = (b - a) / h; };
  const plateM = (eng) => own(eng ? "A" : "br", kit.metal("plate", 4, [2.15, 0.42, 0, 0], { eng, rough: [0.05, 0.25], bevel: [0.028, 0.04], wave: 0.004 }));

  /* main plate */
  const plate = G(train, "plate");
  const wells = uni(0.5, circle(...BAR, 5.75), circle(...BAL, 4.75), circle(...ESC, 2.55), circle(...FOU, 1.15), circle(...THI, 1.15));
  const scr = { A: [[-9.35, 6.3], [9.9, 5.35]], B: [[-6.2, -7.35]], C: [[10.9, -1.7]], D: [[8.9, -6.6]], E: [[6.0, -10.1]] };
  add(plate, solid(sub(0.3, circle(0, 0, 13), wells, ...Object.values(scr).flat().map(([x, y]) => circle(x, y, 0.5))), [-13.2, -13.2, 13.2, 13.2], -0.45, 0, { bevel: 0.09 }), K.base);
  add(plate, disc(13, -1.5, -0.45, { bevel: 0.05 }), K.baseLow); add(plate, lathe([[13.02, -1.46], [13.02, -0.5]], 240), K.side);
  // pillars: they leave with the bridges they carry
  const posts = []; for (const [k, l] of Object.entries(scr)) for (const [x, y] of l) { const h = k === "E" ? 3.3 : 2.28; posts.push([lathe([[1.06, 0.01], [1.06, 0.12], [1.0, 0.18], [0.8, 0.18], [0.8, h - 0.1], [0.7, h], [0.36, h], [0.3, h - 0.07], [0.3, h - 0.9], [0, h - 0.9]], 56), at(x, y)]); }
  add(G(train, "posts"), merge(...posts), K.side);
  const lowJ = [CEN, THI, FOU, ESC, PAL, BAL]; add(plate, merge(...lowJ.map((p) => [jewel(0.55), at(...p, p === ESC || p === BAL ? -0.4 : 0.02)])), lowRuby); add(plate, merge(...lowJ.map((p) => [chaton(0.55, 0.78), at(...p, p === ESC || p === BAL ? -0.38 : 0.04)])), lowGold);

  /* going train. Every wheel: group at its centre, turned as one with its pinion */
  const W = (key, p) => G(train, key, p[0], p[1], 0);
  const bar = W("bar", BAR), cen = W("cen", CEN), thi = W("thi", THI), fou = W("fou", FOU), esc = W("esc", ESC), pal = W("pal", PAL), bal = W("bal", BAL);
  const pin = (key, z, m) => add(parts[key], pinion(z, m, 0, 1), st(key)), axle = (key, z0, z1, r, tip) => { const m = add(parts[key], arbor(0, z1 - z0, r, tip), T.mats[key].at(-1)); return (l) => span(m, z0, z1 + l, z1 - z0); }, up = (key) => G(parts[key], null);
  const barU = up("bar"), bw = wm("bar"); add(barU, extrude([toothLoop(Z.bar, M.b), ring(0, 0, 4.72, 160, true)], 0.35, 0.85, { bevel: 0.04, segs: 2 }), bw);
  add(barU, disc(4.74, 0.25, 1.2, { bevel: 0.05 }, 4.52), bw); add(barU, disc(4.6, 0.22, 0.32, { bevel: 0.01 }), own("drum", kit.metal("drum", 2, [1, 0, 0, 0], { rough: [0.06, 0.3], shadow: 0.35 })));
  add(barU, lathe([[0.95, 0.32], [0.95, 1.12], [0.88, 1.19], [0.5, 1.19], [0.5, 1.95], [0.44, 2.02], [0, 2.02]], 48), own("bar", kit.metal("steel", 2, [1, 0, 0, 0], { rough: [0.04, 0.2] })));
  const spr = own("bar", kit.metal("spring", 2, [1, 0, 0, 0], { spiral: [0.98, 4.5, 9.4, 0.4, 0.17], side: [0.03, 0.16], rough: [0.03, 0.12], grain: 1.6, double: true })); T.main = spr; spr.uniforms.uHook.value = 4.45; add(barU, spiral(9.4, 0.17, 0.72, 72), spr, 0, 0, 0.72);

  const cenU = up("cen"), thiU = up("thi"), fouU = up("fou"), escU = up("esc"), palU = up("pal"), balU = up("bal");
  add(cenU, wheel(Z.cen, M.c, 0.16, { spokes: 5, spoke: 0.5, rim: 0.4, hub: 1.0, bore: 0.3 }), wm("cen"), 0, 0, 1.38); const cenP = pin("cen", Z.cenP, M.b);
  add(cenU, lathe([[0.62, 1.46], [0.62, 1.52], [0.56, 1.58], [0.3, 1.58]], 40), T.mats.cen.at(-1)); const cenA = axle("cen", -0.3, 3.35, 0.32, 0.13);
  add(thiU, wheel(Z.thi, M.t, 0.16, { spokes: 5, spoke: 0.42, rim: 0.36, hub: 0.85, bore: 0.25 }), wm("thi"), 0, 0, 0.8); const thiP = pin("thi", Z.thiP, M.c), thiA = axle("thi", -0.3, 3.3, 0.26, 0.11);
  add(fouU, wheel(Z.fou, M.f, 0.15, { spokes: 5, spoke: 0.36, rim: 0.32, hub: 0.72, bore: 0.2 }), wm("fou"), 0, 0, 1.78); const fouP = pin("fou", Z.fouP, M.t), fouA = axle("fou", -0.3, 3.3, 0.22, 0.1);
  { // escape wheel, fifteen club teeth
    const L = [], t = TAU / 15; for (let i = 0; i < 15; i++) for (const [r, k] of [[1.5, -0.5], [1.5, -0.3], [1.57, -0.16], [1.7, -0.06], [1.86, 0.03], [2.0, 0.085], [2.045, 0.1], [2.1, 0.235], [2.085, 0.25], [1.95, 0.205], [1.75, 0.165], [1.6, 0.155], [1.52, 0.2], [1.5, 0.28]]) L.push(polar(r, (i + k) * t));
    add(escU, extrude([L, ...windows(0.52, 1.2, 4, 0.24, { taper: 0.8, k: 0.14, step: 0.05 }), ring(0, 0, 0.12, 20, true)], 0.96, 1.12, { bevel: 0.03, segs: 2 }), sb("esc"));
    T.escP = pin("esc", Z.escP, M.f); T.escA = axle("esc", -0.5, 3.3, 0.16, 0.08);
  }
  // pallet fork: stones 60 degrees apart as seen from the escape wheel, so one tooth in and one free
  const toE = dirOf(PAL, ESC), toB = dirOf(PAL, BAL), pa = dirOf(ESC, PAL), LAM = 5.4 * D;
  {
    const stones = [-1, 1].map((s) => { const a = pa + s * 30 * D; return { a, p: [ESC[0] + ER * Math.cos(a) - PAL[0], ESC[1] + ER * Math.sin(a) - PAL[1]] }; });
    const out = stones.map(({ a, p }) => [p[0] + 0.42 * Math.cos(a), p[1] + 0.42 * Math.sin(a)]), n = [Math.cos(toB), Math.sin(toB)], q = [-n[1], n[0]], L = 2.42, P = (a, b) => [n[0] * a + q[0] * b, n[1] * a + q[1] * b];
    const arm = uni(0.35, circle(0, 0, 0.42), capsule(0, 0, ...out[0], 0.24, 0.2), capsule(0, 0, ...out[1], 0.24, 0.2), capsule(0, 0, ...P(L - 0.35, 0), 0.2, 0.12), capsule(...P(L - 0.4, -0.18), ...P(L + 0.12, -0.27), 0.13, 0.07), capsule(...P(L - 0.4, 0.18), ...P(L + 0.12, 0.27), 0.13, 0.07));
    const f = sub(0.05, arm, circle(0, 0, 0.12), box(...P(L + 0.05, 0), 0.24, 0.16, 0.03, toB));
    add(palU, solid(f, [-3.4, -3.4, 3.4, 3.4], 0.92, 1.14, { h: 0.045, step: 0.05, bevel: 0.045, segs: 3 }), sb("pal")); T.palA = axle("pal", -0.25, 2.1, 0.14, 0.08);
    add(palU, merge(...stones.map(({ a, p }) => [extrude([[[0.02, -0.1], [0.62, -0.1], [0.62, 0.1], [0.06, 0.1]]], 0.88, 1.18, { bevel: 0.02, segs: 1 }), at(p[0], p[1], 0, a)])), own("pal", kit.ruby()));
    // when the fork is turned negative, which stone is in?
    const into = ({ a, p }) => (p[1] * Math.cos(a) - p[0] * Math.sin(a)) * -1; // radial speed for + turn
    const lock = stones.find((s) => into(s) > 0) ?? stones[0]; T.escPhase = lock.a - 2.8 * D - 0.245 * (TAU / 15);
  }
  { // balance: three arms, sixteen gold screws, blued spring
    const f = uni(0.5, (p, q) => Math.abs(Math.hypot(p, q) - 3.62) - 0.24, circle(0, 0, 0.75), ...[0, 1, 2].map((i) => capsule(0, 0, ...polar(3.6, (i * TAU) / 3 + 0.3), 0.3, 0.2)));
    add(balU, solid(sub(0, f, circle(0, 0, 0.22)), [-4, -4, 4, 4], 2.12, 2.52, { h: 0.06, step: 0.08, bevel: 0.075, under: 0.05 }), wm("bal", { rough: [0.04, 0.16] }));
    const s = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + 0.3 + TAU / 36; s.push([merge(disc(0.21, 0, 0.36, { bevel: 0.05, segs: 3 }), [disc(0.09, -0.2, 0.02), at(0, 0)]), new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationZ(a)).setPosition(...polar(3.86, a), 2.32)]); }
    add(balU, merge(...s), own("bal", kit.metal("gold", 0)));
    const bs = st("bal"); T.balA = axle("bal", -0.6, 4.15, 0.17, 0.08); add(balU, disc(0.52, 2.5, 2.98, { bevel: 0.05 }), bs); add(bal, disc(0.95, 1.32, 1.5, { bevel: 0.05 }), bs);
    const a = dirOf(BAL, PAL); add(bal, disc(0.09, 0.9, 1.34, { bevel: 0.02 }), own("bal", kit.ruby()), ...polar(0.78, a), 0); T.pin = a;
    const h = own("bal", kit.metal("spring", 2, [1, 0, 0, 0], { spiral: [0.58, 2.62, 12.25, 0, 0.045], side: [0.03, 0.12], rough: [0.04, 0.12], double: true })); T.hair = h; T.hairMesh = add(train, spiral(12.25, 0.045, 0.24, 96), h, BAL[0], BAL[1], 2.92); parts.hair = T.hairMesh; T.hairMesh.userData.z = 2.92;
  }

  /* bridges */
  const edge = circle(0, 0, 12.45), scrHole = (l) => l.map(([x, y]) => circle(x, y, 0.86)), balOpen = circle(...BAL, 5.05), low = circle(7.6, -5.7, 7.15), bCirc = (g) => circle(-7.25, -1.6, 5.6 + g), J = 0.98;
  const B = { A: G(train, "A", 0, 0, 0), B: G(train, "B"), C: G(train, "C"), D: G(train, "D"), E: G(train, "E") };
  const bb = [-12.7, -12.7, 12.7, 12.7], bev = { bevel: 0.22, bh: 0.2, segs: 6, under: 0.05, h: 0.08, step: 0.08 };
  const fA = sub(0.04, inter(0.7, edge, (p, q) => -bCirc(0.42)(p, q), (p, q) => -balOpen(p, q), (p, q) => -low(p, q), (p, q) => -(circle(0, 0, 60)(p, q + 63.2))), ...scrHole(scr.A), circle(...CEN, 0.82), circle(...THI, J));
  T.plateA = plateM(name); add(B.A, solid(fA, bb, 2.3, 3.2, bev), T.plateA);
  const fB = sub(0.04, inter(0.7, edge, uni(2.2, bCirc(0), circle(-6.3, -7.1, 1.5)), (p, q) => -balOpen(p, q)), ...scrHole(scr.B), circle(...BAR, 1.35)); const plain = plateM(); add(B.B, solid(fB, bb, 2.3, 3.2, bev), plain);
  const foot = (x, y, r) => circle(x, y, r), arm = (k, foots, end, r0, r1, c) => sub(0.04, inter(0.5, edge, uni(1.6, foot(...foots, r0), circle(...end, r1), ...c)), ...scrHole(scr[k]), circle(...end, k === "D" ? 0.62 : 0.82));
  add(B.C, solid(arm("C", [11.2, -1.8], FOU, 1.7, 1.25, [capsule(...FOU, 11, -1.7, 0.75, 1.1)]), bb, 2.3, 3.2, bev), plain);
  add(B.D, solid(arm("D", [9.2, -6.75], ESC, 1.55, 0.98, [capsule(...ESC, 6.6, -5.6, 0.55, 0.65), capsule(6.6, -5.6, 9, -6.7, 0.65, 1.0)]), bb, 2.3, 3.2, bev), plain);
  { const e = [BAL[0], BAL[1]], fE = sub(0.04, inter(0.5, edge, uni(1.4, circle(6.2, -10.2, 1.55), circle(...e, 1.45), capsule(...e, 3.4, -9.2, 0.62, 0.72), capsule(3.4, -9.2, 6, -10.1, 0.72, 1.0))), ...scrHole(scr.E), circle(...e, 0.98)); add(B.E, solid(fE, bb, 3.32, 4.05, bev), plain);
    // stud that holds the outer end of the hairspring
    const a = (12.25 % 1) * TAU; T.studA = a; add(B.E, merge([disc(0.2, 2.72, 3.4, { bevel: 0.03 }), at(BAL[0] + 2.66 * Math.cos(a), BAL[1] + 2.66 * Math.sin(a))], [extrude([ring(0, 0, 0.3, 30)], 3.34, 3.6, { bevel: 0.05 }), at(BAL[0] + 2.66 * Math.cos(a), BAL[1] + 2.66 * Math.sin(a))], [band([polar(1.3, a), polar(2.7, a)], 0.34, 3.36, 3.5), at(BAL[0], BAL[1])]), K.steel); }
  // jewels in gold settings
  const jw = { A: [[CEN, 3.17, 0.56, 0.82], [THI, 3.17, 0.68, J]], C: [[FOU, 3.17, 0.56, 0.82]], D: [[ESC, 3.17, 0.42, 0.62]], E: [[BAL, 4.02, 0.68, 0.98]] };
  const brRuby = own("br", kit.ruby()), brGold = own("br", kit.metal("gold", 0)); own("snail", K.snail); own("snail", K.steelCir);
  for (const [k, l] of Object.entries(jw)) { add(B[k], merge(...l.map(([p, z, r]) => [jewel(r), at(...p, z)])), brRuby); add(B[k], merge(...l.map(([p, z, r, R]) => [chaton(r, R - 0.015), at(...p, z)])), brGold); }
  // blued screws, each slot at rest where the hand left it
  let n = 0; const S = G(train, "screws"); T.screws = [];
  for (const [k, l] of Object.entries(scr)) for (const [x, y] of l) { const z = k === "E" ? 4.03 : 3.18, m = add(S, screw(0.74, 0.5, 0.115), K.blue, x, y, z); m.rotation.z = SLOT[n++]; m.userData.z = z; T.screws.push(m); }

  /* winding: snailed ratchet and crown wheel over the barrel */
  const rat = G(train, "rat", BAR[0], BAR[1], 0), cro = G(train, "cro", 0, 0, 0), zr = 42, zc = 24, mr = 0.155, dc = 236 * D, CR = [BAR[0] + ((zr + zc) * mr) / 2 * Math.cos(dc), BAR[1] + ((zr + zc) * mr) / 2 * Math.sin(dc)]; cro.position.set(CR[0], CR[1], 0); T.wind = { zr, zc, dc };
  add(rat, extrude([toothLoop(zr, mr, { add: 0.7, ded: 0.95, w: 0.24, tip: 0.2 })], 3.28, 3.68, { bevel: 0.07, segs: 3 }), K.snail); add(cro, extrude([toothLoop(zc, mr, { add: 0.7, ded: 0.95, w: 0.24, tip: 0.2 })], 3.28, 3.68, { bevel: 0.07, segs: 3 }), K.snail);
  add(rat, disc(1.02, 3.6, 3.82, { bevel: 0.07 }), K.steelCir); add(cro, disc(0.98, 3.6, 3.82, { bevel: 0.07 }), K.steelCir);
  const rs = add(rat, screw(0.72, 0.3, 0.12), K.blue, 0, 0, 4.06); rs.rotation.z = 0.8; const cs = add(cro, screw(0.62, 0.3, 0.11), K.blue, 0, 0, 4.04); cs.rotation.z = 2.2;

  /* case */
  const cr = G(kase, "ring"), cb = G(kase, "back");
  add(cr, lathe([[13.25, -2.2], [15.4, -2.2], [16.2, -1.7], [16.7, -0.6], [16.85, 0.8], [16.7, 2.4], [16.3, 3.8], [15.95, 4.3], [15.6, 4.42], [13.7, 4.42], [13.45, 4.2], [13.25, 3.9], [13.25, -2.2]], 220), kit.metal("case", 2, [1, 0, 0, 0], { side: [0.04, 0.14] }));
  { const wind = G(cr, "crown", 16.7, 0, 0.9); const L = []; const N = 44; for (let i = 0; i < N * 4; i++) L.push(polar(i % 4 < 2 ? 2.05 : 1.9, (i / (N * 4)) * TAU)); const c = add(wind, extrude([L], 0.35, 2.5, { bevel: 0.16, segs: 3, crease: 0.9 }), kit.metal("case", 2, [1, 0, 0, 0])); c.rotation.y = Math.PI / 2; const s = add(wind, disc(0.9, -1, 0.6), K.steelCir); s.rotation.y = Math.PI / 2; }
  T.backM = kit.metal("case", 2, [1, 0, 10.4, -7.2], { eng: mail, rough: [0.035, 0.12], wave: 0.003, shadow: 0.6, grain: 0.45 });
  add(cb, lathe([[13.35, 3.6], [13.35, 4.6], [15.3, 4.6], [15.3, 4.95], [15.1, 5.12], [12.6, 5.35], [12.45, 5.3], [12.35, 5.22], [12.2, 5.22]], 220), kit.metal("case", 2, [1, 0, 0, 0], { rough: [0.05, 0.24], bevel: [0.04, 0.2] }));
  add(cb, lathe([[12.35, 5.1], [12.35, 5.3], [12.25, 5.42], [12.1, 5.46], [0, 5.46]], 220), T.backM);
  const notch = []; for (let i = 0; i < 6; i++) notch.push([solid(box(0, 0, 0.62, 1.0, 0.3), [-1.2, -1.4, 1.2, 1.4], 4.98, 5.08, { bevel: 0.09, bh: 0.05, h: 0.06 }), at(...polar(13.9, (i / 6) * TAU + 0.52), 0.17, (i / 6) * TAU + 0.52)]); add(cb, merge(...notch), kit.metal("dark", 6));

  /* dial side: four small mechanisms, a quarter turn apart */
  const dp = own("dial", kit.metal("base", 5, [0.62, 0.42, 0, 0], { rough: [0.07, 0.21], wells: [0, 1, 2, 3].map((k) => [...polar(7.5, k * Math.PI / 2), 5.0]) })), DR = 7.5; T.comps = []; const floorM = own("floor", kit.metal("floor", 3, [14, 0, 0, 0], { rough: [0.04, 0.13] })); gain("dial", 0.66);
  add(dial, solid(sub(0, circle(0, 0, 13), ...[0, 1, 2, 3].map((k) => circle(...polar(DR, k * Math.PI / 2), 5.0)), circle(0, 0, 0.76)), [-13.2, -13.2, 13.2, 13.2], -0.02, 0.8, { bevel: 0.15, segs: 5 }), dp); add(dial, merge([jewel(0.5), at(0, 0, 0.8)]), K.ruby); add(dial, merge([chaton(0.5, 0.74), at(0, 0, 0.83)]), K.gold);
  for (let k = 0; k < 4; k++) { const a = Math.PI + (k * Math.PI) / 2, g = G(dial, "c" + k, DR * Math.cos(a), DR * Math.sin(a), 0.03); g.rotation.z = a - Math.PI + (k === 2 ? 1.05 : 0); g.scale.setScalar(0.93); add(g, disc(5.4, -0.06, 0, { bevel: 0 }), floorM); T.comps.push(g); }
  const upd = [recorder, tick, stepper, columns].map((f, k) => f(T.comps[k], { add, G, K, kit, own, gain }));

  // parts risen along their own arbors. Pinions and arbors grow out of the plate with them, so no pair ever lets go
  function raise(l, away = 0) {
    barU.position.z = l.bar; cenU.position.z = l.cen; thiU.position.z = l.thi; fouU.position.z = l.fou; escU.position.z = palU.position.z = l.esc; balU.position.z = l.bal; bal.position.z = away; T.hairMesh.position.z = T.hairMesh.userData.z + l.bal + away;
    span(cenP, 0.28, Math.max(1.28, 1.25 + l.bar)); span(thiP, 0.9 + l.thi, Math.max(1.85, 1.8 + l.cen)); span(fouP, 0.42, Math.max(1.25, 1.22 + l.thi)); span(T.escP, 1.2 + l.esc, Math.max(2.05, 2.1 + l.fou));
    cenA(l.cen); thiA(Math.max(l.thi, l.cen - 0.2)); fouA(l.fou); T.escA(Math.max(l.esc, l.fou - 0.2)); T.palA(l.esc); T.balA(l.bal);
  }

  /* everything that turns, from one number */
  const A = 128 * D;
  function drive(beats, amp, o = {}) {
    const nb = Math.round(beats), x = beats - nb, sg = nb % 2 ? -1 : 1, w = 0.05;
    const phi = amp * A * Math.sin(Math.PI * beats); bal.rotation.z = phi; T.hair.uniforms.uSpr.value.set(phi, 0.055); T.hair.uniforms.uSpi.value.w = 0; 
    pal.rotation.z = -sg * LAM * (2 * ss(-w, w, x) - 1); const e = 12 * D * (nb - 1 + ss(-w * 0.7, w * 1.6, x)); esc.rotation.z = T.escPhase + e;
    const aF = mesh(esc.rotation.z, Z.escP, Z.fou, dirOf(ESC, FOU)); fou.rotation.z = aF; const aT = mesh(aF, Z.fouP, Z.thi, dirOf(FOU, THI)); thi.rotation.z = aT; const aC = mesh(aT, Z.thiP, Z.cen, dirOf(THI, CEN)); cen.rotation.z = aC; const aB = mesh(aC, Z.cenP, Z.bar, dirOf(CEN, BAR)); bar.rotation.z = aB;
    const wd = o.wind ?? 0; rat.rotation.z = -wd; cro.rotation.z = mesh(-wd, zr, zc, dc); if (parts.crown) parts.crown.rotation.x = wd * 2; const tw = 9.4 + wd * 0.35; T.main.uniforms.uSpi.value.set(0.98, 4.42 - wd * 0.12, tw, 0.4 + TAU * (9.4 - tw));
  }
  return { root, parts, T, K, drive, raise, gain, comps: upd, geos, CR, dispose() { geos.forEach((g) => g.dispose()); } };
}

/* ---------------- Mirae: twin-reel recorder ---------------- */
// Full supply reel above, small take-up below right. The tape runs down one side, round the face of a single head,
// between capstan and ruby pinch roller, and up again.
function recorder(g, { add, G, K, kit, own, gain }) {
  const c = [[-1.62, 1.42], [2.98, -0.72]], R1 = [-4.0, -1.72], HD = [-1.95, -2.55], R2 = [1.95, -3.72], rr = 0.36, hr = 0.8, z0 = 0.42, z1 = 1.5;
  const tapeFace = kit.metal("tape", 2, [1, 0, 0, 0], { rough: [0.02, 0.1], side: [0.03, 0.2], grain: 1.2 }), tape = kit.metal("tape", 1, undefined, { side: [0.03, 0.16], double: true });
  const spool = (i) => { const r = G(g, null, ...c[i], 0), pack = add(r, disc(1, 0, 1, { bevel: 0 }), tapeFace); pack.position.z = z0; return { r, pack }; }, reels = [spool(0), spool(1)];
  add(reels[0].r, extrude([ring(0, 0, 2.86, 170), ...windows(0.74, 2.5, 3, 0.62, { taper: 1.15, k: 0.36, step: 0.07 }), ring(0, 0, 0.2, 24, true)], 1.56, 1.74, { bevel: 0.06, segs: 3 }), K.steelCir); add(reels[0].r, disc(2.86, 0.2, 0.34, { bevel: 0.04 }), K.steelCir); add(reels[0].r, merge(disc(0.56, 1.72, 1.98, { bevel: 0.08 }), arbor(0, 2.3, 0.2, 0.12)), K.gold);
  // take-up: an open hub, the winding lies bare on its plate
  add(reels[1].r, disc(1.78, 0.2, 0.34, { bevel: 0.04 }), K.steelCir); add(reels[1].r, extrude([ring(0, 0, 0.86, 80), ...windows(0.36, 0.7, 6, 0.13, { taper: 1, k: 0.08, step: 0.05 }), ring(0, 0, 0.14, 24, true)], 1.42, 1.6, { bevel: 0.05, segs: 3 }), K.steelCir); add(reels[1].r, merge(disc(0.3, 1.58, 1.76, { bevel: 0.06 }), arbor(0, 2.05, 0.15, 0.1)), K.gold);
  const guide = [[0.52, 0.3], [0.52, 0.4], [rr, 0.45], [rr, 1.48], [0.52, 1.53], [0.52, 1.62], [0.47, 1.67], [0.14, 1.67]]; add(g, merge(...[R1, R2].map((p) => [lathe(guide, 44), at(...p)])), K.steelCir); add(g, merge(...[R1, R2].map((p, i) => [screw(0.25, 0.2, 0.05), at(...p, 1.78, 0.7 + i * 1.5)])), K.blue);
  // the head: one polished block, its round face pressed into the tape
  const hd = uni(0.12, circle(...HD, hr), box(HD[0] + 0.16, HD[1] + 0.34, 0.86, 0.5, 0.14, 0.12)); add(g, solid(hd, [-3.4, -3.8, -0.4, -1.2], 0.05, 1.44, { bevel: 0.11, bh: 0.1, segs: 6, h: 0.05, step: 0.05 }), kit.metal("steel", 1, [1, 1.7, 0, 0], { rough: [0.03, 0.1] }));
  add(g, merge([screw(0.24, 0.16, 0.05), at(HD[0] + 0.5, HD[1] + 0.36, 1.5, 0.5)]), K.blue);
  const geo = new THREE.BufferGeometry(), N = 190, p = new Float32Array(N * 2 * 3), nn = new Float32Array(N * 2 * 3), ix = []; for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  geo.setAttribute("position", new THREE.BufferAttribute(p, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nn, 3)); geo.setAttribute("aReg", new THREE.BufferAttribute(new Float32Array(N * 2).fill(2), 1)); geo.setIndex(ix); add(g, geo, tape);
  // belt round circles, every one of them on its left
  const tangent = (a, ra, b, rb) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return Math.atan2(dy, dx) - Math.acos(Math.max(-1, Math.min(1, (ra - rb) / Math.hypot(dx, dy)))); };
  const on = (o, an) => [o[0] + o[2] * Math.cos(an), o[1] + o[2] * Math.sin(an)], th = tangent(HD, hr, R2, rr), pa = on([...HD, hr], th), pb = on([...R2, rr], th), mid = (k) => [mix(pa[0], pb[0], k), mix(pa[1], pb[1], k)], n = [Math.cos(th), Math.sin(th)];
  // capstan on the inside of the tape, ruby roller on the outside, arm that presses it
  const cp = mid(0.52).map((v, i) => v - n[i] * 0.17), pr = mid(0.52).map((v, i) => v + n[i] * 0.52), pv = [pr[0] - 1.42, pr[1] + 0.02];
  const cap = G(g, null, ...cp, 0), pinch = G(g, null, ...pr, 0); add(cap, merge(disc(0.16, 0.1, 1.9, { bevel: 0.05 }), disc(0.42, 0.02, 0.4, { bevel: 0.06 })), K.steelCir); add(pinch, disc(0.51, z0 - 0.02, z1 - 0.04, { bevel: 0.09, segs: 4 }), own("pinch", kit.ruby())); gain("pinch", 0.55); add(pinch, arbor(0, 1.95, 0.13, 0.09), K.steel);
  add(g, solid(uni(0.3, circle(...pr, 0.3), circle(...pv, 0.36), capsule(...pv, ...pr, 0.2, 0.17)), [-3, -5.4, 1.6, -3], 1.56, 1.76, { bevel: 0.06, segs: 4, h: 0.045, step: 0.05 }), K.steelBr); add(g, merge([screw(0.24, 0.16, 0.05), at(...pv, 1.86, 1.1)], [disc(0.3, 0, 1.56, { bevel: 0.03 }), at(...pv)]), K.blue);
  const A0 = 2.46, A1 = 1.5, B0 = 1.0, B1 = 1.62;
  return (t) => { // winds on and back very slowly; the length of tape stays the same
    const k = 0.5 - 0.42 * Math.cos(t * 0.03), a = Math.sqrt(mix(A0 * A0, A1 * A1, k * 0.42)), b = Math.sqrt(mix(B0 * B0, B1 * B1, k));
    reels[0].pack.scale.set(a, a, z1 - z0); reels[1].pack.scale.set(b, b, z1 - z0); reels[0].r.rotation.z = (t * 1.5) / a; reels[1].r.rotation.z = (t * 1.5) / b + 1; cap.rotation.z = (t * 1.5) / 0.17; pinch.rotation.z = (-t * 1.5) / 0.51;
    const cs = [[...c[0], a + 0.01], [...R1, rr + 0.01], [...HD, hr + 0.01], [...R2, rr + 0.01], [...c[1], b + 0.01]], tg = []; for (let i = 0; i < 4; i++) tg.push(tangent(cs[i], cs[i][2], cs[i + 1], cs[i + 1][2]));
    const pts = []; cs.forEach((o, i) => { const inA = i ? tg[i - 1] : tg[0] - 0.5; let d = (i < 4 ? tg[i] : tg[3] + 0.7) - inA; d = ((d % TAU) + TAU) % TAU; if (d > 6) d = 0; for (let j = 0; j <= 36; j++) { const an = inA + (d * j) / 36; pts.push([...on(o, an), Math.cos(an), Math.sin(an)]); } });
    const m = pts.length; for (let i = 0; i < N; i++) { const q = pts[Math.min(m - 1, i)]; for (let h = 0; h < 2; h++) { const o = (i * 2 + h) * 3; p[o] = q[0]; p[o + 1] = q[1]; p[o + 2] = h ? z1 : z0; nn[o] = q[2]; nn[o + 1] = q[3]; nn[o + 2] = 0; } }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  };
}

/* ---------------- Home.app: one hammer, one gong, one tick ---------------- */
function tick(g, { add, G, K, kit }) {
  const CC = [0.95, -1.55], rol = 0.3, PV = [-2.75, -1.45], q = [1.95, -0.85], rMin = Math.hypot(PV[0] + q[0] - CC[0], PV[1] + q[1] - CC[1]) - rol, rMax = rMin + 0.52, GR = 4.42;
  const camR = (t) => rMin + (rMax - rMin) * t; // t 0..1 once round
  const cam = G(g, null, ...CC, 0), L = Array.from({ length: 181 }, (_, i) => polar(camR(i / 180), (i / 180) * TAU * 0.9975));
  add(cam, extrude([L, ring(0, 0, 0.3, 30, true)], 0.5, 0.9, { bevel: 0.085, segs: 4 }), kit.metal("steel", 7, [4, 1.0, 0, 0], { rough: [0.03, 0.14], grain: 1.5 })); add(cam, merge(disc(0.5, 0.3, 1.08, { bevel: 0.07 }), arbor(0, 1.5, 0.22, 0.13)), K.gold);
  const ham = G(g, null, ...PV, 0), hy = 3.62, face = -Math.sqrt((GR - 0.1) ** 2 - (PV[1] + hy) ** 2) - PV[0]; // striking face just meets the wire
  const w = 1.05, hd = box(face + w, hy, w, 0.72, 0.16), body = uni(1.1, circle(0, 0, 0.66), capsule(0, 0, ...q, 0.4, 0.27), capsule(0, 0, face + w, hy - 0.4, 0.36, 0.42), hd);
  add(ham, solid(sub(0.03, inter(0.12, body, (x, y) => face - x), circle(0, 0, 0.28)), [-3, -2, 3, 6], 0.92, 1.42, { bevel: 0.14, bh: 0.13, segs: 6, h: 0.06, step: 0.07 }), kit.metal("steel", 1, [1, 1.2, 0, 0], { rough: [0.03, 0.055], wave: 0.012 }));
  add(ham, merge(disc(0.48, 1.36, 1.56, { bevel: 0.06 }), arbor(0, 1.95, 0.2, 0.13)), K.gold); add(ham, disc(rol, 0.44, 0.95, { bevel: 0.05 }), K.ruby, ...q, 0); add(ham, screw(0.24, 0.16, 0.05), K.blue, ...q, 1.47);
  // blade spring that throws the hammer
  const SP = [3.05, 2.55], tch = [face + 2 * w + 0.03, hy - 0.2], sg = G(g, null, ...SP, 0), e0 = [PV[0] + tch[0] - SP[0], PV[1] + tch[1] - SP[1]], ea = Math.atan2(e0[1], e0[0]);
  add(sg, band(bez([0, 0], [-0.7, 1.5], [e0[0] + 1.9, e0[1] + 1.75], e0, 40), (k) => mix(0.24, 0.09, k), 0.98, 1.34), K.blue); add(g, merge([disc(0.52, 0, 1.36, { bevel: 0.08 }), at(...SP)]), K.steelCir); add(g, merge([screw(0.36, 0.25, 0.07), at(...SP, 1.54, 1.2)]), K.blue);
  const a0 = -1.02, a1 = a0 - TAU + 0.32, gong = G(g, null), wire = new THREE.TubeGeometry(new (class extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = a0 + (a1 - a0) * t; return o.set(GR * Math.cos(a), GR * Math.sin(a), 1.12); } })(), 260, 0.1, 12); wire.setAttribute("aReg", new THREE.BufferAttribute(new Float32Array(wire.attributes.position.count).fill(1), 1)); add(gong, wire, K.blue);
  add(g, merge([solid(box(0, 0, 0.62, 0.46, 0.16), [-0.9, -0.8, 0.9, 0.8], 0, 1.4, { bevel: 0.09, h: 0.05 }), at(...polar(GR - 0.1, a0 - 0.02), 0, a0)]), K.steelBr); add(g, merge([screw(0.3, 0.22, 0.06), at(...polar(GR - 0.28, a0 - 0.02), 1.56, 0.7)]), K.blue);
  const rc = (p) => Math.hypot(PV[0] + q[0] * Math.cos(p) - q[1] * Math.sin(p) - CC[0], PV[1] + q[0] * Math.sin(p) + q[1] * Math.cos(p) - CC[1]);
  const solve = (R) => { let lo = -0.9, hi = 0; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; rc(m) > R ? (lo = m) : (hi = m); } return (lo + hi) / 2; };
  return (t) => { // one stroke every 2.6 s
    const p = t / 2.6, f = p - Math.floor(p), up = solve(rMin + rol + (rMax - rMin) * Math.max(0, f - 0.012)), fall = f < 0.03 ? solve(rMax + rol) * (1 - (f / 0.03) ** 2) : up; const hr = (ham.rotation.z = Math.min(0, f < 0.03 ? Math.min(fall, up) : up)), hc = Math.cos(hr), hs = Math.sin(hr); sg.rotation.z = Math.atan2(PV[1] + tch[0] * hs + tch[1] * hc - SP[1], PV[0] + tch[0] * hc - tch[1] * hs - SP[0]) - ea; if (sg.rotation.z < -3) sg.rotation.z += TAU;
    const an = Math.atan2(PV[1] + q[1] - CC[1], PV[0] + q[0] - CC[0]); cam.rotation.z = an - f * TAU; const r = f > 0.03 ? Math.exp(-(f - 0.03) * 9) * 0.05 * Math.sin((f - 0.03) * 420) : 0; gong.position.set(-r, r * 0.6, 0);
  };
}

/* ---------------- FlowState: uneven cam in, even steps out ---------------- */
function stepper(g, { add, G, K, kit }) {
  const CC = [-2.3, 0.8], lobes = [0.55, 1.0, 0.4, 0.8, 0.32, 0.95, 0.6, 0.38, 0.88, 0.5], n = lobes.length, w = [1.0, 1.3, 0.8, 1.15, 0.72, 1.25, 1.0, 0.78, 1.15, 0.9], W = w.reduce((a, b) => a + b), ed = [0]; w.forEach((x) => ed.push(ed.at(-1) + x / W));
  const wave = (a) => { let t = (((a / TAU) % 1) + 1) % 1, i = 0; while (i < n - 1 && t >= ed[i + 1]) i++; const f = (t - ed[i]) / (ed[i + 1] - ed[i]); return { i, f, r: 1.62 + 0.4 * lobes[i] * (0.5 - 0.5 * Math.cos(f * TAU)) }; };
  const cam = G(g, null, ...CC, 0), L = Array.from({ length: 360 }, (_, i) => polar(wave((i / 360) * TAU).r, (i / 360) * TAU));
  add(cam, extrude([L, ring(0, 0, 0.25, 26, true)], 0.5, 0.95, { bevel: 0.09, segs: 4 }), kit.metal("wheel", 7, [4, 0.9, 0, 0], { rough: [0.03, 0.16], grain: 1.4 })); add(cam, merge(disc(0.45, 0.3, 1.1, { bevel: 0.06 }), arbor(0, 1.5, 0.2, 0.13)), K.steel);
  // ratchet: 24 even teeth
  const RC = [2.3, 0.75], zt = 24, R = 2.15, rat = G(g, null, ...RC, 0), RL = []; for (let i = 0; i < zt; i++) { const a = -(i / zt) * TAU; RL.push(polar(R, a), polar(R - 0.02, a - 0.02), polar(R - 0.34, a - 0.035), polar(R - 0.25, a - 0.13)); } RL.reverse();
  add(rat, extrude([RL, ...windows(0.62, 1.42, 6, 0.3, { k: 0.15, step: 0.06 }), ring(0, 0, 0.2, 24, true)], 0.55, 0.82, { bevel: 0.045, segs: 2 }), kit.metal("steel", 2, [1, 0, 0, 0], { rough: [0.04, 0.18] })); add(rat, merge(disc(0.42, 0.5, 1.0, { bevel: 0.06 }), arbor(0, 1.5, 0.2, 0.13)), K.gold);
  // follower lever: roller rides the cam, the far end carries the pawl
  const PV = [-0.35, -2.55], lev = G(g, null, ...PV, 0), qr = [-1.9, 1.32], rr = 0.26, tip = [2.25, 0.62];
  add(lev, solid(sub(0.03, uni(0.6, circle(0, 0, 0.58), capsule(0, 0, ...qr, 0.32, 0.24), capsule(0, 0, ...tip, 0.32, 0.26)), circle(0, 0, 0.24)), [-3, -1.2, 3.4, 2.6], 1.02, 1.34, { bevel: 0.1, bh: 0.09, segs: 5, h: 0.06, step: 0.07 }), kit.metal("steel", 1, [1, 0.7, 0, 0], { rough: [0.03, 0.055], wave: 0.012 }));
  add(lev, merge(disc(rr, 0.46, 1.03, { bevel: 0.04 })), K.ruby, ...qr, 0); add(lev, merge([screw(0.34, 0.2, 0.07), at(0, 0, 1.5, 0.9)], [screw(0.2, 0.14, 0.045), at(...qr, 1.42, 2.1)], [screw(0.2, 0.14, 0.045), at(...tip, 1.42, 0.4)]), K.blue); add(g, arbor(0, 1.4, 0.24, 0.13), K.steel, ...PV, 0);
  const pawl = G(g, null, 0, 0, 0); add(pawl, solid(uni(0.25, circle(0, 0, 0.26), capsule(0, 0, 0.6, 0.72, 0.2, 0.05)), [-0.5, -0.5, 1, 1], 0.55, 0.95, { bevel: 0.05, h: 0.04, step: 0.05 }), K.steel);
  // click that holds the wheel between steps
  add(g, band(bez([3.35, 4.0], [4.3, 3.6], [4.8, 2.4], [4.42, 1.0], 28), (t) => mix(0.2, 0.08, t), 0.55, 0.85), K.blue); add(g, merge([disc(0.46, 0, 0.98, { bevel: 0.07 }), at(3.2, 4.05)]), K.steelCir); add(g, merge([screw(0.32, 0.25, 0.07), at(3.2, 4.05, 1.16, 1.9)]), K.blue);
  const rcp = (p) => { const c = Math.cos(p), s = Math.sin(p); return [PV[0] + qr[0] * c - qr[1] * s - CC[0], PV[1] + qr[0] * s + qr[1] * c - CC[1]]; };
  return (t) => {
    const th = t * 0.42; cam.rotation.z = th; // solve the lever so that the roller just touches the cam
    const gap = (p) => { const [x, y] = rcp(p), d = Math.hypot(x, y), a = Math.atan2(y, x) - th; let m = 1e9; for (let j = -6; j <= 6; j++) { const b = a + j * 0.05, r = wave(b).r; m = Math.min(m, Math.hypot(x - r * Math.cos(b + th), y - r * Math.sin(b + th)) * (d > r || j ? 1 : -1)); } return m - rr; };
    let lo = -0.6, hi = 0.6; const s0 = Math.hypot(...rcp(-0.3)) < Math.hypot(...rcp(0.3)); for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; (gap(m) > 0) === s0 ? (hi = m) : (lo = m); } const p = (lo + hi) / 2; lev.rotation.z = p;
    const c = Math.cos(p), s = Math.sin(p), tx = PV[0] + tip[0] * c - tip[1] * s, ty = PV[1] + tip[0] * s + tip[1] * c; pawl.position.set(tx, ty, 0);
    // each hill, tall or short, is worth exactly one tooth
    const [x, y] = rcp(p), q = wave(Math.atan2(y, x) - th), turns = Math.floor((th - Math.atan2(y, x)) / TAU + 1e-6); const idx = -q.i + n * turns, step = q.f < 0.5 ? 1 - ss(0.12, 0.42, q.f) : 0; const k = idx + step; rat.rotation.z = (k / zt) * TAU + 0.1; pawl.rotation.z = 0.12 - 0.5 * p;
  };
}

/* ---------------- Meridian: columns on a turning wave cam ---------------- */
function columns(g, { add, G, K, kit }) {
  const pit = 1.12, pos = []; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) if (Math.abs(q + r) <= 3) pos.push([pit * (q + r / 2), pit * r * 0.8660254]);
  const s = pit / Math.sqrt(3) * 0.94, hex = Array.from({ length: 6 }, (_, i) => polar(s, (i + 0.5) * TAU / 6));
  const colM = kit.metal("steel", 2, [1, 0, 0, 0], { rough: [0.03, 0.1], bevel: [0.02, 0.03], side: [0.03, 0.18], defines: { COLUMN: 1 } }), geo = extrude([hex], -3.6, 0, { bevel: 0.075, bh: 0.07, segs: 4 }), im = new THREE.InstancedMesh(geo, colM, pos.length); im.frustumCulled = false; g.add(im); g.userData.im = im; im.userData.dispose = 1; 
  const L = Array.from({ length: 6 }, (_, i) => polar(4.32, (i * TAU) / 6)).flatMap((p, i, a) => { const n = a[(i + 1) % 6]; return Array.from({ length: 20 }, (_, k) => [mix(p[0], n[0], k / 20), mix(p[1], n[1], k / 20)]); });
  add(g, extrude([ring(0, 0, 4.75, 200), [...L].reverse()], 0, 0.55, { bevel: 0.13, segs: 5 }), K.steelCir);
  const zg = 132, m = 0.08, cam = G(g, null); add(cam, extrude([toothLoop(zg, m, { add: 0.7, ded: 0.9 }), ring(0, 0, 4.95, 200, true)], 0.02, 0.36, { bevel: 0.03, segs: 2 }), kit.metal("wheel", 2, [1, 0, 0, 0]));
  const hgt = (x, y, th) => { const c = Math.cos(th), k = Math.sin(th), X = x * c + y * k, Y = -x * k + y * c; const a = X - 1.55, b = Y; return 0.16 + 3.0 * Math.exp(-(a * a * 0.9 + b * b) / 3.6) + 0.55 * Math.exp(-((X + 2.6) ** 2 + (Y - 0.6) ** 2) / 2.4); };
  const mt = new THREE.Matrix4(), own = new Float32Array(pos.length); g.userData.pos = pos;
  return (t, o) => { const th = t * 0.22; cam.rotation.z = th; pos.forEach(([x, y], i) => { let e = 0; if (o?.p) { const d = Math.hypot(x - o.p[0], y - o.p[1]); e = Math.exp(-d * d / 2.0) * 1.7 * o.k; } own[i] = e; mt.makeTranslation(x, y, 0.5 + Math.min(3.9, hgt(x, y, th) + e)); im.setMatrixAt(i, mt); }); im.instanceMatrix.needsUpdate = true; };
}
