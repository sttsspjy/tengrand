// Shared mutable scroll/pointer/interaction state read by the WebGL loop and the DOM camera. Never React state.
export const scene = {
  u: 0, // story position from scroll, 0..8 (see story.ts U)
  cu: 0, // damped story position (written by the DOM loop, read by everything visual)
  act: 1,
  skill: 0, // focused skill group as a float 0..SKILL_GROUPS-1 (written by the director)
  skillHover: -1, // skill group under the pointer in the list, or -1 (written by the Skills section)
  project: 0, // focused project as a float 0..PROJECT_COUNT-1 (written by the director)
  roll: 0, // wheel roll in radians, unclamped; one project = 2π/PROJECT_COUNT (written by the director)
  pitch: 0, // CSS px of scroll between two neighbouring project spreads' centres; 0 until measured (written by the director)
  stacked: false, // true when Skills/Projects put the object in a band across the top with text below (written by the director)
  px: 0, // pointer -1..1
  py: 0,
  mx: -1e4, // pointer in CSS px (−1e4 = outside)
  my: -1e4,
  dragging: false,
  dragDX: 0, // px accumulated since the last rendered frame
  dragDY: 0,
  strikes: [] as { x: number; y: number; amp: number }[], // queued screen-space strikes
  introAt: -1, // performance.now() when the sculpture should assemble; -1 = not yet
  reduced: false,
  narrow: false,
  lastInput: 0, // performance.now() of the last pointer interaction
  settled: false, // set by the render loop: nothing left to animate
  seen: { cu: -1, px: -9, py: -9 }, // inputs as of the last rendered frame
  // Outputs written by the render loop.
  out: {
    roll: 0, // camera roll (radians) incl. barrel spin
    over: false, // pointer is over a slat
    floodX: 0.5, // screen uv of the active colour flood centre
    floodY: 0.5,
    camY: 0,
  },
  onOver: null as null | ((over: boolean) => void),
};

// Story range in which the sculpture is the wheel and a mouse drag on it scrolls the page.
export const WHEEL_FROM = 4.6;
export const WHEEL_TO = 6.4;

// One interaction hint per sculpture form: [pointer, touch]. 0 swoop/column · 1 Skills deck · 2 Projects wheel · 3 Contact ring.
export const HINTS: Record<number, [string, string]> = {
  0: ["Drag to turn, click to strike", "Swipe to turn, tap to strike"],
  1: ["Scroll to open the deck", "Scroll to open the deck"],
  2: ["Drag the wheel to scroll", "Scroll to turn the wheel"],
  3: ["Drag to spin the ring", "Swipe to spin the ring"],
};

export const lenisRef: {
  current: { scrollTo: (t: string | number | HTMLElement, o?: object) => void; velocity: number } | null;
} = {
  current: null,
};

const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Scrolls the page to y, easing in and out over a time that grows with the distance (0.7 s plus 0.16 s per screen,
// at most 2.4 s). Without Lenis (reduced motion) it jumps.
export function glideTo(y: number) {
  const lenis = lenisRef.current;
  if (!lenis) {
    window.scrollTo(0, y);
    return;
  }
  const screens = Math.abs(y - window.scrollY) / window.innerHeight;
  lenis.scrollTo(y, { duration: Math.min(2.4, 0.7 + 0.16 * screens), easing: inOut });
}
