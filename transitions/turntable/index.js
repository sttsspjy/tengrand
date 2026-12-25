// Both scenes are painted flats, back to back on a stage turntable. The camera steps back, the table turns once, the camera steps in.
import { glCanvas, styler, linear, span, smooth, smoother, heavy, lerp, material, calm } from "../set-b/kit.js";
import { snapper } from "../set-b/snap.js";

const LENS = 4.3, THICK = 0.13; // lens length in half frame heights; thickness of the flat in the same unit
const boards = material(new URL("./mat/floor.jpg", import.meta.url).href);

const FRAG = /* glsl */ `
uniform float uAsp, uPhi, uPitch, uStep, uPool, uSnap; uniform vec3 uCam, uLamp, uFront, uBack; uniform sampler2D uFace, uFloor;
const float TH = ${THICK.toFixed(3)}, LENS = ${LENS.toFixed(3)}, WZ = -3.3; const int AA = 8;
const vec3 WARM = vec3(1., .915, .80);
vec3 spin(vec3 p){ float c = cos(uPhi), s = sin(uPhi); return vec3(p.x*c - p.z*s, p.y, p.x*s + p.z*c); }     // stage to flat
vec3 unspin(vec3 p){ float c = cos(uPhi), s = sin(uPhi); return vec3(p.x*c + p.z*s, p.y, -p.x*s + p.z*c); }
float box(vec3 o, vec3 d, vec3 r, out vec3 n){ vec3 m = 1. / d, k = abs(m) * r, t1 = -m*o - k, t2 = -m*o + k; float a = max(max(t1.x, t1.y), t1.z), b = min(min(t2.x, t2.y), t2.z); n = -sign(d) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz); return a > b || b < 0. ? -1. : a; }
// how much of the lamp the flat hides from a point on the stage; the edge softens with distance
float shadow(vec3 p, float far){
  vec3 a = spin(p), l = spin(uLamp), d = l - a; float s = -a.z / (abs(d.z) < 1e-4 ? 1e-4 : d.z);
  vec3 r = vec3(uAsp, 1., TH * .5); float side = abs(normalize(d).z);
  if (s <= 0. || s >= 1.) { s = clamp(-dot(a.xz, d.xz) / dot(d.xz, d.xz), 0., 1.); }
  vec3 q = a + d * s; float pen = .008 + .030 * s * length(d) * .5 * far;
  float dx = r.x - abs(q.x), dy = r.y - abs(q.y), dz = r.z - abs(q.z), w = pen / max(side, .30);
  return smoothstep(-w, w, dx) * smoothstep(-pen, pen, dy) * smoothstep(-pen, pen * .2, dz);
}
// a profile spot: even in the middle, one clean edge, a trace of spill outside it
float beam(vec3 p){ vec3 d = uLamp - p, aim = normalize(uLamp - vec3(0., -.12, 0.)); float ax = dot(d, aim), rr = length(d - aim * ax) / ax * length(uLamp); float x = rr / uPool; return (smoothstep(1.03, .955, x) * mix(.80, 1.12, exp(-x * x * 1.9)) + .035 * exp(-max(x - 1., 0.) * 2.6)); }
float lampOn(vec3 p, vec3 n){ return sat(dot(n, normalize(uLamp - p))) * beam(p); }
vec3 face(vec2 h, bool front, float lod){ vec2 uv = vec2(front ? h.x : -h.x, -h.y) / vec2(uAsp, 1.) * .5 + .5; vec3 c = textureLod(uFace, uv, max(lod - 1., 0.)).rgb; return c * c * (.6 + .4 * c); }
// black painted stage boards: every board is taken from another place along the scan, so nothing repeats
vec3 boardsAt(vec2 g, out float row){
  const float K = 11.; vec2 uv = g.yx * .56 + vec2(.004, .3), dx = dFdx(uv), dy = dFdy(uv); float f = (uv.x - .0045) * K; row = floor(f); f = fract(f); float fw = fwidth(uv.x * K); uv.y += hash(vec2(row, 3.)) * 7.; uv.x += floor(hash(vec2(row, 9.)) * K) / K;
  vec3 c = textureGrad(uFloor, uv, dx, dy).rgb; c.r *= mix(1., smoothstep(0., .045 + fw, min(f, 1. - f)), .85 * min(1., .09 / fw)); return c;
}
// Canvas on a frame: it hangs a little slack between the stretchers, the paint went on with a wide brush, and close up there is the weave. Slopes only; the lamp has to rake across them to show anything.
vec2 slope(vec2 h, float px){
  vec2 e = vec2(.02, 0.), q = h * vec2(1.15, .8) + 3.; float a = vnoise(q); vec2 g = vec2(vnoise(q + e.xy) - a, vnoise(q + e.yx) - a) / .02 * .034;
  float lean = vnoise(h * 1.3 + 8.) - .5; vec2 r = vec2(h.x + h.y * lean * .5, h.y - h.x * lean * .5), b = r * vec2(13., 62.) + 5.; float c = vnoise(b); g += vec2(vnoise(b + e.xy * 6.) - c, vnoise(b + e.yx * 6.) - c) / .12 * vec2(.022, .062) * (.4 + .6 * vnoise(h * 3. + 1.));
  // threads: long and thin both ways, never the same twice, so they cannot line up with the pixels
  float fine = smoothstep(.0060, .0026, px), t1 = vnoise(h * vec2(22., 250.) + 2.), t2 = vnoise(h * vec2(250., 22.) + 9.); return g + vec2(vnoise(h * vec2(250., 22.) + vec2(9.5, 9.)) - t2, vnoise(h * vec2(22., 250.) + vec2(2., 2.5)) - t1) * .17 * fine; }
void main(){
  vec2 p = (gl_FragCoord.xy * 2. - uRes) / uRes.y; float cp = cos(uPitch), sp = sin(uPitch), px = 2. / uRes.y;
  vec3 d = vec3(p, -LENS); d = normalize(vec3(d.x, d.y*cp + d.z*sp, d.z*cp - d.y*sp));
  vec3 r = vec3(uAsp, 1., TH * .5), lo = spin(uCam);
  // eight samples decide how much of this pixel is painted face and how much is the side of the frame
  float cf = 0., cs = 0., ft = 0., st = 0.; vec3 fd = vec3(0.), sd = vec3(0.), sn = vec3(1., 0., 0.);
  for (int i = 0; i < AA; i++) {
    vec2 j = (vec2((float(i) + .5) / float(AA), fract(float(i) * .625 + .0625)) - .5) * px; vec3 e = vec3(p + j, -LENS), n; e = normalize(vec3(e.x, e.y*cp + e.z*sp, e.z*cp - e.y*sp)); e = spin(e);
    float h = box(lo, e, r, n); if (h > 0.) { if (abs(n.z) > .5) { cf += 1.; ft = h; fd = e; } else { cs += 1.; st = h; sd = e; sn = n; } }
  }
  float tf = d.y < 0. ? (-1. - uCam.y) / d.y : 1e5; float tw = d.z < 0. ? (WZ - uCam.z) / d.z : 1e5;
  bool floorHit = tf < tw; float t = min(tf, tw); vec3 P = uCam + d * t, N = floorHit ? vec3(0,1,0) : vec3(0,0,1);
  float rad = length(P.xz), disc = length(vec2(uAsp, TH)) * 1.07, rw = fwidth(rad) + .0004, gap = 0., bev = 0.; vec3 alb = vec3(.030, .0285, .027); float gloss = 0., tone = 0.; vec3 col;
  float bm = beam(P), wide = smoothstep(.24, .62, abs(normalize(spin(uLamp)).z)), sh = 1. - shadow(P, 1. + 3.2 * sat((-1.4 - P.z) / 1.9)) * (floorHit ? 1. : wide);        // edge on to the lamp the flat throws only a sliver: that light washes round
  if (floorHit) {
    bool on = rad < disc; float row; vec2 g = on ? spin(P).xz : P.xz; vec3 b = boardsAt(on ? g : g + 31., row);
    tone = b.r * b.r; vec2 tilt = (b.gb - .5) * vec2(1., -1.); vec3 n = normalize(vec3(tilt.y * 1.1, 1., tilt.x * 1.1)); if (on) n = unspin(n);
    alb = vec3(.052, .050, .048) * (.50 + 3.4 * min(tone, .34)) * (.88 + .24 * hash(vec2(row, 5.))) * (.80 + .40 * vnoise(P.xz * 1.3 + 7.)); N = n;
    // a real slot runs round the table; both lips are rounded and the one facing the lamp shines
    float e = rad - disc, w = .0065; gap = smoothstep(w + rw, w - rw * .3, abs(e)) * min(1., w * 2.2 / rw); float lip = smoothstep(w + .020 + rw, w + rw * .5, abs(e)) * (1. - gap); vec2 out2 = P.xz / rad;
    float turned = dot(out2, normalize(uLamp.xz)) * sign(-e); bev = lip * (.10 + .90 * pow(sat(turned * .5 + .5), 3.)) * min(1., .012 / rw);
    gloss = (1. - gap) * mix(1., .30, sat(tone * 3.)) * (.75 + .5 * vnoise(P.xz * vec2(1.1, 3.) + 2.));
    vec3 a = spin(P); vec2 q2 = abs(a.xz) - r.xz; float near = length(max(q2, 0.)), touch = 1. - .85 * exp(-near / .045);
    col = alb * (WARM * lampOn(P, N) * sh * 3.6 + vec3(.075, .072, .070) * touch);
    // bounce: the lit canvas colours the boards in front of it
    float zf = a.z - sign(a.z) * r.z, ax = clamp(a.x, -uAsp, uAsp); vec3 fw = unspin(vec3(ax, -.35, sign(a.z) * r.z)); float lf = lampOn(fw, unspin(vec3(0., 0., sign(a.z)))); vec3 fc = face(vec2(ax, -.3), a.z > 0., 6.);
    bool seen = a.z * lo.z > 0.; if (!seen) fc = (a.z > 0. ? uFront : uBack) * .8;
    col += alb * fc * lf * 2.6 * exp(-abs(zf) / .75) * exp(-max(abs(a.x) - uAsp, 0.) / .5);
    // satin paint: the lit canvas stands in the boards as a long soft reflection
    vec3 rd = reflect(d, normalize(vec3(n.x * .22, 1., n.z * .22))), acc = vec3(0.); float fr = .045 + .955 * pow(1. - sat(-d.y), 5.);
    vec3 o2 = spin(P + vec3(0., .002, 0.)); float zs = sign(o2.z) * r.z;
    for (int i = 0; i < 5; i++) { vec3 q = normalize(rd + vec3((float((i * 2) % 5) - 2.) * .016, (float(i) - 1.4) * .050, 0.)), d2 = spin(q); float tr = (zs - o2.z) / (abs(d2.z) < 1e-3 ? 1e-3 : d2.z); acc += vec3(.012, .011, .010) * beam(P + q * 2.);
      if (abs(o2.z) > r.z && tr > 0.) { vec3 h = o2 + d2 * tr; float soft = .012 + tr * .11, cover = smoothstep(-soft, soft, r.x - abs(h.x)) * smoothstep(-soft, soft, 1. - h.y) * step(-1., h.y); acc += face(vec2(clamp(h.x, -r.x, r.x), min(h.y, 1.)), zs > 0., clamp(3.4 + tr * 2.4, 0., 6.5)) * (.05 + lampOn(unspin(vec3(h.xy, zs)), unspin(vec3(0., 0., sign(zs)))) * 1.25) * cover * exp(-tr * 1.15); }
    }
    col = col * (1. - fr * gloss * .8) + acc / 5. * fr * gloss * 1.7;
    col = mix(col, vec3(.0012), gap); col += WARM * bev * bm * sh * .42;
  } else {
    // the back wall of the house, black distemper with old brush marks
    float brush = vnoise(vec2(P.x * 9., P.y * 1.7)) * .5 + vnoise(P.xy * vec2(31., 4.) + 3.) * .3 + vnoise(P.xy * 1.1 + 5.) * .7;
    alb = vec3(.034, .0325, .031) * (.62 + .50 * brush); float foot = smoothstep(0., .5, P.y + 1.);
    col = alb * (WARM * lampOn(P, N) * sh * 3.4 + vec3(.075, .072, .070) * (.45 + .55 * foot)) * (1. - .75 * exp(-(P.y + 1.) / .03));
  }
  float v = length(p / vec2(max(uAsp, 1.), 1.)); col *= mix(1., .55, smoothstep(.55, 1.45, v));
  vec4 stage = paint(col, 1.);
  if (cf + cs < .5) { outColor = stage; return; }
  vec4 acc = stage * (float(AA) - cf - cs);
  if (cf > 0.) {
    // the painted face is the live scene below this canvas: only light and shade are laid over it
    vec3 h = lo + fd * ft; bool front = h.z > 0.; vec3 wp = unspin(h), wn = unspin(vec3(0., 0., front ? 1. : -1.)); vec2 ed = vec2(uAsp - abs(h.x), 1. - abs(h.y));
    vec3 toL = uLamp - wp; float dl = length(toL), lit = lampOn(wp, wn) * 1.42, foot = 1. - .30 * exp(-(h.y + 1.) / .09), e = min(ed.x, ed.y);
    vec3 fl = spin(toL / dl); fl.z = abs(fl.z); vec2 sl = slope(h.xy * vec2(front ? 1. : -1., 1.), px * ft / LENS); float rel = clamp(-dot(sl * vec2(front ? 1. : -1., 1.), fl.xy) / max(fl.z, .30), -.45, .45) * uStep;
    float fall = 1. - .50 * smoothstep(-.75, .95, dot(vec2(wp.x / uAsp * clamp(-uLamp.x / 4., -1., 1.), -wp.y), vec2(.62, .42)));        // the lamp stands close: the far lower corner gets about a quarter less
    float bare = (.13 + min(lit, 1.) * .87) * fall * foot, k = mix(1., clamp(bare * (1. + rel), 0., 1.), uStep); k *= mix(1., .82 + .18 * smoothstep(0., .02, e), uStep); float ks = pow(k, 1. / 2.2);
    // the fold of the canvas over the frame catches the lamp, so a dark picture still has an edge
    float rim = smoothstep(.0075 + px, .0045, e) * lit * uStep; vec3 edge = WARM * rim * (h.y > 0. && ed.y < ed.x ? .34 : .20);
    vec3 H = normalize(normalize(uLamp - wp) - d); edge += WARM * (pow(sat(dot(H, wn)), 24.) * .055 + max(rel, 0.) * .10 + .006) * uStep * sat(lit);                 // matt paint still gives a little light back, also where it is black
    float al = 1. - ks; al = al > 0. ? sat(al + dither(gl_FragCoord.xy) * 1.4) : 0.; vec4 live = vec4(min(edge, vec3(max(al, .0))), al);
    // almost edge on the page itself would turn jagged, so the last degrees are drawn from a filtered copy
    if (uSnap > 0.) { vec2 uv = vec2(front ? h.x : -h.x, -h.y) / vec2(uAsp, 1.) * .5 + .5; vec3 c = texture(uFace, uv).rgb * ks + edge; live = mix(live, vec4(c, 1.), uSnap); }
    acc += live * cf;
  }
  if (cs > 0.) {
    // the side: canvas wrapped round a pine frame, one cloth from each scene
    vec3 h = lo + sd * st, n = sn, wp = unspin(h), wn = unspin(sn); float z = h.z / (TH * .5), lit = lampOn(wp, wn);
    float grn = vnoise(vec2(h.y * 2.2 + 3., h.z * 90.)) * .6 + vnoise(vec2(h.y * 9., h.z * 210.)) * .4 - .5; float knot = smoothstep(.16, .0, length(vec2((fract(h.y * .8 + .3) - .5) * 1.2, z * .5 - .1)));
    vec3 pine = vec3(.42, .275, .150) * (1. + grn * .6) * (1. - knot * .4); float lip = .46 + (vnoise(vec2(h.y * 7., 2.)) - .5) * .05 + (vnoise(vec2(h.y * 40., 2.)) - .5) * .02;
    vec3 cloth = (z > 0. ? uFront : uBack) * (.90 + .20 * vnoise(vec2(h.y * 160., h.z * 300.))) * (1. - .16 * vnoise(vec2(h.y * 26., h.z * 9.))); float on = smoothstep(lip - .015, lip + .015, abs(z));
    vec2 sp = vec2((fract(h.y * 4.6 + .2) - .5) / 4.6, (abs(z) - lip - .11) * TH * .5); float staple = smoothstep(.0022 + px * .7, .0012, abs(sp.y)) * smoothstep(.0135, .0115, abs(sp.x));
    vec3 m = mix(pine, cloth, on); m *= 1. - .45 * smoothstep(lip - .16, lip, abs(z)) * (1. - on); m = mix(m, vec3(.22), staple * on * .8);
    vec3 ec = m * (WARM * lit * 1.5 + vec3(.045, .043, .042)) * (1. - .5 * pow(abs(z), 8.)) * (1. - .6 * exp(-(h.y + 1.) / .10)); if (abs(n.y) > .5) ec = pine * (.05 + WARM * lit);
    acc += paint(ec, 1.) * cs;
  }
  outColor = acc / float(AA);
}`;

const mul = (a, b) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c]; return o; };

export default {
  id: "turntable", name: "Stage turntable", line: "Two painted flats stand back to back on a stage and the turntable swings the next one round.", len: 1.4,
  mount(overlay, { a, b, themeA, themeB, width, height, reduced }) {
    if (reduced) return calm(overlay, { a, b });
    const S = styler(a, b), G = glCanvas(overlay, { stage: FRAG }), A = linear(themeA.ground), B = linear(themeB.ground);
    const sa = snapper(a, 256), sb = snapper(b, 256); let W = width, H = height, read = false, face = null, floor = null, fresh = 0, shown = null;
    G?.resize(W, H);
    S.set(a, { "z-index": 1 }); S.set(b, { "z-index": 2, opacity: 0 });
    const load = () => { if (G && !floor && boards.bitmap) floor = G.texture({ source: boards.bitmap, repeat: true, mips: true }); }; load();
    const place = (cam, pitch, phi) => {
      const asp = W / H, c = Math.cos(phi), s = Math.sin(phi), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const px = [2 / H, 0, 0, -asp, 0, -2 / H, 0, 1, 0, 0, 1, THICK / 2, 0, 0, 0, 1];               // page pixels to the face of the flat
      const turn = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1], move = [1, 0, 0, -cam[0], 0, 1, 0, -cam[1], 0, 0, 1, -cam[2], 0, 0, 0, 1];
      const tilt = [1, 0, 0, 0, 0, cp, -sp, 0, 0, sp, cp, 0, 0, 0, 0, 1];
      const lens = [LENS * H / 2, 0, -W / 2, 0, 0, -LENS * H / 2, -H / 2, 0, 0, 0, 1, 0, 0, 0, -1, 0];
      const m = mul(lens, mul(tilt, mul(move, mul(turn, px)))); const k = m[15], q = m.map((v) => v / k); q[8] = q[9] = q[11] = 0; q[10] = 1; // depth is not used; keep the matrix invertible
      return `matrix3d(${[0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15].map((i) => +q[i].toFixed(10)).join(",")})`;
    };
    return {
      seek(t) {
        if (t <= 0.0005 || t >= 0.9995) { S.set(a, { transform: "none", opacity: t < 0.5 ? 1 : 0, "transform-origin": "0 0" }); S.set(b, { transform: "none", opacity: t < 0.5 ? 0 : 1, "transform-origin": "0 0" }); G?.show(0); return; }
        if (!read) { S.set(a, { transform: "none" }); S.set(b, { transform: "none" }); sa.read(W, H); sb.read(W, H); read = true; }
        const asp = W / H, tall = smooth(span(asp, 1.3, 0.6));
        const back = lerp(0.36, 0.25, tall), step = smoother(span(t, 0, back)) * smoother(span(1 - t, 0, back)), phi = Math.PI * heavy(span(t, 0.08, 0.95), 0.47);
        const up = 0.62 * step, away = THICK / 2 + LENS * (1 + step * lerp(0.62, 0.68, tall)), cam = [lerp(-0.22, 0.22, smooth(t)) * step * Math.min(1, asp / 1.6), up, away], pitch = Math.atan2(up + 0.10 * step, away);
        // face normal against the line to the camera tells which flat we see
        const front = Math.cos(phi) * cam[2] > THICK / 2;
        const layer = front ? a : b, other = front ? b : a;
        S.set(layer, { opacity: 1, "transform-origin": "0 0", transform: place(cam, pitch, front ? phi : phi + Math.PI) }); S.set(other, { opacity: 0, transform: "none" });
        if (!G || (t < 0.03 && !G.isDone())) { G?.show(0); return; }
        load(); if (!floor) { G.show(0); return; }
        if (!face) { face = G.texture({ w: 1, h: 1, data: new Uint8Array([128, 128, 128, 255]), mips: true }); const an = G.gl.getExtension("EXT_texture_filter_anisotropic"); if (an) G.gl.texParameterf(G.gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 16); }
        // the copy only feeds the soft reflection and the bounce on the boards, so now and then is plenty (copying a live scene makes the page wait for it)
        if (step > 0.01 && (shown !== front || performance.now() - fresh > 110)) { shown = front; fresh = performance.now(); G.upload(face, (front ? sa : sb).draw(), true); }
        // the follow spot travels with the turn, from the right to the left, so it always meets the face we see
        const lean = Math.abs(Math.cos(phi - Math.atan2(cam[0], cam[2])));
        G.draw("stage", { uAsp: asp, uPhi: phi, uPitch: pitch, uStep: step, uSnap: smooth(span(lean, 0.5, 0.3)), uCam: cam, uLamp: [lerp(3.6, -5.2, smooth(span(t, 0.31, 0.62))), 3.9, 5.2], uPool: Math.hypot(asp, 1) * 1.10 + 0.05, uFront: A, uBack: B, uFace: face, uFloor: floor });
        G.show(1);
      },
      resize(w, h) { W = w; H = h; read = false; G?.resize(w, h); },
      dispose() { S.restore(); G?.dispose(); },
    };
  },
};
