"use client";

import { chapters, profile } from "@/content/profile";
import InkText from "./InkText";
import s from "../monolith.module.css";

export default function About() {
  const [lead, ...rest] = profile.about;
  const meta = [profile.name, profile.role, `@${profile.handle}`, profile.location];

  return (
    <section tabIndex={-1} id="about" className={`${s.act1} ${s.section}`} aria-labelledby="mn-about-h">
      <header className={`${s.grid} ${s.secHead}`} data-plane data-ax="34" data-ay="-8" data-dz="260">
        <h2 id="mn-about-h" className={s.secTitle}>
          {chapters.about}
        </h2>
      </header>

      <div className={`${s.grid} ${s.aboutLeadRow} ${s.originLeft}`} data-plane data-ax="6" data-ay="-12" data-dz="220">
        <InkText text={lead} className={s.aboutLead} />
      </div>

      <div className={`${s.grid} ${s.aboutRest}`} data-plane data-ax="12" data-ay="6" data-dz="180">
        <ul className={s.aboutMeta}>
          {meta.map((v) => (
            <li key={v} className={s.aboutMetaRow}>
              {v}
            </li>
          ))}
        </ul>
        {rest.map((p, i) => (
          <div key={i} className={s.aboutNote}>
            <p>{p}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
