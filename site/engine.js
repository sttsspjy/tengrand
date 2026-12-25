// Runs the page: scroll position in, one scene or one join out. Every scene is set up ahead of time and kept; nothing is built while scrolling.
import Lenis from "lenis";
import { SCENES, SEGMENTS, TOTAL, timeAt, topAt } from "./story.js";
import { breathe, clamp, lerp } from "./util.js";
import { Overlay, dissolve } from "./joins/kit.js";
import { measure } from "./power.js";

const WORLDS = { crowd: () => import("./crowd/index.js"), pins: () => import("./pins/index.js"), paper: () => import("./paper/index.js"), cord: () => import("./cord/index.js") };
const MOVES = { turntable: () => import("./joins/turntable.js"), silk: () => import("./joins/silk.js"), fold: () => import("./joins/fold.js"), shutter: () => import("./joins/shutter.js"), dusk: () => import("./joins/dusk.js") };

const LONGEST = 9000;

export async function start({ stage, spacer, reduced, onFirst }) {
  let W = stage.clientWidth, H = stage.clientHeight, running = true, forced = null, pos = 0, last = performance.now(), first = false, settled = false;
  const pointer = { x: 0.5, y: 0.5, dx: 0, dy: 0, down: false, active: false }, errors = [], layers = {}, joins = {};
  const fail = (e) => { if (errors.length < 8) errors.push(String(e?.stack ?? e)); console.error(e); };
  const lenis = reduced ? null : new Lenis({ autoRaf: false, lerp: 0.1 });
  const setHeight = () => (spacer.style.height = `${Math.round((TOTAL + 1) * H)}px`); setHeight();
  const scrollPos = () => clamp((lenis ? lenis.scroll : scrollY) / H, 0, TOTAL);
  // The picture follows the page at a limited speed, with a soft start and stop. Somebody who is far ahead is caught up with.
  let vel = 0, top = 1, jump = null;
  const follow = (to, dt) => {
    if (reduced || forced != null || jump != null) { vel = 0; pos = to; return; }
    const gap = to - pos, far = Math.max(0, Math.abs(gap) - 1.4); if (Math.abs(gap) < 2e-4 && Math.abs(vel) < 2e-3) { vel = 0; pos = to; return; }
    top += (topAt(SEGMENTS[segAt(pos)], pos) + 1.3 * far * far - top) * (1 - Math.exp(-dt * 6));
    const T = 0.26, w = 2 / T, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = clamp(gap, -top * T, top * T), k = (vel - w * d) * dt;
    const next = pos + d - (d - k) * e; vel = (vel - w * k) * e; if ((to - pos) * (next - to) > 0) { pos = to; vel = 0; } else pos = next;
  };
  const segAt = (p) => { const i = SEGMENTS.findIndex((s) => p < s.b); return i < 0 ? SEGMENTS.length - 1 : i; };

  for (const id of Object.keys(WORLDS)) { const el = document.createElement("div"); el.className = "layer off"; el.dataset.world = id; stage.append(el); layers[id] = { id, el, inst: null, clock: 0, seen: false }; }
  const overlay = new Overlay(stage), gl = overlay.gl;
  // tier: how much a scene may spend. cost is the measured chip speed, see power.js
  const force = new URLSearchParams(location.search).get("cost"), cost = force ? +force : gl ? measure(gl) : 9;
  const quality = { cost, strong: cost < 1.1, weak: cost > 2.2, phone: Math.min(W, H) < 600 };
  const size = () => ({ width: W, height: H, reduced, quality });

  // While the page is still covered nobody can see a stall, so set-up work only lets the browser breathe in between; afterwards it waits for a painted frame.
  let covered = true; const pause = () => (covered ? new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); }) : breathe());
  async function mountWorld(id) {
    const L = layers[id]; if (L.job) return L.job;
    return (L.job = (async () => { const def = (await WORLDS[id]()).default; L.def = def; L.inst = await def.mount(L.el, { ...size(), breathe: pause }); if (L.w !== W || L.h !== H) { L.inst.resize(W, H); L.w = W; L.h = H; } })().catch(fail));
  }
  // One draw behind the scenes, so the driver has finished its share of the work before the scene is needed.
  const still = { x: 0.5, y: 0.5, dx: 0, dy: 0, down: false, active: false };
  const warm = async (id) => { const L = layers[id]; if (!L.inst || L.seen) return; L.seen = true; for (const s of SCENES) if (s.world === id) for (const u of [(s.u[0] + s.u[1]) / 2, ...(s.way ? s.way.map((w) => w[0]) : []), s.u[0]]) { try { L.inst.frame(u, 0, 0, still); } catch (e) { fail(e); } await pause(); } L.inst.rewind?.(); };
  async function mountJoin(id) {
    const J = (joins[id] ??= {}); if (J.job) return J.job;
    return (J.job = (async () => { if (reduced || !gl) return; const def = (await MOVES[id]()).default; J.def = def; const s = SEGMENTS.find((q) => q.id === id); await def.prepare(overlay, { quality, breathe: pause, a: layers[s.world].el, b: layers[s.next].el }); J.ready = true; })().catch(fail));
  }
  // The place where the visitor is comes first, everything else right behind it.
  async function mountAll() {
    const moves = SEGMENTS.filter((s) => s.type === "join").map((s) => mountWorld(s.world).then(() => mountJoin(s.id)));
    await Promise.all(Object.keys(WORLDS).map(mountWorld)); for (const id of Object.keys(WORLDS)) await warm(id); await Promise.all(moves);
    settled = true;
  }

  const show = (L, on) => { if (L.shown === on) return; L.shown = on; if (on) L.inst?.again?.(); L.el.classList.toggle("off", !on); };
  const draw = (L, u, dt) => { if (!L.inst) return; L.clock += dt; try { L.inst.frame(u, L.clock, dt, pointer); L.seen = true; } catch (e) { fail(e); } };
  let move = null; // the join being played: { seg, run, drawn }
  const endMove = () => { if (!move) return; try { move.run.end(); } catch (e) { fail(e); } overlay.show(false); move = null; };
  const themeOf = (k) => { const s = SCENES[k], d = layers[s.world].def; return d.theme; };

  let shown = 0; // frames drawn under the cover
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = first ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0; last = now;
    lenis?.raf(now); if (jump != null && now > jump) jump = null; follow(forced ?? scrollPos(), dt);
    const seg = SEGMENTS[segAt(pos)], t = clamp((pos - seg.a) / (seg.b - seg.a)), A = layers[seg.world];
    if (seg.type === "scene") {
      endMove(); for (const L of Object.values(layers)) show(L, L === A);
      draw(A, timeAt(seg, pos), dt);
      if (A.inst && !first && ++shown > 11) { first = true; covered = false; onFirst?.(); }
      // the neighbours get their own chance to work ahead while this scene is easy
      for (const s of [SEGMENTS[seg.k * 2 + 2], SEGMENTS[seg.k * 2 + 4]]) if (s && s.world !== seg.world) layers[s.world].inst?.ahead?.(s.u0);
    } else {
      const B = layers[seg.next];
      if (!A.inst || !B.inst) { show(A, true); draw(A, seg.ua, dt); if (!first && ++shown > 11) { first = true; covered = false; onFirst?.(); } return; }
      for (const L of Object.values(layers)) show(L, L === A || L === B);
      if (move?.seg !== seg) {
        endMove(); const J = joins[seg.id], args = { a: A.el, b: B.el, themeA: themeOf(seg.k), themeB: themeOf(seg.k + 1), W, H };
        A.inst.again?.(); B.inst.again?.(); draw(A, t < 0.5 ? seg.ua : seg.on ?? seg.ua, dt); draw(B, seg.from && !reduced ? lerp(seg.from, seg.ub, clamp(t * 2 - 1)) : seg.ub, dt); // both stand still from here, so the join has the machine to itself
        if (J?.ready) overlay.resize(W, H, quality.weak ? J.def.lean ?? 1 : 1);
        move = { seg, run: J?.ready ? J.def.start(args) : dissolve(args), live: quality.strong && !reduced };
      } else if (seg.on && !reduced && t < 0.5) draw(A, lerp(seg.ua, seg.on, t * 2), dt);
      else if (seg.from && !reduced) draw(B, lerp(seg.from, seg.ub, t * 2 - 1), dt);
      else if (move.live) { const see = move.run.sees?.(t) ?? [1, 1]; if (see[0]) draw(A, seg.on ?? seg.ua, dt); if (see[1]) draw(B, seg.ub, dt); }
      try { move.run.seek(t, now); } catch (e) { fail(e); }
      if (!first && ++shown > 3) { first = true; covered = false; onFirst?.(); }
    }
    pointer.dx *= 0.85; pointer.dy *= 0.85;
  }

  const onMove = (e) => { if (e.pointerType === "touch" && !pointer.down) return; const x = e.clientX / W, y = e.clientY / H; if (pointer.active) { pointer.dx += x - pointer.x; pointer.dy += y - pointer.y; } pointer.x = x; pointer.y = y; pointer.active = true; };
  const onDown = (e) => { pointer.down = true; onMove(e); for (const L of Object.values(layers)) if (L.shown) L.inst?.press?.(pointer.x, pointer.y); };
  const onUp = (e) => { pointer.down = false; if (e.pointerType === "touch") pointer.active = false; };
  const onLeave = () => (pointer.active = false);
  let late = 0;
  const onResize = () => { clearTimeout(late); late = setTimeout(() => { const w = stage.clientWidth, h = stage.clientHeight; if (w === W && h === H) return; const keep = scrollPos(); W = w; H = h; setHeight(); lenis?.resize(); if (lenis) lenis.scrollTo(keep * H, { immediate: true, force: true }); else scrollTo(0, keep * H); pos = keep; vel = 0; endMove(); overlay.resize(W, H); for (const L of Object.values(layers)) if (L.inst) { L.inst.resize(W, H); L.w = W; L.h = H; } }, 90); };
  const onVisible = () => { const on = !document.hidden; if (on && !running && shown) { running = true; last = performance.now(); requestAnimationFrame(frame); } else running = on; };
  const listen = [[window, "pointermove", onMove], [window, "pointerdown", onDown], [window, "pointerup", onUp], [window, "pointercancel", onUp], [document.documentElement, "pointerleave", onLeave], [window, "resize", onResize], [document, "visibilitychange", onVisible]];
  for (const [t, n, f] of listen) t.addEventListener(n, f, { passive: true });

  pos = scrollPos(); overlay.quality = quality; overlay.resize(W, H);
  await mountWorld(SEGMENTS[segAt(scrollPos())].world);
  if (!Object.values(layers).some((L) => L.inst)) throw new Error("No scene could start");
  const all = mountAll(); await Promise.race([all, new Promise((go) => setTimeout(go, LONGEST))]); // on a very slow line the first scene does not wait for the rest
  pos = scrollPos(); last = performance.now(); requestAnimationFrame(frame);
  const goto = (id) => { const s = SEGMENTS.find((q) => q.id === id); if (!s) return; const y = (id === "contact" ? s.b : s.a + Math.min(0.35, (s.b - s.a) * 0.3)) * H; if (lenis) { jump = performance.now() + 1500; lenis.scrollTo(id === "hero" ? 0 : y, { duration: 1.4 }); } else scrollTo(0, y); };
  return {
    goto, errors, quality, segs: SEGMENTS, total: TOTAL, layers,
    force: (p) => (forced = p), pos: () => pos,
    ready: async () => { await all; while (!settled) await breathe(); await Promise.all(Object.values(layers).map((L) => L.inst?.settled?.())); },
    destroy() { running = false; endMove(); lenis?.destroy(); for (const [t, n, f] of listen) t.removeEventListener(n, f); for (const L of Object.values(layers)) { try { L.inst?.dispose?.(); } catch { /* already gone */ } L.el.remove(); } overlay.dispose(); },
  };
}
