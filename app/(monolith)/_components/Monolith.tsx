"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import { chapters, profile } from "@/content/profile";
import { scene, lenisRef, glideTo, WHEEL_FROM, WHEEL_TO } from "./state";
import { startDirector } from "./director";
import Hero from "./Hero";
import About from "./About";
import Capabilities from "./Capabilities";
import Work from "./Work";
import Contact, { Footer } from "./Contact";
import { Ring } from "./Transit";
import s from "../monolith.module.css";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

const Sculpture = dynamic(() => import("./Sculpture"), { ssr: false });

const NAV = [
  [chapters.about, "#about"],
  [chapters.skills, "#skills"],
  [chapters.work, "#projects"],
  [chapters.contact, "#contact"],
] as const;

const INTERACTIVE = "a, button, input, textarea, select, label";

// Renders nothing in place of a child that throws (WebGL unavailable), so the page stays usable without it.
class Quiet extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// True when the point lies inside a line box of selectable text.
const onText = (x: number, y: number) => {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const node = doc.caretPositionFromPoint
    ? doc.caretPositionFromPoint(x, y)?.offsetNode
    : doc.caretRangeFromPoint?.(x, y)?.startContainer;
  if (!node || node.nodeType !== Node.TEXT_NODE || !node.parentElement) return false;
  if (getComputedStyle(node.parentElement).userSelect === "none") return false;
  const range = document.createRange();
  range.selectNodeContents(node);
  for (const r of range.getClientRects()) {
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
  }
  return false;
};

export default function Monolith() {
  const root = useRef<HTMLDivElement>(null);
  const stageWrap = useRef<HTMLDivElement>(null);
  const landing = useRef<(id: string) => number>(() => 0);

  // Smooth scroll (Lenis on GSAP's ticker), the director, the nav's hide/show and the intro.
  useGSAP(
    (_ctx, contextSafe) => {
      const el = root.current!;
      const host = el.parentElement!;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // The boot script's mark is gone when the app starts more than 6 s after the HTML arrived: the page is already
      // showing in full, so the intro is skipped.
      window.clearTimeout((window as unknown as { __mnBoot?: number }).__mnBoot);
      const late = !host.hasAttribute("data-mode");
      host.setAttribute("data-mode", reduce ? "calm" : "motion");
      scene.reduced = reduce;

      let lenis: Lenis | null = null;
      let raf: ((t: number) => void) | null = null;
      if (!reduce) {
        lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
        lenisRef.current = lenis;
        lenis.on("scroll", ScrollTrigger.update);
        // Prioritised: Lenis moves the page first, so everything else on the ticker reads this frame's scroll position.
        raf = (t: number) => lenis!.raf(t * 1000);
        gsap.ticker.add(raf, false, true);
        gsap.ticker.lagSmoothing(0);
      }

      const director = startDirector(el);
      landing.current = director.landing;

      // Nav hides while scrolling down, returns on scroll up; gains a backing once off the top.
      const nav = el.querySelector<HTMLElement>("nav")!;
      let hidden = false;
      let solid = false;
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          const y = self.scroll();
          const h = self.direction === 1 && y > 160;
          const sd = y > 40;
          if (h !== hidden) nav.toggleAttribute("data-hidden", (hidden = h));
          if (sd !== solid) nav.toggleAttribute("data-solid", (solid = sd));
        },
      });

      const finish = () => el.setAttribute("data-intro", "done");
      let started = reduce || late;
      if (started) {
        finish();
        scene.introAt = performance.now();
      }

      // The statement is split into masked lines for the intro only, then restored so it re-wraps with the window.
      const start = contextSafe!(() => {
        const split = SplitText.create("[data-statement]", {
          type: "lines",
          mask: "lines",
          linesClass: s.line,
          aria: "none",
        });
        const done = () => {
          split.revert();
          finish();
        };
        const tl = gsap.timeline({ onComplete: done, defaults: { ease: "expo.out" } });
        tl.set(el, { attr: { "data-intro": "run" } })
          .fromTo(
            "[data-gridline]",
            { scaleY: 0 },
            { scaleY: 1, duration: 1.5, ease: "expo.inOut", stagger: { each: 0.045, from: "start" } },
            0
          )
          .call(() => (scene.introAt = performance.now()), [], 0.35)
          .fromTo(
            "[data-letter]",
            { yPercent: 108, y: 0 },
            { yPercent: 0, y: 0, duration: 1.6, stagger: { each: 0.07, from: "center" } },
            0.45
          )
          .fromTo("[data-meta]", { yPercent: 110, y: 0 }, { yPercent: 0, y: 0, duration: 1.1, stagger: 0.05 }, 0.9)
          .fromTo(split.lines, { yPercent: 105 }, { yPercent: 0, duration: 1.2, stagger: 0.08 }, 1.05)
          .fromTo("[data-nav]", { yPercent: -120, y: 0 }, { yPercent: 0, y: 0, duration: 1, stagger: 0.05 }, 1.1)
          .fromTo("[data-hud]", { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power2.out" }, 1.6);
      });

      let alive = true;
      const go = () => {
        if (!alive || started) return;
        started = true;
        start();
      };
      // Web fonts move every scroll mark: once they are in, re-measure and honour a section named in the URL.
      document.fonts?.ready.then(() => {
        if (!alive) return;
        ScrollTrigger.refresh();
        const id = window.location.hash.slice(1);
        if (NAV.some(([, href]) => href === `#${id}`)) {
          const y = director.landing(id);
          if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
          else window.scrollTo(0, y);
        }
        go();
      });
      const t = window.setTimeout(go, 1200);
      return () => {
        alive = false;
        window.clearTimeout(t);
        director.stop();
        if (raf) gsap.ticker.remove(raf);
        lenis?.destroy();
        lenisRef.current = null;
      };
    },
    { scope: root }
  );

  // Pointer: drag the sculpture to turn it (or to roll the wheel, which scrolls the page), click it to strike it.
  useEffect(() => {
    const el = root.current!;
    let down: {
      x: number;
      y: number;
      lx: number;
      ly: number;
      t: number; // time of the last move sample
      t0: number; // time of the press
      id: number;
      type: string;
      over: boolean; // a mouse press that started on the sculpture and not on text
      drag: boolean;
      wheel: boolean; // the drag scrolls the page instead of turning the sculpture
      sy: number; // scroll position at press
      vy: number; // smoothed pointer velocity, px/ms
      strike: boolean;
    } | null = null;
    // Follows a scroll target through Lenis with the given lerp; without Lenis it jumps.
    const scrollToward = (y: number, lerp: number) => {
      if (lenisRef.current) lenisRef.current.scrollTo(y, { programmatic: false, lerp });
      else window.scrollTo(0, y);
    };
    const setGrab = (on: boolean) => el.toggleAttribute("data-grabbing", on);
    scene.onOver = (over) => el.toggleAttribute("data-over", over);
    const point = (e: PointerEvent) => {
      scene.px = (e.clientX / window.innerWidth) * 2 - 1;
      scene.py = (e.clientY / window.innerHeight) * 2 - 1;
      scene.mx = e.clientX;
      scene.my = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      point(e);
      if (!down || down.id !== e.pointerId) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      if (!down.drag && down.type !== "mouse" && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        down.drag = true;
        scene.dragging = true;
      }
      if (Math.hypot(dx, dy) > 6) down.strike = false;
      if (down.wheel) {
        const now = performance.now();
        down.vy += ((e.clientY - down.ly) / Math.max(1, now - down.t) - down.vy) * 0.4;
        down.t = now;
        scrollToward(down.sy - dy, 0.35);
      } else if (down.drag) {
        scene.dragDX += e.clientX - down.lx;
        scene.dragDY += down.type === "mouse" ? e.clientY - down.ly : 0;
      }
      down.lx = e.clientX;
      down.ly = e.clientY;
    };
    const onDown = (e: PointerEvent) => {
      scene.lastInput = performance.now();
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
      const mouse = e.pointerType === "mouse";
      // Touch has no hover: the render loop hit-tests this point before the finger lifts.
      if (!mouse) point(e);
      const text = onText(e.clientX, e.clientY);
      const over = mouse && scene.out.over && !text;
      const wheel = over && scene.cu > WHEEL_FROM && scene.cu < WHEEL_TO;
      const now = performance.now();
      down = {
        x: e.clientX,
        y: e.clientY,
        lx: e.clientX,
        ly: e.clientY,
        t: now,
        t0: now,
        id: e.pointerId,
        type: e.pointerType,
        over,
        drag: over && !wheel,
        wheel,
        sy: window.scrollY,
        vy: 0,
        strike: mouse ? over : !text,
      };
      if (over) setGrab(true);
      if (over && !wheel) scene.dragging = true;
    };
    const onUp = (e: PointerEvent) => {
      if (!down || down.id !== e.pointerId) return;
      const d = down;
      down = null;
      scene.dragging = false;
      setGrab(false);
      scene.lastInput = performance.now();
      // A touch counts as on the sculpture when the render loop found a slat under it; its hover ends with the touch.
      const hit = d.type === "mouse" || scene.out.over;
      if (d.type !== "mouse") onLeave();
      // Releasing the wheel throws the page on by the pointer's last velocity.
      if (d.wheel && !d.strike && performance.now() - d.t < 80)
        scrollToward(d.sy - (e.clientY - d.y) - d.vy * 320, 0.07);
      if (!d.strike || !hit || performance.now() - d.t0 > 450 || scene.reduced) return;
      scene.strikes.push({ x: e.clientX, y: e.clientY, amp: 1 });
      ripple(e.clientX, e.clientY);
    };
    const onCancel = () => {
      down = null;
      scene.dragging = false;
      setGrab(false);
    };
    const onLeave = () => {
      scene.mx = -1e4;
      scene.my = -1e4;
    };
    // A press on the sculpture starts a drag, not a text selection.
    const noSelect = (e: globalThis.MouseEvent) => {
      if (down?.over) e.preventDefault();
    };
    const ripple = (x: number, y: number) => {
      const r = document.createElement("span");
      r.className = s.ripple;
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      el.appendChild(r);
      r.animate(
        [
          { transform: "translate(-50%,-50%) scale(0.1)", opacity: 1 },
          { transform: "translate(-50%,-50%) scale(1)", opacity: 0 },
        ],
        { duration: 900, easing: "cubic-bezier(0.16,1,0.3,1)" }
      ).onfinish = () => r.remove();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    document.documentElement.addEventListener("pointerleave", onLeave);
    el.addEventListener("mousedown", noSelect);
    return () => {
      window.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("mousedown", noSelect);
      scene.onOver = null;
    };
  }, []);

  // Scrolls to the section's landing position, records it in the URL and moves keyboard focus to it.
  const onNav = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = href.slice(1);
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    glideTo(landing.current(id));
    history.replaceState(null, "", id === "top" ? window.location.pathname + window.location.search : href);
    target.focus({ preventScroll: true });
  };

  return (
    <div ref={root} className={s.page} data-intro="pending" data-act="1">
      <a className={s.skip} href="#about">
        Skip to content
      </a>
      <div ref={stageWrap} className={s.stage} aria-hidden="true">
        <Quiet onFail={() => root.current?.setAttribute("data-nogl", "")}>
          <Sculpture onReady={() => stageWrap.current?.setAttribute("data-ready", "")} />
        </Quiet>
      </div>
      <div className={`${s.grid} ${s.gridLines}`} aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} data-gridline />
        ))}
      </div>

      <nav className={`${s.grid} ${s.nav}`} aria-label="Primary">
        <a href="#top" data-brand className={`${s.navBrand} ${s.mask}`} onClick={(e) => onNav(e, "#top")}>
          <span data-nav>
            <i className={s.dot} aria-hidden="true" />
            {profile.name}
          </span>
        </a>
        <ul className={s.navList}>
          {NAV.map(([label, href]) => (
            <li key={href} className={s.mask}>
              <a data-nav href={href} onClick={(e) => onNav(e, href)} className={s.navLink}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className={`${s.grid} ${s.hud}`} data-hud aria-hidden="true">
        <p className={s.hudLine}>
          <span data-hud-chapter>{chapters.intro}</span>
          <span className={s.hudHint} data-hud-hint />
        </p>
        <span className={s.hudTrack}>
          <span data-hud-bar />
        </span>
      </div>

      <main className={s.main}>
        <Hero />
        <About />
        <Capabilities />
        <Work />
        <Ring />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
