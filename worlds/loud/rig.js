// The slat renderer: one instanced, bevelled, bendable plate, its own light model and its own soft shadow map.
// Neighbouring slats occlude each other analytically (exact for parallel plates), so the gaps are crisp and noise free;
// the shadow map only carries turn-on-turn and slat-on-wall shadows.
import * as THREE from "three";

export const N = 1008;
export const S = 18; // px py pz  qx qy qz qw  L D T bend  open edge energy outer  curl  taper wave

function slatGeometry() {
  // Cross-section (y = thickness, z = depth), bevelled, swept along x. "position" holds signs; the shader applies real sizes.
  const xs = [-0.5, -0.42, -0.33, -0.25, -0.16, -0.08, 0, 0.08, 0.16, 0.25, 0.33, 0.42, 0.5];
  // corner: [y sign, z sign, inset y, inset z, normal y, normal z]
  const ring = [
    [1, -1, 0, 1, 1, 0], [1, 1, 0, 1, 1, 0],
    [1, 1, 1, 0, 0, 1], [-1, 1, 1, 0, 0, 1],
    [-1, 1, 0, 1, -1, 0], [-1, -1, 0, 1, -1, 0],
    [-1, -1, 1, 0, 0, -1], [1, -1, 1, 0, 0, -1],
  ];
  const pos = [], nor = [], ins = [], idx = [];
  const v = (x, r, nx = 0, ix = 0) => {
    pos.push(x, r[0], r[1]); ins.push(ix, r[2], r[3]);
    if (nx) nor.push(nx, 0, 0); else nor.push(0, r[4], r[5]);
    return pos.length / 3 - 1;
  };
  const rows = xs.map((x) => ring.map((r) => v(x, r, 0, Math.abs(x) === 0.5 ? 1 : 0)));
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < 8; k++) {
      const a = rows[i][k], b = rows[i][(k + 1) % 8], c = rows[i + 1][k], d = rows[i + 1][(k + 1) % 8];
      idx.push(a, b, c, b, d, c);
    }
  for (const s of [-1, 1]) {
    const row = s < 0 ? rows[0] : rows[rows.length - 1];
    const cap = ring.map((r) => v(s * 0.5, [r[0], r[1], 1, 1, 0, 0], s, 0));
    // bevel between the swept end and the cap
    for (let k = 0; k < 8; k++) {
      const a = row[k], b = row[(k + 1) % 8], c = cap[k], d = cap[(k + 1) % 8];
      s < 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
    }
    s < 0 ? idx.push(cap[0], cap[4], cap[2], cap[0], cap[6], cap[4]) : idx.push(cap[0], cap[2], cap[4], cap[0], cap[4], cap[6]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("inset", new THREE.Float32BufferAttribute(ins, 3));
  g.setIndex(idx);
  g.instanceCount = N;
  return g;
}

const VERT_COMMON = /* glsl */ `
attribute vec3 inset;
attribute vec3 iPos; attribute vec4 iQuat; attribute vec4 iDim; attribute vec4 iFx; attribute float iCurl; attribute vec4 iGap; attribute vec2 iOff; attribute vec2 iEx;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void slat(out vec3 loc, out vec3 P){
  float bev = min(.32*iDim.z, .02);
  loc = vec3(position.x*iDim.x - sign(position.x)*inset.x*bev, position.y*(.5*iDim.z - inset.y*bev), 0.);
  float k = loc.x/max(iDim.x, 1e-5); // iEx: the blade widens towards one end, and may bend twice
  loc.z = position.z*max(.5*iDim.y*(1. + 2.*iEx.x*k) - inset.z*bev, 0.);
  P = iPos + rot(iQuat, vec3(loc.x, loc.y + iDim.x*(4.*k*k - 1.)*(.25*iDim.w + iEx.y*k), loc.z));
}`;

const SHADOW = /* glsl */ `
uniform sampler2D uShadow; uniform mat4 uShadowM; uniform vec4 uShadowP; // texel, uv per world unit of depth*tan, bias, range
vec2 disk(int i, float n, float phi){ float r = sqrt((float(i) + .5)/n), t = float(i)*2.3999632 + phi; return r*vec2(cos(t), sin(t)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
float shadow(vec3 wp, float bias, float maxR){
  vec3 p = (uShadowM*vec4(wp, 1.)).xyz;
  if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) return 1.;
  float z = p.z - bias, phi = 6.2831853*ign(gl_FragCoord.xy), sum = 0., n = 0.;
  for (int i = 0; i < BLOCKERS; i++){ float d = textureLod(uShadow, p.xy + disk(i, float(BLOCKERS), phi)*maxR, 0.).r; if (d < z){ sum += d; n++; } }
  if (n < .5) return 1.;
  float r = clamp((z - sum/n)*uShadowP.y, 1.2*uShadowP.x, maxR), s = 0.;
  for (int i = 0; i < TAPS; i++) s += step(z, textureLod(uShadow, p.xy + disk(i, float(TAPS), phi)*r, 0.).r);
  return s/float(TAPS);
}`;

const OUT = /* glsl */ `
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c)); }
vec3 dither(vec3 c){ float a = ign(gl_FragCoord.xy), b = ign(gl_FragCoord.xy + 47.); return c + (a + b - 1.)/255.; }`;

export class Rig {
  constructor(canvas, { width, height, mobile }) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", stencil: false }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // shaders write display values themselves
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    this.fov = 26;
    this.dist = 5 / Math.tan((this.fov * Math.PI) / 360);
    this.camera = new THREE.PerspectiveCamera(this.fov, width / height, 4, 70);
    this.camera.position.set(0, 0, this.dist);

    this.data = new Float32Array(N * S);
    this.gap = new Float32Array(N * 4);
    const g = (this.geo = slatGeometry());
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, S).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPos", new THREE.InterleavedBufferAttribute(this.buf, 3, 0));
    g.setAttribute("iQuat", new THREE.InterleavedBufferAttribute(this.buf, 4, 3));
    g.setAttribute("iDim", new THREE.InterleavedBufferAttribute(this.buf, 4, 7));
    g.setAttribute("iFx", new THREE.InterleavedBufferAttribute(this.buf, 4, 11));
    g.setAttribute("iCurl", new THREE.InterleavedBufferAttribute(this.buf, 1, 15));
    g.setAttribute("iEx", new THREE.InterleavedBufferAttribute(this.buf, 2, 16));
    this.fine = new Float32Array(N * 2); this.fineAttr = new THREE.InstancedBufferAttribute(this.fine, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iFine", this.fineAttr);
    this.gapAttr = new THREE.InstancedBufferAttribute(this.gap, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iGap", this.gapAttr);
    this.off = new Float32Array(N * 2);
    this.offAttr = new THREE.InstancedBufferAttribute(this.off, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iOff", this.offAttr);

    const res = (this.res = mobile ? 1536 : 2048);
    this.rt = new THREE.WebGLRenderTarget(res, res, { depthTexture: new THREE.DepthTexture(res, res, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.u = {
      uShadow: { value: this.rt.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uShadowP: { value: new THREE.Vector4() },
      uSun: { value: V(-0.5, 0.62, 0.62).normalize() },
      uGround: { value: V() }, uShade: { value: V() }, uFace: { value: V() }, uEdgeC: { value: V() }, uKey: { value: V() }, uSky: { value: V() }, uBox: { value: V() }, uBounce: { value: V() }, uDeep: { value: V() }, uPpu: { value: 1000 }, uCap: { value: 0.2 }, uThroat: { value: 0.03 }, uPool: { value: 0.5 },
      uSpec: { value: new THREE.Vector4(0.05, 0.4, 0, 0) }, // f0, roughness, metal, -
    };
    const defs = { BLOCKERS: mobile ? 6 : 8, TAPS: mobile ? 8 : 12 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, defines: defs,
      vertexShader: VERT_COMMON + /* glsl */ `
        attribute vec2 iFine; uniform float uPpu;
        varying vec3 vP, vN, vLoc; varying vec3 vLX, vLY, vLZ; varying vec4 vDim; flat varying vec4 vFx; flat varying vec4 vGap; flat varying vec2 vOff; flat varying float vCurl; varying vec3 vNL; varying float vEd, vGr;
        void main(){
          vec3 loc, P; slat(loc, P);
          float k = loc.x/max(iDim.x, 1e-5), s = 2.*iDim.w*k + iEx.y*(12.*k*k - 1.);
          vec3 n = normal.y == 0. ? normal : normalize(vec3(-s*normal.y, normal.y, -loc.z*iCurl*normal.y));
          vNL = normal; vLoc = loc; vP = P; vDim = vec4(iDim.x, iDim.y*(1. + 2.*iEx.x*k), iDim.zw); vFx = iFx; vGap = iGap; vOff = iOff; vCurl = iCurl;
          vN = rot(iQuat, n);
          vec3 vd = cameraPosition - P; vec4 c = vec4(-iQuat.xyz, iQuat.w);
          vLX = rot(iQuat, vec3(1,0,0)); vLY = rot(iQuat, vec3(0,1,0)); vLZ = rot(iQuat, vec3(0,0,1));
          gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.);
          float ppu = uPpu/gl_Position.w; // pixels per unit here. Edges finer than the picture can hold fade into one dark tone
          float sp = mix(iFine.x, iFine.y, k + .5)*ppu; vEd = smoothstep(2., 5., sp)*clamp(iDim.z*ppu/1.5, 0., 1.); vGr = smoothstep(9., 22., sp);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vLoc; varying vec3 vLX, vLY, vLZ; varying vec4 vDim; flat varying vec4 vFx; flat varying vec4 vGap; flat varying vec2 vOff; flat varying float vCurl; varying vec3 vNL; varying float vEd, vGr; uniform float uCap, uThroat, uPool;
        uniform vec3 uSun, uGround, uFace, uEdgeC, uKey, uSky, uBox, uBounce, uDeep; uniform vec4 uSpec;
        ${SHADOW}${OUT}
        // the room as a satin surface sees it: wall colour behind, dim room in front, one long soft box overhead left
        vec3 room(vec3 d, float rough){
          float k = .12 + rough*.9;
          vec3 c = mix(uBounce, uSky, smoothstep(-.35 - k*.4, .35 + k*.4, d.z));
          vec3 b = normalize(vec3(-.42, .72, .52));
          vec3 bx = normalize(cross(vec3(.25,.1,1.), b)), by = cross(b, bx);
          float f = max(dot(d, b), 0.);
          vec2 q = vec2(dot(d, bx), dot(d, by))/max(f, .05);
          float box = smoothstep(.75 + k, .75 - k*.7, abs(q.x))*smoothstep(.22 + k*.8, .22 - k*.5, abs(q.y))*step(.05, f);
          float rim = smoothstep(.55, 1., dot(d, normalize(vec3(.86, .12, -.28))));
          return c + uBox*(box + .3*rim*rim);
        }
        // how much of a ray leaving this face gets out past the neighbouring plate
        float escape(vec3 dl, float side, float g, float soft, float oz){
          float y = max(dl.y*side, .02);
          vec2 q = vec2(vLoc.x, vLoc.z - oz) + dl.xz*(g/y);
          vec2 m = (abs(q) - .5*vDim.xy)/(soft*g/y + .004);
          return max(smoothstep(-.5, .5, m.x), smoothstep(-.5, .5, m.y));
        }
        float opening(float d, float g){ d = max(d, 0.); return 1. - d/sqrt(d*d + g*g); }
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
          float face = smoothstep(.5, .75, abs(vNL.y));
          float side = vNL.y < 0. ? -1. : 1.;
          float gx = vLoc.x/vDim.x + .5;
          float g = max(side > 0. ? mix(vGap.x, vGap.y, gx) : mix(vGap.z, vGap.w, gx), .004);
          float oz = side > 0. ? vOff.x : vOff.y;
          // a radial slat opens towards its outer end; a stave has an inside and an outside
          float opn = mix(vFx.x, vFx.w, mix(smoothstep(.3, .95, gx), 1. - .5*(vNL.y + 1.), smoothstep(0., .3, vCurl))), edge = vFx.y*vEd*mix(1., mix(smoothstep(.4, .8, dot(vLZ, v)*sign(vNL.z)), smoothstep(.08, .5, dot(n, v)), max(vGr, smoothstep(.3, .6, abs(vNL.x)))), smoothstep(0., .3, vCurl)); // the joint of a stave fades where it turns away
          mat3 toL = mat3(vLX, vLY, vLZ);
          // key light
          float ndl = dot(n, uSun), vis = 0.;
          if (ndl > 0.) {
            vis = shadow(vP + n*.05, uShadowP.z, .012);
            if (face > .5) vis *= escape(uSun*toL, side, g, .16, oz);
          }
          // the lamp stands at the upper left: light falls off across the picture
          float pool = mix(uPool, 1.12, smoothstep(-8., 5., dot(vP - vec3(3., 0., 0.), vec3(-.56, .62, .3))));
          vec3 key = uKey*max(ndl, 0.)*vis*smoothstep(0., .45, opn)*pool;
          // light that finds its way between the plates
          float oF = opening(.5*vDim.y - vLoc.z + oz, g), oB = opening(.5*vDim.y + vLoc.z - oz, g);
          float oO = opening(.5*vDim.x - vLoc.x, g), oI = opening(.5*vDim.x + vLoc.x, g);
          float fz = vLZ.z; // does the front edge look at the visitor or at the wall
          vec3 cF = mix(uBounce, uSky, smoothstep(-.7, .7, fz)), cB = mix(uBounce, uSky, smoothstep(-.7, .7, -fz));
          vec3 cO = mix(uBounce, uSky, smoothstep(-.8, .8, vLX.z));
          vec3 amb = .5*(cF*oF*(.25 + .75*opn) + cB*oB*(.35 + .65*opn)) + .35*(cO*oO*(.3 + .7*opn) + mix(cO, cF, .5)*oI*opn*opn);
          float deep = .1 + .9*smoothstep(0., .03, opn); // nothing shines at the bottom of a throat
          amb *= deep;
          vec3 ambE = mix(uBounce, uSky, smoothstep(-.9, .9, n.z))*(.06 + .94*opn);
          vec3 a = mix(ambE, amb, face);
          float el = mix(edge, 0., face);
          vec3 alb = mix(uFace, uEdgeC, el);
          vec3 col = alb*(key + a);
          // satin reflection
          float rough = mix(uSpec.y, .55, el);
          vec3 r = reflect(-v, n); float nv = max(dot(n, v), 0.);
          float fr = uSpec.x + (1. - uSpec.x)*pow(1. - nv, 5.)*(1. - rough*.7);
          vec3 f0 = mix(vec3(fr), uFace*1.0 + (1. - uFace)*pow(1. - nv, 5.)*.6, uSpec.z*(1. - el));
          float so = mix(opn, escape(r*toL, side, g, .35 + rough, oz)*(.2 + .8*opn)*deep, face);
          vec3 rf = f0*room(r, rough)*so*(1. - el*.7); float rm = max(rf.r, max(rf.g, rf.b));
          col += rf/(1. + rm/mix(uCap, 9., el)); // a face never shines like an edge
          vec3 h = normalize(v + uSun); float a2 = rough*rough; a2 *= a2; float nh = max(dot(n, h), 0.), dd = nh*nh*(a2 - 1.) + 1.;
          col += f0*uKey*max(ndl, 0.)*vis*min(a2/(3.14159*dd*dd)*.25/max(.25, nv), 4.)*(1. - el)*opn;
          col += uEdgeC*el*vFx.z*.6;
          col = max(col, 0.)*smoothstep(-uThroat*.25, uThroat, opn) + uDeep*(1. - .5*el); // the darkest a slat can get still has a colour
          float pk = max(col.r, max(col.g, col.b)); // soft shoulder that keeps the hue
          float np = pk < .75 ? pk : .75 + .25*(1. - exp(-(pk - .75)/.25));
          col *= np/max(pk, 1e-4);
          gl_FragColor = vec4(dither(toSRGB(col)), 1.);
        }`,
    });
    this.depthMat = new THREE.ShaderMaterial({ uniforms: { uSunVP: { value: new THREE.Matrix4() } }, colorWrite: false, vertexShader: "uniform mat4 uSunVP;" + VERT_COMMON + "void main(){ vec3 l, P; slat(l, P); gl_Position = uSunVP*vec4(P, 1.); }", fragmentShader: "void main(){ gl_FragColor = vec4(1.); }", side: THREE.DoubleSide });
    const wv = "varying vec3 vP; varying vec2 vUv; uniform float uZ; uniform vec2 uSpan; void main(){ vUv = uv; vP = vec3(position.xy*uSpan, uZ); gl_Position = vec4(position.xy, .999, 1.); }";
    this.wallU = { uZ: { value: -4 }, uSpan: { value: new THREE.Vector2() }, uBox2: { value: 20 }, uSoft: { value: new THREE.Vector4(0.13, 7.5, 0.3, 1.5) } }; // uSoft: spread per unit, fade distance, strength far away, search radius
    this.wrt = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false });
    this.wallShadow = new THREE.ShaderMaterial({ uniforms: { ...this.u, ...this.wallU }, defines: { BLOCKERS: mobile ? 12 : 20, TAPS: mobile ? 24 : 36 }, depthTest: false, depthWrite: false, vertexShader: wv,
      fragmentShader: /* glsl */ `varying vec3 vP; varying vec2 vUv; uniform float uBox2; uniform vec4 uSoft; ${SHADOW}
        void main(){ // r: how much light is missing. Close to the wall: narrow and dark. Far from it: wide and nearly gone.
          vec3 p = (uShadowM*vec4(vP, 1.)).xyz; float z = p.z - uShadowP.z, phi = 6.2831853*ign(gl_FragCoord.xy), sum = 0., n = 0., lost = 0., d = 0.;
          for (int i = 0; i < BLOCKERS; i++){ float o = textureLod(uShadow, p.xy + disk(i, float(BLOCKERS), phi)*uSoft.w/uBox2, 0.).r; if (o < z){ sum += o; n++; } }
          if (n > .5) {
            d = (z - sum/n)*uShadowP.w; // world units along the light
            float r = (.03 + uSoft.x*d)/uBox2;
            for (int i = 0; i < TAPS; i++) lost += step(textureLod(uShadow, p.xy + disk(i, float(TAPS), phi)*r, 0.).r, z);
            lost *= mix(1., uSoft.z, smoothstep(.3, uSoft.y, d))/float(TAPS);
          }
          gl_FragColor = vec4(lost, 0., 0., 1.); }` });
    this.wallMat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, tS: { value: this.wrt.texture }, uPx: { value: new THREE.Vector2() }, uClear: { value: new THREE.Vector2(-1, -0.5) } }, depthWrite: false, depthTest: false, vertexShader: wv.replace("uniform float uZ; uniform vec2 uSpan;", "const float uZ = 0.; const vec2 uSpan = vec2(1.);"),
      fragmentShader: /* glsl */ `varying vec3 vP; varying vec2 vUv; uniform vec3 uGround, uShade; uniform sampler2D tS; uniform vec2 uPx, uClear; float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); } ${OUT}
        void main(){ float s = 0., n = 0.; for (int j = -2; j < 3; j++) for (int i = -2; i < 3; i++) { float w = exp(-.22*float(i*i + j*j)); s += w*texture2D(tS, vUv + vec2(i, j)*uPx*1.35).r; n += w; }
          s = s/n*smoothstep(uClear.x, uClear.y, vUv.y); // words stand on clean ground
          gl_FragColor = vec4(dither(mix(uGround, uShade, s)), 1.); }`,
    });
    this.scene = new THREE.Scene();
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    this.wall = new THREE.Mesh((this.quad = new THREE.PlaneGeometry(2, 2)), this.wallMat); this.wall.frustumCulled = false; this.wall.renderOrder = -1;
    this.scene.add(this.wall, this.mesh);
    this.wscene = new THREE.Scene(); this.wquad = new THREE.Mesh(this.quad, this.wallShadow); this.wquad.frustumCulled = false; this.wscene.add(this.wquad);
    this.dscene = new THREE.Scene();
    this.dmesh = new THREE.Mesh(g, this.depthMat); this.dmesh.frustumCulled = false; this.dscene.add(this.dmesh);
    this.wallZ = -4;
  }
  async compile() { await Promise.all([this.renderer.compileAsync(this.scene, this.camera), this.renderer.compileAsync(this.dscene, this.sunCam), this.renderer.compileAsync(this.wscene, this.sunCam)]); }
  resize(w, h, dpr) { this.w = w; this.h = h; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.u.uPpu.value = (h * dpr * 0.5) / Math.tan((this.fov * Math.PI) / 360); this.wrt.setSize(Math.round(w / 2), Math.round(h / 2)); this.wallMat.uniforms.uPx.value.set(1 / Math.round(w / 2), 1 / Math.round(h / 2)); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.halfW = 5 * (w / h); }

  // How far apart neighbouring edges lie in the picture (across the edge, as the visitor sees them).
  spacing() {
    const d = this.data, D = this.dist, f = this.fine, P = (this.ends ??= new Float32Array(N * 4)), Q = (this.wide ??= new Float32Array(N));
    for (let i = 0; i < N; i++) { // both ends of every slat, on the picture, in world units at its own distance
      const a = i * S, qx = d[a + 3], qy = d[a + 4], qz = d[a + 5], qw = d[a + 6], h = d[a + 7] * 0.5, ex = (1 - 2 * (qy * qy + qz * qz)) * h, ey = 2 * (qx * qy + qw * qz) * h, ez = 2 * (qx * qz - qw * qy) * h, k = i * 4;
      const u = D - d[a + 2] + ez, v = D - d[a + 2] - ez; Q[i] = D - d[a + 2]; P[k] = (d[a] - ex) / u; P[k + 1] = (d[a + 1] - ey) / u; P[k + 2] = (d[a] + ex) / v; P[k + 3] = (d[a + 1] + ey) / v;
    }
    for (let i = 0; i < N; i++) { // end: 1 for a slat seen end on, or a mere stub
      const k = i * 4; let ax = P[k + 2] - P[k], ay = P[k + 3] - P[k + 1]; const l = Math.hypot(ax, ay) || 1, end = d[i * S + 7] < 0.2 ? 1 : Math.max(0, 1 - (l * Q[i]) / (0.5 * d[i * S + 7])); ax /= l; ay /= l; let A = 0, B = 0;
      for (let e = -1; e < 2; e += 2) { const j = i + e; if (j < 0 || j >= N) continue; const m = j * 4;
        const x = P[m] - P[k], y = P[m + 1] - P[k + 1], X = P[m + 2] - P[k + 2], Y = P[m + 3] - P[k + 3];
        A = Math.max(A, Math.max(Math.abs(x * ay - y * ax), Math.abs(x * ax + y * ay) - l * 0.5, end * Math.hypot(x, y))); B = Math.max(B, Math.max(Math.abs(X * ay - Y * ax), Math.abs(X * ax + Y * ay) - l * 0.5, end * Math.hypot(X, Y))); }
      f[i * 2] = A * Q[i]; f[i * 2 + 1] = B * Q[i];
    }
  }
  // Distance to the next and previous slat, at both ends of each slat, measured along its own normal.
  measure() {
    const d = this.data, G = this.gap, far = 3;
    const probe = (i, j, sgn, o) => {
      if (j < 0 || j >= N) { G[o] = G[o + 1] = far; return; }
      const a = i * S, b = j * S;
      const qx = d[a + 3], qy = d[a + 4], qz = d[a + 5], qw = d[a + 6];
      const nx = 2 * (qx * qy - qw * qz), ny = 1 - 2 * (qx * qx + qz * qz), nz = 2 * (qy * qz + qw * qx);
      const px = d[b + 3], py = d[b + 4], pz = d[b + 5], pw = d[b + 6], L = d[a + 7] * 0.5;
      const ax = 1 - 2 * (py * py + pz * pz), ay = 2 * (px * py + pw * pz), az = 2 * (px * pz - pw * py);
      const c = ((d[b] - d[a]) * nx + (d[b + 1] - d[a + 1]) * ny + (d[b + 2] - d[a + 2]) * nz) * sgn;
      const e = (ax * nx + ay * ny + az * nz) * L * sgn;
      const off = Math.hypot(d[b] - d[a], d[b + 1] - d[a + 1], d[b + 2] - d[a + 2]);
      const loose = off > d[a + 7] * 0.8 ? far : 0; // too far away to shade anything
      const t = d[a + 9];
      const oz = (d[b] - d[a]) * 2 * (qx * qz + qw * qy) + (d[b + 1] - d[a + 1]) * 2 * (qy * qz - qw * qx) + (d[b + 2] - d[a + 2]) * (1 - 2 * (qx * qx + qy * qy));
      let k = Math.max(0, Math.min(1, (Math.abs(oz) / d[a + 8] - 0.5) / 0.25)); this.off[o >> 1] = Math.max(-d[a + 8], Math.min(d[a + 8], oz)) * k; // only blades that lie side by side look past each other
      G[o] = Math.max(loose, Math.abs(c - e) - t); G[o + 1] = Math.max(loose, Math.abs(c + e) - t);
    };
    for (let i = 0; i < N; i++) { probe(i, i + 1, 1, i * 4); probe(i, i - 1, -1, i * 4 + 2); }
    for (let i = 0; i < N; i++) { // the first and last slat of a length have a neighbour on one side only; the open side is lit like the rest
      const o = i * 4, a = G[o] + G[o + 1], b = G[o + 2] + G[o + 3];
      if (a >= 5.9 && b < 3) { G[o] = G[o + 2] * 1.6 + 0.02; G[o + 1] = G[o + 3] * 1.6 + 0.02; } else if (b >= 5.9 && a < 3) { G[o + 2] = G[o] * 1.6 + 0.02; G[o + 3] = G[o + 1] * 1.6 + 0.02; }
    }
    // the spiral runs either way: make "side > 0" mean the side the next slat is really on
    for (let i = 0; i < N; i++) {
      const j = i < N - 1 ? i + 1 : i - 1, a = i * S, b = j * S, f = i < N - 1 ? 1 : -1;
      const qx = d[a + 3], qy = d[a + 4], qz = d[a + 5], qw = d[a + 6];
      const c = (d[b] - d[a]) * 2 * (qx * qy - qw * qz) + (d[b + 1] - d[a + 1]) * (1 - 2 * (qx * qx + qz * qz)) + (d[b + 2] - d[a + 2]) * 2 * (qy * qz + qw * qx);
      if (c * f < 0) { const o = i * 4, x = G[o], y = G[o + 1]; G[o] = G[o + 2]; G[o + 1] = G[o + 3]; G[o + 2] = x; G[o + 3] = y; const h = i * 2, w = this.off[h]; this.off[h] = this.off[h + 1]; this.off[h + 1] = w; }
    }
  }
  // Staves stand in closed rings. The first and last of a ring have their neighbour in the ribbon lying in another ring: they take their light from the stave beside them instead.
  seams() {
    const d = this.data, G = this.gap, f = this.fine, bad = (this.bad ??= new Uint8Array(N));
    for (let i = 0; i < N; i++) {
      bad[i] = 0; const a = i * S; if (d[a + 15] <= 0) continue;
      const qx = d[a + 3], qy = d[a + 4], qz = d[a + 5], qw = d[a + 6], zx = 2 * (qx * qz + qw * qy), zy = 2 * (qy * qz - qw * qx), zz = 1 - 2 * (qx * qx + qy * qy);
      for (const j of [i - 1, i + 1]) { if (j < 0 || j >= N) { bad[i] = 1; continue; } const b = j * S, w = Math.abs((d[b] - d[a]) * zx + (d[b + 1] - d[a + 1]) * zy + (d[b + 2] - d[a + 2]) * zz) / d[a + 8]; if (w < 0.3 || w > 1.6 || Math.hypot(d[b] - d[a], d[b + 1] - d[a + 1], d[b + 2] - d[a + 2]) > d[a + 7] * 0.6 + d[a + 8]) bad[i] = 1; }
    }
    for (let i = 0; i < N; i++) if (bad[i]) for (const j of [i + 1, i - 1, i + 2, i - 2]) if (j >= 0 && j < N && !bad[j] && d[j * S + 15] > 0) { for (let c = 0; c < 4; c++) G[i * 4 + c] = G[j * 4 + c]; this.off[i * 2] = this.off[j * 2]; this.off[i * 2 + 1] = this.off[j * 2 + 1]; f[i * 2] = f[j * 2]; f[i * 2 + 1] = f[j * 2 + 1]; break; }
  }
  render() {
    const r = this.renderer, L = this.u.uSun.value, c = this.sunCam;
    this.measure(); this.spacing(); this.seams(); this.fineAttr.needsUpdate = true;
    this.buf.needsUpdate = true; this.gapAttr.needsUpdate = this.offAttr.needsUpdate = true;
    // sun box: wide enough for the frame, looking along the light
    const R = Math.min(12.5, Math.max(8, this.halfW + 3.4)), depth = 46;
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 0; c.far = depth;
    const cz = Math.max(this.wallZ * 0.5, -5);
    c.position.set(L.x * 22, L.y * 22, cz + L.z * 22); c.lookAt(0, 0, cz); c.updateMatrixWorld(); c.updateProjectionMatrix();
    const VP = this.depthMat.uniforms.uSunVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.u.uShadowM.value.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(VP);
    this.u.uShadowP.value.set(1 / this.res, (0.055 * depth) / (2 * R), 0.055 / depth, depth);
    const k = (this.dist - this.wallZ) / this.dist;
    this.wallU.uZ.value = this.wallZ; this.wallU.uBox2.value = 2 * R; this.wallU.uSpan.value.set(this.halfW * k, 5 * k);
    r.setRenderTarget(this.rt); r.clear(); r.render(this.dscene, c);
    r.setRenderTarget(this.wrt); r.render(this.wscene, c);
    r.setRenderTarget(null); r.clear(); r.render(this.scene, this.camera);
  }
  dispose() { this.geo.dispose(); this.quad.dispose(); this.mat.dispose(); this.depthMat.dispose(); this.wallMat.dispose(); this.wallShadow.dispose(); this.wrt.dispose(); this.rt.depthTexture.dispose(); this.rt.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
