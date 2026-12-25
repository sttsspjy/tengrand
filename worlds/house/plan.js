// The plan of the house. Metres. x runs east (the walk), z runs south, y up.
// Both the page and the offline light bake read this file, so they can never disagree.

export const MATS = ["hero", "end", "cut", "quote", "louvre", "roomA", "white", "tall", "s1", "s2", "s3", "s4", "s5", "s6", "back", "mirae", "home", "flow", "shade", "mer", "fin", "dusk", "glow", "floor", "stone", "pool", "lamp", "roof", "duskside", "gate", "open"];
export const M = Object.fromEntries(MATS.map((m, i) => [m, i]));

// Paint, per palette. sRGB hex.
export const PAINT = {
  pink: {
    hero: "#e2417f", end: "#4b46ae", cut: "#f0e8df", quote: "#eba623", louvre: "#f3ece2", roomA: "#d93b74", white: "#f4efe7", tall: "#e2417f",
    s1: "#e2417f", s2: "#eda921", s3: "#504bb8", s4: "#f1ebe2", s5: "#d23470", s6: "#8a5cc0", back: "#4a45aa",
    mirae: "#d8479f", home: "#eeecea", flow: "#6660cc", shade: "#e8a427", mer: "#eaa522", fin: "#f3ede4",
    dusk: "#5148ae", glow: "#f0a92a", floor: "#e6dac9", stone: "#ddcebb", pool: "#1c2430", lamp: "#ffffff", roof: "#efe7dc", duskside: "#c23a70", gate: "#e2417f", open: "#e8a427",
  },
  lapis: {
    hero: "#1f45b8", end: "#f3f1eb", cut: "#f3f1eb", quote: "#f4f2ec", louvre: "#234ab8", roomA: "#e9eef0", white: "#f5f3ee", tall: "#f3f1eb",
    s1: "#1f45b8", s2: "#f4f2ec", s3: "#8fc3dc", s4: "#17318a", s5: "#f0cf55", s6: "#4f8fc9", back: "#f1efe9",
    mirae: "#2147b5", home: "#f4f2ec", flow: "#f1efe9", shade: "#8fc3dc", mer: "#1f45b8", fin: "#f5f3ee",
    dusk: "#2a4aa6", glow: "#f3dc93", floor: "#d9d6cf", stone: "#c9c7c1", pool: "#12283a", lamp: "#ffffff", roof: "#f3f1eb", duskside: "#dfe3e6", gate: "#8fc3dc", open: "#1f45b8",
  },
  evening: {
    hero: "#c7922a", end: "#456a52", cut: "#e6d8b8", quote: "#838d56", louvre: "#e6d8b8", roomA: "#4f775d", white: "#ece0c4", tall: "#87905c",
    s1: "#4a6e55", s2: "#c7922a", s3: "#8f9866", s4: "#ece0c4", s5: "#87905c", s6: "#c08f2a", back: "#456a52",
    mirae: "#c08a34", home: "#eadfc4", flow: "#6f9478", shade: "#c7922a", mer: "#8f9768", fin: "#ece0c4",
    dusk: "#4a6b56", glow: "#e2a637", floor: "#b9ad93", stone: "#a89c82", pool: "#1a2620", lamp: "#ffffff", roof: "#e6d8b8", duskside: "#c7922a", gate: "#7f8a55", open: "#c7922a",
  },
};

// Light, per palette: sun colour, sky colour for lighting, sky colour as seen, how low the sun sits.
export const LIGHT = {
  pink: { sun: [1.0, 0.915, 0.79], fill: [0.87, 0.81, 0.82], cool: [0.60, 0.80, 1.12], zen: "#114896", hor: "#5d98d2", el: 1, warm: 0 },
  lapis: { sun: [1.0, 0.95, 0.88], fill: [0.84, 0.87, 0.93], cool: [0.84, 0.88, 0.96], zen: "#3f86c9", hor: "#a9cfe6", el: 1.06, warm: 0 },
  evening: { sun: [1.0, 0.77, 0.47], fill: [0.86, 0.82, 0.74], cool: [0.84, 0.86, 0.80], zen: "#6d8f9a", hor: "#dcc794", el: 1.03, warm: 1 },
};

const WALLS = [];
export const ZONES = [];
let zone = 0;
const Z = (name, density, keys) => { ZONES.push({ name, density: density * 0.5, keys }); zone = ZONES.length - 1; };
// n: the axis the wall is thin in. holes: [u0,u1,v0,v1] where (u,v) = (x,y) for z walls, (z,y) for x walls, (x,z) for slabs.
const W = (mat, x0, x1, y0, y1, z0, z1, n, o = {}) => WALLS.push({ mat: M[mat], min: [x0, y0, z0], max: [x1, y1, z1], n: "xyz".indexOf(n), holes: o.holes ?? [], cut: !!o.cut, hide: o.hide ?? "", zf: o.zf ?? zone, zb: o.zb ?? zone, ze: o.ze ?? zone, mf: M[o.mf] ?? M[mat], mb: M[o.mb] ?? M[mat] });
// hide: "+" / "-" cap, "e" outer edges. zf/zb: zone of the + / - cap. mf/mb: paint of the + / - cap.
const F = -0.6; // walls go a little into the ground
const SILL = (x0, x1, z0, z1) => W("stone", x0, x1, -0.3, 0.004, z0, z1, "y", { hide: "-e" }); // one slab in every opening, so two floors never meet in the open

// The high wall stands square to the pink one, on its left. Afternoon sun comes over it and through the letters, so the shadow of its top falls as a long slope.
export const X0 = -5.6, CUT_T = 0.24, CUT_H = 9.5;
// ---------- 0: court
Z("court", 20, [0, 0.5, 0.95]);
W("hero", X0 - CUT_T, 9.2, F, 6.2, -0.45, 0, "z", { hide: "-" });
W("cut", X0 - CUT_T, X0, F, CUT_H, -0.45, 18.4, "x", { cut: true, hide: "-" });
W("white", X0 - CUT_T, 9.4, F, 3, 18, 18.4, "z", { hide: "+" });
W("end", 9, 9.4, F, 5.3, -0.45, 22.4, "x", { holes: [[12.5, 14.2, -0.3, 2.9]], zf: 1, mf: "roomA" });
W("stone", X0 - CUT_T, 9.4, -0.6, 0, -0.45, 18.4, "y", { holes: [[X0 - 0.1, 9.1, -0.1, 11.8]], hide: "-e" });
SILL(8.96, 9.44, 12.5, 14.2);
W("pool", X0 - CUT_T, 9.4, -0.8, -0.6, -0.45, 18.4, "y", { hide: "-e" });

// ---------- 1: louvre room
Z("louvre", 20, [0.9, 1.02, 1.15, 1.28, 1.42, 1.76, 2.0]);
W("quote", 22, 22.4, F, 5.1, 6.25, 22.4, "x", { zf: 2, mf: "white", ze: 1 });
W("louvre", 9.2, 22.4, F, 5.1, 4.2, 4.6, "z", { zb: 2, mb: "white", ze: 2 });
W("roof", 9.2, 22.4, 5, 5.35, 4.2, 16.6, "y", { hide: "+" });
W("floor", 9.4, 22.4, -0.6, 0, 4.2, 22.4, "y", { hide: "-e" });
W("white", 9, 22.4, F, 1.9, 22, 22.4, "z", { hide: "+" });

// ---------- 2: white court with the channel
Z("channel", 18, [1.95, 2.2, 2.7, 3.0]);
SILL(21.96, 22.44, 4.4, 6.25);
W("white", 22, 41.2, F, 4.3, -3.45, -3, "z", { hide: "-" });
W("roomA", 22, 22.4, F, 5.3, -3.45, 4.4, "x", { hide: "-" });
W("stone", 22.4, 41.4, -0.6, 0, -3.45, 22.4, "y", { holes: [[23.4, 41.1, -3.1, 1.12]], hide: "-e" });
W("stone", 22.4, 41.1, F, 0.05, -3.1, -2.74, "y", { hide: "-" }); // the two lips of the channel
W("stone", 23.1, 41.1, F, 0.03, 1.0, 1.3, "y", { hide: "-" });
W("pool", 22.4, 41.4, -0.8, -0.6, -3.45, 22.4, "y", { hide: "-e" });
W("white", 22, 41.4, F, 1.9, 22, 22.4, "z", { hide: "+" });
W("tall", 41, 41.4, F, 11.6, -5.6, 3.95, "x", { zf: 3 });
W("tall", 41, 41.4, F, 11.6, 6.75, 22.4, "x", { zf: 3 });

// ---------- 3: six walls, one behind the other, all growing out of the same side wall. Each is longer than the one before it, so six free ends show.
export const SIX = { x: 43.3, half: 0.586, gap: 41, c0: 7.1, c1: 7.6, sx: -0.6, thick: 0.45, step: 0.95, ends: [1.176, 2.471, 3.985, 5.722, 8.060, 10.328], h: [3.5, 4.4, 3.85, 5.2, 4.65, 5.5], side: -0.3, walls: [] };
SIX.ends.forEach((z, i) => SIX.walls.push({ x: SIX.x + 8 + SIX.step * i, z, h: SIX.h[i] })); // the ends are solved so that the sunlit part of every wall is equally wide in the window
Z("six", 16, [2.9, 3.1, 3.12 + 0.76 / 12, 3.12 + (0.76 * 3) / 12, 3.12 + (0.76 * 5) / 12, 3.12 + (0.76 * 7) / 12, 3.12 + (0.76 * 9) / 12, 3.12 + (0.76 * 11) / 12, 3.98, 4.06]);
SIX.walls.forEach((w, i) => W("s" + (i + 1), w.x, w.x + SIX.thick, F, w.h, SIX.side, w.z, "x"));
SILL(40.94, 41.46, 3.95, 6.75);
W("floor", 41.4, 61, -0.6, 0, -2, 22.4, "y", { hide: "-e" });
W("stone", 50.5, 59.4, F, 0.3, SIX.side, 12.2, "y", { hide: "-" }); // the step they all stand on
W("back", 41.4, 61, F, 4.2, SIX.side - 0.4, SIX.side, "z", { hide: "-" });
W("back", 41.4, 61, F, 8.3, 17, 17.4, "z", { hide: "+" });

// ---------- 4: Mirae. Two rows of slots in a low ceiling, two voices taking turns; the sun carries them along the wall.
const RY = 6.3, MY = 6.5;
Z("mirae", 18, [4.0, 4.1, 4.125, 4.15, 4.175, 4.2, 4.265, 4.32]);
// Two people talking: the slots high in the south wall, given where their light lands on the pink wall (x from the first word, upper or lower row).
export const RUN = { x0: 62.2, x1: 74.1, z: 20.1, up: 2.385, over: -0.58, row: [[3.52, 3.75], [3.18, 3.41]] };
export const TALK = [];
{
  const a = [[0, 0.62], [0.78, 1.0], [1.16, 2.45], [4.62, 5.3], [5.46, 5.64], [5.8, 7.0], [9.35, 9.62], [9.78, 10.7]], b = [[2.62, 2.95], [3.11, 4.4], [4.56, 4.8], [6.85, 7.08], [7.24, 7.44], [7.6, 9.1], [9.26, 9.5], [10.86, 11.06], [11.22, 11.9]];
  let s = 9; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  [a, b].forEach((row, r) => { for (const q of row) { const y = (RUN.row[r][0] + RUN.row[r][1]) / 2 + RUN.up, h = (0.1 + 0.075 * rnd()) * Math.min(1, 0.72 + 0.5 * (q[1] - q[0])); TALK.push([RUN.x0 + q[0] + RUN.over, RUN.x0 + q[1] + RUN.over, y - h, y + h]); } });
}
W("back", 61, 61.4, F, MY + 0.45, 7.35, 20.4, "x", { holes: [[14.4, 16.1, -0.3, 2.9]], zb: 3, mb: "back", mf: "mirae" });
SILL(60.96, 61.44, 14.4, 16.1);
W("mirae", 61.1, 75.2, F, MY + 0.2, 7.6, 8, "z", { hide: "-" });
W("roof", 61, 75.2, F, MY + 0.2, 20, 20.2, "z", { hide: "+", holes: TALK });
W("flow", 61.2, 75.2, 4.75, 5.05, 7.6, 12.2, "z", { hide: "" });
W("floor", 61, 75, -0.6, 0, 7.6, 20.4, "y", { hide: "-e" });
W("roof", 61.2, 75.2, MY, MY + 0.3, 7.6, 20.4, "y", { hide: "+" });
W("home", 75, 75.4, F, MY + 0.2, 7.6, 20.4, "x", { holes: [[15.2, 16.9, -0.3, 2.9]], zf: 5, zb: 4, mb: "roof" });

// ---------- 5: Home.app
Z("home", 18, [4.24, 4.35, 4.48, 4.55]);
SILL(74.96, 75.44, 15.2, 16.9);
export const SQUARE = [77.9, 80.9, 3.0, 6.0];
W("home", 75, 88.2, F, RY + 0.5, 7.6, 8, "z", { hide: "-" });
W("home", 75, 88.2, F, RY + 0.3, 20, 20.35, "z", { hide: "+", holes: [SQUARE] });
W("floor", 75, 88, -0.6, 0, 7.6, 20.4, "y", { hide: "-e" });
W("roof", 75, 88.2, RY + 0.2, RY + 0.5, 8.7, 20.4, "y", { hide: "+" });
W("home", 88, 88.4, F, RY + 0.3, 7.6, 20.4, "x", { holes: [[13.6, 15.3, -0.3, 2.9]], zf: 6, mf: "flow" });

// ---------- 6: FlowState
Z("flow", 18, [4.46, 4.57, 4.69, 4.76]);
SILL(87.96, 88.44, 13.6, 15.3);
export const MANY = [];
{
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let c = 0; c < 9; c++) for (let r = 0; r < 5; r++) {
    const k = Math.max(0, (c - 2.2) / 6), j = Math.pow(Math.min(1, k), 1.3);
    if (c > 4 && rnd() < 0.18 + 0.1 * (c - 5)) { rnd(); rnd(); rnd(); continue; }
    const size = 0.44 * (1 + j * (rnd() - 0.55) * 1.35), x = 94.5 + c * 0.86 + j * (rnd() - 0.4) * 0.95, y = 1.02 + r * 0.86 + j * (rnd() - 0.5) * 1.0;
    const h = [x - size / 2, x + size / 2, y - size / 2, y + size / 2];
    if (h[1] > 101.9 || h[2] < 0.5 || h[3] > 5.35) continue;
    if (MANY.some((m) => h[0] < m[1] + 0.12 && h[1] > m[0] - 0.12 && h[2] < m[3] + 0.12 && h[3] > m[2] - 0.12)) continue;
    MANY.push(h);
  }
}
W("open", 88, 102.6, F, RY, 20, 20.8, "z", { hide: "+", holes: MANY, mb: "flow" });
W("shade", 88, 102.6, F, RY + 0.25, 7.6, 8, "z", { hide: "-" });
W("floor", 88, 102.4, -0.6, 0, 7.6, 20.85, "y", { hide: "-e" });
W("roof", 88.2, 102.6, RY - 0.1, RY + 0.25, 10.6, 20.85, "y", { hide: "+" });
W("flow", 102.4, 102.8, F, RY + 0.6, 2, 24, "x", { holes: [[10.2, 11.9, -0.3, 2.9]], zf: 7, mf: "fin", zb: 6 });

// ---------- 7: Meridian
Z("meridian", 18, [4.715, 4.76, 4.8, 4.92, 5.0]);
SILL(102.36, 102.84, 10.2, 11.9);
export const BARS = [2.1, 3.0, 2.5, 3.6, 3.1, 4.3, 3.7];
W("gate", 118, 118.4, F, 5.6, -6.4, 24, "x", { holes: [[9.6, 11.5, -0.3, 2.95]], zf: 8 });
W("mer", 102.6, 118.2, F, 5.0, 2, 2.4, "z", { hide: "-" });
W("fin", 102.6, 118.2, F, 1.7, 23.6, 24, "z", { hide: "+" });
W("floor", 102.4, 118.4, -0.6, 0, 2, 24, "y", { hide: "-e" });
BARS.forEach((h, i) => W("fin", 109.5 + i * 1.12, 109.9 + i * 1.12, F, h, 6.6, 7.1, "x"));

// ---------- 8: pool at dusk
Z("dusk", 16, [4.9, 5.06, 5.3, 5.6, 5.97]);
SILL(117.96, 118.44, 9.6, 11.5);
W("dusk", 136, 136.4, F, 4.95, -6, 22, "x", { holes: [[9.6, 11.2, -0.3, 3.0]], hide: "", mf: "glow" });
W("duskside", 118.2, 136.2, F, 6.6, -6.4, -6, "z", { hide: "-" });
W("dusk", 118.1, 136.2, F, 5.6, 21.6, 22, "z", { hide: "+" });
W("stone", 118.4, 142, -0.6, 0, -6.4, 22, "y", { holes: [[121.6, 134.6, -6.1, 21.7]], hide: "-e" });
W("pool", 118.4, 142, -0.8, -0.6, -6, 22, "y", { hide: "-e" });
W("glow", 136.2, 141, F, 4, 7.0, 7.4, "z", { hide: "-" });
W("glow", 136.2, 141, F, 4, 13.4, 13.8, "z", { hide: "+" });
W("glow", 141, 141.4, F, 4, 7, 13.8, "x", { hide: "+" });
W("glow", 136.2, 141.2, 3.7, 4.1, 7, 13.8, "y", { hide: "+e" });
W("lamp", 137.0, 140.2, 3.6, 3.68, 7.6, 8.5, "y", { hide: "+" });

export { WALLS };

// ---------- water surfaces: x0,x1,z0,z1, level
export const WATERS = [
  { x: [X0, 9], z: [0, 11.8], u: [-1, 1.05] },
  { x: [23.4, 41], z: [-2.76, 1.02], u: [1.7, 3.05] },
  { x: [121.6, 134.6], z: [-6, 21.6], u: [4.44, 6] },
];
export const WATER_Y = -0.035;

// ---------- louvres: pivoting boards, one after another
export const FINS = { n: 22, x0: 11.54, dx: 0.485, z: 16.3, depth: 0.5, thick: 0.024, h: 5.02 };
const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
const ease = (t) => ((t = clamp(t)), t * t * t * (t * (t * 6 - 15) + 10));
export function finAngles(u, sunAz, nudge = 0, out = [], from = 0.94) {
  // angle of the board's long side measured from the +z axis towards x; aligned with the sun = open, along x = shut
  const p = clamp((u - from) / (1.42 - from)), shut = Math.PI / 2 - 0.06, open = sunAz;
  const close = clamp((u - 1.78) / 0.2);
  for (let i = 0; i < FINS.n; i++) {
    const k = i / (FINS.n - 1), t = ease((p * 1.75 - k * 0.75));
    let a = -shut + (open + shut) * t;
    a += nudge * t * (1 - close * 0.5);
    out[i] = a;
  }
  return out;
}

// ---------- the name, cut through the high wall. Everything is given in the place where the light lands on the pink wall.
export const HERO_SUN = { az: -50, el: 17 };
{ const a = (HERO_SUN.az * Math.PI) / 180, e = (HERO_SUN.el * Math.PI) / 180; HERO_SUN.k = [Math.tan(-a), Math.tan(e) / Math.cos(a)]; HERO_SUN.d = [CUT_T / Math.tan(-a), (CUT_T * Math.tan(e)) / Math.sin(-a)]; }
export const CUT = { x: X0 + 7.17, y: 2.98, w: 12.4, h: 12.4 / 4, tex: [2560, 640] };

// ---------- the walk: u, x, z, yaw (0 = north, 90 = east, 180 = south), vertical field of view at 16:9, lens shift x, y. Second half: portrait.
const CAM = [
  // u,     x,     z,    yaw, fov, sx,  sy   | portrait: x, z, yaw, fov, sx, sy
  [0, 1.75, 15.2, 0, 39.5, 0, 0.02, X0 + 2.2, 15.8, 0, 41.2, 0, 0.045],
  [0.58, 1.75, 14.8, 0, 39.5, 0, 0.02, X0 + 2.2, 15.4, 0, 41.2, 0, 0.045],
  [0.8, 5.0, 13.9, 48, 40, 0, 0.03, 2.6, 14.2, 50, 52, 0, 0.0],
  [1.0, 9.6, 13.2, 86, 42, 0, 0.0, 9.6, 12.6, 103, 54, 0, 0],
  [1.18, 11.1, 10.7, 90, 36.5, 0.17, 0.06, 11.1, 11.2, 95, 54, 0, 0],
  [1.45, 11.3, 10.6, 90, 36.5, 0.17, 0.06, 11.3, 10.6, 90, 54, 0, 0],
  [1.76, 11.8, 10.6, 90, 36.5, 0.17, 0.06, 11.7, 10.6, 90, 54, 0, 0],
  [1.92, 17.4, 6.5, 84, 40, 0, 0.03, 17.4, 6.4, 84, 54, 0, 0],
  [2.02, 23.2, 5.4, 60, 42, 0, 0.02, 23.2, 5.4, 60, 54, 0, 0],
  [2.24, 32.5, 7.6, 0, 36, 0, 0.12, 33.5, 6.6, 0, 50, 0, -0.194],
  [2.74, 33.3, 7.5, 0, 36, 0, 0.12, 34.1, 6.5, 0, 50, 0, -0.194],
  [2.9, 37.6, 5.9, 74, 40, 0, 0.04, 37.4, 5.9, 74, 54, 0, 0],
  [3.0, 41.3, 5.35, 90, 40, 0, 0.03, 41.3, 5.35, 90, 54, 0, 0],
  [3.12, SIX.x, SIX.c0, 90, 36.5, SIX.sx, 0.12, SIX.x, SIX.c0, 90, 66, 0, -0.33],
  [3.3, SIX.x, SIX.c0 + 0.12, 90, 36.5, SIX.sx, 0.12, SIX.x, SIX.c0 + 0.12, 90, 66, 0, -0.33],
  [3.7, SIX.x, SIX.c1 - 0.12, 90, 36.5, SIX.sx, 0.12, SIX.x, SIX.c1 - 0.12, 90, 66, 0, -0.33],
  [3.88, SIX.x, SIX.c1, 90, 36.5, SIX.sx, 0.12, SIX.x, SIX.c1, 90, 66, 0, -0.33],
  [3.97, 51.4, 14.0, 84, 40, 0, 0.03, 51.4, 14.0, 84, 54, 0, 0],
  [4.03, 61.2, 15.25, 82, 42, 0, 0.0, 61.2, 15.25, 82, 54, 0, 0],
  [4.12, 67.9, 19.2, 0, 36.5, 0, 0.09, 70.3, 19.2, 0, 60, 0, -0.25],
  [4.26, 68.2, 19.2, 0, 36.5, 0, 0.09, 70.9, 19.2, 0, 60, 0, -0.25],
  [4.305, 75.2, 16.05, 84, 42, 0, 0.0, 75.2, 16.05, 84, 54, 0, 0],
  [4.37, 82.2, 19.3, 0, 36.5, 0, 0.09, 81.4, 19.3, 0, 60, 0, -0.25],
  [4.48, 82.4, 19.2, 0, 36.5, 0, 0.09, 81.6, 19.2, 0, 60, 0, -0.25],
  [4.525, 88.2, 14.5, 92, 42, 0, 0.0, 88.2, 14.5, 92, 54, 0, 0],
  [4.59, 95.4, 8.8, 180, 36.5, 0, 0.08, 97, 8.8, 180, 60, 0, -0.25],
  [4.69, 95.6, 9.0, 180, 36.5, 0, 0.08, 97.4, 9.0, 180, 60, 0, -0.25],
  [4.735, 102.5, 11.1, 94, 42, 0, 0.0, 102.5, 11.1, 94, 54, 0, 0],
  [4.81, 110.9, 16.6, 0, 36.5, 0, 0.09, 112.6, 16.6, 0, 60, 0, -0.25],
  [4.92, 111.1, 16.4, 0, 36.5, 0, 0.09, 112.8, 16.4, 0, 60, 0, -0.25],
  [5.0, 116.8, 11.2, 82, 40, 0, 0.03, 116.8, 11.2, 82, 54, 0, 0],
  [5.09, 119.0, 10.3, 90, 40, 0, 0.0, 119, 10.4, 90, 54, 0, 0],
  [5.34, 120.3, 6.6, 90, 36.5, 0, 0.0, 121.3, 9.4, 90, 54, 0, 0.12],
  [6, 120.9, 6.6, 90, 36.5, 0, 0.0, 121.8, 9.4, 90, 54, 0, 0.12],
];
const SK = (i) => 3.12 + (0.76 * (2 * i + 1)) / 12;
const sixAt = (z, x, c) => (z - c) / ((x - SIX.x) * SIX.half); // a point of the six walls in the window, before the lens slides
export const sixPx = (z, i, c) => sixAt(z, SIX.walls[i].x, c); // the same for a point on the face of wall i
// where the free end of wall i shows from the camera at z = c, and where the wall behind it begins to show
export const sixEdge = (i, c) => sixAt(SIX.walls[i].z, SIX.walls[i].x, c);
export const sixLeft = (i, c) => (i ? Math.max(sixEdge(i - 1, c), sixAt(SIX.walls[i - 1].z, SIX.walls[i - 1].x + SIX.thick, c)) : -1 + SIX.sx);
// For each open wall: the sun that looks straight at it through the tall gap, and how wide the gap's screen stands open, so the light ends exactly at the wall's two edges.
SIX.walls.forEach((w, i) => {
  const c = pchip(CAM, 2, SK(i)), p = SIX.walls[i - 1], G = SIX.gap; let xl = w.x, zl = c + (-0.98 + SIX.sx) * SIX.half * (w.x - SIX.x);
  for (let k = 0; k < 2; k++) { w.tan = ((zl + w.z) / 2 - 5.35) / ((xl + w.x) / 2 - G); if (p) { zl = p.z; xl = p.x + (w.tan > 0 ? 0 : SIX.thick); } }
  w.az = -90 - (Math.atan(w.tan) * 180) / Math.PI; w.slot = [zl + 0.03 - (xl - G) * w.tan, w.z - 0.05 - (w.x - G) * w.tan]; w.lit = zl + 0.05 + (w.x - xl) * w.tan;
});
// The part of wall i that the beam reaches right now: z from, z to. k = how far the beam leans sideways per metre.
export function sixBeam(i, env) {
  const k = env.L[2] / env.L[0], w = SIX.walls[i], at = (z, x) => z + (w.x - x) * k; let a = at(Math.max(3.95, env.slot[0]), SIX.gap), b = at(Math.min(6.75, env.slot[1]), SIX.gap);
  for (let j = 0; j < i; j++) { const p = SIX.walls[j]; a = Math.max(a, at(p.z, p.x), at(p.z, p.x + SIX.thick)); }
  return [a, Math.max(a, Math.min(b, w.z))];
}

// ---------- the sun through the day
// u, azimuth (0 = south, -90 = west), elevation, sun strength, sky strength, exposure, dusk 0..1, the gap's screen: from, to
const ENV = [
  [0, -50.8, 17, 4.3, 3.0, 0.29, 0],
  [0.6, -49.4, 17, 4.3, 3.0, 0.29, 0],
  [0.8, -48, 16.5, 4.2, 3.4, 0.31, 0],
  [1.0, -31, 12.6, 4.2, 6.5, 0.42, 0],
  [1.13, -31, 11.6, 4.3, 6.5, 0.42, 0],
  [1.42, -32, 11.4, 4.3, 1.8, 0.35, 0],
  [1.75, -34, 11.4, 4.3, 1.8, 0.34, 0],
  [2.0, -24, 15, 4.3, 1.8, 0.27, 0],
  [2.24, -27.5, 30.5, 4.3, 1.9, 0.2, 0],
  [2.74, -30.5, 30, 4.3, 1.9, 0.2, 0],
  [2.98, -52, 15, 4.3, 2.0, 0.27, 0],
  [3.09, SIX.walls[0].az + 1.2, 12, 4.3, 3.4, 0.29, 0],
  ...[0, 1, 2, 3, 4, 5].flatMap((i) => [[SK(i) - 0.052, SIX.walls[i].az, 12, 4.3, 3.4, 0.30, 0], [SK(i) + (i === 5 ? 0.07 : 0.052), SIX.walls[i].az, 12, 4.3, 3.4, 0.30, 0]]),
  [3.95, -118, 13, 4.3, 2.4, 0.33, 0],
  [4.04, -14, 13, 4.3, 14, 0.44, 0],
  [4.1, -3.2, 11, 5.6, 14, 0.5, 0],
  [4.265, -3.8, 11, 5.6, 14, 0.5, 0],
  [4.35, -9, 10.2, 4.3, 26, 0.24, 0],
  [4.48, -11.5, 10.2, 4.3, 26, 0.24, 0],
  [4.57, -8, 19, 4.4, 11, 0.56, 0],
  [4.69, -15, 17.5, 4.4, 11, 0.5, 0],
  [4.72, -17, 18, 4.3, 2.0, 0.24, 0],
  [4.75, -20, 18.5, 4.3, 1.6, 0.245, 0],
  [4.8, -24, 19.5, 4.3, 1.4, 0.32, 0],
  [4.92, -28, 18.5, 4.2, 1.35, 0.34, 0.05],
  [5.0, -40, 8, 2.4, 0.9, 0.42, 0.45],
  [5.14, -45, 5, 1.5, 0.62, 0.68, 0.75],
  [5.42, -47, 3.9, 0.95, 0.52, 0.8, 0.9],
  [5.7, -49, 3, 0.62, 0.48, 0.85, 0.97],
  [6, -51, 1.8, 0.1, 0.46, 0.88, 1],
];
// each paint set needs its own help: how much more sky (first list) and exposure (second) along the walk
const ADJ = {
  pink: [[[0, 1], [6, 1]], [[0, 1], [6, 1]]],
  lapis: [[[0, 0.55], [0.85, 0.55], [1.0, 1.3], [1.42, 1.5], [1.76, 1.5], [2.1, 1], [6, 1]], [[0, 1.25], [0.87, 1.2], [1.0, 1.35], [1.1, 1.3], [1.36, 1], [4.06, 1], [4.12, 1.25], [4.265, 1.25], [4.33, 1], [6, 1]]],
  evening: [[[0, 1], [0.9, 1], [1.0, 1.6], [1.42, 2.1], [1.76, 2.1], [2.1, 1], [4.06, 1], [4.12, 1.4], [4.48, 1.4], [4.57, 1.25], [4.69, 1.25], [4.72, 1], [6, 1]], [[0, 1], [0.88, 1], [0.99, 1.8], [1.14, 1.75], [1.36, 1.1], [1.43, 1.08], [1.76, 1.08], [1.95, 1], [4.3, 1], [4.35, 1.06], [4.48, 1.06], [4.57, 1.1], [4.69, 1.1], [4.72, 1], [6, 1]]],
};
const COOL = [[3.98, 0], [4.05, 1], [4.27, 1], [4.35, 0.28], [4.48, 0.28], [4.57, 0.7], [4.69, 0.7], [4.72, 0]];
const SLOT = [[3.0, 3.9, 6.8], ...[0, 1, 2, 3, 4, 5].flatMap((i) => [[SK(i) - 0.052, ...SIX.walls[i].slot], [SK(i) + (i === 5 ? 0.07 : 0.052), ...SIX.walls[i].slot]]), [3.96, 3.9, 6.8]];
function pchip(keys, col, u) { // monotone cubic, no overshoot
  const n = keys.length;
  if (u <= keys[0][0]) return keys[0][col];
  if (u >= keys[n - 1][0]) return keys[n - 1][col];
  let i = 0; while (keys[i + 1][0] <= u) i++;
  const h = (k) => keys[k + 1][0] - keys[k][0], d = (k) => (keys[k + 1][col] - keys[k][col]) / h(k);
  const m = (k) => { if (k === 0 || k === n - 1) return 0; const a = d(k - 1), b = d(k); if (a * b <= 0) return 0; const w1 = 2 * h(k) + h(k - 1), w2 = h(k) + 2 * h(k - 1); return (w1 + w2) / (w1 / a + w2 / b); };
  const H = h(i), t = (u - keys[i][0]) / H, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * keys[i][col] + (t3 - 2 * t2 + t) * H * m(i) + (-2 * t3 + 3 * t2) * keys[i + 1][col] + (t3 - t2) * H * m(i + 1);
}
const srgb = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export { srgb };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const DUSK = {
  pink: { fill: [0.55, 0.42, 0.95], zen: "#25205c", hor: "#b25c86" },
  lapis: { fill: [0.42, 0.52, 0.98], zen: "#12275e", hor: "#8f9fd0" },
  evening: { fill: [0.55, 0.60, 0.62], zen: "#22403f", hor: "#d9a258" },
};
export function envAt(u, pal, nudge = [0, 0]) {
  const L = LIGHT[pal], D = DUSK[pal], g = (c) => pchip(ENV, c, u);
  const win = (a, b, c, d) => ease((u - a) / (b - a)) * (1 - ease((u - c) / (d - c)));
  const free = win(2.05, 2.2, 2.75, 2.92) + 0; // elsewhere the exact sun is part of the design
  const cool = pchip(COOL, 1, u), sky = L.cool; // rooms lit only through openings see blue sky, not sunlit ground
  const az = g(1) + nudge[0], el = g(2) * (1 + (L.el - 1) * free) + nudge[1], dusk = g(6);
  const ra = (az * Math.PI) / 180, re = (Math.max(0.6, el) * Math.PI) / 180, s = g(3), k = g(4) * pchip(ADJ[pal][0], 1, u);
  return {
    az: ra, L: [Math.cos(re) * Math.sin(ra), Math.sin(re), Math.cos(re) * Math.cos(ra)],
    sun: mix(L.sun, [0.98, 0.94, 0.9], 0.55 * free * (1 - L.warm)).map((c, i) => c * s * (1 + ([1, 0.5, 0.34][i] - 1) * dusk)), fill: mix(mix(mix(L.fill, sky, cool), [0.66, 0.82, 1.12], 0.75 * free * (1 - 0.6 * L.warm)), D.fill, dusk).map((c) => c * k),
    zen: mix(srgb(L.zen), srgb(D.zen), dusk), hor: mix(srgb(L.hor), srgb(D.hor), dusk), exp: g(5) * pchip(ADJ[pal][1], 1, u), dusk, slot: [pchip(SLOT, 1, u), pchip(SLOT, 2, u)], lamp: 30 * (0.25 + 0.75 * dusk),
  };
}

const PZ = [[3.0, 5.35], ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const w = SIX.walls[i], z = (w.lit + w.z) / 2 + (i ? 1.5 : 1.1); return [[SK(i) - 0.052, z - 0.08], [SK(i) + 0.052, z + 0.08]]; }), [3.97, 14]]; // upright: walk along the walls, a little to the right of the open one
const PSX = [[3.0, 0], ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const w = SIX.walls[i], v = (i ? -1.35 : 0.63) / ((w.x - SIX.x) * Math.tan((33 * Math.PI) / 180) * (390 / 844)); return [[SK(i) - 0.052, v], [SK(i) + 0.052, v]]; }), [3.97, 0]];
export function camAt(u, portrait) {
  const o = portrait ? 6 : 0, g = (c) => pchip(CAM, c + o, u);
  const six = portrait && u > 3 && u < 3.97;
  return { x: g(1), z: six ? pchip(PZ, 1, u) : g(2), yaw: (g(3) * Math.PI) / 180, fov: g(4), sx: six ? pchip(PSX, 1, u) : g(5), sy: g(6) };
}
export const EYE = 1.6;
// Mirae: how far the light has run along the wall. The two rows fill from left to right as you stay.
export const runAt = (u) => { const t = clamp((u - 4.085) / 0.115), e = t * (1.6 - 0.6 * t); return RUN.x0 - 0.3 + (RUN.x1 - RUN.x0 + 0.6) * e; };
export const skillAt = (u) => clamp(Math.floor((u - 3.12) / (0.76 / 6)), 0, 5);

