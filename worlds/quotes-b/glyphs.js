// Letters set in tiles, drawn by hand for the dominoes. First number: how many rows the glyph starts below the ascender line.
// wide: nine tiles to the x height. narrow: fewer across, for a phone.
const rep = (s, n) => Array(n).fill(s);
export const wide = {
  x: 9, up: 3, down: 3, gap: 2, space: 6,
  M: [0, "##.......##", "###.....###", "####...####", "#####.#####", "##.#####.##", "##..###..##", "##...#...##", ...rep("##.......##", 5)],
  a: [3, ".#####.", "#######", ".....##", ".######", "#######", "##...##", "##...##", "#######", ".###.##"],
  e: [3, "..####..", ".######.", "##....##", "##....##", "########", "########", "##......", "#######.", ".######."],
  g: [3, ".###.##", "#######", ...rep("##...##", 5), "#######", ".###.##", ".....##", "#######", ".#####."],
  h: [0, ...rep("##......", 3), "##.###..", "#######.", "###..###", ...rep("##....##", 6)],
  i: [0, "##", "##", "..", ...rep("##", 9)],
  m: [3, "##.###..###.", "############", "###..###..##", ...rep("##...##...##", 6)],
  n: [3, "##.###..", "#######.", "###..###", ...rep("##....##", 6)],
  o: [3, "..####..", ".######.", "###..###", ...rep("##....##", 3), "###..###", ".######.", "..####.."],
  s: [3, ".#####.", "#######", "##.....", "#####..", ".#####.", "..#####", ".....##", "#######", ".#####."],
  t: [0, ".##..", ".##..", ".##..", "#####", "#####", ...rep(".##..", 5), ".####", "..###"],
  ".": [10, "##", "##"],
};
export const narrow = {
  x: 10, up: 4, down: 3, gap: 1, space: 4,
  M: [0, "##....##", "###..###", "########", "########", "##.##.##", "##.##.##", ...rep("##....##", 8)],
  a: [4, ".####.", "######", "....##", "....##", ".#####", "######", "##..##", "##..##", "######", ".#####"],
  e: [4, ".####.", "######", "##..##", "##..##", "######", "######", "##....", "##....", "######", ".#####"],
  g: [4, ".#####", "######", ...rep("##..##", 6), "######", ".#####", "....##", "######", "#####."],
  h: [0, ...rep("##....", 4), "#####.", "######", ...rep("##..##", 8)],
  i: [0, "##", "##", "..", "..", ...rep("##", 10)],
  m: [4, "#########.", "##########", ...rep("##..##..##", 8)],
  n: [4, "#####.", "######", ...rep("##..##", 8)],
  o: [4, ".####.", "######", ...rep("##..##", 6), "######", ".####."],
  s: [4, ".####", "#####", "##...", "###..", ".###.", ".###.", "..###", "...##", "#####", "####."],
  t: [0, ".##.", ".##.", ".##.", ".##.", "####", "####", ...rep(".##.", 6), ".###", "..##"],
  ".": [12, "##", "##"],
};
// Lines of text to a grid of tiles: { w, h, on(column, row) }
export function setTiles(lines, face, pitch) {
  const cells = new Set(); let w = 0;
  lines.forEach((line, li) => { let x = 0; for (const c of line) { if (c === " ") { x += face.space - face.gap; continue; } const [top, ...rows] = face[c]; rows.forEach((row, r) => [...row].forEach((q, k) => q === "#" && cells.add((x + k) + "," + (li * pitch + top + r)))); x += rows[0].length + face.gap; } w = Math.max(w, x - face.gap); });
  return { w, h: (lines.length - 1) * pitch + face.up + face.x + face.down, on: (c, r) => cells.has(c + "," + r) };
}

// Letters as single strokes for the matches: straight lines and arcs, x height 1, y up. Matches are set along them at an even distance.
const line = (...p) => p, arc = (cx, cy, rx, ry, a0, a1) => Array.from({ length: 41 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / 40) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const bowl = arc(0.52, 0.5, 0.52, 0.5, 40, 320), stem = (x, a, b) => line([x, a], [x, b]); // the bowl meets its stem at two points instead of running along it
const ASC = 1.46;
const strokes = {
  D: [1.06, [[0, 1.40], [0.34, 1.40], ...arc(0.38, 0.70, 0.68, 0.70, 90, -90), [0.34, 0], [0, 0]], line([0, 1.40], [0, 0])],
  a: [0.92, stem(0.92, 1, 0), bowl], d: [0.92, stem(0.92, ASC, 0), bowl],
  e: [1.00, [[0.02, 0.54], [0.98, 0.54], ...arc(0.50, 0.5, 0.50, 0.5, 12, 304)]],
  g: [0.92, [[0.92, 1], ...arc(0.47, -0.08, 0.45, 0.37, 0, -146)], bowl],
  h: [0.86, stem(0, ASC, 0), [...arc(0.43, 0.57, 0.43, 0.43, 158, 0), [0.86, 0]]],
  i: [0, stem(0, 1, 0), [[0, 1.40]]], k: [0.80, stem(0, ASC, 0), line([0.72, 1], [0.15, 0.48]), line([0.34, 0.65], [0.80, 0])], l: [0, stem(0, ASC, 0)],
  n: [0.86, stem(0, 1, 0), [...arc(0.43, 0.57, 0.43, 0.43, 158, 0), [0.86, 0]]],
  o: [1.02, arc(0.51, 0.5, 0.51, 0.5, 90, 450)], p: [0.92, stem(0, 1, -0.45), bowl.map(([x, y]) => [0.92 - x, y])],
  r: [0.52, stem(0, 1, 0), arc(0.43, 0.57, 0.43, 0.43, 158, 68)],
  s: [0.80, [...arc(0.40, 0.750, 0.37, 0.250, 24, 265), ...arc(0.40, 0.250, 0.40, 0.250, 82, -156)]],
  t: [0.56, [[0.20, 1.38], [0.20, 0.30], ...arc(0.46, 0.27, 0.26, 0.27, 180, 285)], line([-0.04, 1], [0.56, 1])],
  u: [0.86, stem(0.86, 1, 0), [[0, 1], ...arc(0.43, 0.43, 0.43, 0.43, 180, 340)]],
  w: [1.36, line([0, 1], [0.34, 0], [0.68, 1], [1.02, 0], [1.36, 1])], ".": [0, [[0, 0]]],
};
// Points along the lines of text, all "step" apart: [x, y down, line]. The block is centred. sy stretches the letters upwards.
export function plant(lines, { step, pitch, sy = 1, gap = 0.44, space = 0.66 }) {
  const out = []; let W = 0;
  lines.forEach((text, li) => { let x = 0; for (const c of text) { if (c === " ") { x += space; continue; } const [w, ...raw] = strokes[c], paths = raw.map((p) => p.map(([a, b]) => [a, b * sy])), own = [];
    for (const p of paths) { let L = 0; const at = [0]; for (let i = 1; i < p.length; i++) at.push((L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))); const n = Math.max(1, Math.round(L / step));
      for (let k = 0; k <= n; k++) { const s = (L * k) / n; let i = 1; while (i < p.length - 1 && at[i] < s) i++; const f = p.length > 1 ? (s - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]) : 0, q = p.length > 1 ? [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f] : p[0]; if (own.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > step * 0.66)) own.push(q); if (p.length < 2) break; } }
    for (const q of own) out.push([x + q[0], li * pitch - q[1], li]); x += w + gap; } W = Math.max(W, x - gap); });
  const top = -ASC * sy, h = (lines.length - 1) * pitch - top; return { w: W, h, dots: out.map(([x, y, l]) => [x - W / 2, y - top - h / 2, l]) };
}
