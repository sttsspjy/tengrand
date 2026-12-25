// Quotes A: four unrelated quote slides that share one renderer. Each scene lives in its own file.
import * as THREE from "three";
import "./style.css";
import chladni from "./chladni.js";
import eye from "./eye.js";
import vantage from "./vantage.js";
import pendulums from "./pendulums.js";

const makers = [chladni, eye, vantage, pendulums];

export default {
  id: "quotes-a", name: "Quotes A", pack: true,
  line: "Four lines, each acted out by one physical object: humming sand, a living eye, paint that needs one viewpoint, a row of pendulums.",
  theme: { ...chladni.theme },
  palettes: [{ id: "home", name: "Home", ground: chladni.theme.ground, ink: chladni.theme.ink, accent: chladni.theme.accent }],
  scenes: makers.map((m) => ({ role: "quote", ...m.meta, theme: m.theme })),
  async mount(root, { reduced = false, width = innerWidth, height = innerHeight }) {
    root.classList.add("qa");
    const canvas = document.createElement("canvas"); canvas.setAttribute("aria-hidden", "true"); root.append(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // scenes write display values themselves
    renderer.autoClear = false; renderer.info.autoReset = true;
    let W = width, H = height, cur = -1, slow = 0, scale = 1;
    const dpr = () => Math.min(devicePixelRatio || 1, 2);
    const ratioOf = (k) => Math.max(0.75, Math.min(dpr(), makers[k].maxRatio ?? 2) * scale);
    const ctx = { renderer, root, reduced, size: () => [W, H] };
    renderer.setPixelRatio(dpr()); renderer.setSize(W, H, false);
    const scenes = [];
    for (const m of makers) { const el = document.createElement("section"); el.className = `qa-s qa-${m.meta.id}`; el.style.visibility = "hidden"; root.append(el); scenes.push(m.create({ ...ctx, el })); }
    const live = await Promise.all(scenes);
    const apply = (k) => { renderer.setPixelRatio(ratioOf(k)); renderer.setSize(W, H, false); live[k].resize(W, H, ratioOf(k)); };
    return {
      frame(u, time, dt, pointer) {
        const k = Math.min(live.length - 1, Math.max(0, Math.floor(u)));
        if (k !== cur) { if (cur >= 0) live[cur].el.style.visibility = "hidden"; cur = k; live[k].el.style.visibility = ""; root.dataset.scene = makers[k].meta.id; apply(k); slow = 0; }
        // Laptops: give up resolution before frame rate.
        if (dt > 1 / 45) { if (++slow > 50 && scale > 0.6) { scale -= 0.15; slow = 0; apply(k); } } else if (slow > 0) slow -= 0.5;
        live[k].frame(u - k, time, dt, pointer);
      },
      resize(w, hh) { W = w; H = hh; if (cur >= 0) apply(cur); else renderer.setSize(W, H, false); },
      setPalette() {},
      press(x, y) { if (cur >= 0) live[cur].press?.(x, y); },
      dispose() { for (const s of live) s.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.replaceChildren(); root.classList.remove("qa"); },
    };
  },
};
