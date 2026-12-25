// The page is a sheet of heavy paper. Its last quarter creases and folds over, bending as it goes, and before it has quite landed the folded sheet turns on its edge and is taken away.
import { createGL, warm, glimpse, tinted, warmPage, STOCK, HEAD, FULL_VS, rgb, mix3, luma, styler, calm, clamp, lerp, span, smooth } from "../louvre/kit.js";
import { twin } from "./twin.js";

const PAPER = new URL("../../assets/mat/paper_uncoated/normal.jpg", import.meta.url).href;

const FS = `${HEAD}
uniform sampler2D uTex, uPic; uniform vec2 uRes, uSize; uniform float uDpr, uD, uH2, uPress, uTurn, uEnd, uCurl, uWide, uShow, uGround; uniform vec3 uLine, uHinge, uL, uPaper, uInk, uGlow, uBounce;
uniform vec4 uM1[3], uM2[3];                                         // rows of the two rigid transforms, layer pixels to space
const float PI = 3.14159265;
struct Plate { mat3 R; vec3 t; float side; };                        // side: which half of the crease line it keeps
vec3 loc(Plate p, vec3 x){ return (x - p.t)*p.R; }
vec3 locd(Plate p, vec3 d){ return d*p.R; }
// The flap is not a board: its free edge trails behind the movement and the lower corner lifts a little more. bend = how far the sheet leaves its plane.
float bend(vec2 q){ float s = clamp((dot(uLine.xy,q)-uLine.z)/uWide, 0., 1.1), v = uSize.x > uSize.y ? q.y/uSize.y : 1.-q.x/uSize.x, k = clamp(s*.62+v*.62-.55, 0., .8); return uCurl*uWide*(pow(s, 2.2)*.75 + k*k*1.15); }
vec2 slope(vec2 q){ vec2 e = vec2(2.,0.); float b = bend(q); return vec2(bend(q+e)-b, bend(q+e.yx)-b)*.5; }
// Where a ray meets the bent sheet, h below its upper face.
float meet(vec3 a, vec3 d, float h){                                  // the sheet lies between two planes: step from one to the other until it is crossed, then close in
  float B = uCurl*uWide*1.35, t0 = -(a.z+h)/d.z, t1 = -(a.z+h+B)/d.z, lo = min(t0,t1), hi = max(t0,t1), sg = sign(-d.z), f = -B, g = 0., t = lo, u = lo;
  for (int i = 0; i <= 6; i++) { t = mix(lo, hi, float(i)/6.); g = (a.z+d.z*t+h+bend(a.xy+d.xy*t))*sg; if (g < 0. || i == 6) break; u = t; f = g; }
  for (int i = 0; i < 4; i++) { float m = mix(u, t, clamp(f/max(f-g,1e-4), .08, .92)), e = (a.z+d.z*m+h+bend(a.xy+d.xy*m))*sg; if (e < 0.) { t = m; g = e; } else { u = m; f = e; } }
  return mix(u, t, clamp(f/max(f-g,1e-4), 0., 1.)); }
float sdg(Plate p, vec2 q, float g){ vec2 c = abs(q-.5*uSize)-.5*uSize - (p.side > 0. ? 2.*(1.-sat(uTurn*60.)) : 0.);   // while the page lies flat its outline is the frame itself: no edge to draw there
  float r = length(max(c,0.))+min(max(c.x,c.y),0.); return max(r, p.side*(dot(uLine.xy,q)-uLine.z)-g); }
float sdf(Plate p, vec2 q){ vec2 c = abs(q-.5*uSize)-.5*uSize; float r = length(max(c,0.))+min(max(c.x,c.y),0.); return max(r, p.side*(dot(uLine.xy,q)-uLine.z)); }
// Lamp blocked by a plate: where the ray to the lamp crosses it, with a half-shadow that widens with distance.
float block(Plate p, vec3 x){ vec3 a = loc(p,x), d = locd(p,uL); if (abs(d.z) < .02) d.z = .02*(d.z < 0. ? -1. : 1.); float t = -(a.z+uH2*.5)/d.z; if (p.side < 0. && uCurl > 0.) t = meet(a, d, uH2*.5); if (t < uH2*.6) return 0.; vec2 q = a.xy+d.xy*t; float pen = (t*.13+.7)/max(abs(d.z),.25); return smoothstep(pen,-pen,sdf(p,q)); }
// Sky hidden by a sheet of width w hinged at distance c, opened by angle th (0 = lying on top of us, PI = level with us).
float roof(float c, float w, float th){ c = max(c,.5); vec2 e = vec2(c,0.) - w*vec2(cos(th),-sin(th)); float a1 = PI*.5, a0 = atan(e.x, max(e.y,.01)); return .5*(1.-sin(clamp(a0,-PI*.5,PI*.5))); }
// Long fibres pressed into the stock: short curved hairs, a few in every cell, lighter or darker than the pulp.
float hairs(vec2 q, float cell){
  vec2 g = q/cell, id = floor(g); float s = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = id+vec2(i,j); float r = h12(c+3.1); if (r < .30) continue; float a = 6.2831*h12(c+17.), k = (h12(c+29.)-.5)*1.6, L = .30+.45*h12(c+41.); vec2 p = g-c-vec2(h12(c+53.), h12(c+67.)), d = vec2(cos(a),sin(a)); float u = dot(p,d), v = dot(p,vec2(-d.y,d.x))-k*u*u; s += (r > .62 ? 1. : -1.)*smoothstep(1.1/cell, .25/cell, abs(v))*smoothstep(L, L*.4, abs(u)); }
  return clamp(s, -1., 1.);
}
vec4 foot;                                                           // paper pixels per screen pixel, along x and y
vec3 card(vec2 q, vec3 n, float key, float sky, float lamp, float edge){
  vec4 g = min(foot, 40.); vec3 tn = textureGrad(uTex, q/330., g.xy/330., g.zw/330.).xyz*2.-1., tn2 = textureGrad(uTex, q.yx/980.+.31, g.yx/980., g.wz/980.).xyz*2.-1.; float fib = edge > .5 ? 0. : hairs(q, 74.)*.6+hairs(q.yx+31., 131.)*.7;
  float nl = sat(dot(n,uL)), rake = smoothstep(.95,.30,nl), tooth = (dot(tn.xy, vec2(.8,.6))*.74 + dot(tn2.xy, vec2(.8,.6))*.62)*(1.-edge);
  float pulp = vn(q/210.)*.45 + vn(q/83.+7.)*.3 + vn(q/29.+3.)*.25 - .5;
  tooth *= mix(.38, 1., rake); float dif = key*max(nl*(1.+tooth*.95)+tooth*.05, 0.)*lamp;   // the fibres show where the light grazes
  vec3 c = uPaper*(1.+pulp*.085+fib*.075)*(dif*vec3(1.05,1.01,.945) + sky*(.20+tooth*.05)*vec3(.90,.98,1.10)); return c + uPaper*uPaper*(1.-sky)*.14;
}
void main(){
  vec2 px = gl_FragCoord.xy/uDpr; px.y = uSize.y - px.y;
  vec3 ro = vec3(uSize*.5, uD), rd = normalize(vec3(px,0.)-ro);
  Plate A = Plate(transpose(mat3(uM1[0].xyz,uM1[1].xyz,uM1[2].xyz)), vec3(uM1[0].w,uM1[1].w,uM1[2].w), 1.), F = Plate(transpose(mat3(uM2[0].xyz,uM2[1].xyz,uM2[2].xyz)), vec3(uM2[0].w,uM2[1].w,uM2[2].w), -1.);
  vec3 nA = A.R*vec3(0.,0.,1.), nF = F.R*vec3(0.,0.,1.);
  float fold = atan(length(cross(nA,nF)), dot(nA,nF)), open = PI - fold;            // open: angle left between the two halves
  vec2 lp = px/uSize - vec2(.95,-.1); float lamp = 1.06 - .13*dot(lp,lp);
  vec4 o4;
  // The next scene, lying underneath.
  { vec3 x = vec3(px,-uH2); float occ = max(block(A,x), block(F,x)), ch = dot(uHinge.xy,px)-uHinge.z, dl = dot(uLine.xy,px)-uLine.z;
    float r = 0.; if (uTurn > .0005) r = roof(ch, dot(uLine.xy,uSize*.5)*0. + uSize.x*.62, uTurn);
    float fw = uSize.x*.42; if (dl > 0. && uTurn < .4) r = max(r, roof(dl, fw, fold)*(1.-uTurn/.4));
    r = max(r, .8*exp(-max(dl,0.)/(uH2*3.))*smoothstep(1.2,2.6,fold)*(1.-sat(uTurn*4.)));
    float k = uEnd*smoothstep(1.34,.90,uTurn)*.52*sat(.66*occ + .40*r*r); o4 = vec4(uInk*k, k); }
  // Where the ray meets both faces of both halves, and how much paper one pixel covers there. Kept out of any branch: only here do the derivatives hold, and with them the smooth edge.
  vec3 aA = loc(A,ro), dA = locd(A,rd), aF = loc(F,ro), dF = locd(F,rd); vec4 hA = vec4(-aA.z/dA.z, -(aA.z+uH2)/dA.z, 0., 0.), hF = uCurl > 0. ? vec4(meet(aF,dF,0.), meet(aF,dF,uH2), 0., 0.) : vec4(-aF.z/dF.z, -(aF.z+uH2)/dF.z, 0., 0.);
  vec4 qA = vec4(aA.xy+dA.xy*hA.x, aA.xy+dA.xy*hA.y), qF = vec4(aF.xy+dF.xy*hF.x, aF.xy+dF.xy*hF.y); float shy = mix(-uH2*2.5, .7, smoothstep(1.9,2.5,fold)); bool frA = aA.z > -uH2*.5, frF = aF.z > -uH2*.5;
  vec4 sd = vec4(sdg(A,qA.xy,frA ? .7 : shy), sdg(A,qA.zw,frA ? shy : .7), sdg(F,qF.xy,frF ? .7 : shy), sdg(F,qF.zw,frF ? shy : .7)), gx = dFdx(sd), gy = dFdy(sd), cv = clamp(.5-sd/clamp(sqrt(gx*gx+gy*gy)*1.35, .05, 14.), 0., 1.)*step(sd, vec4(9.));
  vec4 fA = vec4(dFdx(qA.xy), dFdy(qA.xy)), fF = vec4(dFdx(qF.xy), dFdy(qF.xy));
  for (int i = 0; i < 2; i++) {
    Plate P = A; vec3 n = nA, a = aA, d = dA; bool front = frA; vec4 qq = qA; vec2 tt = hA.xy, cc = cv.xy; foot = fA; if (i == 1) { P = F; n = nF; a = aF; d = dF; front = frF; qq = qF; tt = hF.xy; cc = cv.zw; foot = fF; }
    bool bent = i == 1 && uCurl > 0.; float t0 = tt.x, t1 = tt.y; vec2 q0 = qq.xy, q1 = qq.zw; if (min(t0,t1) < 0.) continue; float c0 = cc.x, c1 = cc.y;
    float all_ = max(c0,c1); if (all_ <= 0.) continue; float vis = front ? c0 : c1; if (fold < 2.2 && P.side*(dot(uLine.xy,front ? q0 : q1)-uLine.z) > -uSize.y*.02) vis = 1.;   // along the crease the sheet goes on: that is no cut edge
    vec2 q = front ? q0 : q1; vec3 x = ro+rd*(front ? t0 : t1);
    float dl = dot(uLine.xy,q)-uLine.z, away = abs(dl), key, sky; if (bent) n = P.R*normalize(vec3(slope(q), 1.)); vec3 nn = front ? n : -n; vec4 face;
    if (i == 0) key = 1.-block(F, x+nn*.6); else key = 1.-block(A, x+nn*.6);
    // each half has the other as a roof only on the printed side
    sky = front ? 1.-roof(away, i == 0 ? uWide : uSize.x*.62, open) : 1.; if (!front) sky *= .72+.28*nn.z;
    if (front) {
      float m = .72*key*sat(dot(nn,uL))/uL.z + .28*sky;
      if (i == 1) { float gone = sat((uL.z-dot(nn,uL))*1.1); m = mix(1., 1.-gone*mix(.62, .26, smoothstep(0., 1., away/uWide)), 1.) - .30*exp(-away/38.)*smoothstep(.05,.7,fold)*key; }  // the lifting flap: darkest in the crease, still light at its free edge
      float hollow = exp(-away/(dl > 0. ? 5. : 3.)), bright = exp(-pow((dl+3.5)/2.6, 2.)); m += uPress*smoothstep(0.,.35,fold+uPress*.12)*(bright*.16 - hollow*.20);            // the crease: a soft hollow with a lit shoulder beside it
      float dark = sat(1.-m)*.86; dark = dark/(1.+max(dark-.30,0.)*1.05); float light = sat(m-1.)*.34; dark = min(dark, .60); face = vec4(mix(uInk, uBounce*.30, .75)*dark + uGlow*light*(1.-dark), dark);
    } else {
      float roll = exp(-away/(uH2*1.6)); vec3 ax = normalize(P.R*vec3(uLine.xy*-P.side,0.)); nn = normalize(nn - ax*roll*.9*uPress*float(fold > .3));
      vec3 back = card(q, nn, key, sky, lamp, 0.);
      if (i == 1) back *= mix(.60, uShow > .19 ? 1.75 : 1.10, smoothstep(0., uShow > .19 ? 1.1 : .80, away/uWide))*(1.-.30*exp(-away/(uH2*4.5)));           // raking lamp: bright at the free edge, falling off into the crease
      vec3 print = vec3(0.); for (int j = 0; j < 5; j++) print += .2*textureLod(uPic, vec2(q.x, uSize.y-q.y)/uSize + (j == 0 ? vec2(0.) : vec2(j < 3 ? -.0018 : .0018, (j&1) == 0 ? -.0029 : .0029)), .6).rgb;
      float pl = dot(print, vec3(.21,.72,.07))/uGround; pl = pl < 1. ? pl : 1.+.55*(1.-exp(1.-pl)); print = pl*mix(vec3(1.), print/max(dot(print, vec3(.21,.72,.07)), .02), .16); print = min(print, vec3(1.5)); back *= mix(vec3(1.), .10+.90*print, uShow);  // the picture on the other side, softened by the thickness of the sheet
      if (i == 1) { float low = smoothstep(.35,1.,(uSize.x > uSize.y ? q.y/uSize.y : 1.-q.x/uSize.x)); back += uPaper*uBounce*(.10+.30*low)*sat(.55-nn.z*.35)*smoothstep(1.7,2.4,fold); float lip = smoothstep(uWide*.90, uWide, away); back *= 1.+.10*lip; }  // the printed side, faintly through the sheet
      face = vec4(toS(shoulder(back)), 1.);
    }
    // cut edge: which side of the sheet we are looking at
    vec2 e = vec2(1.,0.); vec2 g = vec2(sdf(P,q0+e)-sdf(P,q0-e), sdf(P,q0+e.yx)-sdf(P,q0-e.yx)); vec3 en = normalize(P.R*vec3(g+1e-5,0.));
    vec3 ec = card(q0*1.7, en, .55+.45*key, .8, 1., 1.)*1.10 + uPaper*.16 + vec3(.03,.029,.027);     // the cut edge always catches some lamp
    vec4 side = vec4(toS(shoulder(ec)), 1.);
    // Folded shut, the crease is one rounded spine: no slit of the printed side shows between the two halves.
    if (front) face = mix(face, side, smoothstep(2.5,2.95,fold)*smoothstep(uH2*2.6,uH2*1.8,away));
    vec4 plate = mix(side, face, sat(vis)); o4 = mix(o4, plate, all_);
  }
  if (o4.a < .002 && o4.r+o4.g+o4.b < .002) discard; o = o4 + dith()*vec4(o4.aaa, 1.);
}`;

const mul = (A, B) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return o; };
const move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
// Rotation about the line p-q in the page (p.z = height), lifting the side that lies to the right of p->q towards the viewer.
function hinge(p, q, z, ang) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (q[0] - p[0]) / l, y = (q[1] - p[1]) / l, c = Math.cos(ang), s = -Math.sin(ang), k = 1 - c;
  const R = [c + x * x * k, x * y * k, -y * s, 0, x * y * k, c + y * y * k, x * s, 0, y * s, -x * s, c, 0, 0, 0, 0, 1];
  return mul(move(p[0], p[1], z), mul(R, move(-p[0], -p[1], -z)));
}
const css = (M) => `matrix3d(${M.map((v) => +v.toFixed(8)).join(",")})`, rows = (M) => new Float32Array([0, 1, 2].flatMap((r) => [M[r], M[4 + r], M[8 + r], M[12 + r]]));

warm([[FULL_VS, FS]], PAPER);

export default {
  id: "page-fold", name: "Folded sheet", line: "The page folds over like a letter and is lifted away from the next one.", len: 1.4,
  mount(overlay, o) {
    if (o.reduced) return calm(overlay, o);
    const { a, b, themeA, themeB } = o, copy = twin(a); overlay.append(copy.el);
    const k = createGL(overlay), { gl } = k;
    if (!gl) { copy.free(); return calm(overlay, o); }
    const s = styler(a, b), main = k.program(FULL_VS, FS), tex = k.texture(PAPER), vao = gl.createVertexArray();
    const gA = rgb(themeA.ground), gB = rgb(themeB.ground), night = Math.cbrt(luma(gA)) < 0.31, pic = glimpse(gl, a, themeA.ground, 384, 216);
    // Uncoated stock: warm white, or near-black under a night page, with only a trace of the page's hue.
    const paper = night ? tinted(rgb(STOCK.black).map((v) => v * 2.5), gA, 0.15) : tinted(rgb(STOCK.warmWhite).map((v) => v * 0.84), gA, warmPage(gA, 0.08) ? 0 : 0.03), ink = mix3(gB, gA, 0.4).map((v) => v * 0.05);
    let W, H, D, sw, wide, c0, c1, h0, h1, line, axis, keep, flap;
    const resize = (w, h) => {
      W = w; H = h; sw = h > w; D = Math.max(w, h) * 1.7; k.size(w, h, 1.5);
      // The crease is a little off square, as a fold made by hand is; the hinge runs just outside the page.
      [c0, c1, h0, h1] = sw ? [[w, h * 0.665], [0, h * 0.755], [w, -h * 0.05], [0, -h * 0.012]] : [[w * 0.815, 0], [w * 0.700, h], [-w * 0.07, 0], [-w * 0.012, h]];
      const ln = (p, q, inside) => { let nx = q[1] - p[1], ny = p[0] - q[0]; const l = Math.hypot(nx, ny); nx /= l; ny /= l; let d = nx * p[0] + ny * p[1]; if (nx * inside[0] + ny * inside[1] < d) { nx = -nx; ny = -ny; d = -d; } return [nx, ny, d]; };
      line = ln(c0, c1, [w, h]); wide = Math.max(...[[w, h], [w, 0], [0, h]].map(([x, y]) => line[0] * x + line[1] * y - line[2])); axis = ln(h0, h1, [w, h]);
      const pt = ([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`;
      // The halves overlap by a hair so nothing shows through the crease; outwards both reach past the page, so the frame's own edge is never softened.
      const g = 0.8, v = [c1[0] - c0[0], c1[1] - c0[1]], far = (c, k) => [c[0] + v[0] * k, c[1] + v[1] * k], f0 = far(c0, -0.02), f1 = far(c1, 0.02), m0 = [f0[0] + line[0] * g, f0[1] + line[1] * g], m1 = [f1[0] + line[0] * g, f1[1] + line[1] * g], X = v[0] * 0.02, Y = v[1] * 0.02;
      keep = `polygon(${(sw ? [[X, -9], [w - X, -9], m0, m1] : [[-9, -Y], m0, m1, [-9, h + Y]]).map(pt).join(",")})`; flap = `polygon(${(sw ? [c1, c0, [w, h], [0, h]] : [c0, [w, 0], [w, h], c1]).map(pt).join(",")})`;
    };
    resize(o.width, o.height);
    s.set(a, { "transform-origin": "0 0" }); copy.el.style.transformOrigin = "0 0";
    return {
      resize,
      seek(t) {
        const { live, mix } = k.gate(t);
        k.show(live); s.set(b, { "z-index": "1", opacity: !live && mix === 0 ? "0" : "1" }); s.set(a, { "z-index": "2", opacity: live ? "1" : String(1 - mix) });
        if (!live) { copy.el.style.display = "none"; s.set(a, { transform: "none", "clip-path": "none" }); return; }
        const x = span(t, 0.02, 0.58), p = x ** 1.9, q = (1 - x) ** 1.8, a1 = (p / (p + q)) * 3.09, y = span(t, 0.30, 1), a2 = lerp(y * y, smooth(y), 0.45) * 1.36; // the turn begins while the flap is still falling
        const curl = smooth(span(a1, 1.75, 2.5)) * (0.075 + 0.30 * smooth(span(3.09 - a1, 0, 0.9)) + 0.09 * Math.sin(Math.PI * span(t, 0.5, 0.95)));
        const h = Math.max(3.2, Math.max(W, H) * 0.0038), press = smooth(span(t, 0, 0.1));
        const P = mul(move(W / 2, H / 2, 0), mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / D, 0, 0, 0, 1], move(-W / 2, -H / 2, 0)));
        const T1 = hinge(h0, h1, 0, a2), T2 = mul(T1, hinge(c0, c1, 0.6, a1)), folded = a1 > 0.0001;
        s.set(a, { transform: a2 ? css(mul(P, T1)) : "none", "clip-path": folded ? keep : "none" });
        // The flap still shows its printed face until it passes the line of sight.
        const e = [W / 2 - T2[12], H / 2 - T2[13], D - T2[14]], facing = folded && e[0] * T2[8] + e[1] * T2[9] + e[2] * T2[10] > 0;
        copy.el.style.display = facing ? "block" : "none";
        if (facing) { copy.paint(); copy.el.style.transform = css(mul(P, T2)); copy.el.style.clipPath = flap; }
        const turn = smooth(span(t, 0.46, 0.86)), L = [lerp(0.60, -0.50, turn), sw ? 0.40 : -0.42, lerp(0.62, 0.72, turn)], l = Math.hypot(...L);
        pic.update(12); k.begin(); gl.disable(gl.BLEND); gl.bindVertexArray(vao);
        main.use().tex("uTex", 0, tex).tex("uPic", 1, pic.t).set("uRes", [k.canvas.width, k.canvas.height]).set("uSize", [W, H]).set("uDpr", k.canvas.width / W).set("uD", D).set("uH2", h).set("uPress", press).set("uTurn", a2).set("uCurl", curl).set("uWide", wide).set("uGround", Math.max(0.05, luma(gA))).set("uShow", night ? 0.24 : 0.19).set("uBounce", gA.map((v) => v * 0.9 + 0.02)).set("uEnd", smooth(span(1 - t, 0, 0.09)))
          .set("uLine", line).set("uHinge", axis).set("uL", L.map((v) => v / l)).set("uPaper", paper).set("uInk", ink).set("uGlow", [1, 0.98, 0.94]);
        gl.uniform4fv(gl.getUniformLocation(main.p, "uM1"), rows(T1)); gl.uniform4fv(gl.getUniformLocation(main.p, "uM2"), rows(T2)); k.full();
      },
      dispose() { s.clear(); copy.free(); k.dispose(); },
    };
  },
};
