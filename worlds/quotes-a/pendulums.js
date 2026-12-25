// A true pendulum wave: every ball is on its own, slightly shorter line, and only the difference in motion draws the pattern.
// Balls are ray traced against each other, the wall and the lamp; shadows are the exact cover of a round lamp by each ball.
import * as THREE from "three";
import "@fontsource-variable/red-hat-display";
import { quotes } from "../../player/content.js";
import { Pass, OUT, NOISE2, halfTarget, clamp, lerp, smooth, smoother, follow, h } from "./lib.js";

const DROP = 0.1, LOW = 0.36, A = 0.5, B = 0.9, N = 16, SWINGS = 34, CYCLE = 132, REACH = 0.72, SIZE = 0.234; // in CYCLE seconds ball k swings SWINGS + k times, then all meet again

// light on the middle of the wall stays the same while the lamp is let down
const lit = (y) => (7.2 / Math.hypot(1.2, y, 7.2)) * (118 / ((1.44 + y * y + 51.84) * 0.42 + 76)), keyFor = (y) => lit(8.4) / lit(y);

const SCENE = /* glsl */ `
  uniform sampler2D tShade; uniform vec4 uShade;
  uniform vec4 uBall[${N}]; uniform float uTop, uDepth, uTimeOn; uniform vec3 uLamp, uCam, uWall; uniform float uKey; uniform sampler2D tNor, tTint;
  ${NOISE2}
  const float LR = 1.05; const vec3 KEY = vec3(1.0, .955, .88);
  // share of a round lamp of angular radius b hidden by a ball of angular radius a at angular distance d
  float cover(float a, float b, float d){ return smoothstep(a + b, abs(a - b)*.92, d)*min(1., a*a/(b*b)); }
  float lampSeen(vec3 p){ vec3 L = uLamp - p; float dl = length(L); L /= dl; float b = LR/dl, s = 1.;
    for (int i = 0; i < ${N}; i++) { vec4 k = uBall[i]; vec3 c = k.xyz - p; float d = length(c), ca = dot(c, L)/d; if (ca > 0.) s *= 1. - cover(asin(min(k.w/d, 1.)), b, acos(min(ca, 1.)));
      // the line above the ball: distance between the light ray and the thread
      vec3 a = vec3(k.x, uTop, uDepth) - k.xyz, w = p - k.xyz; float aa = dot(a, a), al = dot(a, L), wa = dot(w, a), wl = dot(w, L), den = aa - al*al; float s1 = clamp((wa - al*wl)/den, 0., 4.); float t1 = max(s1*al - wl, .001); vec3 g = w + L*t1 - a*s1; float wd = length(g)/t1; s *= 1. - min(.022/(t1*b), .30)*smoothstep(b*.55, 0., wd); }
    return s; }
  float around(vec3 p){ float o = 1.; for (int i = 0; i < ${N}; i++) { vec3 c = uBall[i].xyz - p; float d2 = dot(c, c), r2 = uBall[i].w*uBall[i].w; o -= r2/d2*c.z/sqrt(d2)*.55; } return max(o, 0.); }
  vec3 wallAt(vec2 q, float detail){ vec3 n = vec3(0., 0., 1.); float tone = 1.; if (detail > .5) { vec3 t = texture2D(tNor, q*.31).xyz*2. - 1.; vec3 t2 = texture2D(tNor, q*.083 + .3).xyz*2. - 1.; n = normalize(vec3(t.xy*.13 + t2.xy*.12, 1.)); tone = mix(1., texture2D(tTint, q*.31).r/.86, .35); }
    tone *= mix(.965, 1.03, vn(q*.8 + 4.)*.6 + vn(q*2.7)*.4);
    vec3 p = vec3(q, 0.), L = uLamp - p; float d2 = dot(L, L); L /= sqrt(d2); float key = max(dot(n, L), 0.)*uKey*118./(d2*.42 + 76.); vec2 so = texture2D(tShade, (q - uShade.xy)/uShade.zw + .5).rg; // light and nearness are worked out once, at reduced size
    vec3 al = uWall*tone;
    return al*KEY*key*so.x + al*pow(uWall, vec3(.40))*vec3(1.08, .93, .8)*.30*so.y; }`;

const SHADE = /* glsl */ `precision highp float; varying vec2 vUv; ${SCENE}
  void main(){ vec3 p = vec3(uShade.xy + (vUv - .5)*uShade.zw, 0.); gl_FragColor = vec4(lampSeen(p), around(p), 0., 1.); }`;

const WALL = /* glsl */ `precision highp float; varying vec2 vUv; uniform vec4 uFrame; ${SCENE} ${OUT}
  void main(){ vec2 q = uFrame.xy + (vUv - .5)*uFrame.zw; gl_FragColor = vec4(toScreen(wallAt(q, 1.)), 1.); }`;

// a ball or a line, drawn as a flat card on the wall plane where the eye would see it
const CARD = /* glsl */ `attribute float aI; uniform vec4 uFrame; varying vec2 vQ; varying float vI; ${SCENE}
  void main(){ int i = int(aI + .5); vec4 b = uBall[i]; vI = aI; float D = uCam.z; vec2 c = uCam.xy + (b.xyz - uCam).xy*D/(D - b.z); float r = b.w*D/(D - b.z)*1.06; vQ = c + position.xy*r; gl_Position = vec4((vQ - uFrame.xy)/uFrame.zw*2., 0., 1.); }`;
const BALL = /* glsl */ `precision highp float; varying vec2 vQ; varying float vI; ${SCENE} ${OUT}
  float ballHit(vec3 o, vec3 d, vec4 b){ vec3 c = o - b.xyz; float k = dot(c, d), h = k*k - dot(c, c) + b.w*b.w; return h < 0. || k > 0. ? -1. : -k - sqrt(h); }
  vec3 room(vec3 p, vec3 d, float at){ // a dark studio with one tall, soft window; every ball stands in another place before it
    vec3 n = normalize(vec3(uLamp.x, 5.6, uLamp.z)), o = n*9.; float t = dot(o - p, n)/dot(d, n); vec3 c = vec3(.012, .011, .010) + vec3(.215, .212, .208)*smoothstep(.10, .96, d.y)*(.45 + .55*smoothstep(-.9, .5, d.x)) + vec3(.050, .048, .046)*smoothstep(-.9, .7, d.x)*smoothstep(-.12, .30, d.y); c += uWall*.085*smoothstep(-.30, -.98, d.y);
    if (t > 0.) { vec3 q = p + d*t - o, u = normalize(cross(vec3(0., 1., 0.), n)), v = cross(n, u); vec2 s = vec2(dot(q, u), dot(q, v)); float w = 1.15 + .11*at; s.x += 2.1 + at*.42 + s.y*.06; vec2 a = abs(s - vec2(0., -2.6)); float m = smoothstep(w + .5, w - .6, a.x)*smoothstep(10.4, 5.2, a.y); c += KEY*m*(4.6 - .16*s.y) + KEY*.055*exp(-a.x*.28); }
    return c; }
  vec3 behind(vec3 p, vec3 r, float at){ vec3 a = room(p, r, at); if (r.z > -.002) return a; float tw = -p.z/r.z; return mix(a, wallAt(p.xy + r.xy*tw, 0.)*vec3(.62, .50, .40), exp(-max(tw - .7, 0.)*.30)*smoothstep(-.002, -.05, r.z)); }
  vec3 seen(vec3 p, vec3 r, int id, float fp){ // the other balls, with edges as soft as one pixel of this curved mirror
    float best = 1e5, cov = 0.; vec4 near = vec4(0.); for (int j = -4; j <= 4; j++) { int m = id + j; if (j == 0 || m < 0 || m >= ${N}) continue; vec4 q = uBall[m]; vec3 c = q.xyz - p; float k = dot(c, r); if (k < 0.) continue; float dd = sqrt(max(dot(c, c) - k*k, 0.)), w = fp*k + .004, h = 1. - smoothstep(q.w - w, q.w + w, dd); if (h > .001 && k < best) { best = k; cov = h; near = q; } }
    float at = float(id) - 7.5; vec3 col = behind(p, r, at); if (cov <= 0.) return col;
    vec3 c = p - near.xyz; float k = dot(c, r), dq = sqrt(max(dot(c, c) - k*k, 0.)), x = -k - sqrt(max(near.w*near.w - min(dq, near.w*.999)*min(dq, near.w*.999), 0.)); vec3 p2 = p + r*x, n2 = normalize(p2 - near.xyz), r2 = reflect(r, n2); float f2 = .22 + .7*pow(1. - max(-dot(r, n2), 0.), 4.);
    vec3 far = mix(room(p2, r2, at), uWall*.28, smoothstep(.05, -.25, r2.z)); return mix(col, min(far, vec3(.75))*f2, cov); }
  void main(){ int id = int(vI + .5); vec4 b = uBall[id]; vec3 o = uCam, d0 = normalize(vec3(vQ, 0.) - uCam); vec3 up = normalize(vec3(b.x, uTop, uDepth) - b.xyz), side = normalize(cross(up, vec3(0., 0., 1.))); vec3 c = o - b.xyz; float k0 = dot(c, d0), dist = sqrt(max(dot(c, c) - k0*k0, 0.)), px = fwidth(dist); float a = 1. - smoothstep(b.w - px, b.w + px*.2, dist); if (a <= 0.) discard;
    vec2 ex = dFdx(vQ), ey = dFdy(vQ); vec3 sum = vec3(0.);
    for (int i = 0; i < 4; i++) { vec2 j = i == 0 ? vec2(-.13, -.38) : i == 1 ? vec2(.38, -.13) : i == 2 ? vec2(.13, .38) : vec2(-.38, .13); vec3 d = normalize(vec3(vQ + ex*j.x + ey*j.y, 0.) - uCam); float k = dot(c, d), ds = min(sqrt(max(dot(c, c) - k*k, 0.)), b.w*.9995);
      float t = -k - sqrt(b.w*b.w - ds*ds); vec3 p = o + d*t, n = normalize(p - b.xyz), r = reflect(d, n); float cs = max(-dot(d, n), 0.), fp = px/b.w/max(cs, .12); // how fast the mirror turns under this pixel
      vec3 F = mix(vec3(.420, .414, .408), vec3(.66, .62, .57), pow(1. - cs, 2.6)); F *= mix(.30, 1., smoothstep(.04, .52, cs)); // the rim mirrors the shaded wall behind it, so the outline stays dark
      vec3 g = vec3(dot(n, side), dot(n, up), n.z); float turn = vn(vec2(g.y*150. + vI*7., atan(g.x, g.z)*2.2))*.6 + vn(vec2(g.y*330. + vI*3., atan(g.x, g.z)*3.1))*.4 - .5; r = normalize(r + up*turn*.020); // the finest lathe marks
      float foot = 1. - .72*smoothstep(.36, .13, acos(clamp(g.y, -1., 1.))); // shade of the cap
      sum += min(seen(p, r, id, fp)*F*foot, vec3(1.5)); }
    gl_FragColor = vec4(toScreen(sum*.25), 1.)*a; }`;
const LINE_V = /* glsl */ `attribute float aI; uniform vec4 uFrame; uniform float uPx; varying vec3 vW; varying float vS, vT, vY; ${SCENE}
  vec2 see(vec3 p){ float D = uCam.z; return uCam.xy + (p - uCam).xy*D/(D - p.z); }
  void main(){ vec4 b = uBall[int(aI + .5)]; vec3 top = vec3(b.x, uTop, uDepth), u = normalize(top - b.xyz), bot = b.xyz + u*b.w*.98; float collar = step(1.5, position.z); vec3 e = collar > .5 ? bot + u*(.092*position.y - .012) : mix(bot, top, position.y); vec2 q = see(e), g = normalize(see(top) - see(bot)), n = vec2(-g.y, g.x); float w = collar > .5 ? .046 : max(.0072, uPx*1.1); vY = position.y; vS = position.x; vT = collar; vW = e; gl_Position = vec4((q + n*position.x*w - uFrame.xy)/uFrame.zw*2., 0., 1.); }`;
const LINE_F = /* glsl */ `precision highp float; varying vec3 vW; varying float vS, vT, vY; ${SCENE} ${OUT} void main(){ float s = sqrt(max(0., 1. - vS*vS)); vec3 c; float a;
  if (vT > .5) { // a turned steel cap: foot, groove, shoulder
    float neck = vY > .80 ? .34 : vY > .70 ? mix(1., .34, (vY - .70)/.10) : 1., x = vS/neck, e = fwidth(x); if (abs(x) > 1.) discard; a = 1. - smoothstep(1. - e, 1., abs(x)); float band = smoothstep(.30, .34, vY)*smoothstep(.44, .40, vY);
    c = vec3(.030, .028, .026) + vec3(.80, .77, .72)*pow(max(0., 1. - abs(x + .42)*2.1), 1.6) + vec3(.16, .115, .03)*smoothstep(.45, 1., x) + vec3(.10)*smoothstep(-.7, -1., x); c *= (1. - .72*band)*mix(.45, 1., smoothstep(0., .16, vY)); }
  else { c = mix(vec3(.055, .042, .03), vec3(.26, .22, .16), smoothstep(.2, -.9, vS)); a = smoothstep(0., .9, s)*.88; }
  gl_FragColor = vec4(toScreen(c), 1.)*a; }`;

export default {
  meta: { id: "pendulums", name: "Pendulum wave", len: 3, hold: [0.06, B], still: 0.7 },
  theme: { ground: "#eda917", ink: "#17120a", accent: "#17120a", dark: false },
  maxRatio: 1.75,
  async create({ renderer, el, reduced }) {
    const words = quotes.motion.split(" "), p = h("p", "qa-line"); p.append(h("span", "", words.slice(0, 2).join(" ")), " ", h("span", "", words.slice(2).join(" "))); el.append(p);
    const load = (u) => new THREE.TextureLoader().loadAsync(u);
    const [nor, tint] = await Promise.all([load(new URL("./wall-normal.webp", import.meta.url).href), load(new URL("./plaster.webp", import.meta.url).href), document.fonts.load('700 60px "Red Hat Display Variable"')]);
    for (const t of [nor, tint]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; renderer.initTexture(t); }
    const balls = Array.from({ length: N }, () => new THREE.Vector4());
    const U = { uBall: { value: balls }, uTop: { value: 4.2 }, uDepth: { value: 1.15 }, uTimeOn: { value: 0 }, uLamp: { value: new THREE.Vector3(1.2, 5.6, 7.2) }, uKey: { value: 1 }, uCam: { value: new THREE.Vector3(-0.6, -2.2, 13) }, uWall: { value: new THREE.Color("#f7b90c") }, tNor: { value: nor }, tTint: { value: tint }, uFrame: { value: new THREE.Vector4(0, 0, 9.6, 5.4) }, uPx: { value: 0.006 } };
    const shade = halfTarget(4); U.tShade = { value: shade.texture }; U.uShade = { value: new THREE.Vector4() };
    const wall = new Pass(WALL, U), cast = new Pass(SHADE, { ...U, tShade: { value: null } }, { blending: THREE.NoBlending });
    const quad = (z, y0) => [[-1, y0, z], [1, y0, z], [1, 1, z], [-1, y0, z], [1, 1, z], [-1, 1, z]].flat();
    const inst = (pos) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aI", new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i), 1)); g.instanceCount = N; return g; };
    const over = { uniforms: U, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const lines = new THREE.Mesh(inst([...quad(1, 0), ...quad(2, 0)]), new THREE.ShaderMaterial({ ...over, side: THREE.DoubleSide, vertexShader: LINE_V, fragmentShader: LINE_F })), orbs = new THREE.Mesh(inst(quad(0, -1)), new THREE.ShaderMaterial({ ...over, vertexShader: CARD, fragmentShader: BALL }));
    lines.frustumCulled = orbs.frustumCulled = false; lines.renderOrder = 1; orbs.renderOrder = 2; wall.scene.add(lines, orbs);
    await renderer.compileAsync(wall.scene, wall.camera); await renderer.compileAsync(cast.scene, cast.camera);
    let W = 1, H = 1, tall = false, born = 0, before = -9; const extra = new Float32Array(N), speed = new Float32Array(N), eye = { x: 0, y: 0 }, lines2 = [...p.children].map((el) => ({ el, x0: 0, x1: 1, y0: 0, y1: -1, was: "" })), sx = new Float32Array(N), sy = new Float32Array(N);
    const spot = (i) => { const gap = tall ? 0.5 : 0.482, x0 = tall ? -2.5 : -3.72, x = x0 + i * gap, n = SWINGS + N - 1 - i, len = (tall ? 3.9 : 3.75) * (SWINGS / n) ** 2; return [x, len, n]; }; // short lines over the words, so their shadows stay on clear wall; long ones out to the right
    const U2 = Math.PI * 2;
    return {
      el,
      resize(w, hh, ratio) { W = w; H = hh; tall = w < hh; const fh = tall ? 8.2 : Math.max(5.4, 9.5 / (w / hh)), fw = (fh * w) / hh; U.uFrame.value.set(tall ? -0.68 : 0, tall ? 0.4 : 0.0, fw, fh); U.uTop.value = tall ? 3.9 : 3.42; U.uPx.value = fh / (hh * ratio);
        const k = 1.4, res = Math.min(0.6, 620 / hh); U.uShade.value.copy(U.uFrame.value); U.uShade.value.z *= k; U.uShade.value.w *= k; shade.setSize(Math.round(w * res * k), Math.round(hh * res * k));
        const F = U.uFrame.value; for (const l of lines2) { const r = l.el.getBoundingClientRect(); l.x0 = F.x + (r.left / w - 0.5) * F.z; l.x1 = F.x + (r.right / w - 0.5) * F.z; l.y0 = F.y + (0.5 - r.top / hh) * F.w; l.y1 = F.y + (0.5 - r.bottom / hh) * F.w; l.was = ""; } },
      press(x) { const q = (x - 0.5) * U.uFrame.value.z + U.uFrame.value.x; for (let i = 0; i < N; i++) speed[i] -= 2.6 * Math.exp(-(((spot(i)[0] - q) / 0.9) ** 2)); },
      frame(f, time, dt, pointer) {
        // Every ball is held back at the wall and let go at the same moment. The first swing is told by the story; after it they run on their own clock.
        if (time - before > 0.6 || time < before || f < DROP) born = time; before = time;
        const calm = smoother(B, 1, f), first = f < DROP ? 0 : clamp((f - DROP) / (LOW - DROP)), own = smooth(LOW - 0.03, A, f), mid = SWINGS + 8, told = (0.5 * (first < 1 ? 1 - Math.cos((first * Math.PI) / 2) ** 1.0 : 1) + (Math.max(0, f - LOW) / (LOW - DROP)) * 0.42) / mid;
        const L = U.uLamp.value; // One lamp. It hangs high for the first swing, so the shadows cross the words, and is then let down, which lifts them clear.
        L.set(1.2, lerp(13.6, 5.6, smoother(LOW - 0.02, A, f)), 7.2); U.uKey.value = keyFor(L.y);
        const run = 0.026 + f * 0.03 + (reduced ? 0 : (time - born) / CYCLE), s = Math.min(dt, 1 / 30), wide = lerp(1.42, 1, own), q = (pointer.x - 0.5) * U.uFrame.value.z + U.uFrame.value.x;
        for (let i = 0; i < N; i++) {
          const [x, len, n] = spot(i), w = Math.sqrt(9.8 / len); // a hand passing by pushes the balls it brushes
          if (!reduced) { const push = pointer.active ? Math.exp(-(((x - q) / 0.42) ** 2)) * clamp(Math.abs(pointer.dx) * 26, 0, 1.6) : 0; speed[i] += (-push * 3.2 - extra[i] * w * w - speed[i] * 0.7) * s; extra[i] = clamp(extra[i] + speed[i] * s, -0.5, 0.5); } else extra[i] = 0;
          const wave = lerp(-Math.cos(U2 * n * told), -Math.cos(U2 * n * run), own) * (1 - calm), z = Math.max(-0.93, REACH * wide * (len / 3.75) ** 0.35 * wave + extra[i] * 0.75), a = Math.asin(clamp(z / len, -0.95, 0.95)); // never into the wall
          const y = U.uTop.value - len * Math.cos(a), bz = U.uDepth.value + z, k = bz / (L.z - bz); balls[i].set(x, y, bz, SIZE); sx[i] = x + (x - L.x) * k; sy[i] = y + (y - L.y) * k;
        }
        eye.x = follow(eye.x, pointer.active ? pointer.x - 0.5 : 0, 2.4, dt); eye.y = follow(eye.y, pointer.active ? pointer.y - 0.5 : 0, 2.4, dt); U.uCam.value.set(-0.6 + eye.x * 2.4, -2.2 - eye.y * 1.4, 13);
        // The line of shadows comes down the wall in that first swing and leaves the words behind it.
        const leave = 1 - smooth(B, B + 0.06, f);
        for (const l of lines2) {
          let m = "", size = "", pos = ""; const done = f >= LOW + 0.04;
          if (f <= DROP || leave <= 0) m = "none"; else if (!done) { const K = 18, g = [], sz = [], at = []; let any = 0; const settled = smooth(LOW - 0.02, LOW + 0.04, f);
            for (let c = 0; c < K; c++) { const x = lerp(l.x0, l.x1, (c + 0.5) / K); let i = 0; while (i < N - 2 && sx[i + 1] < x) i++; const t = clamp((x - sx[i]) / (sx[i + 1] - sx[i])), y = lerp(sy[i], sy[i + 1], t) - settled * 1.5, e = ((l.y0 - y) / (l.y0 - l.y1)) * 100, w = (0.13 / (l.y0 - l.y1)) * 100; // words exist only above the middle of the shadow
              if (e + w > 0) any = 1; g.push(`linear-gradient(180deg,#000 ${(e - w).toFixed(1)}%,transparent ${(e + w).toFixed(1)}%)`); sz.push(`${(100 / K + 0.35).toFixed(3)}% 100%`); at.push(`${((c / (K - 1)) * 100).toFixed(3)}% 0`); }
            if (any) { m = g.join(","); size = sz.join(","); pos = at.join(","); } else m = "none"; }
          if (m !== l.was) { l.was = m; const st = l.el.style; st.visibility = m === "none" ? "hidden" : ""; st.maskImage = m === "none" ? "" : m; st.maskSize = size; st.maskPosition = pos; st.maskRepeat = "no-repeat"; }
        }
        p.style.opacity = leave;
        cast.render(renderer, shade); wall.render(renderer);
      },
      dispose() { nor.dispose(); tint.dispose(); wall.dispose(); cast.dispose(); shade.dispose(); for (const m of [lines, orbs]) { m.geometry.dispose(); m.material.dispose(); } },
    };
  },
};
