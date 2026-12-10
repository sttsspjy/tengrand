// Story timeline: camera keys, sculpture poses and form parameters as pure functions of the story position u (story.ts U).
import { U, clamp01, ramp } from "./story";

export type V3 = [number, number, number];

export const PAPER = "#eceae4";
export const ACID = "#e2ff1f";

const at = (o: V3, x: number, y: number, z: number): V3 => [o[0] + x, o[1] + y, o[2] + z];

// Stage camera: held from the close to the end of Projects. The Block and the Wheel are placed in its screen frame.
const STAGE_P: V3 = [0, 1.6, 12.4];
const STAGE_T: V3 = [0, -0.6, 0];
// Ring centre, chosen so the Contact key at u 7 shares the stage camera position: the camera only turns during the ring transit.
export const O3: V3 = at(STAGE_P, 7.6, -0.4, -11.2);

export type Key = {
  u: number;
  p: V3; // camera position
  t: V3; // look-at target
  roll?: number; // tilt around the view axis (radians)
  fogN: number;
  fogF: number;
};

// Keys up to U.close lie on one centripetal spline; later keys are joined by eased straight moves.
export const KEYS: Key[] = [
  { u: 0, p: [0.4, -0.5, 10.6], t: [0.4, 0.05, 0], fogN: 9, fogF: 19 },
  { u: 0.55, p: [-1.6, 1.4, 10.2], t: [1.0, 0, 0], roll: -0.035, fogN: 9, fogF: 20 },
  { u: 1, p: [-2.8, 0.7, 9.6], t: [1.3, 0, 0], roll: -0.05, fogN: 9, fogF: 20 },
  { u: 1.65, p: [-1.4, 1.2, 11.2], t: [0.6, -0.4, 0], roll: -0.02, fogN: 9, fogF: 21 },
  { u: U.close, p: STAGE_P, t: STAGE_T, fogN: 9, fogF: 22 },
  { u: 2.6, p: STAGE_P, t: STAGE_T, fogN: 10, fogF: 40 },
  { u: U.projectsEnd, p: STAGE_P, t: STAGE_T, fogN: 10, fogF: 40 },
  { u: U.contact, p: at(O3, -7.6, 0.4, 11.2), t: at(O3, -3.5, -0.6, 0), fogN: 11, fogF: 40 },
  { u: U.end, p: at(O3, -1.0, -2.4, 13.4), t: at(O3, -3.6, -1.9, 0), roll: -0.06, fogN: 11, fogF: 40 },
];

export type Pose = {
  R: number; // helix radius
  T: number; // turns
  H: number; // spine height
  tw: number; // slat twist across the spine
  L: number; // slat length
  off: number; // slat offset from spine, fraction of L
  w: number; // slat width scale
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
};

const P_HERO: Pose = { R: 3.0, T: 0.7, H: 7, tw: 0.5, L: 2.8, off: 0.1, w: 1, x: -1.0, y: 0, z: 0, rx: 0.85, ry: 0, rz: -0.3, s: 1 };
const P_ABOUT: Pose = { R: 1.15, T: 1.7, H: 10, tw: 4.2, L: 1.9, off: 0.22, w: 1, x: 4.4, y: 0, z: -1, rx: 0.15, ry: 0, rz: 0.3, s: 0.92 };
// The column the close starts from. R · T stays near About's so neighbouring slats keep overlapping along the helix.
const P_GATE: Pose = { R: 1.05, T: 1.8, H: 9.6, tw: 3.0, L: 1.8, off: 0.2, w: 1.05, x: 0.6, y: -0.6, z: 0, rx: 0.06, ry: 0, rz: 0.08, s: 0.95 };

export const POSE_KEYS: { u: number; p: Pose }[] = [
  { u: U.hero, p: P_HERO },
  { u: U.about, p: P_ABOUT },
  { u: U.close, p: P_GATE },
];
export const POSE_FIELDS = Object.keys(P_HERO) as (keyof Pose)[];

// The Block is the helix pose with R 0, T 0, tw 0: every slat pivots on a straight spine and points the same way.
// It is built per viewport from one of these layouts. Lengths are fractions of the stack length.
export type BlockLayout = {
  sx: number; // spine centre on screen, fractions of the viewport
  sy: number;
  spanW: number; // stack length on screen = min(spanW · width, spanH · height) (CSS px)
  spanH: number;
  len: number; // slat length
  wid: number; // slat width
  off: number; // pivot inset from the slat end (0.5 = at the end)
  rx: number; // orientation in the stage camera's frame
  ry: number;
  rz: number;
  th: number; // turn of the slats about the spine, added to BLOCK_TH
  fan: number; // total fan angle of a fully open group (radians)
};
// wide: upright on the right. stacked: lying across a band at the top of the screen.
export const BLOCK: { wide: BlockLayout; stacked: BlockLayout } = {
  wide: { sx: 0.83, sy: 0.5, spanW: 0.62, spanH: 0.66, len: 0.36, wid: 0.13, off: 0.45, rx: 0.556, ry: 0.7, rz: 0.2, th: 0, fan: 1.117 },
  stacked: { sx: 0.53, sy: 0.13, spanW: 0.76, spanH: 0.46, len: 0.28, wid: 0.1, off: 0.45, rx: 0.5, ry: 0.5, rz: Math.PI / 2, th: -0.6, fan: 1.0 },
};
export const BLOCK_TH = Math.PI; // spine angle the slats settle at when the column closes
export const LADDER = 0.25; // extra spacing of the untwisted column before it compresses, in slat thicknesses

// The Wheel: radial blades whose tips lie on a rim geared to the page. Sizes are fractions of the rim radius.
export const WHEEL = {
  rimX: 0.7, // wide: leftmost point of the focused blades, fraction of the viewport width
  dip: 0.26, // stacked: lowest point of the focused blades, fraction of the viewport height
  len: 0.27,
  thick: 0.0085,
  wid: 0.17,
  notch: 0.1, // share of a sector's arc left empty between sectors
  band: 0.4, // share of a sector's blades that pitch open when it is focused
  open: 1.12, // pitch of a focused blade about its long axis (radians)
  grow: 0.3, // extra length of a focused blade
};

export const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
// Ease-out that overshoots 1 by about s·6% before settling.
export const backOut = (t: number, s = 1.7) => {
  const c = clamp01(t) - 1;
  return 1 + (s + 1) * c * c * c + s * c * c;
};
export const smoother = (t: number) => {
  const c = clamp01(t);
  return c * c * c * (c * (6 * c - 15) + 10);
};

export type Act = {
  untwist: number; // helix → parallel, evenly spaced slats
  place: number; // rigid move to the block's place, scale and facing
  compress: number; // spacing → shut block
  glaze: number; // acid glaze on the broad faces; only switches while the block is shut
  gaps: number; // the block divides into groups
  fan: number; // the focused group may open
  stack: number; // block squares up at the rim's focus point
  bend: number; // straight stack → arc on the rim
  unfurl: number; // stack → wheel
  focus: number; // the focused sector may open
  openAll: number; // every blade pitches open
  ring: number; // wheel → ring: hub, radius, plane
  settle: number; // blades take the ring's pitch
  flood: number; // acid flood radius
  room: number; // lighting turns to the acid room
};
export const newAct = (): Act => ({
  untwist: 0, place: 0, compress: 0, glaze: 0, gaps: 0, fan: 0, stack: 0, bend: 0,
  unfurl: 0, focus: 0, openAll: 0, ring: 0, settle: 0, flood: 0, room: 0,
});

// Form parameters at story position u, written into o. Linear 0..1 progress values are eased by the sculpture.
export function actParams(u: number, o: Act) {
  o.untwist = clamp01((u - U.close) / 0.4);
  o.place = clamp01((u - U.close) / 0.44);
  o.compress = clamp01((u - 2.3) / 0.3);
  o.glaze = ramp(u, 2.62, 2.7);
  o.gaps = clamp01((u - 2.7) / 0.14) * (1 - clamp01((u - 4.03) / 0.1));
  o.fan = clamp01((u - 2.9) / 0.08) * (1 - clamp01((u - U.skillsEnd) / 0.05));
  o.stack = ramp(u, 4.12, 4.38);
  o.bend = ramp(u, 4.34, 4.48);
  o.unfurl = clamp01((u - 4.42) / 0.5);
  o.focus = ramp(u, 4.86, U.projects);
  o.openAll = clamp01((u - U.projectsEnd) / 0.4);
  o.ring = smoother((u - U.projectsEnd) / 0.62);
  o.settle = ramp(u, 6.7, U.contact);
  o.flood = ramp(u, 6.42, 6.82);
  o.room = ramp(u, 6.5, 6.86);
  return o;
}
