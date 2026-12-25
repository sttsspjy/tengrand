import * as THREE from "three";
import { COMMON, SHADOW, OVER, OUT } from "./shaders.js";
// A used can: three shallow dents, a rim cut a little unevenly, a soldered seam. x along the can, angle round it.
const DENTS = [[17.5, 2.55, 0.62, 3.4, 2.6], [10.2, 1.35, 0.42, 2.6, 3.6], [21.5, 0.55, 0.34, 2.2, 2.4], [7, 3.6, 0.4, 3, 3]], turn = (v) => Math.atan2(Math.sin(v), Math.cos(v));
function used(g) { // still in lathe space: y is the axis
  const P = g.attributes.position, n = P.count; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = Math.hypot(x, z); if (r < 9.4) continue; const a = Math.atan2(z, x); let d = 0; for (const [h, b, deep, wx, wa] of DENTS) { const e = ((y - h) / wx) ** 2 + ((turn(a - b) * R) / wa) ** 2; d -= deep * Math.exp(-e); }
    const rim = Math.max(0, (y - 23.4) / 1.6); d += rim * (0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7 + 2)); const k = (r + d) / r; P.setXYZ(i, x * k, y + rim * (0.09 * Math.sin(a * 2 + 0.6) + 0.05 * Math.sin(a * 5)), z * k); }
  g.computeVertexNormals(); const N = g.attributes.normal, m = n / 221; for (let j = 0; j < m; j++) { const a = j, b = 220 * m + j; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } // close the join
}
// The tin can: turned profile with a rolled rim, pressed ribs and a real inside. Axis along +x, closed end at x0.
const R = 11, LEN = 25;
export function createCan(E, x0, y0, z0) {
  const p = []; const add = (x, r) => p.push(new THREE.Vector2(r, x)); const bead = (cx, cr, a0, a1, rr = 0.42) => { for (let i = 0; i <= 10; i++) { const a = a0 + ((a1 - a0) * i) / 10; add(cx + rr * Math.sin(a), cr + rr * Math.cos(a)); } };
  // from the hole in the closed end, out, along the wall, over the rim, back in, down to the hole again
  add(0.55, 0.9); add(0.55, 4); add(0.35, 4.4); add(0.35, 7.2); add(0.6, 7.6); add(0.6, R - 0.9); add(0.5, R - 0.5); bead(0.1, R - 0.05, -2.4, 1.2, 0.45);
  for (let i = 0; i <= 150; i++) { const t = i / 150, x = 0.9 + t * (LEN - 1.8), m = THREE.MathUtils.smoothstep(x, 5.2, 6.4) * (1 - THREE.MathUtils.smoothstep(x, 18.6, 19.8)); add(x, R - 0.16 + m * (0.17 * Math.sin((x - 5.6) * 3.35))); }
  bead(LEN - 0.1, R + 0.08, -1.3, 3.6, 0.5); add(LEN - 1.1, R - 0.42); for (let i = 0; i <= 60; i++) { const x = LEN - 1.4 - (i / 60) * (LEN - 2.5); const m = THREE.MathUtils.smoothstep(x, 5.2, 6.4) * (1 - THREE.MathUtils.smoothstep(x, 18.6, 19.8)); add(x, R - 0.42 + m * 0.17 * Math.sin((x - 5.6) * 3.35)); }
  add(0.9, R - 0.6); add(0.85, 7.6); add(0.65, 7.2); add(0.65, 4.4); add(0.85, 4); add(0.85, 0.9);
  const g = new THREE.LatheGeometry(p, 220); used(g); g.rotateZ(-Math.PI / 2); g.translate(x0, y0, z0);
  const u = { uCanP: { value: new THREE.Vector4(x0, y0, z0, LEN) } };
  const mat = new THREE.ShaderMaterial({ uniforms: Object.assign({}, E.U, u), side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: COMMON + SHADOW + OVER + OUT + /* glsl */`
varying vec3 vP, vN; uniform vec4 uCanP; uniform sampler2D uPaper;
float box(float v, float a, float b, float s){ return smoothstep(a - s, a + s, v)*(1. - smoothstep(b - s, b + s, v)); }
// The room as the metal sees it: one tall window in two panes, a grey wall, a dark band where wall meets table, the table below. s = blur.
vec3 room(vec3 d, float s){
  vec3 lx = normalize(cross(uL, vec3(0., 0., 1.))), ly = cross(lx, uL); float a = dot(d, lx), b = dot(d, ly), f = smoothstep(-.05, .35 + s, dot(d, uL)), side = dot(d.xy, uL.xy)/length(uL.xy);
  vec3 c = mix(vec3(.035, .040, .050), vec3(.24, .25, .27), smoothstep(-.75, .95, side)*smoothstep(-.1, .7, d.z) + .12*d.z);
  float pane = box(a, -.40, -.035, .035 + s*.8) + box(a, .035, .40, .035 + s*.8);
  c += f*pane*box(b, -.44, .66, .05 + s)*1.7*uKey*uSlab.w;
  c += box(dot(d, -lx), .80, .97, .05 + s)*box(d.z, .12, .75, .1)*.16;                    // a pale door far to the side
  vec3 low = uGround*mix(.30, .80, smoothstep(-.5, .8, side))*(.55 + .45*smoothstep(-.05, -.7, d.z)) + .012;
  float w = .05 + s*.5; c *= mix(.30, 1., smoothstep(.0, .34, d.z));
  return mix(low, c, smoothstep(-w, w, d.z)); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
// hairlines from the roller: long round the can, very thin along it
float lines(float x, float a, float f, float l){ vec2 p = vec2(x*f, a*l + h2(vec2(floor(x*f), 3.))*9.); vec2 i = floor(p), q = fract(p); return mix(h2(i), h2(i + vec2(0., 1.)), q.y*q.y*(3. - 2.*q.y)); }
void main(){
  vec3 V = normalize(cameraPosition - vP), n = normalize(vN); vec3 q = vP - uCanP.xyz; float r = length(q.yz); if (dot(n, V) < 0.) n = -n;
  vec3 rad = vec3(0., q.yz/max(r, 1e-3)); float depth = clamp(q.x/uCanP.w, 0., 1.), ang = atan(q.y, q.z); bool inside = q.x > .5 && ((dot(n, rad) < -.2 && r < 10.75) || (n.x > .6 && q.x < 2. && r < 10.7));
  vec3 t1 = texture2D(uPaper, vec2(q.x*.02, ang*.32)).rgb, t2 = texture2D(uPaper, vec2(q.x*.21, ang*.32)).rgb;
  float fw = clamp(1. - fwidth(q.x)*7., 0., 1.), br = (lines(q.x, ang, 9., 1.6) - .5)*fw + (lines(q.x, ang, 3.1, .7) - .5)*.6, dull = (t1.z - .5)*.9 + (t2.z - .5)*.5;
  n = normalize(n + vec3(br*.085, 0., 0.) + vec3(t2.x - .5, t1.xy - .5)*.045);
  // the soldered seam: a flat raised strip, duller, with a bead of solder that wanders a little
  float sd = (ang - 2.33 + .012*sin(q.x*1.9) + .008*sin(q.x*5.1))*r, seam = inside || q.x > 23.6 || q.x < 1.2 ? 0. : 1. - smoothstep(.30, .42, abs(sd)); n = normalize(n + vec3(0., rad.z, -rad.y)*seam*sd*1.3);
  vec3 Rf = reflect(-V, n); float s = clamp(.07 + .10*dull + .16*seam, .03, .4), fr = pow(1. - max(dot(n, V), 0.), 5.);
  vec3 tin = mix(vec3(.80, .785, .755), vec3(1.), fr*.7)*(1. + dull*.16 + br*.10)*mix(1., .74, seam);
  float sh = keyLight(vP, n, TAU*ign(gl_FragCoord.xy)), nl = max(dot(n, uL), 0.);
  vec3 c = tin*room(Rf, s)*mix(.62, 1., sh) + tin*uKey*nl*sh*.26*uSlab.w; float ao = 1.;
  if (inside) { float k = mix(.05, 1., pow(depth, 1.7)); c = tin*mix(room(Rf, .25)*.6, room(n, .5)*.5, .4)*k + tin*uKey*nl*sh*.80*uSlab.w*mix(.55, 1., depth); c += uCord*tin*.055*exp(-pow((q.x - 9.)/6., 2.))*smoothstep(11.5, 2., length(q.yz)*.35); }
  else { ao = mix(.30, 1., smoothstep(0., 6., vP.z + max(n.z, 0.)*6.)); c += uCord*tin*.10*max(-n.z, 0.)*exp(-q.x*.25); }
  if (q.x < 1.5 && !inside) c += uCord*tin*.5*exp(-max(r - 1., 0.)*.55);
  gl_FragColor = vec4(finish(c*ao*pool(vP)), 1.); }` });
  const simple = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vZ; void main(){ vZ = position.z; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fragmentShader: `varying float vZ; void main(){ float near = exp(-max(vZ - 2., 0.)*.42); gl_FragColor = vec4(1., vZ, near, 1.); }` });
  const add3 = (m, s) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; s.add(x); return x; }; const all = [add3(mat, E.scene), add3(simple, E.shScene), add3(simple, E.ovScene)]; all[0].renderOrder = -2;
  return { show: (v) => all.forEach((m) => (m.visible = v)), dispose() { g.dispose(); mat.dispose(); simple.dispose(); } };
}
