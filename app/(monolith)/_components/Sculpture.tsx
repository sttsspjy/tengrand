"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { scene as S } from "./state";
import { PROJECT_COUNT, SKILL_GROUPS, SKILL_ITEMS, U, clamp01, ramp, smooth } from "./story";
import {
  ACID,
  BLOCK,
  BLOCK_PITCH,
  BLOCK_TH,
  KEYS,
  O3,
  PAPER,
  POSE_FIELDS,
  POSE_KEYS,
  WHEEL,
  actParams,
  backOut,
  expoOut,
  smoother,
  type Pose,
} from "./timeline";

const BASE_FOV = 35;
const TIERS = [1.5, 1.25, 1, 0.8]; // adaptive DPR steps (down only)
const RING_R = 3.3;
const SLAT_T = 0.085; // slat geometry: thickness (Y) and width (Z); length (X) is 1
const SLAT_W = 0.72;
const TAU = Math.PI * 2;
const G = SKILL_GROUPS;
const PC = PROJECT_COUNT;

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Review override: /?u=3.4[&skill=2&project=1.5&roll=1.2&hover=3] drives the sculpture with these values instead of the director's.
const DBG = (() => {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  if (!q.has("u")) return null;
  const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
  const u = num("u", 0);
  const project = num("project", clamp01(u - U.projects) * (PC - 1));
  return {
    u,
    skill: num("skill", Math.max(0, Math.min(G - 1, (u - U.skills) * G - 0.5))),
    hover: num("hover", -1),
    project,
    roll: num("roll", u < U.projects ? 0 : (u > U.projectsEnd ? project + u - U.projectsEnd : project) * (TAU / PC)),
  };
})();

// Director inputs as of the last rendered frame (the scheduler renders when they change).
const seen = { skill: NaN, hover: NaN, project: NaN, roll: NaN };

// ───────────── camera path ─────────────
const HEAD = KEYS.filter((k) => k.u <= U.close).length;
const camPos = KEYS.map((k) => V(k.p));
const camCurve = new THREE.CatmullRomCurve3(camPos.slice(0, HEAD), false, "centripetal");
const camQuats = KEYS.map((k) => {
  const m = new THREE.Matrix4().lookAt(V(k.p), V(k.t), new THREE.Vector3(0, 1, 0));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  if (k.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), k.roll));
  return q;
});
// Stage frame: the held camera's position and axes.
const stageP = camPos[HEAD - 1];
const stageQ = camQuats[HEAD - 1];
const stageR = new THREE.Vector3(1, 0, 0).applyQuaternion(stageQ);
const stageU = new THREE.Vector3(0, 1, 0).applyQuaternion(stageQ);
const stageF = new THREE.Vector3(0, 0, -1).applyQuaternion(stageQ);
const stageD = -stageP.dot(stageF); // distance to the stage plane (through the origin, facing the camera)

function evalCam(u: number, p: THREE.Vector3, q: THREE.Quaternion) {
  const n = KEYS.length;
  let k = 0;
  while (k < n - 2 && u >= KEYS[k + 1].u) k++;
  const a = KEYS[k];
  const b = KEYS[k + 1];
  const t = clamp01((u - a.u) / (b.u - a.u));
  if (k + 1 < HEAD) camCurve.getPoint((k + t) / (HEAD - 1), p);
  else p.lerpVectors(camPos[k], camPos[k + 1], smooth(t));
  q.slerpQuaternions(camQuats[k], camQuats[k + 1], 0.5 * (t + smooth(t)));
  return { fogN: a.fogN + (b.fogN - a.fogN) * t, fogF: a.fogF + (b.fogF - a.fogF) * t };
}

function evalPose(u: number, out: Pose) {
  let k = 0;
  while (k < POSE_KEYS.length - 2 && u >= POSE_KEYS[k + 1].u) k++;
  const a = POSE_KEYS[k];
  const b = POSE_KEYS[k + 1];
  const f = smooth((u - a.u) / (b.u - a.u));
  for (const key of POSE_FIELDS) out[key] = a.p[key] + (b.p[key] - a.p[key]) * f;
}

// ───────────── shared GLSL: the flood front ─────────────
// floodDist: signed distance (uv-height units) from a screen point to the flood front; negative inside.
const FLOOD_GLSL = /* glsl */ `
float fh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(fh(i), fh(i+vec2(1,0)), f.x), mix(fh(i+vec2(0,1)), fh(i+vec2(1,1)), f.x), f.y); }
float floodDist(vec2 uv, vec2 c, float p, float aspect, float time) {
  vec2 q = (uv - c) * vec2(aspect, 1.0);
  vec2 dir = q / max(length(q), 1e-5);
  float live = step(0.0005, p) * step(p, 0.9995);
  float wob = (fn(dir * 1.7 + vec2(7.0, time * 0.35)) - 0.5) * 0.1 * live + (fn(dir * 5.0 + 3.0) - 0.5) * 0.012 * live;
  vec2 far = max(abs(c), abs(1.0 - c)) * vec2(aspect, 1.0);
  float R = p * (length(far) + 0.2);
  return length(q) + wob * R - R;
}`;

// ───────────── slat material ─────────────
// Porcelain with an acid glaze on the two broad faces (bare rim), a soft shadow where a neighbouring slat
// overhangs a broad face, and obsidian wherever the flood front has passed behind the fragment.
// aCover: per broad face (+Y then −Y) the neighbour's footprint centre line across the face, as offset + slope · x (world units).
// aCov2: (shadow strength, bare cap: > 0 leaves the +Y face unglazed, < 0 the −Y face).
function makeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.46, metalness: 0 });
  const uniforms = {
    uGlaze: { value: 0 },
    uGlazeC: { value: new THREE.Color(ACID) },
    uAcid: { value: 0 },
    uFlat: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uFloodC: { value: new THREE.Vector2(0.5, 0.5) },
    uFloodP: { value: 0 },
    uAspect: { value: 1 },
    uTime: { value: 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aCover; attribute vec2 aCov2;
        varying vec3 vSlat; varying vec3 vSlatN; varying vec2 vSc; varying vec4 vCover; varying vec2 vCov2; varying vec3 vAxisY;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vSlat = position; vSlatN = normal; vCover = aCover; vCov2 = aCov2;
        vAxisY = normalize(mat3(modelViewMatrix) * instanceMatrix[1].xyz);
        vSc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uGlaze; uniform vec3 uGlazeC; uniform float uAcid; uniform float uFlat;
        uniform vec2 uRes; uniform vec2 uFloodC; uniform float uFloodP; uniform float uAspect; uniform float uTime;
        varying vec3 vSlat; varying vec3 vSlatN; varying vec2 vSc; varying vec4 vCover; varying vec2 vCov2; varying vec3 vAxisY;
        ${FLOOD_GLSL}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float ink = (1.0 - smoothstep(-0.006, 0.006, floodDist(gl_FragCoord.xy / uRes, uFloodC, uFloodP, uAspect, uTime))) * step(0.0005, uFloodP);
        float ao = mix(0.42, 1.0, smoothstep(-0.5, 0.25, vSlat.x));
        ao *= mix(0.78, 1.0, smoothstep(0.36, 0.18, abs(vSlat.z)));
        float broad = step(0.92, abs(normalize(vSlatN).y));
        // glaze field: the flat of a broad face, inset by a bare rim of constant world width
        vec2 inset = vec2((0.5 - abs(vSlat.x)) * vSc.x, (0.36 - abs(vSlat.z)) * vSc.y);
        float glz = uGlaze * broad * smoothstep(0.035, 0.05, min(inset.x, inset.y));
        // at grazing angles the glaze reads as bare porcelain, so slivers seen between shut slats stay white
        glz *= smoothstep(0.1, 0.32, abs(dot(normalize(vNormal), normalize(vViewPosition))));
        glz *= 1.0 - clamp(vCov2.y * sign(vSlatN.y), 0.0, 1.0);
        vec2 ln = vSlatN.y > 0.0 ? vCover.xy : vCover.zw;
        float over = abs(vSlat.z * vSc.y * sqrt(max(1.0 - ln.y * ln.y, 0.0)) - ln.x - ln.y * vSlat.x * vSc.x) - 0.36 * vSc.y;
        float shade = 1.0 - broad * vCov2.x * exp(-max(over, 0.0) / (0.2 * vSc.y));
        vec3 porcelain = vec3(0.93, 0.915, 0.88) * ao;
        vec3 body = mix(porcelain, uGlazeC * 0.22 * mix(1.0, ao, 0.25), glz) * shade;
        vec3 obsidian = mix(vec3(0.012, 0.011, 0.011), vec3(0.006), uAcid);
        diffuseColor.rgb = mix(body, obsidian, ink);`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.46, mix(0.2, 0.32, uAcid), ink);`
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        // seams finer than a few pixels: the bevels' shading is flattened towards the side face so stacked slats do not moiré
        float thin = 1.0 - smoothstep(4.0, 10.0, 0.085 / max(fwidth(vSlat.y), 1e-5));
        normal = normalize(normal - vAxisY * dot(normal, vAxisY) * uFlat * thin * (1.0 - broad));`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += uGlazeC * 0.84 * glz * shade * (1.0 - ink);`
      );
  };
  return { m, uniforms };
}

// ───────────── backdrop: paper, then the radial acid flood ─────────────
const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BG_FRAG = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform vec3 uEdgeC;
uniform float uP; uniform float uAspect; uniform float uTime; uniform vec2 uC; uniform float uVig;
varying vec2 vUv;
${FLOOD_GLSL}
void main() {
  float x = floodDist(vUv, uC, uP, uAspect, uTime);
  float inside = (1.0 - smoothstep(-0.003, 0.003, x)) * step(0.0005, uP);
  vec3 col = mix(uA, uB, inside);
  float w = 0.012 + 0.016 * uP;
  float band = smoothstep(-w - 0.003, -w + 0.003, x) * inside * step(uP, 0.9995);
  col = mix(col, uEdgeC, band);
  vec2 v = vUv - 0.5;
  col *= 1.0 - uVig * dot(v, v);
  gl_FragColor = vec4(col, 1.0);
}`;

const srgb = (hex: string) => new THREE.Color(hex).convertLinearToSRGB();

function Backdrop({ uniforms }: { uniforms: Record<string, THREE.IUniform> }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BG_VERT,
        fragmentShader: BG_FRAG,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    [uniforms]
  );
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={-1000} />;
}

type Wave = { i0: number; t0: number; amp: number };

function World({ count }: { count: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const { scene, camera, size } = useThree();

  const geo = useMemo(() => {
    const g = new RoundedBoxGeometry(1, SLAT_T, SLAT_W, 1, 0.03);
    g.setAttribute("aCover", new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    g.setAttribute("aCov2", new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2));
    return g;
  }, [count]);
  const { m: mat, uniforms: matU } = useMemo(makeMaterial, []);
  const bgU = useMemo(
    () => ({
      uA: { value: srgb(PAPER) },
      uB: { value: srgb(ACID) },
      uEdgeC: { value: srgb("#cfee00") },
      uP: { value: 0 },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uC: { value: new THREE.Vector2(0.5, 0.5) },
      uVig: { value: 0 },
    }),
    []
  );

  useEffect(() => {
    scene.fog = new THREE.Fog(PAPER, 9, 19);
    return () => {
      scene.fog = null;
    };
  }, [scene]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);

  const T = useMemo(() => {
    const mk = () => Array.from({ length: count }, () => new THREE.Vector3());
    const mq = () => Array.from({ length: count }, () => new THREE.Quaternion());
    // Static slat indices. Skill groups count from the top of the stack; a group's slats are split into one bundle per item.
    // Wheel sectors count from the bottom: sector m holds project (PC − m) mod PC.
    const grp = new Uint8Array(count);
    const fanAt = new Float32Array(count); // bundle position across the fan, 0 (top leaf) .. 1 (bottom leaf)
    const bun = new Float32Array(count); // bundle index, centred on 0
    const sec = new Uint8Array(count);
    const secAt = new Float32Array(count); // position across the sector, 0..1
    for (let i = 0; i < count; i++) {
      const it = count - 1 - i;
      const g = Math.min(G - 1, Math.floor((it * G) / count));
      const g0 = Math.ceil((g * count) / G);
      const gn = Math.ceil(((g + 1) * count) / G) - g0;
      const n = Math.max(2, SKILL_ITEMS[g]);
      const b = Math.min(n - 1, Math.floor(((it - g0) * n) / gn));
      grp[i] = g;
      fanAt[i] = b / (n - 1);
      bun[i] = b - (n - 1) / 2;
      const m = Math.min(PC - 1, Math.floor((i * PC) / count));
      const m0 = Math.ceil((m * count) / PC);
      const mn = Math.ceil(((m + 1) * count) / PC) - m0;
      sec[i] = m;
      secAt[i] = (i - m0 + 0.5) / mn;
    }
    return {
      hp: mk(), hq: mq(), hs: mk(),
      wp: mk(), wq: mq(), ws: mk(),
      fp: mk(), fq: mq(), fs: mk(),
      grp, fanAt, bun, sec, secAt,
      seed: Array.from({ length: count }, (_, i) => hash(i * 7.7 + 2)),
      seed2: Array.from({ length: count }, (_, i) => hash(i * 3.1 + 7)),
      hov: new Float32Array(count),
      tw: new Float32Array(count),
      dth: new Float32Array(count),
      yb: new Float32Array(count),
      psi: new Float32Array(count),
      ang: new Float32Array(count),
      rc: new Float32Array(count),
      cover: new Float32Array(count * 4),
      cov2: new Float32Array(count * 2),
      proj: new Float32Array(count * 2),
      depth: new Float32Array(count),
      order: Array.from({ length: count }, (_, i) => i),
      xg: new Float32Array(G), // group open progress 0..1 (linear)
      yg: new Float32Array(G), // group offset along the spine
      hg: new Float32Array(G), // list-hover spring per group
      hgV: new Float32Array(G),
      mat4: new THREE.Matrix4(),
      X: new THREE.Vector3(), Y: new THREE.Vector3(), Z: new THREE.Vector3(),
      r: new THREE.Vector3(), b: new THREE.Vector3(), p: new THREE.Vector3(), v: new THREE.Vector3(),
      q: new THREE.Quaternion(), gq: new THREE.Quaternion(), gqB: new THREE.Quaternion(),
      ringQ: new THREE.Quaternion(), planeQ: new THREE.Quaternion(),
      ex: new THREE.Vector3(), ey: new THREE.Vector3(), ez: new THREE.Vector3(),
      hubS: new THREE.Vector3(), hub: new THREE.Vector3(), o3: V(O3),
      e: new THREE.Euler(),
      camP: new THREE.Vector3(), camQ: new THREE.Quaternion(), fwd: new THREE.Vector3(),
      right: new THREE.Vector3(), up: new THREE.Vector3(),
      AX: new THREE.Vector3(1, 0, 0),
      pose: { ...POSE_KEYS[0].p } as Pose,
      block: { ...POSE_KEYS[0].p } as Pose,
      cur: { px: 0, py: 0, spin: 0, spinV: 0, tilt: 0, tiltV: 0, idle: 0, idleV: 0.07, ringIdle: 0 },
      waves: [] as Wave[],
      lastChime: performance.now(),
      over: false,
      cPaper: new THREE.Color(PAPER), cAcid: new THREE.Color(ACID),
      cWhite: new THREE.Color("#ffffff"), cWarm: new THREE.Color("#aca89f"),
    };
  }, [count]);
  const byDepth = useMemo(() => (a: number, b: number) => T.depth[a] - T.depth[b], [T]);

  useFrame((state, delta) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(delta, 1 / 20);
    const reduced = S.reduced;
    const now = performance.now();
    const time = reduced ? 0 : state.clock.elapsedTime;
    const c = T.cur;
    const cu = DBG ? DBG.u : S.cu;
    const skill = DBG ? DBG.skill : S.skill;
    const hoverG = DBG ? DBG.hover : S.skillHover;
    const project = DBG ? DBG.project : S.project;
    const roll = DBG ? DBG.roll : S.roll;
    const A = actParams(cu);
    const N = count;
    const vw = size.width;
    const vh = size.height;
    const narrow = vw < 760;

    c.px += (S.px - c.px) * (reduced ? 1 : 1 - Math.exp(-dt * 2.2));
    c.py += (S.py - c.py) * (reduced ? 1 : 1 - Math.exp(-dt * 2.2));
    S.seen.cu = S.cu;
    S.seen.px = S.px;
    S.seen.py = S.py;
    seen.skill = S.skill;
    seen.hover = S.skillHover;
    seen.project = S.project;
    seen.roll = S.roll;

    // Form weights.
    const wI = 1 - ramp(cu, 1.9, 2.25); // swoop and column
    const wDeck = ramp(cu, 2.45, 2.7) * (1 - A.stack); // the block as a deck that turns on its spine
    const wWheel = A.bend * (1 - A.settle); // the geared wheel
    const wIII = A.settle; // ring

    // ── drag spin with inertia, springing back to the nearest symmetric pose; the wheel takes no drag ──
    const canSpin = cu < 4.14 || cu > 6.7;
    const period = cu < 5.5 ? TAU : (2 * TAU) / N;
    if (S.dragging && canSpin) {
      const dv = S.dragDX * 0.0065;
      c.spin += dv;
      c.spinV += (dv / dt - c.spinV) * 0.5;
      c.tilt = Math.max(-0.7, Math.min(0.7, c.tilt + S.dragDY * 0.0035));
      c.tiltV = 0;
    } else {
      if (cu < 4.14) c.spin -= TAU * Math.round(c.spin / TAU);
      const target = Math.round(c.spin / period) * period;
      c.spinV += ((target - c.spin) * 2.4 - c.spinV * 1.5) * dt;
      c.spin += c.spinV * dt;
      c.tiltV += (-c.tilt * 5 - c.tiltV * 3.2) * dt;
      c.tilt += c.tiltV * dt;
    }
    S.dragDX = 0;
    S.dragDY = 0;

    // ── spine angle: free idle turn while a helix, sprung to the block's facing once the column closes ──
    let idleLive = false;
    if (reduced) {
      c.idle = BLOCK_TH * smoother((cu - U.close) / 0.4);
    } else if (cu <= U.close) {
      c.idleV = 0.07;
      c.idle += c.idleV * dt;
    } else {
      const target = BLOCK_TH + TAU * Math.round((c.idle - BLOCK_TH) / TAU);
      c.idleV += ((target - c.idle) * 16 - c.idleV * 8) * dt;
      c.idle += c.idleV * dt;
      idleLive = Math.abs(target - c.idle) > 0.0015 || Math.abs(c.idleV) > 0.003;
    }
    if (!reduced) c.ringIdle += dt * 0.06 * wIII;

    // ── camera ──
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = vw / vh;
    const fov = Math.max(BASE_FOV, (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21.5)) / aspect) * 180) / Math.PI);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const cs = evalCam(cu, T.camP, T.camQ);
    T.right.set(1, 0, 0).applyQuaternion(T.camQ);
    T.up.set(0, 1, 0).applyQuaternion(T.camQ);
    const par = reduced ? 0 : 0.32;
    cam.position
      .copy(T.camP)
      .addScaledVector(T.right, c.px * par + Math.sin(time * 0.37) * 0.05)
      .addScaledVector(T.up, -c.py * par * 0.6 + Math.sin(time * 0.29 + 1) * 0.04);
    cam.quaternion.copy(T.camQ);
    cam.updateMatrixWorld();
    S.out.roll = 0;
    S.out.camY = cam.position.y;
    T.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const fog = scene.fog as THREE.Fog;
    fog.near = cs.fogN;
    fog.far = cs.fogF;

    // ── stage layout: world units per CSS px on the stage plane, wheel hub and rim radius ──
    const pxW = (2 * stageD * Math.tan(THREE.MathUtils.degToRad(fov) / 2)) / vh;
    const stagePoint = (x: number, y: number, out: THREE.Vector3) =>
      out
        .copy(stageP)
        .addScaledVector(stageF, stageD)
        .addScaledVector(stageR, (x - vw / 2) * pxW)
        .addScaledVector(stageU, (vh / 2 - y) * pxW);
    const rimPx = (PC * vh) / TAU; // one project of scroll (one viewport) moves the rim by one sector
    const rimW = rimPx * pxW;
    stagePoint((narrow ? vw - WHEEL.rail : WHEEL.rimX * vw) + rimPx, vh / 2, T.hubS);
    const ringQ = T.ringQ.setFromEuler(T.e.set(0.32 + c.py * 0.14 + c.tilt * wIII, -0.6 + c.px * 0.22, 0.05));
    T.planeQ.slerpQuaternions(stageQ, ringQ, A.ring);
    T.ex.set(1, 0, 0).applyQuaternion(T.planeQ);
    T.ey.set(0, 1, 0).applyQuaternion(T.planeQ);
    T.ez.set(0, 0, 1).applyQuaternion(T.planeQ);
    T.hub.lerpVectors(T.hubS, T.o3, A.ring);

    // ── block pose for this viewport, blended into the upright stack at the rim's 9 o'clock ──
    const BL = narrow ? BLOCK.narrow : BLOCK.wide;
    const B = T.block;
    const spineH = (N - 1) * SLAT_T * BLOCK_PITCH;
    const sB = ((BL.spanW * vw + BL.spanH * vh) * pxW) / spineH;
    const lenB = BL.len * spineH * sB; // world size of a block slat
    const widB = BL.wid * spineH * sB;
    const thickB = SLAT_T * sB;
    stagePoint(BL.sx * vw, BL.sy * vh, T.v);
    T.p.copy(T.hubS).addScaledVector(stageR, -(rimW - lenB));
    T.v.lerp(T.p, A.stack);
    B.R = 0;
    B.T = 0;
    B.tw = 0;
    B.H = spineH;
    B.L = BL.len * spineH;
    B.w = (BL.wid * spineH) / SLAT_W;
    B.off = mix(BL.off, 0.5, A.stack);
    B.s = sB;
    B.x = T.v.x;
    B.y = T.v.y;
    B.z = T.v.z;
    const sway = (1 - A.stack) * (c.px * 0.22 + Math.sin(time * 0.11) * 0.05);
    T.q.setFromEuler(T.e.set(BL.rx + (c.py * 0.1 + c.tilt * 0.6) * wDeck, BL.ry + sway, BL.rz)).premultiply(stageQ);
    T.gqB.slerpQuaternions(T.q, stageQ, A.stack);
    const thB = BL.th * (1 - A.stack);

    // ── colours: backdrop, fog, lights, material ──
    T.v.copy(T.hub).project(cam);
    bgU.uC.value.set(T.v.x * 0.5 + 0.5, T.v.y * 0.5 + 0.5);
    bgU.uP.value = A.flood;
    bgU.uAspect.value = aspect;
    bgU.uTime.value = time;
    bgU.uVig.value = 0.12 * wIII;
    fog.color.copy(T.cPaper).lerp(T.cAcid, A.flood);
    S.out.floodX = bgU.uC.value.x;
    S.out.floodY = bgU.uC.value.y;

    matU.uGlaze.value = A.glaze;
    matU.uAcid.value = A.acid;
    matU.uFlat.value = 0.6 * smoother(A.close) * (1 - ramp(cu, 4.5, 4.9));
    matU.uRes.value.set(state.gl.domElement.width, state.gl.domElement.height);
    matU.uFloodC.value.copy(bgU.uC.value);
    matU.uFloodP.value = A.flood;
    matU.uAspect.value = aspect;
    matU.uTime.value = time;

    const kA = A.acid;
    if (hemi.current && key.current && fill.current) {
      const h = hemi.current;
      h.intensity = mix(2.55, 2.1, kA);
      h.groundColor.copy(T.cWarm).lerp(T.cAcid, kA);
      const k = key.current;
      k.intensity = mix(1.9, 1.6, kA);
      k.position.set(-4 + c.px * 5, 6 - c.py * 4, 5);
      const f = fill.current;
      f.color.copy(T.cWhite).lerp(T.cAcid, kA);
      f.intensity = mix(0.7, 1.3, kA);
    }

    // ── strikes: map queued screen points to the nearest slat ──
    if (!reduced) {
      while (S.strikes.length) {
        const s = S.strikes.shift()!;
        let best = -1;
        let bd = Infinity;
        for (let i = 0; i < N; i++) {
          const dx = T.proj[i * 2] - s.x;
          const dy = T.proj[i * 2 + 1] - s.y;
          const d = dx * dx + dy * dy;
          if (d < bd) (bd = d), (best = i);
        }
        if (best >= 0) {
          T.waves.push({ i0: best, t0: now, amp: s.amp });
          if (T.waves.length > 6) T.waves.shift();
        }
      }
      // Idle chime: an unprompted soft strike hints that the sculpture is playable.
      if (now - S.lastInput > 7000 && now - T.lastChime > 6500 && S.introAt > 0 && now - S.introAt > 4000) {
        T.lastChime = now;
        T.waves.push({ i0: Math.floor(hash(now) * N), t0: now, amp: 0.24 });
      }
    } else S.strikes.length = 0;
    for (let w = T.waves.length - 1; w >= 0; w--) if (now - T.waves[w].t0 > 4500) T.waves.splice(w, 1);

    // ── pass 1: pointer hover and strike waves per slat ──
    const mx = S.mx;
    const my = S.my;
    const kh = reduced ? 1 : 1 - Math.exp(-dt * 7);
    const loop = cu > 4.9; // slat indices wrap around once the wheel has closed
    let hovMoving = false;
    let anyOver = false;
    for (let i = 0; i < N; i++) {
      const dx = T.proj[i * 2] - mx;
      const dy = T.proj[i * 2 + 1] - my;
      const d2 = dx * dx + dy * dy;
      const ht = mx < -9000 ? 0 : Math.exp(-d2 / (150 * 150));
      const hv = T.hov[i] + (ht - T.hov[i]) * kh;
      if (Math.abs(hv - T.hov[i]) > 0.002) hovMoving = true;
      T.hov[i] = hv;
      if (d2 < 60 * 60) anyOver = true;
      let tw = 0;
      for (let w = 0; w < T.waves.length; w++) {
        const Wv = T.waves[w];
        let d = Math.abs(i - Wv.i0);
        if (loop) d = Math.min(d, N - d);
        const ta = (now - Wv.t0) / 1000 - d / 70;
        if (ta > 0) tw += Math.exp(-ta * 2.4) * Wv.amp * Math.sin(ta * 15);
      }
      T.tw[i] = tw;
    }

    // ── pass 2: the deck. Group offsets along the spine, and each slat's turn about it ──
    const deck = cu > 2.4 && cu < 4.5;
    let thumbLive = false;
    if (deck) {
      const gapE = backOut(A.gaps, 1.4);
      const pitch = SLAT_T * BLOCK_PITCH;
      for (let g = 0; g < G; g++) {
        T.xg[g] = Math.min(A.fan, 1 - clamp01((Math.abs(skill - g) - 0.25) / 0.5));
        // list hover thumbs a shut group open a few degrees (under-damped spring)
        const target = hoverG === g ? 1 : 0;
        if (reduced) T.hg[g] = target;
        else {
          T.hgV[g] += ((target - T.hg[g]) * 150 - T.hgV[g] * 13) * dt;
          T.hg[g] += T.hgV[g] * dt;
          if (Math.abs(target - T.hg[g]) > 0.002 || Math.abs(T.hgV[g]) > 0.01) thumbLive = true;
        }
      }
      // gaps: a small one between every pair of groups, wider beside an open group; the stack stays centred
      let acc = 0;
      T.yg[G - 1] = 0;
      for (let g = G - 2; g >= 0; g--) {
        acc += gapE * pitch * (2.4 + 3.2 * smooth(Math.max(T.xg[g], T.xg[g + 1])));
        T.yg[g] = acc;
      }
      for (let g = 0; g < G; g++) T.yg[g] -= acc / 2;
      for (let i = 0; i < N; i++) {
        const g = T.grp[i];
        // leaves peel in turn, top first; a group the focus has moved below shuts top first, so the open zone travels down the stack
        const x = clamp01(T.xg[g] * 1.5 - 0.5 * (skill > g ? 1 - T.fanAt[i] : T.fanAt[i]));
        const open = backOut(x) + 0.14 * T.hg[g] * A.fan * (1 - smooth(T.xg[g]));
        T.dth[i] = -(T.fanAt[i] - 0.5) * BL.fan * open - (T.hov[i] * 0.09 + T.tw[i] * 0.2) * wDeck;
        T.yb[i] = T.yg[g] - T.bun[i] * pitch * 0.5 * smooth(x);
      }
    }

    // ── pass 3: forms ──
    const P = T.pose;
    evalPose(Math.min(cu, U.close), P);
    const introT = S.introAt < 0 ? 0 : reduced ? 9 : (now - S.introAt) / 1000;
    T.e.set(P.rx + (c.py * 0.12 + c.tilt) * wI, P.ry + c.px * 0.22 + Math.sin(time * 0.11) * 0.14, P.rz + Math.sin(time * 0.21) * 0.03);
    T.gq.setFromEuler(T.e);
    // Rigid placement glides as one; the spine reaches block pitch early so shut slats never overlap.
    const fr = smoother(A.close);
    const frH = smooth(A.close / 0.45);
    if (fr > 0) T.gq.slerp(T.gqB, fr);
    const pS = mix(P.s, B.s, fr);
    const pH = mix(P.H, B.H, frH);
    const pX = mix(P.x, B.x, fr);
    const pY = mix(P.y, B.y, fr);
    const pZ = mix(P.z, B.z, fr);
    const spinS = c.spin * (1 - A.stack);
    // closed slats sit a little ragged until the deck is tapped square (the back-out carries them slightly past flush)
    const tap = 0.07 * (1 - backOut((A.close - 0.8) / 0.2, 2.4));

    const needSpine = cu < 4.5;
    const needWheel = cu > 4.36;
    const lenW = WHEEL.len * rimW;
    const thickW = WHEEL.thick * rimW;
    const widW = WHEEL.wid * rimW;
    const grow = narrow ? Math.min(WHEEL.grow, ((WHEEL.railMax - WHEEL.rail) * pxW) / lenW) : WHEEL.grow;
    const notch = WHEEL.notch * (1 - A.ring);
    const rot = -roll * ramp(cu, 4.46, U.projects) + c.ringIdle + c.spin * 0.5 * wIII;
    const stackR = rimW - lenB; // radius of the stack's spine: slats start one block pitch apart along it
    const openAll = A.openAll;
    const hovTwist = 0.55 * wI + 0.45 * wWheel + 0.3 * wIII;
    const hovPush = 0.12 * wI + 0.55 * wIII;
    const twSign = 1 - 2 * wWheel;
    const twLong = 1 - wDeck;
    const cover = T.cover;
    const cov2 = T.cov2;
    const deckShade = deck && A.bend < 0.5 ? 0.3 * wDeck * A.glaze : 0;
    const pivot = B.off * lenB; // world distance from the spine to a block slat's centre
    const cap = 1 - ramp(cu, 4.4, 4.44); // the block's two end faces stay bare while they can be seen

    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const u0 = t - 0.5;
      const hv = T.hov[i];

      // spine form: swoop, column, block, stack
      if (needSpine) {
        // the column shuts like a blind, top first; the twist overshoots as each slat squares up
        const x = cu > U.close ? clamp01(A.close * 2.24 - 0.9 * (1 - t)) : 0;
        const f = smoother(x);
        const fb = x > 0 ? backOut(x, 1.1) : 0;
        const R = mix(P.R, 0, f);
        const span = mix(P.T, 0, fb) * TAU;
        const twist = mix(P.tw, 0, fb);
        const L = mix(P.L, B.L, f);
        const off = mix(P.off, B.off, f) + (T.seed[i] - 0.5) * tap * f;
        const wd = mix(P.w, B.w, f);
        const th = u0 * span + c.idle + spinS + thB * fr + (T.seed2[i] - 0.5) * tap * f + (deck ? T.dth[i] : 0);
        const cth = Math.cos(th);
        const sth = Math.sin(th);
        T.p.set(R * cth, u0 * pH + (deck ? T.yb[i] : 0), R * sth);
        T.Y.set(-R * sth * span, pH, R * cth * span).normalize();
        T.r.set(cth, 0, sth);
        T.b.crossVectors(T.Y, T.r).normalize();
        const breath = reduced ? 0 : Math.sin(time * 0.55 + t * 5.5) * 0.16 * (1 - f);
        const phi = twist * u0 + breath;
        T.X.copy(T.r).multiplyScalar(Math.cos(phi)).addScaledVector(T.b, Math.sin(phi));
        T.Z.crossVectors(T.X, T.Y);
        const a = expoOut(clamp01((introT - 0.15 - Math.abs(u0) * 1.3) / 1.1));
        const len = L * mix(0.92 + 0.08 * Math.sin(t * 19.0), 1, f) * a;
        T.p.addScaledVector(T.X, len * off);
        T.p.y += (1 - a) * 0.6;
        T.mat4.makeBasis(T.X, T.Y, T.Z);
        T.hq[i].setFromRotationMatrix(T.mat4).premultiply(T.gq);
        T.hp[i].copy(T.p).multiplyScalar(pS).applyQuaternion(T.gq).add(T.v.set(pX, pY, pZ));
        T.hs[i].set(Math.max(len, 0.0001) * pS, Math.max(a, 0.0001) * pS, wd * pS);
      }

      // wheel form: stack bent onto the rim, wheel, ring
      if (needWheel) {
        // slats leave the top of the stack in turn and run clockwise round the hub to their slots
        const xr = clamp01(A.unfurl * 2.1 - 1.1 * (1 - t));
        const e = smoother(xr);
        const mSec = T.sec[i];
        const slot = (mSec + (T.secAt[i] - 0.5) * (1 - notch)) * (TAU / PC);
        const a = mix((u0 * spineH * sB) / stackR, slot, e);
        const th = Math.PI - a + rot;
        const cth = Math.cos(th);
        const sth = Math.sin(th);
        // focused sector: blades pitch open in a wave from the leading end, and lengthen
        const dk = project - ((PC - mSec) % PC);
        const xk = 1 - clamp01((Math.abs(dk) - 0.25) / 0.5);
        // the first focus and the ring transit both open blades in a wave running both ways from 9 o'clock
        const away = Math.abs(Math.atan2(Math.sin(a - rot), Math.cos(a - rot))) / Math.PI;
        const xo = Math.min(clamp01(xk * 1.6 - 0.6 * (dk < 0 ? 1 - T.secAt[i] : T.secAt[i])), clamp01(A.focus * 1.7 - 0.7 * Math.min(1, away * PC)));
        const xa = clamp01(openAll * 1.7 - 0.7 * away);
        // the focused sector opens fully facing the page and tapers towards its ends
        const win = 1 - 0.55 * smooth((away * Math.PI - 0.42) / 0.4);
        const open = Math.max(backOut(xo, 1.5) * win, backOut(xa, 1.2));
        const lenS = mix(lenB, lenW * (1 + grow * smooth(xo) * win * (1 - A.ring)), e);
        const rcS = mix(stackR, rimW - lenW, e) + lenS / 2;
        const sd = T.seed[i];
        const len = mix(lenS, 1.9 + 0.25 * sd, A.ring);
        const rc = mix(rcS, RING_R + 0.18 * Math.sin(th * 3 + time * 0.7), A.ring);
        T.X.copy(T.ex).multiplyScalar(cth).addScaledVector(T.ey, sth);
        const wp = T.wp[i].copy(T.hub).addScaledVector(T.X, rc);
        // edge-on basis: the blade's width axis points at the stage camera (the ring's points along its own axis)
        T.v.subVectors(T.camP, wp);
        T.Z.copy(T.v).addScaledVector(T.X, -T.v.dot(T.X)).normalize().lerp(T.ez, A.ring).normalize().negate();
        T.Y.crossVectors(T.Z, T.X);
        const flight = Math.sin(Math.PI * clamp01((e - 0.12) / 0.6)) * 0.5; // a slat shows its glaze in mid-flight
        const beta = 0.95 + 0.15 * Math.sin(th * 2 - time * 0.5);
        const psi = mix(-(WHEEL.open * open + flight), Math.PI / 2 - beta - Math.PI, A.settle);
        T.psi[i] = psi;
        T.ang[i] = a;
        T.rc[i] = rc;
        T.Y.multiplyScalar(Math.cos(psi)).addScaledVector(T.Z, Math.sin(psi));
        T.Z.crossVectors(T.X, T.Y);
        T.mat4.makeBasis(T.X, T.Y, T.Z);
        T.wq[i].setFromRotationMatrix(T.mat4);
        T.ws[i].set(len, mix(mix(thickB, thickW, e) / SLAT_T, 1, A.ring), mix(mix(widB, widW, e) / SLAT_W, 1.3, A.ring));
      }

      // combine forms
      const fp = T.fp[i];
      const fq = T.fq[i];
      const fs = T.fs[i];
      if (!needWheel) {
        fp.copy(T.hp[i]);
        fq.copy(T.hq[i]);
        fs.copy(T.hs[i]);
      } else if (!needSpine) {
        fp.copy(T.wp[i]);
        fq.copy(T.wq[i]);
        fs.copy(T.ws[i]);
      } else {
        fp.lerpVectors(T.hp[i], T.wp[i], A.bend);
        fq.slerpQuaternions(T.hq[i], T.wq[i], A.bend);
        fs.lerpVectors(T.hs[i], T.ws[i], A.bend);
      }

      // deck shadow: the leaf above (below) is this one turned about the spine by the difference of their angles
      if (A.bend < 0.5) {
        const sT = deckShade > 0 && i < N - 1 ? Math.sin(T.dth[i + 1] - T.dth[i]) : 0;
        const sB2 = deckShade > 0 && i > 0 ? Math.sin(T.dth[i - 1] - T.dth[i]) : 0;
        cover[i * 4] = sT * pivot;
        cover[i * 4 + 1] = sT;
        cover[i * 4 + 2] = sB2 * pivot;
        cover[i * 4 + 3] = sB2;
        cov2[i * 2] = deckShade;
      }
      cov2[i * 2 + 1] = i === N - 1 ? cap : i === 0 ? -cap : 0;

      // pointer and strikes: twist about the slat's long axis, push along it (the deck turns on its spine instead)
      const tw = (T.tw[i] * twLong + hv * hovTwist) * twSign;
      if (Math.abs(tw) > 0.0001) {
        T.q.setFromAxisAngle(T.AX, tw * 0.9);
        fq.multiply(T.q);
      }
      if (hv * hovPush > 0.0001) {
        T.X.set(1, 0, 0).applyQuaternion(fq);
        fp.addScaledVector(T.X, hv * hovPush);
      }

      // project for hover / strike targeting, depth for front-to-back order
      const depth = T.v.subVectors(fp, cam.position).dot(T.fwd);
      T.depth[i] = depth;
      T.p.copy(fp).project(cam);
      const behind = depth < 0.4;
      T.proj[i * 2] = behind ? -1e5 : (T.p.x * 0.5 + 0.5) * vw;
      T.proj[i * 2 + 1] = behind ? -1e5 : (0.5 - T.p.y * 0.5) * vh;
    }

    // louvre shadow: the next blade round the rim overhangs a pitched blade by their spacing times sin ψ
    if (A.bend >= 0.5) {
      for (let i = 0; i < N; i++) {
        const nx = (i + 1) % N;
        const pv = (i + N - 1) % N;
        const sp = Math.sin(T.psi[i]);
        const kT = sp * (T.ang[nx] - T.ang[i] + (nx ? 0 : TAU));
        const kB = sp * (T.ang[i] - T.ang[pv] + (i ? 0 : TAU));
        cover[i * 4] = -kT * T.rc[i];
        cover[i * 4 + 1] = -kT;
        cover[i * 4 + 2] = kB * T.rc[i];
        cover[i * 4 + 3] = kB;
        cov2[i * 2] = 0.3 * wWheel * clamp01(Math.abs(T.psi[nx]) / 0.4);
      }
    }

    T.order.sort(byDepth);
    const cv = geo.getAttribute("aCover") as THREE.InstancedBufferAttribute;
    const cv2 = geo.getAttribute("aCov2") as THREE.InstancedBufferAttribute;
    const ca = cv.array as Float32Array;
    const ca2 = cv2.array as Float32Array;
    for (let j = 0; j < N; j++) {
      const i = T.order[j];
      T.mat4.compose(T.fp[i], T.fq[i], T.fs[i]);
      m.setMatrixAt(j, T.mat4);
      ca.set(cover.subarray(i * 4, i * 4 + 4), j * 4);
      ca2[j * 2] = cov2[i * 2];
      ca2[j * 2 + 1] = cov2[i * 2 + 1];
    }
    m.instanceMatrix.needsUpdate = true;
    cv.needsUpdate = true;
    cv2.needsUpdate = true;

    if (anyOver !== T.over) {
      T.over = anyOver;
      S.out.over = anyOver;
      S.onOver?.(anyOver);
    }

    const spinning = S.dragging || Math.abs(c.spinV) > 0.002 || Math.abs(c.tilt) > 0.002 || Math.abs(c.tiltV) > 0.002;
    S.settled =
      Math.abs(S.px - c.px) < 0.004 &&
      Math.abs(S.py - c.py) < 0.004 &&
      !spinning &&
      !hovMoving &&
      !idleLive &&
      !thumbLive &&
      T.waves.length === 0 &&
      introT > 3;
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#ffffff", "#aca89f", 2.55]} />
      <directionalLight ref={key} position={[-4, 6, 5]} intensity={1.9} />
      <directionalLight ref={fill} position={[5, -2, 4]} intensity={0.7} />
      <Backdrop uniforms={bgU} />
      <instancedMesh ref={mesh} args={[geo, mat, count]} frustumCulled={false} />
    </>
  );
}

function Scheduler({ maxDpr }: { maxDpr: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const setDpr = useThree((s) => s.setDpr);

  // frameloop="demand": render every frame while anything moves, ~30fps for idle motion,
  // a single frame per change under reduced motion. Steps DPR down when busy frames average >19ms.
  useEffect(() => {
    // at least 1.5 even on 1x displays: the shut block's seams need the supersampling
    const base = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), maxDpr);
    setDpr(base);
    let raf = 0;
    let last = 0;
    let prev = performance.now();
    let prevBusy = false;
    let tier = 0;
    let acc = 0;
    let n = 0;
    const start = prev;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = now - prev;
      prev = now;
      const sn = S.seen;
      const changed =
        sn.cu !== S.cu ||
        sn.px !== S.px ||
        sn.py !== S.py ||
        seen.skill !== S.skill ||
        seen.hover !== S.skillHover ||
        seen.project !== S.project ||
        seen.roll !== S.roll ||
        S.dragging ||
        S.strikes.length > 0;
      const busy = changed || !S.settled;
      if (!busy && (S.reduced || now - last < 32)) {
        prevBusy = false;
        return;
      }
      if (busy && prevBusy && !S.reduced && tier < TIERS.length - 1 && now - start > 2500 && dt < 250) {
        acc += dt;
        n++;
        if (acc > 1000) {
          if (acc / n > 19) {
            tier++;
            setDpr(Math.min(base, TIERS[tier]));
          }
          acc = 0;
          n = 0;
        }
      }
      prevBusy = busy;
      last = now;
      invalidate();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [invalidate, setDpr, maxDpr]);
  return null;
}

export default function Sculpture({ onReady }: { onReady?: () => void }) {
  const narrow = typeof window !== "undefined" && window.innerWidth < 760;
  const count = narrow ? 120 : 168;

  return (
    <Canvas
      aria-hidden="true"
      dpr={1}
      frameloop="demand"
      camera={{ fov: BASE_FOV, position: [0, 0, 10], near: 0.3, far: 80 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
      onCreated={() => onReady?.()}
      style={{ position: "absolute", inset: 0 }}
    >
      <Scheduler maxDpr={1.5} />
      <World count={count} />
    </Canvas>
  );
}
