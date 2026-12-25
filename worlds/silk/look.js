// Light, materials and grading for the silk studio. The studio is analytic: soft boxes whose edges widen with roughness.
import * as THREE from "three";
import { CLOTH_NOISE } from "./cloth.js";

export const shared = () => ({
  uKeyDir: { value: new THREE.Vector3(-.8, .45, .4).normalize() }, uKeyCol: { value: new THREE.Color(1, 1, 1) }, uBackDir: { value: new THREE.Vector3(.35, .3, -.88).normalize() }, uBackCol: { value: new THREE.Color() },
  uFill: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uBoxCol: { value: new THREE.Color() }, uRimCol: { value: new THREE.Color() },
  uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowInfo: { value: new THREE.Vector4(1, 1, 1 / 2048, .02) }, uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSlope: { value: .4 },
  uBeam: { value: new THREE.Vector4(0, 3, 0, .2) }, uBeamR: { value: new THREE.Vector4(9, 9, .6, 1) }, // the lamp's aim (xyz) and how much light spills outside it; half width, half height, softness, strength
});

export const LIGHT = /* glsl */`
uniform vec3 uKeyDir, uKeyCol, uBackDir, uBackCol, uFill, uLow, uBoxCol, uRimCol, uEye; uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform vec4 uShadowInfo; uniform float uTime, uSlope; uniform vec4 uBeam, uBeamR;
${CLOTH_NOISE}
float sq(float x){ return x*x; }
// the key lamp is a shaped beam: a soft-edged oval seen from the lamp, dark around it
float beam(vec3 P){ vec3 q = P-uBeam.xyz, r = normalize(cross(vec3(0., 1., 0.), uKeyDir)), u = cross(uKeyDir, r); float d = length(vec2(dot(q, r)/uBeamR.x, dot(q, u)/uBeamR.y)); return uBeamR.w*mix(uBeam.w, 1., 1.-smoothstep(1.-uBeamR.z, 1.+uBeamR.z, d)); }
// normals that turn quickly inside one pixel make the surface rougher, so no single sample can sparkle
float widen(vec3 N, float a){ vec3 x = dFdx(N), y = dFdy(N); return sqrt(clamp(a*a + min(.5*(dot(x, x)+dot(y, y)), .25), 0., 1.)); }
// one soft box: direction c, right r, half size s; e = edge softness
float box(vec3 d, vec3 c, vec3 r, vec2 s, float e){ float z = dot(d, c); vec3 up = cross(c, r); vec2 p = vec2(dot(d, r), dot(d, up))/max(z, .05); vec2 q = smoothstep(s+e, s-e, abs(p)); return q.x*q.y*smoothstep(0., .25, z); }
vec3 studio(vec3 d, float rough){ float e = .06 + rough*1.1; float g = d.y*.5+.5;
  vec3 c = mix(uLow, uFill, smoothstep(.12, .95, g))*(1.-.55*smoothstep(-.1, .95, d.z)*(1.-.35*rough));
  c += uBoxCol*box(d, normalize(vec3(-.62, .62, .48)), normalize(vec3(.62, 0., .8)), vec2(.62, .34), e)*(1./(1.+rough*1.4));
  c += uRimCol*box(d, normalize(vec3(.93, .22, .1)), normalize(vec3(-.12, 0., .99)), vec2(.10, 1.1), e*.8)*(1./(1.+rough*2.));
  return c; }
// what polished things see: tall lamps left and right with a dark room between them
vec3 gear(vec3 d, float rough){ float e = .05+rough*.9; vec3 c = mix(uLow*1.5, uFill*.8, smoothstep(.0, 1., d.y*.5+.5))*(1.-.6*smoothstep(.2, 1., d.z));
  c += uBoxCol*1.15*box(d, normalize(vec3(-.80, .22, .56)), normalize(vec3(.573, 0., .819)), vec2(.30, 1.5), e)/(1.+rough*1.2);
  c += uBoxCol*.75*box(d, normalize(vec3(.86, .16, .48)), normalize(vec3(.487, 0., -.873)), vec2(.10, 1.3), e*.7)/(1.+rough*1.6);
  c += uBoxCol*.9*box(d, normalize(vec3(-.15, 1., .25)), vec3(1., 0., 0.), vec2(.7, .5), e)/(1.+rough); return c; }
vec3 irr(vec3 n){ float g = n.y*.5+.5; return mix(uLow, uFill, g) + uBoxCol*.16*sq(max(0., dot(n, normalize(vec3(-.62, .62, .48)))*.6+.4)) + uRimCol*.03*max(0., n.x); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
// contact-hardening shadow; uShadowInfo = (light half-angle in map units per depth, bias, texel, max radius)
float keyShadow(vec3 P, vec3 N){ float nl = dot(N, uKeyDir); vec4 s = uShadowMat*vec4(P + N*(.010 + .034*(1.-abs(nl))), 1.); vec3 p = s.xyz/s.w*.5+.5; if (any(lessThan(p, vec3(0.))) || any(greaterThan(p, vec3(1.)))) return 1.;
  vec2 gr = clamp(vec2(dot(N, normalize(vec3(uShadowMat[0].x, uShadowMat[1].x, uShadowMat[2].x))), dot(N, normalize(vec3(uShadowMat[0].y, uShadowMat[1].y, uShadowMat[2].y))))/max(nl, .06), -8., 8.)*uSlope; float phi = 6.2831853*ign(gl_FragCoord.xy), z = p.z - uShadowInfo.y, sum = 0., n = 0.;
  for (int i = 0; i < 14; i++) { float r = (float(i)+.5)/14., t = float(i)*2.3999632+phi; vec2 o = r*uShadowInfo.w*vec2(cos(t), sin(t)); float d = textureLod(uShadow, p.xy + o, 0.).r; if (d < z + dot(o, gr)) { sum += d; n++; } }
  if (n < .5) return 1.; float R = clamp((z-sum/n)*uShadowInfo.x, 1.6*uShadowInfo.z, uShadowInfo.w), a = 0.;
  for (int i = 0; i < 36; i++) { float r = sqrt((float(i)+.5)/36.), t = float(i)*2.3999632+phi*1.7; vec2 o = r*R*vec2(cos(t), sin(t)); float q = z + dot(o, gr); a += smoothstep(q - uShadowInfo.y*.6, q + uShadowInfo.y*.6, textureLod(uShadow, p.xy + o, 0.).r); }
  return a/36.; }
vec3 aoColour(float ao, vec3 a){ vec3 x = 2.0404*a-.3324, y = -4.7951*a+.6417, z = 2.7552*a+.6903; return max(vec3(ao), ((ao*x+y)*ao+z)*ao); }
float ggx(float nh, float a){ float a2 = a*a, d = nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
float ggxA(float th, float bh, float nh, float at, float ab){ float a2 = at*ab; vec3 v = vec3(ab*th, at*bh, a2*nh); float w2 = a2/max(dot(v, v), 1e-9); return a2*w2*w2/3.14159; }
float vis(float nl, float nv, float a){ float k = a*.5+.05; return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }`;

const CV = /* glsl */`uniform sampler2D uPos, uNrm; uniform vec2 uRes; uniform float uBead; attribute vec3 rim; varying vec3 vW; varying vec2 vS; varying vec4 vRim;
void main(){ ivec2 ij = ivec2(position.xy+.5); vec3 p = texelFetch(uPos, ij, 0).xyz; vRim = vec4(0.);
  if (rim.x != 0. || rim.y != 0.) { vec3 o = normalize(p-texelFetch(uPos, ij+ivec2(rim.xy)*2, 0).xyz), n = texelFetch(uNrm, ij, 0).xyz; vRim = vec4(o*cos(rim.z)+n*sin(rim.z), 1.); p += (vRim.xyz+o*.6)*uBead; } vec4 w = modelMatrix*vec4(p, 1.); vW = w.xyz; vS = position.xy; gl_Position = projectionMatrix*viewMatrix*w; }`;

export function silkMaterial(sh, sheet, own) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...sh, ...sheet.draw, ...own }, vertexShader: CV, fragmentShader: LIGHT + /* glsl */`
    uniform sampler2D uNrm, uTan, uShd; uniform vec2 uRes; uniform vec3 uSilk, uLining, uSheen; uniform vec3 uSheen2, uPale; uniform vec4 uHem; uniform float uGlow, uLift, uBounce, uLit, uThread; uniform mat3 uTurn; uniform vec2 uBackDim; varying vec3 vW; varying vec2 vS; varying vec4 vRim;
    void main(){ vec2 st = (vS+.5)/uRes, uv = vS/(uRes-1.); vec3 N = normalize(texture2D(uNrm, st).xyz), W = normalize(texture2D(uTan, st).xyz), V = normalize(uEye-vW); vec3 sd = texture2D(uShd, st).rgb;
      N = normalize(uTurn*N); W = normalize(uTurn*W);
      float face = gl_FrontFacing ? 1. : -1.; N *= face; vec3 Ng = N; if (vRim.w > .5) { N = normalize(uTurn*vRim.xyz); sd.xy = vec2(max(sd.x, sd.y)*.9); } float ao = mix(uLift, 1., gl_FrontFacing ? sd.x : sd.y); vec3 base = gl_FrontFacing || vRim.w > .5 ? uSilk : uLining;
      if (!gl_FrontFacing && vRim.w < .5) { float d = min(uv.x, 1.-uv.x)*uHem.x; base *= uBackDim.x*mix(1., uBackDim.y, smoothstep(.0, .24, d))*mix(1., .80+.20*cos((uv.y-.45)*4.2), .8); } // the lining lies in the shade of the fold beside it
      // hem: a doubled strip with a stitched crease and a soft rolled edge
      vec2 e = min(uv, 1.-uv)*uHem.xy; vec2 dir = vec2(uv.x < .5 ? -1. : 1., uv.y < .5 ? -1. : 1.); float ed = min(e.x, e.y); vec3 Tu = normalize(cross(W, N))*face, out3 = e.x < e.y ? Tu*dir.x : W*dir.y;
      float px = fwidth(ed)+1e-5; float bead = step(vRim.w, .5); float roll = 0., crease = exp(-sq((ed-uHem.z*(e.x < e.y ? .5 : 1.))/(.006+px)))*uHem.w;
      N = normalize(N + out3*(roll*.9 + (ed < uHem.z ? -1. : .6)*crease*.07*bead)); ao *= 1.-.45*crease*bead;
      // warp threads: long fine streaks, gone before they can shimmer
      vec2 tuv = uv*uHem.xy; float fw = fwidth(tuv.x); float th = 0.; { float f = 420.; th += cn(vec2(tuv.x*f, tuv.y*5.))*smoothstep(1., .25, fw*f); f = 130.; th += cn(vec2(tuv.x*f, tuv.y*2.2+7.))*smoothstep(1., .25, fw*f)*.8; f = 38.; th += cn(vec2(tuv.x*f, tuv.y*.9+3.))*smoothstep(1., .25, fw*f)*.6; th *= uThread; }
      N = normalize(N + Tu*(th*.016 + (cn(tuv*vec2(7.,1.1)+2.)*.6+cn(tuv*vec2(17.,2.6)+5.)*.4)*.055) + W*cn(tuv*vec2(4.,3.4)+11.)*.022);
      W = normalize(W - N*dot(W, N)); vec3 B = cross(N, W); float nv = max(dot(N, V), .03), nl = dot(N, uKeyDir);
      float lamp = beam(vW)*uLit; vec3 key = uKeyCol*lamp; float sha = nl > 0. && dot(Ng, uKeyDir) > 0. ? keyShadow(vW, Ng) : 0.; float dif = max(nl, 0.)*smoothstep(.0, .30, nl)*sha;
      vec3 A = aoColour(ao, base); float so = clamp(sq(nv+ao)-1.+ao, 0., 1.); vec3 tint = gl_FrontFacing || vRim.w > .5 ? uSheen : uSheen2;
      // in the folds the cloth lights itself: colour deepens instead of going black
      vec3 col = base*(key*dif*.34 + irr(N)*A*1.35) + base*tint*(1.-ao)*(uKeyCol*(.25+.75*lamp)*.9 + irr(-N)*1.6)*uBounce;
      // light arriving through the sheet from behind and from the key's far side
      float bl = max(dot(-N, uBackDir), 0.)*.8+.2; vec3 thru = pow(base, vec3(.72))*base; col += thru*(uBackCol*bl*sd.z*uGlow + key*max(-nl, 0.)*.16*sd.z*ao);
      // satin: a very wide lobe across the floats carries the colour; a second, paler one is narrower but still soft, long down the warp
      vec3 H = normalize(V+uKeyDir); float nh = max(dot(N, H), 0.), hv = max(dot(H, V), 0.), tH = dot(W, H), bH = dot(B, H); float v1 = vis(max(nl, 0.), nv, .4), fr = pow(1.-hv, 5.);
      float wd = vRim.w > .5 ? .5 : widen(N, 0.); float D1 = ggxA(tH, bH, nh, sqrt(sq(.34)+wd*wd), sqrt(sq(.58)+wd*wd)), D2 = ggxA(tH, bH, nh, sqrt(sq(.17)+wd*wd), sqrt(sq(.34)+wd*wd)); vec3 pale = mix(tint, uPale, .45);
      col += key*dif*v1*(D1*tint*(.55+.45*fr)*1.05 + D2*pale*(.125+.3*fr));
      vec3 bN = normalize(mix(N, normalize(cross(cross(B, V), B)), .30)); vec3 R = reflect(-V, bN); float f5 = pow(1.-nv, 5.)*(vRim.w > .5 ? .15 : 1.);
      vec3 S1 = studio(R, .50), S2 = studio(R, .22); float room = mix(.26, 1., clamp(lamp, 0., 1.)); col += (S1*tint*(.27+.30*f5) + S2*pale*(.030+.16*f5))*so*mix(.30, 1., ao)*room*(1.+th*.10);
      col = min(col, vec3(6.));
      gl_FragColor = vec4(col, 1.); }`, });
}
export const depthMaterial = (sheet, bead) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, uniforms: { ...sheet.draw, uBead: bead }, vertexShader: CV, fragmentShader: `void main(){ gl_FragColor = vec4(1.); }` });

// The sweep: floor running up into the wall without a horizon.
export function sweepMaterial(sh, own) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...sh, ...own }, vertexShader: `varying vec3 vW, vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`, fragmentShader: LIGHT + /* glsl */`
    uniform vec3 uGround; uniform float uBg, uFloorKey; uniform vec4 uPool; uniform vec3 uPool2; varying vec3 vW, vN;
    uniform highp sampler2DArray uFloors; uniform vec4 uF0, uF1; uniform vec4 uCurtainAO;
    float floorAO(vec4 f, vec2 p){ if (f.z <= 0.) return 1.; vec2 q = (p-f.xy)/f.z+.5; vec2 e = min(q, 1.-q); if (min(e.x, e.y) <= 0.) return 1.; float l = floor(f.w), a = mix(texture(uFloors, vec3(q, l)).r, texture(uFloors, vec3(q, l+1.)).r, f.w-l); return mix(1., a, smoothstep(0., .12, min(e.x, e.y))); }
    void main(){ vec3 N = normalize(vN), V = normalize(uEye-vW); float nl = max(dot(N, uKeyDir), 0.); float sha = keyShadow(vW, N);
      float ao = 1.; float fl = smoothstep(.02, .0, vW.y);
      ao = mix(1., floorAO(uF0, vW.xz)*floorAO(uF1, vW.xz), fl);
      // soft dark under a hanging hem: x0, x1, strength
      ao *= 1.-uCurtainAO.z*(.62*exp(-sq(vW.z/.50))+.75*exp(-sq((vW.z-.02)/.17)))*smoothstep(uCurtainAO.x-.5, uCurtainAO.x+.3, vW.x)*smoothstep(uCurtainAO.y+.5, uCurtainAO.y-.3, vW.x)*fl;
      // the key falls off across the paper
      vec3 q = vW - vec3(uPool.xyz); float pool = 1./(1.+dot(q*vec3(1., 1., .75), q*vec3(1., 1., .75))/(uPool.w*uPool.w));
      float n = cn(vW.xz*vec2(.7, .7)+vW.y*.5)*.5 + cn(vW.xz*2.3+vW.yy*1.7)*.25; 
      vec3 col = uGround*(uKeyCol*uPool2.x*(beam(vW)*uFloorKey*nl*mix(uPool2.z, 1., sha) + pool*pool*uBg) + irr(N)*uPool2.y*aoColour(ao, uGround))*(1.+n*.025);
      float nv = max(dot(N, V), .02); col += studio(reflect(-V, N), .7)*uGround*pow(1.-nv, 4.)*.2*ao;
      gl_FragColor = vec4(col, 1.); }` });
}

// Tone, split grade and dither in one last pass.
export class Finish {
  constructor(renderer, samples = 4) { this.r = renderer; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.u = { t: { value: this.rt.texture }, uExp: { value: 1 }, uFrame: { value: 0 }, uTintLo: { value: new THREE.Color(1, 1, 1) }, uTintHi: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1 }, uAspect: { value: 1.7 }, uVig: { value: .28 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`, fragmentShader: /* glsl */`
      uniform sampler2D t; uniform float uExp, uFrame, uSat, uAspect, uVig; uniform vec3 uTintLo, uTintHi; varying vec2 vUv;
      uvec3 pcg(uvec3 v){ v = v*1664525u+1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
      vec3 shoulder(vec3 x){ x = pow(x, vec3(1.27))*1.55; return x*(1.+x*.16)/(1.+x*.80); }
      void main(){ vec3 c = texture2D(t, vUv).rgb*uExp; vec2 q = (vUv-.5)*vec2(uAspect, 1.)/max(uAspect, 1.); c *= 1.-uVig*smoothstep(.12, .62, dot(q, q)*1.9);
        float l = dot(c, vec3(.2126, .7152, .0722)), l2 = shoulder(vec3(l)).x; vec3 a = shoulder(c), b = c*(l2/max(l, 1e-5)); c = clamp(mix(a, b/max(1., max(b.r, max(b.g, b.b))), .35), 0., 1.);
        l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), 0.); c *= mix(uTintLo, uTintHi, smoothstep(0., .5, l));
        c = mix(c*12.92, 1.055*pow(max(c, vec3(1e-6)), vec3(1./2.4))-.055, step(.0031308, c)); c += .16*c*(1.-c)*(2.*c-1.);
        uvec3 r = pcg(uvec3(gl_FragCoord.xy, uint(uFrame))); vec3 n = vec3(r&0xffffu)/65535. + vec3(r>>16u)/65535. - 1.; gl_FragColor = vec4(c + n/255. + n.x*.0045, 1.); }` });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.mat); this.quad.frustumCulled = false; this.cam = new THREE.Camera(); }
  size(w, h) { this.rt.setSize(w, h); this.u.uAspect.value = w / h; }
  render(scene, camera) { this.r.setRenderTarget(this.rt); this.r.render(scene, camera); this.r.setRenderTarget(null); this.u.uFrame.value = (this.u.uFrame.value + 1) % 4096; this.r.render(this.quad, this.cam); }
  dispose() { this.rt.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}

export class KeyShadow {
  constructor(renderer, sh, size = 2048) { this.r = renderer; this.sh = sh; this.size = size; this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); sh.uShadow.value = this.rt.depthTexture; this.cam = new THREE.OrthographicCamera(); this.scene = new THREE.Scene(); }
  // c = centre, half = half size of the covered square, soft = tangent of the lamp's half angle
  fit(c, half, depth, soft) { const d = this.sh.uKeyDir.value, k = this.cam; k.left = k.bottom = -half; k.right = k.top = half; k.near = .1; k.far = depth * 2; k.position.copy(c).addScaledVector(d, depth); k.up.set(0, 1, 0); k.lookAt(c); k.updateProjectionMatrix(); k.updateMatrixWorld();
    this.sh.uShadowMat.value.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse); this.sh.uSlope.value = 2 * half / (k.far - k.near); this.sh.uShadowInfo.value.set(soft * (k.far - k.near) / (2 * half), .004 / (k.far - k.near) * 2., 1 / this.size, .035); }
  render() { this.r.setRenderTarget(this.rt); this.r.clear(true, true, false); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); }
}
