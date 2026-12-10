"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import gsap from "gsap";
import { capabilities, chapters } from "@/content/profile";
import { scene, glideTo } from "./state";
import { U } from "./story";
import { Close } from "./Transit";
import s from "../monolith.module.css";

// Plain layout (no JS, reduced motion): a heading and a static list of every group with its details.
// Motion layout: a sticky stage whose scroll length scrubs the focused group (scene.skill, written by the director).
// Every group keeps its own panel in the DOM; panels share one fixed area and swap by transform/opacity only.
// The heading exists twice and CSS shows one: in the flow above the closing spacer, or pinned inside the stage.
export default function Capabilities() {
  const scroller = useRef<HTMLDivElement>(null);
  const exit = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLOListElement>(null);

  // One group is open whenever the stage is laid out (the first before it pins, the last after);
  // aria-current marks it only while the story is inside Skills.
  useEffect(() => {
    const groups = Array.from(list.current!.children) as HTMLElement[];
    const buttons = groups.map((g) => g.querySelector("button")!);
    let open = 0;
    let current = -1;
    const tick = () => {
      const a = Math.round(scene.skill);
      const c = !scene.reduced && scene.cu > U.skills - 0.3 && scene.cu < U.skillsEnd + 0.3 ? a : -1;
      if (a !== open) {
        groups[open]?.removeAttribute("data-active");
        groups[a]?.setAttribute("data-active", "");
        open = a;
      }
      if (c !== current) {
        buttons[current]?.removeAttribute("aria-current");
        buttons[c]?.setAttribute("aria-current", "true");
        current = c;
      }
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  // Scrolls to the middle of group i's step, where scene.skill equals i.
  const go = (i: number) => {
    const el = scroller.current!;
    if (scene.reduced) {
      list.current!.children[i].scrollIntoView({ block: "center" });
      return;
    }
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight - exit.current!.offsetHeight;
    glideTo(top + ((i + 0.5) / capabilities.length) * span);
  };
  const hover = (i: number) => {
    scene.skillHover = i;
  };

  return (
    <section tabIndex={-1} id="skills" className={`${s.act1} ${s.skills}`} aria-label={chapters.skills}>
      <header className={`${s.grid} ${s.secHead} ${s.skillHeadFlow}`}>
        <h2 className={s.secTitle} data-head>
          {chapters.skills}
        </h2>
      </header>
      <Close />

      <div
        ref={scroller}
        className={s.skillScroll}
        data-skill-scroll
        style={{ "--groups": capabilities.length } as CSSProperties}
      >
        <span ref={exit} className={s.skillExit} data-skill-exit aria-hidden="true" />
        <div className={`${s.grid} ${s.skillStage}`} data-skill-stage>
          <h2 className={`${s.secTitle} ${s.skillHeadPinned}`}>{chapters.skills}</h2>
          <ol ref={list} className={s.skillList} data-skill-list>
            {capabilities.map((c, i) => (
              <li key={c.id} className={s.skillGroup} data-active={i === 0 ? "" : undefined}>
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
