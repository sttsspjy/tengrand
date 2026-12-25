// Six dyes that look right as silk. The one that stands clearest of both pages is used; the next page's accent only breaks a near tie. Peach, tan and pale pink are not here: on cloth they read as skin.
import { rgb, luma, mix3, chroma, hue, loud, clamp } from "../louvre/kit.js";
export const DYES = { saffron: ["#e39a12", "#b9740c"], green: ["#146b50", "#3a866c"], ink: ["#1f4590", "#4a6cab"], oxblood: ["#861a26", "#9c3a3e"], pearl: ["#a9b0b8", "#c3c8cd"], ivory: ["#e6dfcf", "#cfc6b2"] };
const L = (c) => Math.cbrt(luma(c)), turn = (a, b) => Math.abs(((hue(a) - hue(b) + 540) % 360) - 180);
export function dyeFor(gA, gB, accent) {
  const apart = (c, g) => { const strong = Math.min(chroma(c), chroma(g)) > 0.045; return Math.min(Math.abs(L(c) - L(g)), 0.42) * 1.5 + (strong ? clamp(turn(c, g) / 90) * 0.30 : 0.10); };
  const score = (name) => { const c = rgb(DYES[name][0]); let s = Math.min(apart(c, gA), apart(c, gB)) + 0.35 * (apart(c, gA) + apart(c, gB));
    if (chroma(accent) > 0.05 && chroma(c) > 0.05) s += 0.12 * (1 - clamp(turn(c, accent) / 60));
    if (loud(gA) || loud(gB)) s += { ivory: 0.25, pearl: 0.12, ink: 0, saffron: -0.6, oxblood: -0.5, green: -0.35 }[name]; // beside flat red only a neutral cloth is calm enough
    if (name === "saffron") s += 0.06; if (name === "pearl") s -= 0.05; return s; };
  const name = Object.keys(DYES).sort((p, q) => score(q) - score(p))[0], [f, r] = DYES[name].map((c) => rgb(c)); return { name, dye: f, reverse: mix3(f, r, 0.8) };
}
