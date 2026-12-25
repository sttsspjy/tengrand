// The sentence on a bed of polished pins.
import * as THREE from "three";
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { quote } from "../content.js";
import { Pipeline } from "./gfx.js";
import { pins } from "./pins.js";

export default {
  theme: { ground: "#0b0e12", ink: "#e9eef2", accent: "#b9c4cd", dark: true },
  async mount(root, { reduced, width, height, quality, breathe }) {
    const { weak, strong, phone } = quality; root.classList.add("qb"); root.innerHTML = `<canvas aria-hidden="true"></canvas><h2>${quote}</h2>`;
    const renderer = new THREE.WebGLRenderer({ canvas: root.querySelector("canvas"), antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    let W = width, H = height, scale = 1, slow = 0;
    const pipe = new Pipeline(renderer, { taps: weak ? 7 : strong ? 28 : 14, lean: !strong, samples: weak ? 2 : 4 }), scene = pins({ renderer, reduced, weak }, quote);
    await document.fonts.load('700 100px "Archivo Variable"', quote); await scene.prepare(W / H < 0.8); await breathe();
    // very fine subject: where the machine allows it, it is drawn a little larger than the screen and scaled down
    const fit = () => { const dpr = Math.min(devicePixelRatio || 1, 1.5), px = (strong ? Math.max(dpr, W / H < 0.8 ? 2 : 1.35) : phone ? Math.max(dpr, 1.5) : weak ? dpr * 0.9 : dpr) * scale, w = Math.round(W * px), h = Math.round(H * px); renderer.setPixelRatio(1); renderer.setSize(Math.min(w, Math.round(W * dpr)), Math.min(h, Math.round(H * dpr)), false); scene.resize(W, H, px); pipe.resize(w, h, w / renderer.domElement.width); };
    fit(); await renderer.compileAsync(scene.scene, scene.camera); await renderer.compileAsync(pipe.grade.scene, pipe.grade.cam);
    return {
      resize(w, h) { if (w === W && h === H) return; W = w; H = h; fit(); },
      frame(u, time, dt, pointer) {
        slow = dt > 0.021 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 24 && scale > 0.7) { scale *= 0.85; slow = 0; fit(); } // gives way on slow machines
        scene.frame(u, reduced ? 0 : time, dt, pointer); pipe.render(scene);
      },
      dispose() { scene.dispose(); pipe.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
    };
  },
};
