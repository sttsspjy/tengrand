// DOM camera: maps scroll to the story position, damps it, writes the shared scene state the sculpture reads,
// and drives the DOM layers that depend on it (perspective content planes, the hero name's exit, HUD, palette).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { chapters } from "@/content/profile";
import { scene, lenisRef, HINTS, WHEEL_FROM, WHEEL_TO } from "./state";
import { ACID_U, PROJECT_COUNT, SKILL_GROUPS, U, actOf, clamp01, smooth } from "./story";

const CHAPTERS = [chapters.intro, chapters.about, chapters.skills, chapters.work, chapters.contact];
const TAU = Math.PI * 2;

// Same query as the stacked layout in monolith.module.css.
const STACKED = "(max-width: 999px), (max-aspect-ratio: 11/10)";
const NARROW = "(max-width: 759px)";

// Story range in which each form's interaction applies, and its hint may show:
// 0 swoop/column · 1 deck, until its last group opens · 2 wheel · 3 ring.
const HINT_SPAN: [number, number][] = [
  [U.hero, U.close],
  [2.85, U.skills + (SKILL_GROUPS - 1) / SKILL_GROUPS],
  [WHEEL_FROM, WHEEL_TO],
  [ACID_U, U.end + 1],
];
const hintOf = (u: number) => HINT_SPAN.findIndex(([a, b]) => u >= a && u < b);

// Story positions the sculpture rests at; with reduced motion the story steps between them.
const REST = [U.hero, U.about, U.skills, U.skillsEnd, U.projects, U.projectsEnd, U.contact, U.end];
const restOf = (u: number) => {
  let best = REST[0];
  for (const r of REST) if (Math.abs(u - r) < Math.abs(u - best)) best = r;
  return best;
};

// Damping rate (1/s) of the story position while it is close to the scroll position; the rate grows with the cube of
// the gap, and the gap itself never exceeds MAX_LAG story units.
const DAMP = 6.5;
const DAMP_KNEE = 0.3;
const MAX_LAG = 0.5;

// Story position by which the hero name has sunk back behind its masks and the hero hint has faded.
const NAME_OUT = 0.33;

// Share of the viewport height, at the top and at the bottom, in which a content plane tilts.
const EDGE = 0.2;

type Plane = {
  el: HTMLElement;
  st: ScrollTrigger;
  ax: number;
  ay: number;
  az: number;
  dz: number;
  last: string;
};

const num = (el: HTMLElement, k: string, d = 0) => {
  const v = el.dataset[k];
  return v === undefined ? d : parseFloat(v);
};

export function startDirector(root: HTMLElement) {
  const reduce = scene.reduced;
  const q = <T extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
  const one = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);

  // ── layout flags, kept current across resizes and rotation ──
  const mqStacked = window.matchMedia(STACKED);
  const mqNarrow = window.matchMedia(NARROW);
  const mqTouch = window.matchMedia("(hover: none)");
  let touch = mqTouch.matches;
  const flags = () => {
    scene.stacked = mqStacked.matches;
    scene.narrow = mqNarrow.matches;
    touch = mqTouch.matches;
  };
  flags();
  const queries = [mqStacked, mqNarrow, mqTouch];
  for (const m of queries) m.addEventListener("change", flags);

  // ── story marks (scroll px → u) ──
  const spreads = q<HTMLElement>("[data-spread]");
  const exitProbe = one<HTMLElement>("[data-skill-exit]");
  const pinnedHead = one<HTMLElement>("[data-skill-stage] > h2");
  const stAbout = ScrollTrigger.create({ trigger: "#about", start: "top 12%" });
  // Stacked: the Skills heading sits above the spacer, so the column starts closing once that heading has left.
  const stClose = ScrollTrigger.create({ trigger: "#mn-close", start: () => (mqStacked.matches ? "top 12%" : "top 50%") });
  const stSkills = ScrollTrigger.create({ trigger: "[data-skill-scroll]", start: "top top", end: "bottom bottom" });
  const stSpreads = spreads.map((el) => ScrollTrigger.create({ trigger: el, start: "center center" }));
  const stContact = ScrollTrigger.create({ trigger: "#contact", start: "top 12%" });
  // Chapter heads: each fires when its section heading enters the viewport. The pinned Skills heading is measured
  // through its unpinned scroller (the stage's top padding below the scroller's top).
  const stHeads = ["#about", "#skills", "#projects", "#contact"].map((sel) =>
    ScrollTrigger.create({ trigger: `${sel} [data-head]`, start: "top bottom" })
  );
  const stStageHead = ScrollTrigger.create({ trigger: "[data-skill-scroll]", start: "top+=64 bottom" });
  // Reduced motion: the static skills list reaches the sculpture once its top is three quarters down the viewport.
  const stList = ScrollTrigger.create({ trigger: "[data-skill-list]", start: "top 75%" });
  const debug = new URLSearchParams(window.location.search).has("debug");
  let marks: [number, number][] = [];
  let centres: number[] = []; // scroll position at which each project spread is centred
  let heads: number[] = []; // scroll position at which each chapter's heading enters the viewport
  let pitch = 1; // mean scroll distance between neighbouring spreads' centres
  let exit = 0; // stacked: scroll length at the end of the Skills stage in which its text fades before it unpins
  let maxY = 1;
  let vh = window.innerHeight;
  const build = () => {
    maxY = ScrollTrigger.maxScroll(window);
    vh = window.innerHeight;
    exit = exitProbe ? exitProbe.offsetHeight : 0;
    centres = stSpreads.map((s) => s.start);
    heads = stHeads.map((s) => s.start);
    if (pinnedHead && pinnedHead.offsetParent) heads[1] = stStageHead.start;
    const n = centres.length;
    const skillsEnd = Math.max(stSkills.start, stSkills.end - exit);
    const first = n ? centres[0] : Math.max(skillsEnd, stContact.start - vh);
    const last = n ? centres[n - 1] : first;
    pitch = Math.max(1, n > 1 ? (last - first) / (n - 1) : n === 1 ? spreads[0].offsetHeight : vh);
    scene.pitch = pitch;
    const raw: [number, number][] = [
      [0, U.hero],
      [stAbout.start, U.about],
      [stClose.start, U.close],
      [stSkills.start, U.skills],
      [skillsEnd, U.skillsEnd],
      [first, U.projects],
      [last, U.projectsEnd],
      [stContact.start, U.contact],
      [maxY, U.end],
    ];
    for (let i = 1; i < raw.length; i++) raw[i][0] = Math.max(raw[i][0], raw[i - 1][0]);
    marks = raw;
    if (debug) {
      const w = window as unknown as { __mnMarks?: [number, number][]; __mnScene?: typeof scene };
      w.__mnMarks = raw;
      w.__mnScene = scene;
    }
  };
  build();
  ScrollTrigger.addEventListener("refresh", build);

  const uAt = (y: number) => {
    if (y <= marks[0][0]) return U.hero;
    for (let i = 1; i < marks.length; i++) {
      const [y1, u1] = marks[i];
      if (y < y1) {
        const [y0, u0] = marks[i - 1];
        return u0 + ((u1 - u0) * (y - y0)) / Math.max(1, y1 - y0);
      }
    }
    return U.end;
  };
  // Float project index at a scroll position: k exactly where spread k is centred, clamped to the end spreads.
  const projectAt = (y: number) => {
    const n = centres.length;
    if (n < 2 || y <= centres[0]) return 0;
    for (let k = 1; k < n; k++) {
      if (y < centres[k]) return k - 1 + (y - centres[k - 1]) / Math.max(1, centres[k] - centres[k - 1]);
    }
    return n - 1;
  };
  // The same index continued past both ends at the end spreads' own spacing, so the wheel keeps rolling at page speed.
  const turnAt = (y: number) => {
    const n = centres.length;
    if (!n) return 0;
    if (y < centres[0]) return (y - centres[0]) / (n > 1 ? Math.max(1, centres[1] - centres[0]) : pitch);
    if (y > centres[n - 1])
      return n - 1 + (y - centres[n - 1]) / (n > 1 ? Math.max(1, centres[n - 1] - centres[n - 2]) : pitch);
    return projectAt(y);
  };

  // Scroll position a nav jump to a section lands on: Skills where its stage pins (all titles and the first group in
  // view); Projects on a stacked layout where the first spread is centred; otherwise the section's heading a tenth of
  // the viewport below the top.
  const landing = (id: string) => {
    const i = ["about", "skills", "projects", "contact"].indexOf(id);
    let y = 0;
    if (i === 1 && !reduce) y = stSkills.start;
    else if (i === 2 && scene.stacked && centres.length) y = centres[0];
    else if (i >= 0) y = heads[i] + vh * 0.9;
    return Math.max(0, Math.min(maxY, Math.round(y)));
  };

  // ── content planes ──
  const planes: Plane[] = q<HTMLElement>("[data-plane]").map((el) => ({
    el,
    st: ScrollTrigger.create({ trigger: el, start: "top bottom", end: "bottom top" }),
    ax: num(el, "ax"),
    ay: num(el, "ay"),
    az: num(el, "az"),
    dz: num(el, "dz", 160),
    last: "none",
  }));
  // ScrollTrigger measures bounding boxes, so planes are flattened while it measures.
  const flatten = () => {
    for (const p of planes) {
      p.el.style.transform = "none";
      p.el.style.willChange = "";
      p.last = "none";
    }
  };
  ScrollTrigger.addEventListener("refreshInit", flatten);

  const name = one<HTMLElement>("[data-name]");
  const letters = q<HTMLElement>("[data-letter]");
  const heroHint = one<HTMLElement>("[data-hero-hint]");
  const skillList = one<HTMLElement>("[data-skill-list]");
  const hudChapter = one<HTMLElement>("[data-hud-chapter]");
  const hudHint = one<HTMLElement>("[data-hud-hint]");
  const hudBar = one<HTMLElement>("[data-hud-bar]");

  let cu = -1;
  let act = 0;
  let hint = -2; // form whose span the story is in; -1 between spans
  let hintSeen = -1; // form whose hint was shown last
  let chapter = -1;
  let lean = 0;
  let tpx = 0;
  let tpy = 0;
  let heroFlag = false;
  let dimFlag = false;
  let lastOut = -1;
  let lastBar = "";
  let lastFade = 1;

  const tick = (_t: number, dtMs: number) => {
    const dt = Math.min(dtMs / 1000, 0.05);
    const y = window.scrollY;
    const raw = uAt(y);
    const u = reduce ? restOf(raw) : raw;
    scene.u = u;
    if (cu < 0 || reduce) cu = u;
    else {
      const gap = Math.abs(u - cu);
      cu += (u - cu) * (1 - Math.exp(-dt * DAMP * (1 + Math.pow(gap / DAMP_KNEE, 3))));
      if (u - cu > MAX_LAG) cu = u - MAX_LAG;
      else if (cu - u > MAX_LAG) cu = u + MAX_LAG;
      if (Math.abs(cu - u) < 0.0004) cu = u;
    }
    scene.cu = cu;

    // Skill group and project: floats that follow the damped position; whole numbers under reduced motion.
    const sk = (((reduce ? raw : cu) - U.skills) / (U.skillsEnd - U.skills)) * SKILL_GROUPS - 0.5;
    const skill = Math.max(0, Math.min(SKILL_GROUPS - 1, sk));
    const turns = TAU / Math.max(1, PROJECT_COUNT);
    if (reduce) {
      scene.skill = Math.round(skill);
      scene.project = Math.round(projectAt(y));
      scene.roll = scene.project * turns;
    } else {
      scene.skill = skill;
      // The damped position mapped back to scroll px keeps the index exact for spreads of unequal height.
      const c0 = centres.length ? centres[0] : 0;
      const c1 = centres.length ? centres[centres.length - 1] : 0;
      const span = clamp01((cu - U.projects) / (U.projectsEnd - U.projects));
      scene.project = Math.max(0, Math.min(PROJECT_COUNT - 1, projectAt(c0 + span * (c1 - c0))));
      // Geared to the scroll position the DOM is painted at, so the rim and the text move together.
      scene.roll = turnAt(y) * turns;
    }

    // Reduced motion on a stacked layout: the static skills list scrolls across the sculpture, so it fades back from
    // the moment the list reaches it until the story steps on to Projects.
    const dim = reduce && scene.stacked && y >= stList.start && cu < 4.5;
    if (dim !== dimFlag) {
      dimFlag = dim;
      root.toggleAttribute("data-dim", dim);
    }
    const inHero = cu < 0.42;
    if (inHero !== heroFlag) {
      heroFlag = inHero;
      root.toggleAttribute("data-hero", inHero);
    }
    const a = actOf(cu);
    if (a !== act) {
      act = a;
      root.dataset.act = String(a);
      scene.act = a;
    }
    // A hint shows for a few seconds when the story enters a form's span from another form, and goes when it leaves.
    // The hero carries its own copy of the first one.
    const h = reduce ? -1 : hintOf(cu);
    if (h !== hint) {
      if (hint === -2 && inHero) hintSeen = 0;
      hint = h;
      if (hudHint) {
        hudHint.classList.remove("mn-hint");
        if (h >= 0 && h !== hintSeen) {
          hintSeen = h;
          hudHint.textContent = HINTS[h][touch ? 1 : 0];
          void hudHint.offsetWidth;
          hudHint.classList.add("mn-hint");
        }
      }
    }
    let ch = 0;
    for (let i = 0; i < heads.length; i++) if (y >= heads[i]) ch = i + 1;
    if (ch !== chapter) {
      chapter = ch;
      if (hudChapter) hudChapter.textContent = CHAPTERS[ch];
    }
    // The bar follows the scroll itself under reduced motion, where the story position only steps.
    const bar = ((reduce ? raw : cu) / U.end).toFixed(4);
    if (bar !== lastBar) {
      lastBar = bar;
      if (hudBar) hudBar.style.transform = `scaleX(${bar})`;
    }
    if (reduce) return;

    // Stacked: the stage's text fades out over the first 60% of the exit length, before the stage unpins.
    const fade = exit > 0 ? 1 - clamp01((y - (stSkills.end - exit)) / (exit * 0.6)) : 1;
    if (fade !== lastFade && skillList) {
      lastFade = fade;
      skillList.style.opacity = fade === 1 ? "" : fade.toFixed(3);
      skillList.style.visibility = fade === 0 ? "hidden" : "";
    }

    // velocity lean + pointer tilt, both scaled by the plane's own tilt amount so a flat plane stays flat
    const v = lenisRef.current?.velocity ?? 0;
    lean += (Math.max(-4, Math.min(4, v * 0.07)) - lean) * (1 - Math.exp(-dt * 5));
    tpx += (scene.px - tpx) * (1 - Math.exp(-dt * 3));
    tpy += (scene.py - tpy) * (1 - Math.exp(-dt * 3));

    const amp = scene.narrow ? 0.55 : 1;
    const zone = EDGE * vh;
    for (const p of planes) {
      // e: +1 entering at the bottom edge → 0 across the middle of the viewport → −1 leaving at the top edge.
      // A plane that can never rise out of the bottom zone flattens at its highest reachable position instead.
      // One that rests inside the top zone at scroll 0 starts leaving from that rest position.
      const top = p.st.start + vh - y;
      const bottom = p.st.end - y;
      const flatTop = Math.max(vh - zone, p.st.start + vh - maxY);
      const out = Math.min(zone, p.st.end);
      const e = top > flatTop ? smooth((top - flatTop) / zone) : bottom < out ? -smooth((out - bottom) / out) : 0;
      let str = "none";
      if (e !== 0) {
        const k = Math.abs(e);
        const rx = (p.ax * e + (lean - tpy * 0.6) * k) * amp;
        const ry = (p.ay * e + tpx * 0.8 * k) * amp;
        const rz = p.az * e * amp;
        const z = -p.dz * k * amp;
        str = `perspective(1600px) translate3d(0,0,${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
      }
      if (str !== p.last) {
        // The plane is its own compositor layer only while it tilts.
        if (p.last === "none") p.el.style.willChange = "transform";
        else if (str === "none") p.el.style.willChange = "";
        p.el.style.transform = str;
        p.last = str;
      }
    }

    // Hero exit: each letter sinks back behind its mask, the middle ones first, and the hint fades with them.
    const hx = clamp01(raw / NAME_OUT);
    if (hx === lastOut) return;
    lastOut = hx;
    name?.toggleAttribute("data-exit", hx > 0 && hx < 1);
    const mid = (letters.length - 1) / 2;
    for (let k = 0; k < letters.length; k++) {
      const p = smooth(hx * 1.4 - (Math.abs(k - mid) / Math.max(1, mid)) * 0.4);
      letters[k].style.translate = p > 0 ? `0 ${(p * 108).toFixed(1)}%` : "";
    }
    if (heroHint) heroHint.style.opacity = hx > 0 ? (1 - smooth(hx * 1.4)).toFixed(3) : "";
  };

  gsap.ticker.add(tick);
  const stop = () => {
    gsap.ticker.remove(tick);
    for (const m of queries) m.removeEventListener("change", flags);
    ScrollTrigger.removeEventListener("refresh", build);
    ScrollTrigger.removeEventListener("refreshInit", flatten);
    for (const s of [stAbout, stClose, stSkills, stContact, stStageHead, stList, ...stSpreads, ...stHeads]) s.kill();
    for (const p of planes) p.st.kill();
  };
  return { stop, landing };
}
