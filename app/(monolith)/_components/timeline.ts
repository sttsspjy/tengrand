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
  { u: U.contact, p: at(O3, -7.6, 0.4, 11.2), t: at(O3, -3.5, -0.6, 0), fogN: 9, fogF: 26 },
  { u: U.end, p: at(O3, -1.0, -2.4, 13.4), t: at(O3, -3.6, -1.9, 0), roll: -0.06, fogN: 9, fogF: 28 },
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
const P_DRIFT: Pose = { R: 1.4, T: 2.0, H: 9.5, tw: 2.6, L: 1.7, off: 0.05, w: 1.1, x: 2.2, y: -0.6, z: -0.6, rx: 0.1, ry: 0, rz: 0.14, s: 1 };
const P_GATE: Pose = { R: 1.75, T: 2.6, H: 9, tw: 0.5, L: 1.5, off: -0.25, w: 1.4, x: 0, y: -1, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };

export const POSE_KEYS: { u: number; p: Pose }[] = [
  { u: U.hero, p: P_HERO },
  { u: U.about, p: P_ABOUT },
  { u: 1.7, p: P_DRIFT },
  { u: U.close, p: P_GATE },
];
export const POSE_FIELDS = Object.keys(P_HERO) as (keyof Pose)[];

// The Block is the helix pose with R 0, T 0, tw 0: every slat pivots on a straight spine and points the same way.
// It is built per viewport from one of these layouts. Lengths are fractions of the stack length.
export type BlockLayout = {
  sx: number; // spine centre on screen, fractions of the viewport
  sy: number;
  spanW: number; // stack length on screen = spanW · width + spanH · height (CSS px)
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
export const BLOCK: { wide: BlockLayout; narrow: BlockLayout } = {
  wide: { sx: 0.83, sy: 0.5, spanW: 0, spanH: 0.66, len: 0.36, wid: 0.13, off: 0.45, rx: 0.556, ry: 0.7, rz: 0.2, th: 0, fan: 1.117 },
  narrow: { sx: 0.53, sy: 0.13, spanW: 0.76, spanH: 0, len: 0.28, wid: 0.1, off: 0.45, rx: 0.5, ry: 0.5, rz: Math.PI / 2, th: -0.6, fan: 1.0 },
};
export const BLOCK_PITCH = 1.06; // spine distance between slats, in slat thicknesses
export const BLOCK_TH = Math.PI; // spine angle the slats settle at when the column closes

// The Wheel: radial blades whose tips lie on a rim geared to the page. Sizes are fractions of the rim radius.
export const WHEEL = {
  rimX: 0.7, // rim's leftmost point, fraction of the viewport width (desktop)
  rail: 34, // narrow: CSS px the rim intrudes from the right edge, measured on the stage plane
  railMax: 54, // narrow: the same for the lengthened focused blades (a blade's far edge projects up to ~10 px further in)
  len: 0.27,
  thick: 0.0085,
  wid: 0.17,
  notch: 0.07, // share of a sector's arc left empty between sectors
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

// Form parameters at story position u. Linear 0..1 progress values are eased (and staggered per slat) by the sculpture.
export function actParams(u: number) {
  return {
    close: clamp01((u - U.close) / 0.66), // column → block
    glaze: ramp(u, 2.7, 2.78), // acid glaze on the broad faces; only switches while the block is shut
    gaps: clamp01((u - 2.78) / 0.14) * (1 - clamp01((u - 4.06) / 0.12)), // the block divides into groups
    fan: clamp01((u - 2.92) / 0.08) * (1 - clamp01((u - U.skillsEnd) / 0.08)), // the focused group may open
    stack: ramp(u, 4.14, 4.42), // block squares up at the rim's 9 o'clock
    bend: ramp(u, 4.36, 4.5), // straight stack → arc on the rim
    unfurl: clamp01((u - 4.44) / 0.52), // stack → wheel
    focus: ramp(u, 4.86, U.projects), // the focused sector may open
    openAll: clamp01((u - U.projectsEnd) / 0.4), // every blade pitches open
    ring: smoother((u - U.projectsEnd) / 0.62), // wheel → ring: hub, radius, plane
    settle: ramp(u, 6.7, U.contact), // blades take the ring's pitch
    flood: ramp(u, 6.42, 6.82), // acid flood radius
    acid: ramp(u, 6.5, 6.86), // lighting turns to the acid room
  };
}
