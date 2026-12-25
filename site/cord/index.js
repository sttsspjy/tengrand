// The way to get in touch: a cord running out of a tin can, across a pale table. Drawn again only when a hand moves the cord.
import * as THREE from "three";
import "@fontsource-variable/wix-madefor-display";
import "./style.css";
import { profile } from "../content.js";
import { clamp } from "../util.js";
import { createEngine } from "./engine.js";
import { can as place, piece } from "./path.js";
import { createCan } from "./can.js";

const theme = { ground: "#e9eff2", ink: "#101a40", accent: "#1a3cad" };

// the centre line, and the angle between the carried frame and "up" at its start
const base = (() => { const b = Uint8Array.from(atob(piece.points), (c) => c.charCodeAt(0)), a = new Int16Array(b.buffer), P = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { P[i] = a[i] / 64 + piece.x; P[i + 1] = a[i + 1] / 64 + piece.y; P[i + 2] = a[i + 2] / 256; } return P; })();

export default {
  theme,
  async mount(root, { reduced, width, height, quality, breathe }) {
    const { weak, strong, phone } = quality; root.classList.add("cord");
    root.innerHTML = `<canvas aria-hidden="true"></canvas><section class="contact"><h2 class="sr">Contact</h2><p class="mail"><a href="mailto:${profile.email}"><span class="t1">${profile.email}</span></a></p><p class="git"><a href="${profile.github}" target="_blank" rel="noopener"><span class="t1">GitHub</span></a></p></section>`;
    root.style.color = theme.ink;
    let W = width, H = height, wide = W / H > 0.9, scale = 1, slow = 0;
    const E = await createEngine(root.querySelector("canvas"), { light: [-0.55, 0.5, 0.72], weak, strong, breathe }), U = E.U, L0 = U.uL.value.clone(), can = createCan(E, place.x - 0.6, place.y, place.z);
    U.uCan.value.set(place.x, place.y, place.z, 25); E.setColours(theme); U.uGrade.value.set(1.1, 0.98, 0.7, 0); U.uGnd.value.set(0.5, 0.14, 0.09);
    const N = base.length / 3, out = new Float32Array(base.length);
    const layout = () => { // the camera never moves here
      wide = W / H > 0.9; E.per = (wide ? 38 : 83) * (weak ? 0.6 : 1); root.classList.toggle("tall", !wide); const dpr = devicePixelRatio || 1; E.resize(W, H, (phone ? Math.min(2, dpr) : strong ? Math.min(2, dpr < 1.3 && wide ? 1.25 : dpr) : Math.min(1.5, dpr)) * scale);
      const yaw = wide ? 1.4 : 1.05, y = wide ? place.y - 19 : place.y - 13, x = wide ? place.x + 8 : place.x + 21; E.look(x, y, wide ? 9.5 : 0, wide ? 50 * Math.max(1, 1.72 / (W / H)) : 111, wide ? 1.08 : 0.98, yaw);
      const l = yaw * 0.75, c = Math.cos(l), s = Math.sin(l), a = ((wide ? 76 : 70) * Math.PI) / 180; U.uL.value.set(L0.x * c - L0.y * s, L0.x * s + L0.y * c, L0.z); U.uEdge.value.set(Math.cos(a), Math.sin(a), 0.24, wide ? 0.08 : 0.07); dirty = true;
    };
    // the address rises from behind its own baseline
    const words = [...root.querySelectorAll(".t1")]; let said = -1;
    const say = (u) => { const v = reduced ? 1 : clamp((u - 5.3) / 0.2); if (v === said) return; said = v; words.forEach((el, i) => { const k = v >= 1 ? 1 : clamp((u - 5.3 - 0.05 * i) / 0.2), y = v >= 1 ? 0 : 138 * (1 - k) ** 3.2; el.style.transform = y ? `translate3d(0,${y.toFixed(2)}%,0)` : ""; el.style.clipPath = ""; }); };
    // ---- the hand
    const hand = { x: 0, y: 0, k: 0, ready: false }, ray = new THREE.Vector3(), wave = { t: 9, x: 0, y: 0 }; let dirty = true;
    const onGround = (px, py, z) => { ray.set(px * 2 - 1, 1 - py * 2, 0.5).unproject(E.cam).sub(E.cam.position); const t = (z - E.cam.position.z) / ray.z; return [E.cam.position.x + ray.x * t, E.cam.position.y + ray.y * t]; };
    const pose = () => { // a finger moves the cord a little out of its way
      out.set(base); const wk = wave.t < 1.6 && !reduced ? Math.exp(-wave.t * 2.6) : 0; let near = false;
      if (hand.k > 0.01 || wk > 0.01) for (let i = 0; i < N; i++) { const o = i * 3, dx = out[o] - hand.x, dy = out[o + 1] - hand.y; let d = Math.hypot(dx, dy); if (hand.k > 0.01 && d < 16) { near = true; const f = (hand.k * 2.1 * Math.exp(-(d * d) / 27.04) * d) / (d + 0.9) / (d + 1e-4); out[o] += dx * f; out[o + 1] += dy * f; }
        if (wk > 0.01) { d = Math.hypot(out[o] - wave.x, out[o + 1] - wave.y); const q = d - wave.t * 46; if (q > -14 && q < 8) out[o + 2] += wk * 2.4 * Math.exp(-(q * q) / 18); } }
      return near || wk > 0.01;
    };
    await Promise.all(["500 40px", "400 18px"].map((f) => document.fonts.load(`${f} "Wix Madefor Display Variable"`))); await breathe();
    layout(); let bent = false; const draw = () => { E.setPath(out, N, { s0: piece.s, theta0: piece.turn }); E.render(24); };
    pose(); E.setPath(out, N, { s0: piece.s, theta0: piece.turn }); await E.compile(); await breathe(); draw();
    return {
      resize(w, h) { W = w; H = h; layout(); },
      press(x, y) { const [gx, gy] = onGround(x, y, 1); wave.t = 0; wave.x = gx; wave.y = gy; },
      frame(u, time, dt, pointer) {
        say(u); let moved = false;
        if (pointer.active && !reduced) { const [px, py] = onGround(pointer.x, pointer.y, 1), k = 1 - Math.exp(-dt * 9); if (!hand.ready) { hand.x = px; hand.y = py; hand.ready = true; } const mx = (px - hand.x) * k, my = (py - hand.y) * k; if (Math.abs(mx) + Math.abs(my) > 2e-3) { hand.x += mx; hand.y += my; moved = true; } if (hand.k < 0.995) { hand.k += (1 - hand.k) * (1 - Math.exp(-dt * 4)); moved = true; } }
        else if (hand.k > 0) { hand.k *= Math.exp(-dt * 4); moved = true; if (hand.k < 0.01) { hand.k = 0; hand.ready = false; } }
        if (wave.t < 1.7) { wave.t += dt; moved = true; }
        if (!moved && !dirty) return;
        const now = pose(); if (!now && !bent && !dirty) return; bent = now;
        slow = dt > 0.021 && !dirty ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 16 && scale > 0.66) { scale *= 0.85; slow = 0; layout(); } // gives way on slow machines
        draw(); dirty = false;
      },
      dispose() { can.dispose(); E.dispose(); root.innerHTML = ""; root.classList.remove("cord", "tall"); root.removeAttribute("style"); },
    };
  },
};
