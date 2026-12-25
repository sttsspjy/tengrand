// Shader pieces shared by every surface in this world.
import * as THREE from "three";

export const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.03 + 7.1)*.27 + vn(p*4.1 + 3.7)*.15 + vn(p*8.3 + 1.9)*.08; }
`;

export const NEAR = 0.04, FAR = 16;

// Soft shadows for the two spot lights: search for blockers, then widen by real geometry (lamp size / distances).
// Everything is compared in metres. Both lights share near and far. shadowRadius carries lampSize / (2 tan), shadowBias carries 2 tan.
// The blocker search uses the same points for every pixel, so a surface is never half in and half out of a shadow. uBias: how far a surface must be behind something to be shaded by it.
const SOFT = /* glsl */ `
vec2 softDisk(int i, int n, float phi){ float r = sqrt((float(i) + .5) / float(n)), t = float(i)*2.3999632 + phi; return r*vec2(cos(t), sin(t)); }
float linZ(float z){ return ${(NEAR * FAR).toFixed(5)} / (${FAR.toFixed(2)} - z * ${(FAR - NEAR).toFixed(3)}); }
float getShadow( sampler2D shadowMap, vec2 mapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 sc ) {
  if (shadowIntensity < .5) return 1.;
  vec3 p = sc.xyz / sc.w;
  if (sc.w <= 0. || any(lessThan(p.xy, vec2(0.))) || any(greaterThan(p.xy, vec2(1.))) || p.z > 1.) return 1.;
  // over a plane 1/distance is linear in the light's picture; the slope is limited so that thin outlines cannot throw it off
  float zr = linZ(p.z), iz = 1. / zr, texel = 1. / mapSize.x, ix = dFdx(iz), iy = dFdy(iz); vec2 dx = dFdx(p.xy), dy = dFdy(p.xy);
  float det = dx.x*dy.y - dx.y*dy.x; vec2 g = abs(det) > 1e-14 ? vec2(dy.y*ix - dx.y*iy, dx.x*iy - dy.x*ix) / det : vec2(0.);
  float lim = 2. * shadowBias * iz, sl = length(g) / lim; g *= min(1., 1. / max(sl, 1e-4)); sl = min(sl, 1.);
  float bias = uBias + texel * shadowBias * zr * (.8 + 2.4 * sl);
  float search = clamp(shadowRadius * .4 * iz, 3.*texel, .035), sum = 0., n = 0.;
  for (int i = 0; i < 16; i++) { vec2 o = softDisk(i, 16, .7) * search;
    float d = linZ(textureLod(shadowMap, p.xy + o, 0.).r); if (d < 1. / (iz + dot(g, o)) - bias) { sum += d; n++; } }
  if (n < .5) return 1.;
  float phi = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float zb = sum / n, r = clamp(shadowRadius * (zr - zb) / (zb * zr), 1.6*texel, .04), s = 0.;
  for (int i = 0; i < 48; i++) { vec2 o = softDisk(i, 48, phi) * r;
    s += step(1. / (iz + dot(g, o)) - bias, linZ(textureLod(shadowMap, p.xy + o, 0.).r)); }
  return mix(1., s / 48., uShad);
}
// the shape of the key lamp's beam: a soft tilted pool in the lamp's own picture, not a floodlight
float beam(vec4 sc){ vec2 q = sc.xy / max(sc.w, 1e-4) - uBeamC.xy; q = vec2(q.x * uBeamR.x + q.y * uBeamR.y, q.y * uBeamR.x - q.x * uBeamR.y) / uBeamC.zw; return mix(1., uBeamR.z + (1. - uBeamR.z) * exp(-pow(dot(q, q), 1.15)), uBeamR.w); }`;
/** beam centre and size in the lamp's picture; cos, sin of its tilt, light left outside it, strength */
export const BEAM = { uBeamC: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.3) }, uBeamR: { value: new THREE.Vector4(1, 0, 0.1, 0) } };
const src = THREE.ShaderChunk.shadowmap_pars_fragment;
const a = src.lastIndexOf("float getShadow( sampler2D shadowMap");
const mark = src.indexOf("return mix( 1.0, shadow, shadowIntensity );", a);
const SHADOW = a > 0 && mark > a ? src.slice(0, a) + SOFT + src.slice(src.indexOf("}", mark) + 1) : src;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  "getSpotLightInfo( spotLight, geometryPosition, directLight );",
  "getSpotLightInfo( spotLight, geometryPosition, directLight );\n directLight.color *= UNROLLED_LOOP_INDEX == 1 ? uLampK : uKeyK * beam(vSpotLightCoord[0]);");

/** A standard material with my own vertex and pigment code. Every material carries uKeyK and uLampK: how much it takes from each lamp. */
export function surface(key, uniforms, { params = {}, vPars = "", vNormal = "", vPos = "", fPars = "", fColor = "", fNormal = "", fAo = "", fOut = "" } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...params });
  const u = { uKeyK: { value: 1 }, uLampK: { value: 0 }, uShad: { value: 1 }, uBias: { value: 0.0016 }, uAmb: { value: 0 }, ...BEAM, ...uniforms };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${vPars}`);
    if (vNormal) s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", vNormal);
    if (vPos) s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", vPos);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uKeyK, uLampK, uShad, uBias, uAmb; uniform vec4 uBeamC, uBeamR;\n${NOISE}\n${fPars}`)
      .replace("#include <shadowmap_pars_fragment>", SHADOW)
      .replace("#include <lights_fragment_begin>", LIGHTS)
      .replace("#include <map_fragment>", `float roughAdd = 0.; ${fColor}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(roughness + roughAdd, .04, 1.);")
      .replace("#include <normal_fragment_maps>", fNormal)
      .replace("#include <aomap_fragment>", fAo ? `{ float ao = 1.; ${fAo} reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= mix(1., ao, .6); }` : "")
      .replace("#include <opaque_fragment>", `outgoingLight += uAmb * diffuseColor.rgb * vec3(1., .86, .68); // light that has bounced round an open shelf\n${fOut}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `screen-${key}`;
  return m;
}
/** Shadow-caster twin of a surface: same movement, same cut-out. */
export function caster(key, uniforms, { vPars = "", vNormal = "", vPos = "", fPars = "", fCut = "" }) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${vPars}`).replace("#include <begin_vertex>", `${vNormal}\n${vPos}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${fPars}`).replace("#include <map_fragment>", fCut);
  };
  m.customProgramCacheKey = () => `screen-cast-${key}`;
  return m;
}

export const FINAL = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: /* glsl */ `
  uniform sampler2D tex; uniform vec4 uMask; uniform float uMaskW, uExp, uContrast, uSat, uVig, uSeed; uniform vec3 uShadow, uHigh; varying vec2 vUv;
  vec3 neutral(vec3 c){ const float s0 = .76, ds = .06; float x = min(c.r, min(c.g, c.b)); float o = (x < .08 ? x - 6.25*x*x : .04) * .3; c -= o;
    float p = max(c.r, max(c.g, c.b)); if (p < s0) return c; float d = 1. - s0, np = 1. - d*d/(p + d - s0); c *= np/p; float g = 1. - 1./(ds*(p - np) + 1.); return mix(c, vec3(np), g); }
  float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  uniform vec2 uPx; uniform vec3 uLift;
  vec4 tap(vec2 o){ vec3 t = max(texture2D(tex, vUv + o * uPx).rgb, 0.); float w = 1. / (1. + 1.5 * max(t.r, max(t.g, t.b))); return vec4(t, 1.) * w; }
  void main(){
    vec4 a4 = tap(vec2(.125, .375)) + tap(vec2(-.375, .125)) + tap(vec2(.375, -.125)) + tap(vec2(-.125, -.375)); vec3 c = a4.rgb / a4.w * uExp; // bright edges weigh less, so gold lines stay smooth
    vec2 q = vUv - .5; c *= 1. - uVig * smoothstep(.25, .95, length(q * vec2(1.15, 1.)) * 1.25);
    c *= 1. - uMask.w * smoothstep(uMask.z, uMask.z + uMaskW, dot(vUv, uMask.xy));
    c = neutral(max(c + uLift, 0.));
    c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c));
    float l = dot(c, vec3(.2126, .7152, .0722));
    c = mix(vec3(l), c, uSat);
    c += uContrast * c * (1. - c) * (2.*c - 1.);
    c *= mix(uShadow, uHigh, smoothstep(0., 1., l));
    float t = h(gl_FragCoord.xy + uSeed) + h(gl_FragCoord.xy + uSeed + 71.7) - 1.;
    gl_FragColor = vec4(c + t * (1. + 1.6 * l * (1. - l) * 4.) / 255., 1.);
  }`,
};
