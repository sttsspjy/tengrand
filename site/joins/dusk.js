// Into the shadow: the first scene flies down into the shadow it casts itself, this join closes the dark round that point, and the next scene comes
// up out of the same dark. Both scenes move themselves (see `on` and `from` in story.js); this only draws the dark, and changes them where nothing can be seen.
import { HEAD, FULL_VS, styler, clamp, span, smooth } from "./kit.js";

const FS = `${HEAD}
uniform vec2 uRes; uniform float uIn, uOut;
void main(){
  vec2 p = (gl_FragCoord.xy - .5*uRes)/uRes.y; float r = length(p*vec2(.72, 1.)) + .05*(vn(p*2.3 + 4.) - .5);
  // it gathers from the middle outwards, and thins in the same order
  float a = smoothstep(0., 1., uIn*2.1 - r*1.1) * (1. - smoothstep(0., 1., uOut*2.1 - r*1.1));
  vec3 c = mix(vec3(.060, .076, .118), vec3(.092, .114, .172), smoothstep(-.6, .6, dot(p, vec2(-.5, .85))));
  o = vec4(c*a + dith()*a, a);
}`;

let prog;
export default {
  async prepare(k) { prog = k.program(FULL_VS, FS); await k.linked(prog); k.rehearse(prog); this.k = k; },
  start({ a, b }) {
    const { k } = this, s = styler(a, b); let swap = 0; s.set(a, { "z-index": 1 });
    return {
      sees: () => [swap < 1, swap > 0],
      seek(t) {
        swap = span(t, 0.485, 0.515); s.set(b, { "z-index": 2, opacity: swap.toFixed(3), visibility: swap > 0 ? "visible" : "hidden" });
        const into = smooth(span(t, 0.33, 0.49)), out = smooth(span(t, 0.51, 0.72)); if (into <= 0 || out >= 1) { k.show(false); return; }
        k.begin(); prog.use().set("uRes", [k.w, k.h]).set("uIn", clamp(into)).set("uOut", clamp(out)); k.full(); k.show(true);
      },
      end() { s.clear(); },
    };
  },
};
