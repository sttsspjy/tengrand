"use client";

import { useLayoutEffect, useRef } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { chapters, projects } from "@/content/profile";
import s from "../monolith.module.css";

// One spread per project in natural vertical scroll.
export default function Work() {
  const root = useRef<HTMLElement>(null);

  // Sets --pname so the longest project name fills the text column on one line; every name shares that size.
  // A changed size moves every scroll mark below it, so ScrollTrigger re-measures once the size has stopped changing.
  useLayoutEffect(() => {
    const el = root.current!;
    const names = Array.from(el.querySelectorAll<HTMLElement>("[data-pname]"));
    const column = names[0]?.closest<HTMLElement>("[data-plane]");
    if (!column) return;
    let raf = 0;
    let timer = 0;
    let alive = true;
    let last = "";
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--pname", "100px");
        const widest = Math.max(...names.map((n) => n.offsetWidth));
        const size = widest > 0 ? `${((100 * column.clientWidth) / widest).toFixed(2)}px` : "";
        el.style.setProperty("--pname", size || last);
        if (size && size !== last) {
          last = size;
          window.clearTimeout(timer);
          timer = window.setTimeout(() => ScrollTrigger.refresh(), 220);
        }
      });
    };
    fit();
    document.fonts?.ready.then(() => alive && fit());
    const ro = new ResizeObserver(fit);
    ro.observe(column);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      ro.disconnect();
    };
  }, []);

  return (
    <section tabIndex={-1} id="projects" ref={root} className={`${s.act1} ${s.section}`} aria-labelledby="mn-work-h">
      <header className={`${s.grid} ${s.secHead} ${s.workHead}`}>
        <h2 id="mn-work-h" className={s.secTitle} data-head>
          {chapters.work}
        </h2>
      </header>

      {projects.map((p) => (
        <article key={p.id} className={`${s.grid} ${s.spread}`} aria-labelledby={`mn-p-${p.id}`} data-spread>
          <div className={s.spreadBody} data-plane data-ax="10" data-ay="-6" data-dz="160">
            <h3 id={`mn-p-${p.id}`} className={s.projName}>
              <span data-pname>{p.name}</span>
            </h3>
            <p className={s.projMeta}>
              <span>{p.kind}</span>
              <span>{p.year}</span>
            </p>
            <div className={s.projText}>
              <p className={s.projDesc}>{p.desc}</p>
              <p className={s.projStack}>{p.stack.join(", ")}</p>
              {p.link ? (
                <p className={s.projEnd}>
                  <a className={s.textLink} href={p.link} target="_blank" rel="noreferrer">
                    {p.link.replace(/^https?:\/\//, "")}
                  </a>
                </p>
              ) : p.status ? (
                <p className={s.projEnd}>{p.status}</p>
              ) : null}
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
