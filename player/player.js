// Runs a sequence of scenes from any worlds, driven by page scroll.
// URL: play.html?world=loud [&palette=id] [&scene=quote]
//      play.html?mix=loud:hero,house:about,...  &t=louvre,cut,...   (transition ids between consecutive scenes; "native" = the world's own)
//      &u=1.4 starts at that position. &bare hides the back link.
import Lenis from "lenis";

const worldMods = import.meta.glob("../worlds/*/index.js");
const transMods = import.meta.glob("../transitions/*/index.js");
export const loadWorld = async (id) => (await worldMods[`../worlds/${id}/index.js`]()).default;
export const loadTransition = async (id) => (await transMods[`../transitions/${id}/index.js`]()).default;
export const worldIds = Object.keys(worldMods).map((p) => p.split("/")[2]);
export const transitionIds = Object.keys(transMods).map((p) => p.split("/")[2]);

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const VH_PER_TRANSITION = 1.1;
const DEFAULT_JOIN = "shutter";
const LAYER_PROPS = ["z-index", "transform", "transform-origin", "clip-path", "opacity", "filter", "mask-image", "-webkit-mask-image", "will-change", "perspective", "backface-visibility"];

export async function createPlayer({ stage, spacer, steps, transitions, palettes = {}, reduced }) {
  // steps: [{ world: def, wid, i }]; transitions[k] joins step k and k+1: "native" or a transition definition.
  const lenis = reduced ? null : new Lenis({ autoRaf: false, lerp: 0.1 });
  const live = new Map(); // wid -> { layer, inst, promise, ready }
  const errors = [];
  let W = innerWidth, H = innerHeight;
  const pointer = { x: 0.5, y: 0.5, dx: 0, dy: 0, down: false, active: false };

  // Timeline: a run of consecutive scenes in one world joined by "native" plays the world's own u continuously.
  const segs = [];
  let y = 0;
  steps.forEach((st, k) => {
    const sc = st.world.scenes[st.i];
    const nativeIn = k > 0 && transitions[k - 1] === "native";
    const nativeOut = k < steps.length - 1 && transitions[k] === "native";
    const len = sc.len ?? 1.6;
    const last = st.i === st.world.scenes.length - 1;
    const from = nativeIn || k === 0 ? 0 : sc.hold[0];
    const to = nativeOut || (k === steps.length - 1 && last) ? 1 : sc.hold[1];
    const px = len * (to - from);
    segs.push({ type: "scene", k, a: y, b: (y += px), u0: st.i + from, u1: st.i + to, wid: st.wid });
    if (k < steps.length - 1 && transitions[k] !== "native") {
      const n = steps[k + 1];
      segs.push({ type: "trans", k, a: y, b: (y += transitions[k].len ?? VH_PER_TRANSITION), wid: st.wid, ua: st.i + to, nwid: n.wid, ub: n.i + n.world.scenes[n.i].hold[0], def: transitions[k] });
    }
  });
  const total = y;
  const setHeight = () => (spacer.style.height = `${(total + 1) * H}px`);
  setHeight();

  const instKey = (wid, lane) => `${wid}#${lane}`;
  // A foreign transition may join two scenes of the same world, so B needs a second instance ("lane").
  const laneOf = (segIdx) => segs.slice(0, segIdx).filter((s) => s.type === "trans").length % 2;

  function ensure(wid, lane) {
    const key = instKey(wid, lane);
    let e = live.get(key);
    if (e) return e;
    const def = steps.find((s) => s.wid === wid).world;
    const layer = document.createElement("div");
    layer.className = "layer";
    layer.dataset.world = wid;
    stage.append(layer);
    e = { key, layer, inst: null, ready: false, used: performance.now() };
    e.promise = Promise.resolve(def.mount(layer, { palette: palettes[wid] ?? def.palettes?.[0]?.id, reduced, width: W, height: H }))
      .then((inst) => { e.inst = inst; e.ready = true; inst.resize?.(W, H); })
      .catch((err) => { errors.push(String(err?.stack ?? err)); console.error(err); });
    live.set(key, e);
    return e;
  }
  function drop(e) {
    try { e.inst?.dispose?.(); } catch (err) { console.error(err); }
    e.layer.remove();
    live.delete(e.key);
  }

  let trans = null; // { seg, inst, overlay }
  function endTransition() {
    if (!trans) return;
    try { trans.inst.dispose?.(); } catch (err) { console.error(err); }
    trans.overlay.remove();
    for (const e of live.values()) for (const k of LAYER_PROPS) e.layer.style.removeProperty(k); // worlds keep their own colour variables on the layer
    trans = null;
  }

  const segAt = (pos) => { let i = segs.findIndex((s) => pos < s.b); return i < 0 ? segs.length - 1 : i; };
  let last = performance.now(), frames = [], forced = null, pos = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    frames.push(now - last); if (frames.length > 600) frames.shift();
    last = now;
    lenis?.raf(now);
    pos = forced ?? clamp((lenis ? lenis.scroll : scrollY) / H, 0, total);
    const si = segAt(pos), seg = segs[si], lane = laneOf(si), t = clamp((pos - seg.a) / Math.max(1e-6, seg.b - seg.a));
    const show = new Set();
    if (seg.type === "scene") {
      endTransition();
      const e = ensure(seg.wid, lane);
      show.add(e);
      draw(e, seg.u0 + (seg.u1 - seg.u0) * t, now, dt);
      const next = segs[si + 1];
      if (next?.type === "trans") ensure(next.nwid, 1 - lane);
    } else {
      const a = ensure(seg.wid, lane), b = ensure(seg.nwid, 1 - lane);
      show.add(a); show.add(b);
      if (a.ready && b.ready) {
        for (const e of [a, b]) { e.layer.classList.remove("off"); e.layer.style.visibility = "visible"; } // before the transition starts: some read both scenes in their first frame
        if (trans?.seg !== seg) {
          endTransition();
          const overlay = document.createElement("div");
          overlay.className = "overlay";
          stage.append(overlay);
          const A = steps[seg.k], B = steps[seg.k + 1];
          const colours = (s) => ({ ...s.world.theme, ...(s.world.palettes?.find((p) => p.id === palettes[s.wid]) ?? s.world.palettes?.[0]), ...(s.world.scenes[s.i].theme ?? {}) });
          trans = { seg, overlay, inst: seg.def.mount(overlay, { a: a.layer, b: b.layer, themeA: colours(A), themeB: colours(B), width: W, height: H, reduced }) };
        }
        draw(a, seg.ua, now, dt); draw(b, seg.ub, now, dt);
        trans.inst.seek(t, now, dt);
      } else draw(a, seg.ua, now, dt);
    }
    for (const e of live.values()) {
      { const alone = seg.type === "scene" || e === ensure(seg.wid, lane), on = show.has(e) && (e.ready || alone); // the next world stays out of sight until it can draw
        e.layer.style.visibility = on ? "visible" : "hidden"; e.layer.classList.toggle("off", !on && e.ready); e.layer.classList.toggle("loading", !on && !e.ready); }
      if (show.has(e)) e.used = now;
    }
    // Keep at most 3 worlds alive so WebGL contexts stay few.
    if (live.size > 3) { const old = [...live.values()].filter((e) => !show.has(e) && e.ready).sort((p, q) => p.used - q.used)[0]; if (old && now - old.used > 1500) drop(old); }
    pointer.dx *= 0.85; pointer.dy *= 0.85;
    if (running) requestAnimationFrame(frame);
  }
  function draw(e, u, now, dt) {
    if (!e.ready) return;
    const n = steps.find((s) => s.wid === e.key.split("#")[0]).world.scenes.length;
    try { e.inst.frame(clamp(u, 0, n - 1e-4), now / 1000, dt, pointer); }
    catch (err) { if (errors.length < 5) { errors.push(String(err?.stack ?? err)); console.error(err); } }
  }

  let running = true;
  const onMove = (ev) => {
    const x = ev.clientX / W, y = ev.clientY / H;
    if (pointer.active) { pointer.dx += x - pointer.x; pointer.dy += y - pointer.y; }
    pointer.x = x; pointer.y = y; pointer.active = true;
  };
  const onDown = (ev) => { onMove(ev); pointer.down = true; for (const e of live.values()) if (e.ready && e.layer.style.visibility !== "hidden") e.inst.press?.(pointer.x, pointer.y); };
  const onUp = () => (pointer.down = false);
  const onResize = () => { W = innerWidth; H = innerHeight; setHeight(); lenis?.resize(); for (const e of live.values()) e.inst?.resize?.(W, H); trans?.inst.resize?.(W, H); };
  const onVis = () => { running = !document.hidden; if (running) { last = performance.now(); requestAnimationFrame(frame); } };
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onUp);
  addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  requestAnimationFrame(frame);

  // Position of story step k at local fraction f (0..1 of the scene), in viewport heights.
  const posOf = (k, f = 0) => { const s = segs.find((q) => q.type === "scene" && q.k === k); const u = steps[k].i + f; return s.a + (s.b - s.a) * clamp((u - s.u0) / (s.u1 - s.u0)); };
  const scrollToPos = (p, smooth = true) => (lenis ? lenis.scrollTo(p * H, { immediate: !smooth, duration: 1.4 }) : scrollTo(0, p * H));
  return {
    segs, total, errors, steps, posOf,
    goto: (k, f, smooth) => scrollToPos(posOf(k, f), smooth),
    force: (p) => (forced = p), // tools: freeze the story at a position (viewport heights); null = follow scroll
    ready: async () => { while (![...live.values()].length || ![...live.values()].every((e) => e.ready || errors.length)) await new Promise((r) => setTimeout(r, 60)); },
    pos: () => pos,
    fps: () => { const f = frames.slice(-240); const s = [...f].sort((a, b) => a - b); return { avg: +(1000 / (f.reduce((a, b) => a + b, 0) / f.length)).toFixed(1), p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1), worstMs: +s.at(-1).toFixed(1) }; },
    resetFps: () => (frames = []),
    setPalette: (wid, id) => { palettes[wid] = id; for (const e of live.values()) if (e.key.startsWith(wid + "#")) e.inst?.setPalette?.(id); },
    destroy: () => { running = false; endTransition(); for (const e of [...live.values()]) drop(e); lenis?.destroy(); removeEventListener("pointermove", onMove); removeEventListener("pointerdown", onDown); removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp); removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis); },
  };
}

export async function stepsFrom({ world, scene, mix, t }) {
  if (world) {
    const def = await loadWorld(world);
    const list = def.scenes.map((_, i) => i).filter((i) => !scene || def.scenes[i].id === scene);
    // Packs hold unrelated scenes, so nothing native joins them.
    const cut = def.pack && list.length > 1 ? await loadTransition(def.packTransition ?? DEFAULT_JOIN) : null;
    return { steps: list.map((i) => ({ world: def, wid: world, i })), transitions: list.slice(1).map(() => (def.pack ? cut : "native")) };
  }
  const steps = [];
  for (const part of mix.split(",")) {
    const [wid, sid] = part.split(":");
    const def = await loadWorld(wid);
    const i = def.scenes.findIndex((s) => s.id === sid);
    if (i < 0) throw new Error(`No scene ${sid} in ${wid}`);
    steps.push({ world: def, wid, i });
  }
  const ids = (t ?? "").split(",");
  const transitions = [];
  for (let k = 0; k < steps.length - 1; k++) {
    const consecutive = steps[k].wid === steps[k + 1].wid && steps[k + 1].i === steps[k].i + 1 && !steps[k].world.pack;
    const id = ids[k] || (consecutive ? "native" : DEFAULT_JOIN);
    transitions.push(id === "native" && consecutive ? "native" : await loadTransition(id === "native" ? DEFAULT_JOIN : id));
  }
  return { steps, transitions };
}
