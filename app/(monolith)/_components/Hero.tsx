"use client";

import { useRef } from "react";
import { profile } from "@/content/profile";
import { HINTS } from "./state";
import { useFitText } from "./useFitText";
import s from "../monolith.module.css";

const META = [profile.role, profile.alias, profile.location, String(profile.year)];

export default function Hero() {
  const nameRef = useRef<HTMLHeadingElement>(null);
  useFitText(nameRef);
  const letters = Array.from(profile.name.toUpperCase());

  return (
    <section id="top" className={`${s.act1} ${s.hero}`} aria-labelledby="mn-name">
      <div className={`${s.grid} ${s.heroMeta}`} data-plane data-ax="-16" data-ay="10" data-dz="220">
        {META.map((v) => (
          <p key={v} className={`${s.metaCell} ${s.mask}`}>
            <span data-meta className={s.metaValue}>
              {v}
            </span>
          </p>
        ))}
      </div>

      <div className={`${s.grid} ${s.heroMid}`} data-plane data-ax="-8" data-ay="-10" data-dz="220">
        <p className={s.statement} data-statement>
          {profile.statement}
        </p>
        <p className={s.heroHint} data-hero-hint aria-hidden="true">
          <span className={s.mask}>
            <span data-meta className={s.heroHintText}>
              <span className={s.onPointer}>{HINTS[0][0]}</span>
              <span className={s.onTouch}>{HINTS[0][1]}</span>
            </span>
          </span>
        </p>
      </div>

      <div className={s.nameWrap}>
        <h1 id="mn-name" ref={nameRef} className={s.name} data-name>
          <span className={s.srOnly}>
            {profile.name}, {profile.role}
          </span>
          {[letters.slice(0, 3), letters.slice(3)].map((part, k) => (
            <span key={k} className={s.namePart} aria-hidden="true">
              {part.map((l, i) => (
                <span key={i} className={s.letterMask}>
                  <span data-letter className={s.letter}>
                    {l}
                  </span>
                </span>
              ))}
            </span>
          ))}
        </h1>
      </div>
    </section>
  );
}
