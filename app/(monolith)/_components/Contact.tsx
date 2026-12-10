"use client";

import { useState } from "react";
import { chapters, profile } from "@/content/profile";
import BreatheLink from "./BreatheLink";
import { lenisRef } from "./state";
import s from "../monolith.module.css";

export default function Contact() {
  const [copied, setCopied] = useState(false);
  const { email, github } = profile.contact;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  };

  return (
    <section tabIndex={-1} id="contact" className={`${s.act2} ${s.section} ${s.contact}`} aria-labelledby="mn-contact-h">
      <header className={`${s.grid} ${s.secHead}`} data-plane data-ax="-24" data-ay="-20" data-dz="300">
        <h2 id="mn-contact-h" className={s.secTitle}>
          {chapters.contact}
        </h2>
      </header>

      <div className={`${s.contactMailWrap} ${s.originBottom}`} data-plane data-ax="48" data-dz="200">
        <BreatheLink text={email} href={`mailto:${email}`} />
      </div>

      <div className={`${s.grid} ${s.contactRow}`}>
        <div className={s.contactCell}>
          <span className={s.label}>Email</span>
          <button type="button" className={s.textBtn} onClick={copy} aria-live="polite">
            {copied ? "Copied" : "Copy address"}
          </button>
        </div>
        <div className={s.contactCell}>
          <span className={s.label}>GitHub</span>
          <a className={s.textLink} href={github} target="_blank" rel="noreferrer">
            github.com/{profile.handle}
          </a>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  // Scrolls back to the top and hands keyboard focus to the first link there.
  const restart = () => {
    if (lenisRef.current) lenisRef.current.scrollTo(0, { duration: 3.2 });
    else window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("[data-brand]")?.focus({ preventScroll: true });
  };

  return (
    <footer className={`${s.act2} ${s.grid} ${s.footer}`}>
      <span className={s.footSmall}>
        © {profile.year} {profile.name}
      </span>
      <span className={`${s.footSmall} ${s.footMid}`}>{profile.role}</span>
      <button type="button" className={s.restart} onClick={restart}>
        <span className={s.restartText}>{chapters.restart}</span>
      </button>
    </footer>
  );
}
