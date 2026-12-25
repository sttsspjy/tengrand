"use client";

import { useEffect, useRef } from "react";
import { chapters } from "@/content/profile";

type Site = { goto: (id: string) => void; destroy: () => void };
const parts = [
  ["about", chapters.about],
  ["skills", chapters.skills],
  ["projects", chapters.work],
  ["contact", chapters.contact],
] as const;

// Mounts the scenes over the plain page. If they cannot run, the plain page stays and becomes a normal document.
export function Show() {
  const stage = useRef<HTMLDivElement>(null);
  const site = useRef<Site | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    let gone = false;
    if (scrollY > innerHeight * 0.3) root.classList.add("midway");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const spacer = document.querySelector(".spacer");
    import("@/site/engine.js")
      .then(({ start }) => (gone ? null : start({ stage: stage.current, spacer, reduced, onFirst: () => root.classList.add("live") })))
      .then((s) => {
        if (gone) return void s?.destroy();
        site.current = s as Site;
        Object.assign(window, { __site: s });
      })
      .catch((e) => {
        console.error(e);
        root.classList.remove("live", "midway");
        root.classList.add("still");
      });
    return () => {
      gone = true;
      site.current?.destroy();
      site.current = null;
      root.classList.remove("live", "midway", "still");
    };
  }, []);
  return (
    <>
      <nav className="skip" aria-label="Sections">
        {parts.map(([id, name]) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={(e) => {
              e.preventDefault();
              site.current?.goto(id);
            }}
          >
            {name}
          </a>
        ))}
      </nav>
      <div className="stage" ref={stage} />
    </>
  );
}
