// A macro photograph of an iris, made of real optics: cornea, refraction, tissue in relief, a window in the tear film.
import * as THREE from "three";
import "@fontsource-variable/albert-sans";
import { quotes } from "../../player/content.js";
import { Pass, OUT, NOISE2, clamp, lerp, smooth, smoother, follow, h } from "./lib.js";

const A = 0.5, B = 0.92; // light and gaze act from 0.04 to A, then the eye rests on the visitor

const FRAG = /* glsl */ `precision highp float; varying vec2 vUv;
  uniform sampler2D tCol, tHei; uniform vec2 uRes, uAt; uniform float uZoom, uPupil, uLight, uSweep; uniform mat3 uGaze;
  ${NOISE2} ${OUT}
  const float RB = 3.6, RC = 1.32, ZC = 2.634, ZI = 3.43, PI = 3.14159265;
  // The room, seen in the tear film: a tall window with bars, a hint of ground outside, lashes across the top.
  float box(vec2 p, vec2 b, float s){ vec2 d = abs(p) - b; return (1. - smoothstep(-s, s, d.x))*(1. - smoothstep(-s, s, d.y)); }
  vec3 room(vec3 d, float soft){
    vec2 q = d.xy/max(d.z + .55, .05); // window sits up and to the left, behind the camera
    vec2 p = q - vec2(-.52, .43); p.x += p.y*.05 + p.y*p.y*.34; p.y += p.x*p.x*.42; // bowed by the ball of the eye
    float e = .016 + soft, w = box(p, vec2(.235, .345), e*1.5), bar = .0075;
    w *= 1. - .90*(1. - smoothstep(bar*.4, bar*1.6 + soft, abs(p.x - .012))); w *= 1. - .88*(1. - smoothstep(bar*.4, bar*1.5 + soft, min(abs(p.y - .10), abs(p.y + .135))));
    float trees = p.y + .05*vn(vec2(p.x*9., 1.)) + .03*vn(vec2(p.x*37., 3.)); float sky = mix(.16, 1.15, smoothstep(-.17, .06, trees))*(.80 + .75*p.y)*smoothstep(-.40, -.02, p.y);
    vec3 c = w*sky*vec3(1.0, 1.01, 1.03)*21.;
    vec2 k = q - vec2(.86, -.10); c += box(k, vec2(.05, .20), .05 + soft)*vec3(1., .95, .88)*.7;
    c += vec3(.075, .072, .068)*smoothstep(.75, -.1, length(q - vec2(.42, .30)))*smoothstep(-.35, .55, q.y + .15*vn(q*3.)) + .012; return c; }
  float lashes(vec3 d){ vec2 q = d.xy/max(d.z + .55, .05); float m = 1.; for (int i = 0; i < 11; i++) { float f = float(i), r1 = h12(vec2(f, 2.)), r2 = h12(vec2(f, 5.)), y = (1.02 - q.y)/(.36 + .30*r2); if (y > 1. || y < 0.) continue; float cx = -.90 + f*.072 + .035*r1 + (f - 5.)*.022*y*y + .07*y*y*(r1 - .2), w = .0125*pow(1. - y, .8); m *= 1. - .78*smoothstep(0., .35, 1. - y)*(1. - smoothstep(w*.3, w + .007, abs(q.x - cx))); } return m; }

  float heightAt(vec2 p, float rp, float lod){ float r = length(p), a = atan(p.y, p.x)/(2.*PI); float t = clamp((r - rp)/(1. - rp), 0., 1.); return textureLod(tHei, vec2(a, t), lod).r; }

  void main(){
    vec2 px = (vUv - .5)*uRes; vec2 s = (px/uRes.y - uAt)*uZoom; float unit = uZoom/uRes.y; // one iris radius = 1
    vec3 ro = uGaze*vec3(s, 12.), rd = uGaze*normalize(vec3(s*.012, -1.)); // long lens
    // cornea and globe
    vec3 oc = ro - vec3(0., 0., ZC); float b1 = dot(oc, rd), d1 = b1*b1 - dot(oc, oc) + RC*RC, b2 = dot(ro, rd), d2 = b2*b2 - dot(ro, ro) + RB*RB;
    float t1 = d1 > 0. ? -b1 - sqrt(d1) : 1e5, t2 = d2 > 0. ? -b2 - sqrt(d2) : 1e5; bool cornea = t1 < t2; float t = min(t1, t2);
    vec3 P = ro + rd*t; float rho = length(P.xy); vec3 Nc = normalize(P - vec3(0., 0., ZC)), Ns = normalize(P);
    float lim = smoothstep(.965, 1.115, rho); vec3 N = normalize(mix(Nc, Ns, lim)); // the groove around the cornea is soft
    mat3 back = transpose(uGaze); vec3 Nw = back*N, V = -(back*rd);
    vec3 L = normalize(vec3(-.62, .60, .72)); // window, in the room, not turning with the eye
    vec3 Li = uGaze*L, col = vec3(0.);

    // --- iris, through the cornea ---
    vec3 rr = refract(rd, Nc, 1./1.336); float ti = (ZI - P.z)/rr.z; vec2 q = (P + rr*ti).xy;
    float rp = uPupil, r0 = length(q); { float hh = heightAt(q, rp, 1.) - .45; q -= rr.xy/rr.z*hh*.05; r0 = length(q); } // relief parallax
    float a = atan(q.y, q.x)/(2.*PI), th = atan(q.y, q.x), edge = rp*(1. + .004*sin(th*3. + 1.) + .003*sin(th*7. + 2.)); float tt = clamp((r0 - edge)/(1. - edge), 0., 1.);
    vec2 da = vec2(-q.y, q.x)/(r0*r0*2.*PI)*unit, dr = q/r0/(1. - edge)*unit; // analytic footprint, no seam at the wrap
    float dof = 1. + 6.5*smoothstep(.66, 1.02, r0)*(.55 + .9*vn(q*1.7 + 2.)) + 1.2*(1. - smoothstep(0., .16, r0 - edge)); vec2 uvI = vec2(a, tt), gx = vec2(da.x, dr.x)*dof, gy = vec2(da.y, dr.y)*dof; // focus sits on the wreath
    vec3 alb = textureGrad(tCol, uvI, gx, gy).rgb; alb = pow(alb, vec3(2.2)); alb = pow(alb, vec3(1.10, 1.10, 1.13))*vec3(.98, .945, .96); alb = mix(vec3(dot(alb, vec3(.3, .6, .1))), alb, .86);
    float e = max(.0034, unit*1.6), hc = textureGrad(tHei, uvI, gx, gy).r, hx = heightAt(q + vec2(e, 0.), rp, 0.) - heightAt(q - vec2(e, 0.), rp, 0.), hy = heightAt(q + vec2(0., e), rp, 0.) - heightAt(q - vec2(0., e), rp, 0.);
    vec3 Ni = normalize(vec3(-vec2(hx, hy)/(2.*e)*.0072 - q*.10, 1.)); 
    vec3 Lt = normalize(vec3(Li.xy*.75, Li.z)); // bent by the cornea
    float sh = 1.; for (int i = 1; i <= 5; i++) { float k = float(i)*.012; sh = min(sh, 1. - .26*smoothstep(.0, .34, heightAt(q + Lt.xy*k, rp, 1.) - hc - k*3.2)); }
    float dif = max(dot(Ni, Lt), 0.); 
    float pool = dot(q, -Li.xy)/length(Li.xy); float caustic = exp(-pow(length(q + normalize(Li.xy)*.62)/.52, 2.)); // the cornea gathers light on the far side
    float key = (.66 + 1.05*caustic + .20*pool)*sh*dif;
    vec3 iris = alb*(key*vec3(1.03, 1.0, .97)*2.25 + vec3(.22, .235, .25)*(.5 + .5*hc));
    iris += pow(max(dot(normalize(Lt + vec3(0., 0., 1.)), Ni), 0.), 26.)*sh*.022*(.4 + caustic);
    { float e2 = .034; vec2 g2 = vec2(heightAt(q + vec2(e2, 0.), rp, 3.6) - heightAt(q - vec2(e2, 0.), rp, 3.6), heightAt(q + vec2(0., e2), rp, 3.6) - heightAt(q - vec2(0., e2), rp, 3.6)); // fluid lies over the fibres and takes a wide soft shine on the window side
      vec3 Nq = normalize(vec3(-g2/(2.*e2)*.075 - Ni.xy*-.10 - q*.34, 1.)); float side = max(dot(Nq, normalize(Lt + vec3(0., 0., 1.3))), 0.); iris += pow(side, 60.)*.115*smoothstep(.16, .46, hc)*vec3(1.0, .99, .95)*mix(.5, 1., sh); }
    float turn = vn(vec2(cos(th), sin(th))*1.7 + 7.), frill = vn(normalize(q)*11. + 2.)*.6 + vn(normalize(q)*31. + 5.)*.4; // the dark ring: narrow, uneven, still made of fibres
    float inner = .872 - .030*turn + .030*(frill - .5) - .026*hc, dark = smoothstep(inner, .975, r0)*(.74 + .26*turn); iris *= mix(vec3(1.), vec3(.165, .165, .108), dark); iris *= 1. - .22*smoothstep(.70, .95, r0);
    float hole = smoothstep(edge - unit*1.2 - .004, edge + unit*1.2 + .006, r0); iris = mix(vec3(.0011, .0010, .0011), iris, hole);

    // --- white of the eye ---
    vec2 g = P.xy;
    float wrap = clamp(dot(Nw, L)*.62 + .42, 0., 1.); vec3 sc = vec3(.86, .85, .825);
    sc *= 1. + .035*(vn(g*3.) - .5) + .02*(vn(g*11.) - .5);
    vec2 vq = g + .16*vec2(vn(g*2.3 + 3.), vn(g*2.3 + 9.)) + .05*vec2(vn(g*7.), vn(g*7. + 5.)); sc = mix(sc, sc*vec3(1.0, .90, .86), .35*smoothstep(.35, .9, vn(vq*1.3 + 11.))*smoothstep(1.2, 2.2, rho));
    sc = mix(sc, vec3(.46, .50, .53), .62*(1. - smoothstep(.98, 1.30, rho))); // greyer where the tissue thins
    vec3 white = sc*(mix(vec3(.55, .40, .36), vec3(1.0), smoothstep(.1, .75, wrap))*wrap*1.10 + vec3(.075, .08, .09));
    // two or three thread-thin vessels, far from the words
    float ves = 0.; for (int i = 0; i < 4; i++) { float f = float(i); vec4 k = i == 0 ? vec4(-2.35, -.74, .20, 1.) : i == 1 ? vec4(-2.35, -.60, -.05, .75) : i == 2 ? vec4(-2.35, .52, .10, .8) : vec4(-1.72, -.625, -.17, .45); float x = g.x - k.x; if (x < 0.) continue; float y = k.y + k.z*x + .10*(vn(vec2(x*2.3 + f*9., f)) - .5) + .030*(vn(vec2(x*9. + f*5., f)) - .5); float wd = .0035*(1.3 - x*.8); ves += k.w*(1. - smoothstep(wd*.2, wd + .016, abs(g.y - y)))*smoothstep(1.25, .25, x)*smoothstep(0., .06, x + .02); }
    white *= mix(vec3(1.), vec3(.93, .66, .60), clamp(ves, 0., 1.)*.15);
    float uneven = vn(g*3.1), rag = .012*(uneven - .5) + .008*(vn(normalize(g)*4.3 + 3.) - .5);
    white *= mix(vec3(.74, .70, .60), vec3(1.), smoothstep(.98, 1.11 + .07*uneven, rho + rag)); // iris colour seeping under the edge of the white
    float blend = smoothstep(.958, 1.062 + .012*uneven, rho + rag);
    col = mix(iris, white, blend);
    // upper lid: out of focus, its wet edge and the shade under it
    vec3 Pw = back*P; float ly = .735 - .074*pow(Pw.x - .12, 2.) + .02*(vn(vec2(Pw.x*1.4, 2.)) - .5), dl = Pw.y - ly;
    col *= mix(1., mix(.36, .20, 1. - blend), smoothstep(-.40, -.02, dl)); float lidOn = smoothstep(-.060, .062, dl);
    vec3 skin = mix(vec3(.235, .165, .135), vec3(.085, .055, .045), smoothstep(-.02, .20, dl))*(.9 + .2*vn(Pw.xy*5.)); col = mix(col, skin*.62, lidOn); 
    col += vec3(.95, .93, .90)*.13*mix(1., .45, 1. - blend)*exp(-pow((dl + .062)/.017, 2.))*(.35 + .9*vn(vec2(Pw.x*2.2, 4.)))*smoothstep(-2.3, -1.0, Pw.x);

    // late sun comes round the window frame and travels over the eye
    { float along = dot(Pw.xy, vec2(.80, -.60)) + .05*vn(Pw.xy*1.3), front = mix(-2.9, 2.3, uSweep), m = 1. - smoothstep(front - .55, front + .25, along), rim = exp(-pow((along - front + .15)/.42, 2.))*smoothstep(0., .06, uSweep)*smoothstep(1., .9, uSweep);
      col *= mix(vec3(.500, .455, .385), vec3(1.), m)*(1. + rim*vec3(.10, .035, -.05)); }
    // --- tear film ---
    float wob = (vn(g*4.) - .5)*.02*lim; vec3 Nf = normalize(Nw + vec3(wob, wob*.6, 0.)); vec3 R = reflect(-V, Nf); float c0 = max(dot(V, Nf), 0.), F = (.024 + .976*pow(1. - c0, 5.))*(1. - lidOn);
    float soft = .008 + .26*lim; vec3 env = room(R, soft); env *= mix(1., lashes(R), 1. - lim); col = col*(1. - F) + env*F*mix(1., .04, smoothstep(0., .45, lim));
    col *= uLight; vec2 c = vUv - .5; col *= 1. - .22*dot(c, c);
    gl_FragColor = vec4(toScreen(col), 1.); }`;

export default {
  meta: { id: "eye", name: "Iris", len: 2.8, hold: [0.04, B], still: 0.7 },
  theme: { ground: "#cfcfca", ink: "#1b1f1b", accent: "#5b6a4c", dark: false },
  maxRatio: 2,
  async create({ renderer, el, reduced }) {
    const words = quotes.alive.split(" "), p = h("p", "qa-line"); p.append(h("span", "", words[0]), " ", h("span", "", words.slice(1).join(" "))); el.append(p);
    const load = (u) => new THREE.TextureLoader().loadAsync(u);
    const [col, hei] = await Promise.all([load(new URL("./iris-color.webp", import.meta.url).href), load(new URL("./iris-height.webp", import.meta.url).href), document.fonts.load('500 60px "Albert Sans Variable"')]);
    for (const t of [col, hei]) { t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; renderer.initTexture(t); }
    const pass = new Pass(FRAG, { tCol: { value: col }, tHei: { value: hei }, uRes: { value: new THREE.Vector2(1, 1) }, uAt: { value: new THREE.Vector2(0.38, 0) }, uZoom: { value: 1.86 }, uPupil: { value: 0.36 }, uLight: { value: 1 }, uSweep: { value: 1 }, uGaze: { value: new THREE.Matrix3() } });
    await renderer.compileAsync(pass.scene, pass.camera);
    const U = pass.uniforms, m4 = new THREE.Matrix4(), eul = new THREE.Euler();
    let W = 1, H = 1; const gaze = { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, dur: 0.06, last: -9 }, near = { v: 0 }, blink = { v: 0 };
    const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
    return {
      el,
      resize(w, hh, ratio) { W = w; H = hh; U.uRes.value.set(w * ratio, hh * ratio); const tall = w < hh; U.uZoom.value = tall ? (2.02 * hh) / w / 1.42 : 1.5; U.uAt.value.set(tall ? 0.07 : Math.min(0.49, (w / hh) * 0.274), tall ? 0.17 : -0.052); },
      press() { blink.v = 1; },
      frame(f, time, dt, pointer) {
        const night = smoother(B, 1, f), light = lerp(1, 0.4, night); U.uSweep.value = smooth(0.06, A - 0.06, f) * (1 - 0.5 * night);
        // Where it looks: the hand if there is one, otherwise small deterministic glances.
        const cx = 0.5 + (U.uAt.value.x * H) / W, cy = 0.5 - U.uAt.value.y; let gx, gy, dist = 1;
        if (pointer.active) { gx = clamp((pointer.x - cx) * (W / H) * 0.052, -0.044, 0.03); gy = clamp((pointer.y - cy) * 0.08, -0.03, 0.03); dist = Math.hypot((pointer.x - cx) * (W / H), pointer.y - cy); }
        else { const n = Math.floor(time / 2.3 + 0.35 * Math.sin(time * 0.4)); gx = (hash(n) - 0.7) * 0.05; gy = (hash(n + 40) - 0.5) * 0.024; }
        const glance = smooth(0.34, 0.36, f) * (1 - smooth(0.5, 0.52, f)); if (!pointer.active) { gx = lerp(gx, -0.05, glance); gy = lerp(gy, 0.004, glance); } // it notices the line, then looks back at the visitor
        if (reduced) gx = gy = 0;
        const g = gaze; g.t = Math.min(1, g.t + dt / g.dur); const off = Math.hypot(gx - g.tx, gy - g.ty);
        if (off > 0.007 && time - g.last > (off > 0.05 ? 0.13 : 0.22)) { g.fx = g.x; g.fy = g.y; g.tx = gx; g.ty = gy; g.t = 0; g.dur = 0.035 + off * 0.55; g.last = time; }
        const k = g.t * g.t * g.t * (g.t * (g.t * 6 - 15) + 10); g.x = lerp(g.fx, g.tx, k); g.y = lerp(g.fy, g.ty, k);
        if (time < g.last) g.last = time;
        const q = reduced ? 0 : 1, mic = Math.floor(time * 1.7), dx = q * ((hash(mic) - 0.5) * 0.0022 + Math.sin(time * 0.9) * 0.0008), dy = q * ((hash(mic + 9) - 0.5) * 0.0016 + Math.sin(time * 0.7 + 1) * 0.0008);
        eul.set(g.y + dy, g.x + dx, 0, "YXZ"); m4.makeRotationFromEuler(eul); U.uGaze.value.setFromMatrix4(m4).transpose();
        near.v = follow(near.v, pointer.active ? smooth(0.95, 0.12, dist) : 0, 2.6, dt); blink.v = follow(blink.v, 0, 1.1, dt);
        const open = lerp(0.475, 0.335, smoother(0.12, A - 0.02, f)) - 0.03 * smooth(A, B, f) + 0.2 * night, hip = q * (Math.sin(time * 1.3) * 0.0045 + Math.sin(time * 2.9 + 1) * 0.0025);
        const want = open + near.v * 0.15 - 0.13 * Math.sin(Math.PI * Math.min(1, (1 - blink.v) * 1.6 + 0.12)) * Math.min(1, blink.v * 1.4) + hip; U.uPupil.value = clamp(want, 0.17, 0.74);
        U.uLight.value = light * (1 + blink.v * 0.12);
        const show = smooth(0.35, 0.45, f) * (1 - smooth(B, B + 0.05, f)); p.style.opacity = show; p.style.visibility = show ? "" : "hidden";
        renderer.setRenderTarget(null); pass.render(renderer);
      },
      dispose() { col.dispose(); hei.dispose(); pass.dispose(); },
    };
  },
};
