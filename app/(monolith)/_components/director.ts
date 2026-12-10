// DOM camera: maps scroll to the story position, damps it, writes the shared scene state the sculpture reads,
// and drives the DOM layers that depend on it (perspective content planes, the hero name dolly, HUD, palette).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { chapters } from "@/content/profile";
import { scene, lenisRef, HINTS } from "./state";
import { ACID_U, PROJECT_COUNT, SKILL_GROUPS, U, actOf, clamp01, smooth } from "./story";

const CHAPTERS = [chapters.intro, chapters.about, chapters.skills, chapters.work, chapters.contact];

// Sculpture form at a story position, switching where the next form's interaction starts to apply:
// 0 swoop/column · 1 deck · 2 wheel · 3 ring.
const formOf = (u: number) => (u < 2.85 ? 0 : u < 4.6 ? 1 : u < ACID_U ? 2 : 3);

// Share of the viewport height, at the top and at the bottom, in which a content plane tilts.
const EDGE = 0.2;

type Plane = { el: HTMLElement; st: ScrollTrigger; ax: number; ay: number; az: number; dz: number; last: string };

const num = (el: HTMLElement, k: string, d = 0) => {
  const v = el.dataset[k];
  return v === undefined ? d : parseFloat(v);
};
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 91.7 + k * 13.3) * 43758.5453;
  return x - Math.floor(x);
};

export function startDirector(root: HTMLElement) {
  const reduce = scene.reduced;
  const narrow = window.innerWidth < 760;
  const touch = window.matchMedia("(hover: none)").matches;
  const q = <T extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
  const one = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);

  // ── story marks (scroll px → u) ──
  const stAbout = ScrollTrigger.create({ trigger: "#about", start: "top 12%" });
  const stClose = ScrollTrigger.create({ trigger: "#mn-close", start: "top 50%" });
  const stSkills = ScrollTrigger.create({ trigger: "[data-skill-scroll]", start: "top top", end: "bottom bottom" });
  const stSpreads = q<HTMLElement>("[data-spread]").map((el) =>
    ScrollTrigger.create({ trigger: el, start: "center center" })
  );
  const stContact = ScrollTrigger.create({ trigger: "#contact", start: "top 12%" });
  const stHero = ScrollTrigger.create({ trigger: "#top", start: "top top", end: "bottom top" });
  // Chapter heads: each fires when its section heading (top padding below the section top) enters the viewport.
  const heads = ["#about", "#skills", "#projects", "#contact"].map((sel) => {
    const sec = root.querySelector<HTMLElement>(sel)!;
    return ScrollTrigger.create({
      trigger: sec,
      start: () => `top+=${parseFloat(getComputedStyle(sec).paddingTop) || 0} bottom`,
    });
  });
  const debug = new URLSearchParams(window.location.search).has("debug");
  let marks: [number, number][] = [];
  let centres: number[] = []; // scroll position at which each project spread is centred
  let pitch = 1; // mean scroll distance between consecutive spreads
  let maxY = 1;
  let vh = window.innerHeight;
  const build = () => {
    maxY = ScrollTrigger.maxScroll(window);
    vh = window.innerHeight;
    centres = stSpreads.map((s) => s.start);
    const first = centres[0];
    const last = centres[centres.length - 1];
    pitch = Math.max(1, (last - first) / Math.max(1, centres.length - 1));
    const raw: [number, number][] = [
      [0, U.hero],
      [stAbout.start, U.about],
      [stClose.start, U.close],
      [stSkills.start, U.skills],
      [stSkills.end, U.skillsEnd],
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
  // Float project index at a scroll position: k exactly where spread k is centred.
  const projectAt = (y: number) => {
    const n = centres.length;
    if (n < 2 || y <= centres[0]) return 0;
    for (let k = 1; k < n; k++) {
      if (y < centres[k]) return k - 1 + (y - centres[k - 1]) / Math.max(1, centres[k] - centres[k - 1]);
    }
    return n - 1;
  };

  // ── content planes ──
  const planes: Plane[] = q<HTMLElement>("[data-plane]").map((el) => ({
    el,
    st: ScrollTrigger.create({ trigger: el, start: "top bottom", end: "bottom top" }),
    ax: num(el, "ax"),
    ay: num(el, "ay"),
    az: num(el, "az"),
    dz: num(el, "dz", 160),
    last: "",
  }));
  const dolly = q<HTMLElement>("[data-dolly]");
  // ScrollTrigger measures bounding boxes, so planes are flattened while it measures.
  const flatten = () => {
    for (const p of planes) {
      p.el.style.transform = "none";
      p.last = "none";
    }
  };
  ScrollTrigger.addEventListener("refreshInit", flatten);

  const hudChapter = one<HTMLElement>("[data-hud-chapter]");
  const hudHint = one<HTMLElement>("[data-hud-hint]");
  const hudBar = one<HTMLElement>("[data-hud-bar]");

  const amp = narrow ? 0.55 : 1;
  let cu = -1;
  let act = 0;
  let form = -1;
  let chapter = -1;
  let lean = 0;
  let tpx = 0;
  let tpy = 0;
  let heroFlag = false;
  let dimFlag = false;
  let lastHp = -1;

  const tick = (_t: number, dtMs: number) => {
    const dt = Math.min(dtMs / 1000, 0.05);
    const y = window.scrollY;
    let u = uAt(y);
    if (reduce) {
      // The three transits become cuts.
      if (u > U.close && u < U.skills) u = u < 2.5 ? U.close : U.skills;
      if (u > U.skillsEnd && u < U.projects) u = u < 4.5 ? U.skillsEnd : U.projects;
      if (u > U.projectsEnd && u < U.contact) u = u < 6.5 ? U.projectsEnd : U.contact;
    }
    scene.u = u;
    if (cu < 0 || reduce) cu = u;
    else cu += (u - cu) * (1 - Math.exp(-dt * 6.5));
    if (Math.abs(cu - u) < 0.0004) cu = u;
    scene.cu = cu;
    scene.skill = Math.max(
      0,
      Math.min(SKILL_GROUPS - 1, ((cu - U.skills) / (U.skillsEnd - U.skills)) * SKILL_GROUPS - 0.5)
    );
    // The damped position mapped back to scroll px keeps the index exact for spreads of unequal height.
    const c0 = centres[0];
    const c1 = centres[centres.length - 1];
    const span = clamp01((cu - U.projects) / (U.projectsEnd - U.projects));
    scene.project = Math.max(0, Math.min(PROJECT_COUNT - 1, projectAt(c0 + span * (c1 - c0))));
    // Geared to the scroll position the DOM is painted at, so the rim and the text move together.
    scene.roll = ((y - c0) * Math.PI * 2) / (PROJECT_COUNT * pitch);

    // Reduced motion on a narrow screen: the static skills list scrolls across the sculpture's band, so it fades back.
    const dim = reduce && narrow && cu > 2.5 && cu < 4.5;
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
    // The hint shows for a few seconds each time the sculpture takes a new form; the hero carries its own copy.
    const f = formOf(cu);
    if (f !== form) {
      const first = form < 0;
      form = f;
      if (hudHint && !(first && inHero)) {
        hudHint.textContent = HINTS[f][touch ? 1 : 0];
        hudHint.classList.remove("mn-hint");
        void hudHint.offsetWidth;
        hudHint.classList.add("mn-hint");
      }
    }
    let ch = 0;
    heads.forEach((h, i) => {
      if (y >= h.start) ch = i + 1;
    });
    if (ch !== chapter) {
      chapter = ch;
      if (hudChapter) hudChapter.textContent = CHAPTERS[ch];
    }
    if (hudBar) hudBar.style.transform = `scaleX(${(cu / U.end).toFixed(4)})`;
    if (reduce) return;

    // velocity lean + pointer tilt, both scaled by the plane's own tilt amount so a flat plane stays flat
    const v = lenisRef.current?.velocity ?? 0;
    lean += (Math.max(-4, Math.min(4, v * 0.07)) - lean) * (1 - Math.exp(-dt * 5));
    tpx += (scene.px - tpx) * (1 - Math.exp(-dt * 3));
    tpy += (scene.py - tpy) * (1 - Math.exp(-dt * 3));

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
        p.el.style.transform = str;
        p.last = str;
      }
    }

    // hero name: the camera dollies through the letters as the hero leaves
    const hp = stHero.progress;
    if (hp === lastHp) return;
    lastHp = hp;
    dolly.forEach((el, k) => {
      const r = rnd(k, 1);
      const off = k - (dolly.length - 1) / 2;
      const z = hp * (260 + 1100 * r);
      el.style.transform =
        hp < 0.001
          ? ""
          : `perspective(900px) translate3d(${(off * hp * 90).toFixed(1)}px, ${(-hp * (120 + r * 260)).toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(off * hp * 9).toFixed(2)}deg)`;
      el.style.opacity = String(1 - smooth(hp * 1.5 - r * 0.2));
    });
  };

  gsap.ticker.add(tick);
  return () => {
    gsap.ticker.remove(tick);
    ScrollTrigger.removeEventListener("refresh", build);
    ScrollTrigger.removeEventListener("refreshInit", flatten);
    [stAbout, stClose, stSkills, ...stSpreads, stContact, stHero, ...heads, ...planes.map((p) => p.st)].forEach((s) =>
      s.kill()
    );
  };
}
