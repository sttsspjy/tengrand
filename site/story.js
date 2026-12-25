// The order of the page. u: the part of each world's own timeline that is played; len: length in screen heights for one unit of u.
export const SCENES = [
  { id: "hero", world: "crowd", u: [0, 0.55], len: 1.7 },
  { id: "quote", world: "pins", u: [0.02, 0.92], len: 4 },
  { id: "about", world: "crowd", u: [2.32, 2.8], len: 2 },
  { id: "skills", world: "paper", u: [3.1, 3.9], len: 4.4 },
  { id: "projects", world: "crowd", u: [4.085, 4.93], len: 8.6 },
  { id: "contact", world: "cord", u: [5.46, 6], len: 1.6 },
];
// join: name of the move between a scene and the next one; len in screen heights.
export const JOINS = [["turntable", 1.4], ["silk", 1.3], ["fold", 1.4], ["shutter", 1.2], ["dusk", 1.5]];

export const SEGMENTS = [];
let y = 0;
SCENES.forEach((s, k) => {
  SEGMENTS.push({ type: "scene", k, id: s.id, world: s.world, a: y, b: (y += s.len * (s.u[1] - s.u[0])), u0: s.u[0], u1: s.u[1] });
  const j = JOINS[k];
  if (j) SEGMENTS.push({ type: "join", k, id: j[0], world: s.world, next: SCENES[k + 1].world, a: y, b: (y += j[1]), ua: s.u[1], ub: SCENES[k + 1].u[0] });
});
export const TOTAL = y; // screen heights of scrolling
