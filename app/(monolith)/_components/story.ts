// Story contract shared by the DOM director (writes) and the WebGL sculpture (reads).
// The story position u runs 0..8 and is a piecewise-linear function of scroll, built by the director.
import { capabilities, projects } from "@/content/profile";

export const U = {
  hero: 0, // top of the page: the open swoop
  about: 1, // About settled: the twisted column
  close: 2, // column starts closing into the block
  skills: 3, // block shut and in place; the Skills stage starts
  skillsEnd: 4, // Skills stage ends; the block starts rolling up into the wheel
  projects: 5, // first project centred; wheel fully formed
  projectsEnd: 6, // last project centred; the wheel starts shrinking into the ring
  contact: 7, // ring formed, acid flood complete
  end: 8, // bottom of the page
} as const;

export const SKILL_GROUPS = capabilities.length;
export const SKILL_ITEMS = capabilities.map((c) => c.items.length);
export const PROJECT_COUNT = projects.length;

// u at which fixed chrome (nav, HUD, grid lines) switches from the paper palette to the acid palette.
export const ACID_U = 6.6;
// 1 = paper, 2 = acid.
export const actOf = (u: number): 1 | 2 => (u < ACID_U ? 1 : 2);

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
export const ramp = (u: number, a: number, b: number) => smooth((u - a) / (b - a));
