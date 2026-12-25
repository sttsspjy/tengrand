// The order of the page. u: the part of each world's own timeline that is played; len: length in screen heights for one unit of u.
// way: the same as a list of stretches [to this u, screen heights, fastest screen heights per second].
const MOVE = 0.4, STAY = 1.1;
export const SCENES = [
  { id: "hero", world: "crowd", u: [0, 0.55], len: 1.7 },
  { id: "quote", world: "pins", u: [0.02, 0.92], len: 4 },
  { id: "about", world: "crowd", u: [2.32, 2.8], len: 2 },
  { id: "skills", world: "paper", u: [3.1, 3.9], way: [[3.9, 4.8, 1]] },
  { id: "projects", world: "crowd", u: [4.085, 5.48], way: [[4.27, 1.6, STAY], [4.36, 1.15, MOVE], [4.5, 1.2, STAY], [4.585, 1.15, MOVE], [4.71, 1.15, STAY], [4.812, 1.25, MOVE], [4.935, 1.7, 0.6], [5.2, 2.6, 0.5], [5.3, 0.95, 0.5], [5.48, 1.55, 0.5]] },
  { id: "contact", world: "cord", u: [5.46, 6], way: [[5.62, 0.8, 0.85], [6, 0.6, 1.1]] },
];
// join: name of the move between a scene and the next one; len in screen heights; on: the first scene keeps playing up to this u during the first half; from: the second one plays from this u during the second half.
export const JOINS = [["turntable", 1.4], ["silk", 1.3], ["fold", 1.4], ["shutter", 1.2], ["dusk", 1.6, 5.665, 5.3]];

export const SEGMENTS = [];
let y = 0;
SCENES.forEach((s, k) => {
  const way = s.way ?? [[s.u[1], s.len * (s.u[1] - s.u[0]), 1.3]], a = y, knots = []; let u = s.u[0];
  for (const [to, len, top] of way) { knots.push({ a: y, b: (y += len), u0: u, u1: to, top }); u = to; }
  SEGMENTS.push({ type: "scene", k, id: s.id, world: s.world, a, b: y, u0: s.u[0], u1: s.u[1], knots });
  const j = JOINS[k];
  if (j) SEGMENTS.push({ type: "join", k, id: j[0], world: s.world, next: SCENES[k + 1].world, a: y, b: (y += j[1]), ua: s.u[1], ub: SCENES[k + 1].u[0], on: j[2], from: j[3] });
});
export const TOTAL = y; // screen heights of scrolling

const knot = (s, p) => s.knots.find((q) => p < q.b) ?? s.knots.at(-1);
// where on the scene's own timeline a page position lies
export const timeAt = (s, p) => { const q = knot(s, p); return q.u0 + (q.u1 - q.u0) * Math.min(1, Math.max(0, (p - q.a) / (q.b - q.a))); };
// the fastest the picture may move there, in screen heights per second
export const topAt = (s, p) => (s.type === "join" ? 0.85 : knot(s, p).top);
