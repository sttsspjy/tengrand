"use client";

import { useEffect, useRef, useState } from "react";
import { chapters, profile } from "@/content/profile";
import BreatheLink from "./BreatheLink";
import { glideTo } from "./state";
import s from "../monolith.module.css";

export default function Contact() {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  const { email, github } = profile.contact;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // "Copied" shows for 1.8 s after the latest click.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  };

  return (
    <section tabIndex={-1} id="contact" className={`${s.act2} ${s.section} ${s.contact}`} aria-labelledby="mn-contact-h">
      <header className={`${s.grid} ${s.secHead}`}>
        <h2 id="mn-contact-h" className={s.secTitle} data-head>
          {chapters.contact}
        </h2>
      </header>

      <div className={`${s.contactMailWrap} ${s.originBottom}`} data-plane data-ax="48" data-dz="200">
        <BreatheLink text={email} href={`mailto:${email}`} />
      </div>

      <div className={`${s.grid} ${s.contactRow}`}>
        <div className={s.contactCell}>
          <span className={s.label}>Email</span>
          <button type="button" className={s.textBtn} onClick={copy}>
            {copied ? "Copied" : "Copy address"}
          </button>
          <span className={s.srOnly} role="status" aria-live="polite">
            {copied ? "Copied" : ""}
          </span>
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
  // Scrolls back to the top, clears the section from the URL and hands keyboard focus to the first link there.
  const restart = () => {
    glideTo(0);
    history.replaceState(null, "", window.location.pathname + window.location.search);
    document.querySelector<HTMLElement>("[data-brand]")?.focus({ preventScroll: true });
  };

  return (
    <footer className={`${s.act2} ${s.grid} ${s.footer}`}>
      <span className={s.footSmall}>
        © {profile.year} {profile.name}
      </span>
      <span className={`${s.footSmall} ${s.footMid}`}>{profile.role}</span>
      <div className={s.restartRow}>
        <button type="button" className={s.restart} onClick={restart}>
          {chapters.restart}
        </button>
      </div>
    </footer>
  );
}
