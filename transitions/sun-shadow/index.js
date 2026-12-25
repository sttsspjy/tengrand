// The shadow of the house across the street slides over the page: first its roof and chimney, then the whole page lies in dusk, and the scenes change there.
// The tree at the far side of the house is what lets the sun back in, in patches between its leaves.
import { createGL, warm, HEAD, FULL_VS, rgb, luma, mix3, styler, calm, clamp, lerp, span, smooth, image } from "../louvre/kit.js";

const NORMAL = new URL("../../assets/mat/plaster_handfinished/normal.jpg", import.meta.url).href, TREE = new URL("./tree.webp", import.meta.url).href;
const SLANT = 0.30, TILT = 0.10;                                     // the sun is low and to one side: uprights lean, roofs run downhill
const LOW = 0.66, WALL = 3.30, TREEW = 1.34, KEEP = 0.20, ALL = WALL + TREEW - KEEP; // low wing with the roof, the house itself, the crown (its right edge disappears behind the house)

const FS = `${HEAD}
uniform sampler2D uTex, uTree; uniform vec2 uRes; uniform float uOff, uSx, uK, uRise, uDeep; uniform vec3 uDusk, uWarm;
float box(vec2 q, float u0, float u1, float top){ return max(max(u0-q.x, q.x-u1), q.y-top); }
// Every gap between leaves throws a round picture of the sun, so the crown is gathered over a disc that grows with its height above the street.
float crown(vec2 q, float r){
  vec2 uv = vec2((q.x+${ALL.toFixed(3)})/${TREEW.toFixed(2)}, .5-q.y/1.24); if (uv.x < -.05 || uv.x > 1.05) return 0.; float lod = max(log2(r*1024.*.55), 0.), s = 0., a = 6.2831*h12(gl_FragCoord.xy), w = .35;
  for (int i = 0; i < 14; i++) { float k = (float(i)+.5)/14., t = a*.12+float(i)*2.39996; vec2 p = uv+vec2(cos(t),sin(t))*sqrt(k)*r*vec2(.86,.81); s += textureLod(uTree, p, lod).r*step(p.x,1.)*step(0.,p.x); }
  return smoothstep(.02, .98, s/14.);
}
void main(){
  vec2 xy = (gl_FragCoord.xy-.5*uRes)/uRes.y; float v = xy.y + ${TILT.toFixed(2)}*xy.x - uRise, u = (xy.x - uOff + ${SLANT.toFixed(2)}*xy.y)/uSx; vec2 q = vec2(u, v);
  // The further the edge that throws it, the softer the shadow: crisp by the street, soft at the roof.
  float h = smoothstep(-.55,.45,xy.y), p = mix(.0030,.017,h*h), wall = box(q, -${WALL.toFixed(2)}, -${LOW}+.06, 3.), roof = min(box(q, -${LOW}, 0., .335), box(q, -.47, -.385, .425));
  float s = max(smoothstep(p,-p,wall), smoothstep(p*1.35,-p*1.35,roof)), d = min(wall, roof), tree = crown(q, mix(.0065,.021,h)); s = max(s, tree); if (u < -${(WALL).toFixed(2)}) d = min(d, .02);
  if (s < .001 && d > .16) discard;
  float sky = smoothstep(-.9,.9,dot(xy,vec2(-.55,.85))), open = 1.-.35*smoothstep(-.9,.9,dot(xy,vec2(.6,-.8)));   // dusk is a little lighter where the open sky reaches
  vec2 rl = texture(uTex, xy*.82+.2).xy*2.-1.; float rel = dot(rl, vec2(-.8,.55));
  // Evening gathers behind the front edge until the page is only a rumour, and thins again behind the tree.
  float deep = uDeep, a = s*mix(mix(.52,.70,open), .955, deep); vec3 c = uDusk*s*mix(1.40-.72*open, .50+1.55*sky*sky, deep)*(1.+rel*.95*deep);
  // The lit parts stay exactly as they are. Only along the shadow's own edge does the low sun graze: a narrow warm line that brings up the grain of the wall.
  float band = exp(-max(d,0.)/.030)*(1.-s)*uK*step(-${(WALL).toFixed(2)}, u);
  if (band > .01) { float g = dot(texture(uTex, xy*1.15).xy*2.-1., vec2(-.8,.55)); a += band*max(-g,0.)*.35; c += uWarm*band*(.040+max(g,0.)*.16); }
  c += uWarm*vec3(1.,.55,.25)*s*(1.-s)*4.*uK*mix(.045,.075,step(u,-${(WALL).toFixed(2)}));
  o = vec4(c + dith()*1.5, sat(a) + dith());
}`;

warm([[FULL_VS, FS]], NORMAL, TREE);

export default {
  id: "sun-shadow", name: "Passing shadow", line: "The shadow of a house crosses the page, everything falls to dusk, and the sun comes back through a tree onto the next one.", len: 1.5,
  mount(overlay, o) {
    if (o.reduced) return calm(overlay, o);
    const { a, b, themeA, themeB } = o, k = createGL(overlay), { gl } = k;
    if (!gl) return calm(overlay, o);
    const s = styler(a, b), main = k.program(FULL_VS, FS), tex = k.texture(NORMAL), tree = k.texture(TREE, { flip: false }), vao = gl.createVertexArray();
    const gA = rgb(themeA.ground), gB = rgb(themeB.ground), sr = (c) => c.map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)), sA = sr(gA), sB = sr(gB);
    const dusk = (g) => { const l = Math.sqrt(luma(g)); return [0.016 + 0.048 * l, 0.022 + 0.066 * l, 0.040 + 0.120 * l]; }, dA = dusk(gA), dB = dusk(gB), tint = (d, g) => d.map((v, i) => v * 0.7 + g[i] * 0.045), DA = tint(dA, sA), DB = tint(dB, sB);
    const NIGHT = [0.050, 0.068, 0.112];                              // the colour of the page at its darkest, the same for both scenes
    const sunA = smooth(clamp((sA[1] - 0.12) / 0.4)), sunB = smooth(clamp((sB[1] - 0.12) / 0.4)); // on a night page only the shadow itself passes
    let W, H, asp, sx;
    const resize = (w, h) => { W = w; H = h; asp = w / h; sx = clamp(asp / 1.78, 0.5, 1.25); k.size(w, h, 1.5); };
    resize(o.width, o.height);
    return {
      resize,
      seek(t) {
        const on = t > 0.0005 && t < 0.9995, wait = on && !k.ready(), live = on && !wait; k.show(live); s.set(a, { "z-index": "1" });
        if (!live) { s.set(b, { "z-index": "2", "clip-path": t < 0.5 ? "inset(0 100% 0 0)" : "none", "mask-image": "none" }); return; }
        const e = t + 0.30 * Math.sin(4 * Math.PI * t) / (4 * Math.PI) * -1, m = 0.5 * SLANT + 0.05, off = lerp(-asp / 2 - m, asp / 2 + 0.085 + (ALL - 0.15) * sx, e);
        // The next scene is let in while everything is dark, behind a very soft edge.
        const swap = span(t, 0.43, 0.545), x = lerp(-55, 100, swap), soft = `linear-gradient(100deg,#000 ${x.toFixed(2)}%,transparent ${(x + 55).toFixed(2)}%)`;
        s.set(b, { "z-index": "2", "clip-path": swap <= 0 ? "inset(0 100% 0 0)" : "none", "mask-image": swap <= 0 || swap >= 1 ? "none" : soft });
        k.begin(); gl.disable(gl.BLEND); gl.bindVertexArray(vao); const g = smooth(span(t, 0, 0.16)) * smooth(span(1 - t, 0, 0.10)), half = smooth(span(t, 0.35, 0.65)), deep = smooth(span(t, 0.27, 0.42)) * (1 - smooth(span(t, 0.56, 0.72)));
        main.use().tex("uTex", 0, tex).tex("uTree", 1, tree).set("uRes", [k.canvas.width, k.canvas.height]).set("uOff", off).set("uSx", sx).set("uK", g * lerp(sunA, sunB, half)).set("uRise", 0.10 * Math.min(t, 0.5) - 0.04).set("uDeep", deep).set("uDusk", mix3(mix3(DA, DB, half), NIGHT, deep)).set("uWarm", mix3([1, 0.93, 0.82], [1, 0.82, 0.58], lerp(sA[1], sB[1], half))); k.full();
      },
      dispose() { s.clear(); k.dispose(); },
    };
  },
};
