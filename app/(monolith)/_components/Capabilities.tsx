"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import gsap from "gsap";
import { capabilities, chapters } from "@/content/profile";
import { scene, lenisRef } from "./state";
import { U } from "./story";
import s from "../monolith.module.css";

// Story position from which the first group opens: the stage is then almost in place.
const OPEN_U = U.skills - 0.16;

// Sticky stage: the section's scroll length scrubs the focused group (scene.skill, written by the director).
// Every group keeps its own panel in the DOM; panels share one fixed area and swap by transform/opacity only.
// With reduced motion the same markup lays out as a static list of all groups.
export default function Capabilities() {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const groups = Array.from(list.current!.children) as HTMLElement[];
    const buttons = groups.map((g) => g.querySelector("button")!);
    let shown = -2;
    const tick = () => {
      const a = scene.reduced || scene.cu < OPEN_U ? -1 : Math.round(scene.skill);
      if (a === shown) return;
      shown = a;
      groups.forEach((g, i) => {
        g.toggleAttribute("data-active", i === a);
        if (i === a) buttons[i].setAttribute("aria-current", "true");
        else buttons[i].removeAttribute("aria-current");
      });
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  // Scrolls to the middle of group i's step, where scene.skill equals i.
  const go = (i: number) => {
    const el = scroller.current!;
    if (scene.reduced || !lenisRef.current) {
      list.current!.children[i].scrollIntoView({ block: "center" });
      return;
    }
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    lenisRef.current.scrollTo(top + ((i + 0.5) / capabilities.length) * span, { duration: 1.1 });
  };
  const hover = (i: number) => {
    scene.skillHover = i;
  };

  return (
    <section tabIndex={-1} id="skills" className={`${s.act1} ${s.section}`} aria-labelledby="mn-cap-h">
      <header className={`${s.grid} ${s.secHead}`} data-plane data-ax="-30" data-ay="18" data-dz="280">
        <h2 id="mn-cap-h" className={s.secTitle}>
          {chapters.skills}
        </h2>
      </header>

      <div
        ref={scroller}
        className={s.skillScroll}
        data-skill-scroll
        style={{ "--groups": capabilities.length } as CSSProperties}
      >
        <div className={`${s.grid} ${s.skillStage}`}>
          <ol ref={list} className={s.skillList}>
            {capabilities.map((c, i) => (
              <li key={c.id} className={s.skillGroup}>
                <h3 className={s.skillH}>
                  <button
                    type="button"
                    id={`mn-skill-${c.id}`}
                    className={s.skillBtn}
                    aria-controls={`mn-skill-panel-${c.id}`}
                    onClick={() => go(i)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && hover(i)}
                    onPointerLeave={() => hover(-1)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && hover(i)}
                    onBlur={() => hover(-1)}
                  >
                    {c.title}
                  </button>
                </h3>
                <div
                  id={`mn-skill-panel-${c.id}`}
                  role="group"
                  aria-labelledby={`mn-skill-${c.id}`}
                  className={s.skillPanel}
                >
                  <p className={`${s.skillClaim} ${s.mask}`}>
                    <span className={s.skillRise}>{c.line}</span>
                  </p>
                  <ul className={s.skillItems}>
                    {c.items.map((it, j) => (
                      <li key={it} className={s.mask}>
                        <span className={s.skillRise} style={{ "--i": j + 1 } as CSSProperties}>
                          {it}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
