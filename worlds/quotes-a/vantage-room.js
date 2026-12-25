// The room for "One viewpoint": boxes in metres, plus the lightmap layout shared by the page and the offline baker.
// box: [cx, cy, cz, hx, hy, hz, turn (degrees about y), material, texels per metre, faces]  material 0 plaster, 1 floor. faces: subset of "xXyYzZ" (capital = positive side)
const span = (x0, x1, y0, y1, z0, z1, mat = 0, dens = 70, faces = "xXyYzZ", turn = 0) => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2, turn, mat, dens, faces];
export const EYE = [0, 1.7, 0];
export const SUN = (() => { const v = [0.64, 0.62, 0.50], l = Math.hypot(...v); return v.map((x) => x / l); })();
const T = 5.6, D = 180 / Math.PI; // ceiling
/** Upright slab between two points of the plan. */
const slab = (x0, z0, x1, z1, y0, y1, thick, mat = 0, dens = 80, faces = "xXyYzZ") => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, (y1 - y0) / 2, thick / 2, -Math.atan2(z1 - z0, x1 - x0) * D, mat, dens, faces];
export const BOXES = [
  // floor, finest where the visitor looks
  span(-3.6, 7.1, -0.3, 0, -10.4, 1.6, 1, 124, "Y"), span(-3.6, 4.4, -0.3, 0, -23, -10.4, 1, 64, "Y"), span(-3.6, 4.4, -0.3, 0, 1.6, 6, 1, 50, "Y"), span(-8, -3.6, -0.3, 0, -23, 6, 1, 58, "Y"), span(7.1, 9, -0.3, 0, -10.4, 1.6, 1, 50, "Y"), span(4.4, 9, -0.3, 0, -23, -10.4, 1, 58, "Y"), span(4.4, 9, -0.3, 0, 1.6, 6, 1, 50, "Y"),
  span(-6.9, -6.6, 0, T, -15.2, 6, 0, 56, "X"),
  // end wall with a tall opening on the right, and the court behind it
  span(-6.9, 4.7, 0, T, -15.5, -15.2, 0, 72, "XZ"), span(6.3, 7.6, 0, T, -15.5, -15.2, 0, 56, "xZ"), span(4.7, 6.3, 4.1, T, -15.5, -15.2, 0, 56, "yZ"),
  span(-1, 9, 0, 7.5, -21.3, -21, 0, 34, "Z"),
  // right side: deep fins that let the sun through
  ...[-14.2, -10.9, -7.6, -4.3, -1.0, 2.3, 5.6].map((z) => span(6.9, 8.1, 0, T, z - 0.19, z + 0.19, 0, 48, "xzZ")),
  span(9.6, 9.9, 0, 2.5, -21, 6, 0, 24, "xY"), // garden wall
  // roof with three slots
  ...[[-0.2, 6], [-5.2, -3.6], [-9, -7.6], [-15.5, -12]].map(([a, b]) => span(-6.9, 8.1, T, T + 0.35, a, b, 0, 44, "yzZ")),
  // four long walls that run almost along the line of sight, so what is painted on them is drawn out many times over
  slab(-1.95, -6.2, -1.95, -13.2, 0, T, 0.26, 0, 92),
  slab(-0.90, -8.1, -0.02, -10.2, 0, T, 0.2, 0, 100), slab(-0.16, -11.7, 1.40, -14.5, 0, T, 0.22, 0, 92),
  slab(1.78, -6.0, 1.52, -14.4, 0, 2.5, 0.26, 0, 92),
  span(-6.6, 3.4, 3.05, 3.78, -6.0, -5.55, 0, 104, "XyYzZ"),  // the beam that takes the top of the circle
  span(0.42, 1.36, 0, 0.62, -8.5, -7.3, 2, 120, "xXYzZ"),    // block on the floor
];
const AX = { x: [0, -1], X: [0, 1], y: [1, -1], Y: [1, 1], z: [2, -1], Z: [2, 1] };
/** Every lit face with its place in the lightmap. */
export function layout(size = [4096, 3584]) {
  const faces = [];
  BOXES.forEach((b, i) => { for (const f of b[9]) { const [ax, s] = AX[f], ua = ax === 0 ? 2 : 0, va = ax === 1 ? 2 : 1; faces.push({ box: i, ax, s, ua, va, w: Math.ceil(b[3 + ua] * 2 * b[8]), h: Math.ceil(b[3 + va] * 2 * b[8]) }); } });
  let x = 0, y = 0, row = 0; const P = 6;
  for (const f of [...faces].sort((a, b) => b.h - a.h)) { if (x + f.w + P * 2 > size[0]) { x = 0; y += row; row = 0; } f.x = x + P; f.y = y + P; x += f.w + P * 2; row = Math.max(row, f.h + P * 2); if (y + row > size[1]) throw new Error("lightmap full " + (y + row)); }
  return { faces, size, used: y + row };
}
/** Corner of a face, su and sv in -1..1 */
export function corner(b, f, su, sv) { const p = [0, 0, 0]; p[f.ax] = f.s * b[3 + f.ax]; p[f.ua] = su * b[3 + f.ua]; p[f.va] = sv * b[3 + f.va]; const a = (b[6] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [b[0] + c * p[0] + s * p[2], b[1] + p[1], b[2] - s * p[0] + c * p[2]]; }
export function normal(b, f) { const n = [0, 0, 0]; n[f.ax] = f.s; const a = (b[6] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [c * n[0] + s * n[2], n[1], -s * n[0] + c * n[2]]; }

/** The one right spot, and the sheet projected from it: a disc with the sentence left bare. All sizes at one metre from the eye. */
export const VIEW = {
  wide: { eye: EYE, tan: 0.344, across: 0.612, half: [0.3, 0.3], at: [0, 0.028], px: 3072, r: 0.285, type: 0.0985 },
  tall: { eye: [0, 1.7, 2.5], tan: 0.43, across: 0.206, half: [0.2, 0.2], at: [0, 0.02], px: 3072, r: 0.187, type: 0.0645 },
};
export const LINES = [1, 2, 1];
export function drawSheet(text, v) {
  const c = document.createElement("canvas"); c.width = c.height = v.px; const x = c.getContext("2d"), k = v.px / (v.half[0] * 2), fs = v.type * k, m = v.px / 2;
  x.fillStyle = "#000"; x.fillRect(0, 0, v.px, v.px); x.fillStyle = "#fff"; x.beginPath(); x.arc(m, m, v.r * k, 0, 7); x.fill(); // red: paint, green: the disc with its letters
  x.font = `640 ${fs}px "Archivo Variable"`; x.letterSpacing = `${-0.022 * fs}px`; x.wordSpacing = `${0.09 * fs}px`; x.fontKerning = "normal"; x.fillStyle = "#0f0";
  const w = text.split(" "); let i = 0; const lines = LINES.map((n) => w.slice(i, (i += n)).join(" ")), lead = fs * 0.98, cap = fs * 0.69, wide = Math.max(...lines.map((l) => x.measureText(l).width)), top = m - (cap + lead * (lines.length - 1)) / 2 + cap;
  lines.forEach((l, n) => x.fillText(l, m - wide / 2 + (n === 1 ? fs * 0.005 : 0), top + n * lead)); return c;
}
