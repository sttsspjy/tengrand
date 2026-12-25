// Quotes B: four independent quote slides. Each sentence is made of one physical thing.
import * as THREE from "three";
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { quotes } from "../../player/content.js";
import { Pipeline } from "./gfx.js";
import dominoes from "./scenes/dominoes.js";
import pins from "./scenes/pins.js";
import matches from "./scenes/matches.js";
import fur from "./scenes/fur.js";

const makers = [dominoes, pins, matches, fur];
const words = [quotes.motion, quotes.alive, quotes.louder, quotes.alive];
const theme = { ground: "#eeb9b6", ink: "#0d4a3a", accent: "#0d4a3a", dark: false };

export default {
  id: "quotes-b", name: "Quotes B", line: "Four sentences, each made of one physical thing.", pack: true,
  theme,
  palettes: [{ id: "home", name: "Home", ground: theme.ground, ink: theme.ink, accent: theme.accent }],
  scenes: [
    { id: "dominoes", role: "quote", name: "Dominoes", len: 4, hold: [0.04, 0.93], still: 0.8 },
    { id: "pins", role: "quote", name: "Pin screen", len: 4, hold: [0.02, 0.92], still: 0.76, theme: { ground: "#0b0e12", ink: "#e9eef2", accent: "#b9c4cd", dark: true } },
    { id: "matches", role: "quote", name: "Matches", len: 4, hold: [0.06, 0.94], still: 0.6, theme: { ground: "#120d0a", ink: "#f2e6d2", accent: "#ff9a3c", dark: true } },
    { id: "fur", role: "quote", name: "Fur", len: 3.2, hold: [0.1, 0.92], still: 0.7, theme: { ground: "#46200f", ink: "#f6cb9b", accent: "#e39a63", dark: true } },
  ],
  async mount(root, { reduced, width, height }) {
    root.classList.add("qb");
    root.innerHTML = `<canvas aria-hidden="true"></canvas>` + words.map((w) => `<h2>${w}</h2>`).join("");
    const canvas = root.querySelector("canvas"), heads = [...root.querySelectorAll("h2")];
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const pipe = new Pipeline(renderer);
    await Promise.all([document.fonts.load('800 100px "Archivo Variable"', "Motion."), document.fonts.load('700 100px "Archivo Variable"', "Motion.")]);
    let W = width, H = height, scale = 1, size = 0, last = -1, slow = 0;
    const ctx = { renderer, reduced };
    const live = makers.map((m, i) => m(ctx, words[i]));
    const fit = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale;
      renderer.setPixelRatio(1); renderer.setSize(Math.round(W * dpr), Math.round(H * dpr), false); size = 0;
      for (const s of live) s.resize(W, H, (s.px = scale < 1 ? dpr : Math.max(dpr, (W / H < 0.8 && s.fineTall) || s.fine || 1)));
      inner(live[Math.max(0, last)].px);
    };
    // Very fine subjects are drawn a little larger than the screen and scaled down.
    const inner = (px) => { if (px !== size) { size = px; pipe.resize(Math.round(W * px), Math.round(H * px)); } };
    fit();
    for (const s of live) { await renderer.compileAsync(s.scene, s.camera); if (s.overlay) await renderer.compileAsync(s.overlay, s.camera); }
    for (const p of [pipe.lens, pipe.grade]) await renderer.compileAsync(p.scene, p.cam);
    return {
      setPalette() {},
      resize(w, h) { if (w === W && h === H) return; W = w; H = h; fit(); },
      frame(u, time, dt, pointer) {
        const i = Math.min(3, Math.floor(u)), s = live[i];
        if (i !== last) { heads.forEach((h, k) => (h.hidden = k !== i)); last = i; slow = 0; inner(s.px); }
        // Drop resolution once if this machine cannot keep up.
        slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 50 && scale > 0.7) { scale *= 0.82; slow = 0; fit(); }
        s.frame(u - i, reduced ? 0 : time, dt, pointer);
        pipe.render(s);
      },
      press(x, y) { live[last]?.press?.(x, y); },
      dispose() { for (const s of live) s.dispose(); pipe.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
    };
  },
};
