"use client";

import { Canvas, useFrame, useThree, type RootState } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { scene as S } from "./state";
import { PROJECT_COUNT, SKILL_GROUPS, SKILL_ITEMS, U, clamp01, ramp, smooth } from "./story";
import {
  ACID,
  BLOCK,
  BLOCK_TH,
  KEYS,
  LADDER,
  O3,
  PAPER,
  POSE_FIELDS,
  POSE_KEYS,
  WHEEL,
  actParams,
  backOut,
  expoOut,
  newAct,
  smoother,
  type Pose,
} from "./timeline";

const BASE_FOV = 35;
const MAX_DPR = 1.5;
const PIXEL_BUDGET = 4e6; // backing-store pixels
const TIERS = [1, 0.82, 0.67, 0.55]; // adaptive resolution steps, as factors of the DPR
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

// Review override: /?u=3.4[&skill=2&project=1.5&roll=1.2&hover=3&stacked=1&pitch=700] drives the sculpture with these values instead of the director's.
const DBG = (() => {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const num = (k: string, d: number) => {
    const v = q.has(k) ? Number(q.get(k)) : NaN;
    return Number.isFinite(v) ? v : d;
  };
  const u = num("u", NaN);
  if (!Number.isFinite(u)) return null;
  const project = num("project", clamp01(u - U.projects) * (PC - 1));
  return {
    u,
    skill: num("skill", Math.max(0, Math.min(G - 1, (u - U.skills) * G - 0.5))),
    hover: num("hover", -1),
    project,
    roll: num("roll", u < U.projects ? 0 : (u > U.projectsEnd ? project + u - U.projectsEnd : project) * (TAU / PC)),
    stacked: num("stacked", -1), // −1: follow the director
    pitch: num("pitch", 0),
  };
})();

// Director inputs as of the last drawn frame (the scheduler draws when they change).
const seen = { skill: NaN, hover: NaN, project: NaN, roll: NaN, pitch: NaN, stacked: false };
// Written by the frame, read by the scheduler.
const loop = {
  resting: false, // the current form has no idle motion: a settled frame need not be redrawn
  lastMove: 0, // performance.now() of the last scroll or pointer movement
};

const dprFor = (w: number, h: number, tier: number) =>
  Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(PIXEL_BUDGET / Math.max(1, w * h))) * TIERS[tier];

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
// The stage frame turned a quarter about the view axis: the stacked layout's stack lies along the screen's width.
const stageQ90 = stageQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));

const camFog = { n: 9, f: 19 };
// Camera at u: position into p, orientation into q, fog range into camFog.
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
  camFog.n = a.fogN + (b.fogN - a.fogN) * t;
  camFog.f = a.fogF + (b.fogF - a.fogF) * t;
}

function evalPose(u: number, out: Pose) {
  let k = 0;
  while (k < POSE_KEYS.length - 2 && u >= POSE_KEYS[k + 1].u) k++;
  const a = POSE_KEYS[k];
  const b = POSE_KEYS[k + 1];
  const f = smooth((u - a.u) / (b.u - a.u));
  for (const key of POSE_FIELDS) out[key] = a.p[key] + (b.p[key] - a.p[key]) * f;
}

// Point on the stage plane under the CSS pixel (x, y) of a vw × vh viewport; pxW is world units per CSS px there.
function stagePoint(out: THREE.Vector3, x: number, y: number, vw: number, vh: number, pxW: number) {
  return out
    .copy(stageP)
    .addScaledVector(stageF, stageD)
    .addScaledVector(stageR, (x - vw / 2) * pxW)
    .addScaledVector(stageU, (vh / 2 - y) * pxW);
}

// Ray against an axis-aligned slab pair: narrows the module-level interval [slabIn, slabOut]; false on a miss.
let slabIn = 0;
let slabOut = 0;
function slab(o: number, d: number, h: number) {
  if (Math.abs(d) < 1e-9) return Math.abs(o) <= h;
  let a = (-h - o) / d;
  let b = (h - o) / d;
  if (a > b) {
    const t = a;
    a = b;
    b = t;
  }
  if (a > slabIn) slabIn = a;
  if (b < slabOut) slabOut = b;
  return slabIn <= slabOut;
}

// ───────────── shared GLSL: the flood front ─────────────
// floodDist: signed distance (uv-height units) from a screen point to the flood's circular front; negative inside.
const FLOOD_GLSL = /* glsl */ `
float floodDist(vec2 uv, vec2 c, float p, float aspect) {
  vec2 q = (uv - c) * vec2(aspect, 1.0);
  vec2 far = max(abs(c), abs(1.0 - c)) * vec2(aspect, 1.0);
  return length(q) - p * (length(far) + 0.01);
}`;

// ───────────── slat material ─────────────
// Porcelain with an acid glaze on the two broad faces (bare rim) and a soft shadow where a neighbouring slat
// overhangs a broad face. Where the flood front has passed behind a fragment the glaze is gone and the
// porcelain's shaded side takes the room's yellow bounce.
// aCover: per broad face (+Y then −Y) the neighbour's footprint centre line across the face, as offset + slope · x (world units).
// aCov2: (shadow strength, bare cap: > 0 leaves the +Y face unglazed, < 0 the −Y face, solid: 1 = shaded as part of a shut block).
function makeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.46, metalness: 0 });
  const uniforms = {
    uGlaze: { value: 0 },
    uGlazeC: { value: new THREE.Color(ACID) },
    uGraze: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uFloodC: { value: new THREE.Vector2(0.5, 0.5) },
    uFloodP: { value: 0 },
    uAspect: { value: 1 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aCover; attribute vec3 aCov2;
        centroid varying vec3 vSlat; centroid varying vec3 vSlatN; varying vec2 vSc; varying vec4 vCover; varying vec3 vCov2;
        varying vec3 vAxisX; varying vec3 vAxisZ;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vSlat = position; vSlatN = normal; vCover = aCover; vCov2 = aCov2;
        vAxisX = normalize(mat3(modelViewMatrix) * instanceMatrix[0].xyz);
        vAxisZ = normalize(mat3(modelViewMatrix) * instanceMatrix[2].xyz);
        vSc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uGlaze; uniform vec3 uGlazeC; uniform float uGraze;
        uniform vec2 uRes; uniform vec2 uFloodC; uniform float uFloodP; uniform float uAspect;
        centroid varying vec3 vSlat; centroid varying vec3 vSlatN; varying vec2 vSc; varying vec4 vCover; varying vec3 vCov2;
        varying vec3 vAxisX; varying vec3 vAxisZ;
        ${FLOOD_GLSL}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float fd = floodDist(gl_FragCoord.xy / uRes, uFloodC, uFloodP, uAspect);
        float room = (1.0 - smoothstep(-1.0, 1.0, fd * uRes.y)) * step(0.0005, uFloodP);
        // per-slat occlusion: darker towards the spine end and the long edges; a shut block keeps only a faint gradient from its spine
        float ax = smoothstep(-0.5, 0.25, vSlat.x);
        float ao = mix(0.42, 1.0, ax) * mix(0.78, 1.0, smoothstep(0.36, 0.18, abs(vSlat.z)));
        ao = mix(ao, mix(0.74, 1.0, smoothstep(-0.5, 0.4, vSlat.x)), vCov2.z);
        vec3 nl = normalize(vSlatN);
        float broad = step(0.999, abs(nl.y)); // the flat of a broad face, not its bevels
        // glaze field: the flat of a broad face, inset by a bare rim of constant world width
        vec2 inset = vec2((0.5 - abs(vSlat.x)) * vSc.x, (0.36 - abs(vSlat.z)) * vSc.y);
        float glz = uGlaze * broad * smoothstep(0.035, 0.05, min(inset.x, inset.y)) * (1.0 - room);
        glz *= 1.0 - clamp(vCov2.y * sign(vSlatN.y), 0.0, 1.0);
        // while the stack rolls onto the rim, faces seen edge-on between its slats stay bare
        glz *= mix(1.0, smoothstep(0.06, 0.16, abs(dot(normalize(vNormal), normalize(vViewPosition)))), uGraze);
        vec2 ln = vSlatN.y > 0.0 ? vCover.xy : vCover.zw;
        float over = abs(vSlat.z * vSc.y * sqrt(max(1.0 - ln.y * ln.y, 0.0)) - ln.x - ln.y * vSlat.x * vSc.x) - 0.36 * vSc.y;
        float shade = 1.0 - broad * vCov2.x * exp(-max(over, 0.0) / (0.2 * vSc.y));
        vec3 base = vec3(0.93, 0.915, 0.88);
        vec3 porcelain = mix(base * ao, base * mix(vec3(0.74, 0.78, 0.3), vec3(1.0), smoothstep(0.42, 0.85, ao)), room);
        diffuseColor.rgb = mix(porcelain, uGlazeC * 0.22 * mix(1.0, ao, 0.25), glz) * shade;`
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        // a shut block shades as one solid: bevels take the normal of the side face they round.
        // (vSlatN is centroid-sampled: extrapolated past a bevel's inner edge its lateral part would change sign.)
        vec3 nf = vAxisX * (nl.x / vSc.x) + vAxisZ * (nl.z / vSc.y);
        normal = normalize(mix(normal, normalize(nf + vec3(0.0, 0.0, 1e-9)), vCov2.z * step(1e-4, length(nl.xz))));`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += uGlazeC * (0.84 * glz * shade + 0.03 * room);`
      );
  };
  return { m, uniforms };
}

// ───────────── backdrop: paper, then the circular acid flood ─────────────
const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BG_FRAG = /* glsl */ `
uniform vec3 uA; uniform vec3 uB;
uniform float uP; uniform float uAspect; uniform float uResY; uniform vec2 uC; uniform float uVig;
varying vec2 vUv;
${FLOOD_GLSL}
void main() {
  float x = floodDist(vUv, uC, uP, uAspect);
  float inside = (1.0 - smoothstep(-1.0, 1.0, x * uResY)) * step(0.0005, uP);
  vec3 col = mix(uA, uB, inside);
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

// A strike: a damped twist that travels along the slats from i0 at 70 slats per second.
// t1 is when its envelope has fallen below 0.003 on the slat it reaches last (far slats away).
type Wave = { i0: number; t0: number; t1: number; amp: number };
function pushWave(waves: Wave[], i0: number, amp: number, now: number, far: number) {
  waves.push({ i0, t0: now, t1: now + (far / 70 + Math.log(amp / 0.003) / 2.4) * 1000, amp });
  if (waves.length > 6) waves.shift();
}

function World({ count }: { count: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const { scene, camera, size } = useThree();

  const geo = useMemo(() => {
    const g = new RoundedBoxGeometry(1, SLAT_T, SLAT_W, 1, 0.03);
    g.setAttribute("aCover", new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    g.setAttribute("aCov2", new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    return g;
  }, [count]);
  const { m: mat, uniforms: matU } = useMemo(makeMaterial, []);
  const bgU = useMemo(
    () => ({
      uA: { value: srgb(PAPER) },
      uB: { value: srgb(ACID) },
      uP: { value: 0 },
      uAspect: { value: 1 },
      uResY: { value: 1 },
      uC: { value: new THREE.Vector2(0.5, 0.5) },
      uVig: { value: 0 },
    }),
    []
  );

  useLayoutEffect(() => {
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
    const band = new Float32Array(count); // share of the full pitch a blade takes when its sector is focused
    const gMid = new Uint16Array(G); // middle slat of each group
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
      gMid[g] = count - 1 - (g0 + (gn >> 1));
      const m = Math.min(PC - 1, Math.floor((i * PC) / count));
      const m0 = Math.ceil((m * count) / PC);
      const mn = Math.ceil(((m + 1) * count) / PC) - m0;
      sec[i] = m;
      secAt[i] = (i - m0 + 0.5) / mn;
      // the band is the middle of the sector. Pitched blades overlap like louvres; past each end three blades step
      // the pitch down, so no blade lies fully exposed and none cuts through a neighbour
      const d = Math.abs(i - m0 - (mn - 1) / 2) - (WHEEL.band * mn) / 2;
      band[i] = d <= 0 ? 1 : d > 3 ? 0 : d > 2 ? 0.18 : d > 1 ? 0.42 : 0.69;
    }
    return {
      hp: mk(), hq: mq(), hs: mk(),
      wp: mk(), wq: mq(), ws: mk(),
      fp: mk(), fq: mq(), fs: mk(),
      grp, fanAt, bun, sec, secAt, band, gMid,
      seed: Array.from({ length: count }, (_, i) => hash(i * 7.7 + 2)),
      hov: new Float32Array(count),
      tw: new Float32Array(count),
      dth: new Float32Array(count),
      yb: new Float32Array(count),
      psi: new Float32Array(count),
      fly: new Float32Array(count), // progress from the stack to the wheel slot
      ang: new Float32Array(count),
      rc: new Float32Array(count),
      cover: new Float32Array(count * 4),
      cov2: new Float32Array(count * 3),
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
      ro: new THREE.Vector3(), rd: new THREE.Vector3(),
      e: new THREE.Euler(),
      camP: new THREE.Vector3(), camQ: new THREE.Quaternion(), fwd: new THREE.Vector3(),
      right: new THREE.Vector3(), up: new THREE.Vector3(),
      AX: new THREE.Vector3(1, 0, 0),
      A: newAct(),
      pose: { ...POSE_KEYS[0].p } as Pose,
      cur: { time: 0, px: 0, py: 0, spin: 0, spinV: 0, tilt: 0, tiltV: 0, ringIdle: 0 },
      waves: [] as Wave[],
      lastChime: 0,
      over: false,
      hit: -1, // slat under the pointer as of the last frame, and the pointer position it was tested at
      hitX: 0,
      hitY: 0,
      cPaper: new THREE.Color(PAPER), cAcid: new THREE.Color(ACID),
      cWhite: new THREE.Color("#ffffff"), cWarm: new THREE.Color("#aca89f"),
      cFloor: new THREE.Color("#bdb9b0"), cBounce: new THREE.Color("#c4cc55"),
    };
  }, [count]);
  const byDepth = useMemo(() => (a: number, b: number) => T.depth[a] - T.depth[b], [T]);

  useFrame((state, delta) => {
    const m = mesh.current;
    const fog = scene.fog as THREE.Fog | null;
    if (!m || !fog) return;
    const dt = Math.min(delta, 1 / 20);
    const reduced = S.reduced;
    const now = performance.now();
    const c = T.cur;
    if (!reduced) c.time += dt;
    const time = c.time;
    const cu = DBG ? DBG.u : S.cu;
    const skill = DBG ? DBG.skill : S.skill;
    const hoverG = DBG ? DBG.hover : S.skillHover;
    const project = DBG ? DBG.project : S.project;
    const roll = DBG ? DBG.roll : S.roll;
    const stacked = DBG && DBG.stacked >= 0 ? DBG.stacked > 0 : S.stacked;
    const pitchIn = DBG && DBG.pitch > 0 ? DBG.pitch : S.pitch;
    const A = actParams(cu, T.A);
    const N = count;
    const vw = size.width;
    const vh = size.height;

    // reduced motion: nothing follows the pointer
    const tpx = reduced ? 0 : S.px;
    const tpy = reduced ? 0 : S.py;
    const kp = 1 - Math.exp(-dt * 2.2);
    c.px += (tpx - c.px) * kp;
    c.py += (tpy - c.py) * kp;
    S.seen.cu = S.cu;
    S.seen.px = S.px;
    S.seen.py = S.py;
    seen.skill = S.skill;
    seen.hover = S.skillHover;
    seen.project = S.project;
    seen.roll = S.roll;
    seen.pitch = S.pitch;
    seen.stacked = S.stacked;

    // Form weights.
    const wI = 1 - ramp(cu, 1.9, 2.2); // swoop and column
    const wDeck = ramp(cu, 2.45, 2.65) * (1 - A.stack); // the block as a deck that turns on its spine
    const wWheel = A.bend * (1 - A.settle); // the geared wheel
    const wIII = A.settle; // ring
    const live = reduced ? 0 : Math.max(wI, A.ring); // forms that move when idle; the block and the wheel hold still
    loop.resting = live < 0.001;

    // ── drag spin with inertia, springing back to the nearest symmetric pose; the wheel takes no drag ──
    const canSpin = cu < 4.12 || cu > 6.7;
    const period = cu < 5.5 ? TAU : (2 * TAU) / N;
    let spinLive = false;
    if (S.dragging && canSpin) {
      const dv = S.dragDX * 0.0065;
      c.spin += dv;
      c.spinV += (dv / dt - c.spinV) * 0.5;
      c.tilt = Math.max(-0.7, Math.min(0.7, c.tilt + S.dragDY * 0.0035));
      c.tiltV = 0;
      spinLive = true;
    } else {
      if (cu < 4.12) c.spin -= TAU * Math.round(c.spin / TAU);
      const target = Math.round(c.spin / period) * period;
      c.spinV += ((target - c.spin) * 2.4 - c.spinV * 1.5) * dt;
      c.spin += c.spinV * dt;
      c.tiltV += (-c.tilt * 5 - c.tiltV * 3.2) * dt;
      c.tilt += c.tiltV * dt;
      spinLive =
        Math.abs(target - c.spin) > 0.002 || Math.abs(c.spinV) > 0.002 || Math.abs(c.tilt) > 0.002 || Math.abs(c.tiltV) > 0.002;
    }
    S.dragDX = 0;
    S.dragDY = 0;
    c.ringIdle += dt * 0.06 * wIII * (reduced ? 0 : 1);

    // ── camera ──
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = vw / vh;
    const fov = Math.max(BASE_FOV, (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21.5)) / aspect) * 180) / Math.PI);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    evalCam(cu, T.camP, T.camQ);
    T.right.set(1, 0, 0).applyQuaternion(T.camQ);
    T.up.set(0, 1, 0).applyQuaternion(T.camQ);
    cam.position
      .copy(T.camP)
      .addScaledVector(T.right, c.px * 0.32 + Math.sin(time * 0.37) * 0.05 * live)
      .addScaledVector(T.up, -c.py * 0.19 + Math.sin(time * 0.29 + 1) * 0.04 * live);
    cam.quaternion.copy(T.camQ);
    cam.updateMatrixWorld();
    S.out.roll = 0;
    S.out.camY = cam.position.y;
    T.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    fog.near = camFog.n;
    fog.far = camFog.f;

    // ── stage layout ──
    // The wheel's focus point is where the focused sector sits and where the stack rolls onto the rim:
    // 9 o'clock on the wide layout (stack upright), 6 o'clock on the stacked one (stack lying in the top band).
    const tanH = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
    const pxW = (2 * stageD * tanH) / vh; // world units per CSS px on the stage plane
    const BL = stacked ? BLOCK.stacked : BLOCK.wide;
    const spineH = (N - 1) * SLAT_T; // shut stack: slats touch
    const sB = (Math.min(BL.spanW * vw, BL.spanH * vh) * pxW) / spineH;
    const lenB = BL.len * spineH * sB; // world size of a block slat
    const widB = BL.wid * spineH * sB;
    const thickB = SLAT_T * sB;
    const rimPx = (PC * (pitchIn > 0 ? pitchIn : vh)) / TAU; // one project of scroll moves the rim by one sector
    const rimW = rimPx * pxW;
    const lenW = WHEEL.len * rimW;
    const thickW = WHEEL.thick * rimW;
    const widW = WHEEL.wid * rimW;
    const reach = rimPx * (1 + WHEEL.grow * WHEEL.len); // hub to the tip of a lengthened blade
    if (stacked) stagePoint(T.hubS, vw / 2, WHEEL.dip * vh - reach, vw, vh, pxW);
    else stagePoint(T.hubS, WHEEL.rimX * vw + reach, vh / 2, vw, vh, pxW);
    const th0 = stacked ? -Math.PI / 2 : Math.PI; // focus point as an angle in the wheel's plane
    const stackQ = stacked ? stageQ90 : stageQ;
    const stackR = rimW - lenB; // radius of the stack's spine: slats start one thickness apart along it
    const ringQ = T.ringQ.setFromEuler(T.e.set(0.32 + c.py * 0.14 + c.tilt * wIII, -0.6 + c.px * 0.22, 0.05));
    T.planeQ.slerpQuaternions(stageQ, ringQ, A.ring);
    T.ex.set(1, 0, 0).applyQuaternion(T.planeQ);
    T.ey.set(0, 1, 0).applyQuaternion(T.planeQ);
    T.ez.set(0, 0, 1).applyQuaternion(T.planeQ);
    T.hub.lerpVectors(T.hubS, T.o3, A.ring);

    // ── block placement, blended into the stack at the focus point ──
    stagePoint(T.v, BL.sx * vw, BL.sy * vh, vw, vh, pxW);
    T.p.copy(T.hubS);
    if (stacked) T.p.addScaledVector(stageU, -stackR);
    else T.p.addScaledVector(stageR, -stackR);
    T.v.lerp(T.p, A.stack);
    const bX = T.v.x;
    const bY = T.v.y;
    const bZ = T.v.z;
    const bL = BL.len * spineH;
    const bW = (BL.wid * spineH) / SLAT_W;
    const bOff = mix(BL.off, 0.5, A.stack);
    T.q.setFromEuler(T.e.set(BL.rx + (c.py * 0.1 + c.tilt * 0.6) * wDeck, BL.ry + c.px * 0.22 * (1 - A.stack), BL.rz)).premultiply(stageQ);
    T.gqB.slerpQuaternions(T.q, stackQ, A.stack);
    const thB = BL.th * (1 - A.stack);

    // ── colours: backdrop, fog, lights, material ──
    T.v.copy(T.hub).project(cam);
    const resY = state.gl.domElement.height;
    bgU.uC.value.set(T.v.x * 0.5 + 0.5, T.v.y * 0.5 + 0.5);
    bgU.uP.value = A.flood;
    bgU.uAspect.value = aspect;
    bgU.uResY.value = resY;
    bgU.uVig.value = 0.1 * wIII;
    fog.color.copy(T.cPaper).lerp(T.cAcid, A.flood);
    S.out.floodX = bgU.uC.value.x;
    S.out.floodY = bgU.uC.value.y;

    const shut = smoother(A.compress);
    matU.uGlaze.value = A.glaze;
    matU.uGraze.value = ramp(cu, 4.1, 4.3) * (1 - ramp(cu, 4.6, 4.9));
    matU.uRes.value.set(state.gl.domElement.width, resY);
    matU.uFloodC.value.copy(bgU.uC.value);
    matU.uFloodP.value = A.flood;
    matU.uAspect.value = aspect;

    if (hemi.current && key.current && fill.current) {
      // the shut block gets a lower, more frontal key and a paler floor, so its faces separate and stay bright;
      // in the acid room the floor and the fill carry the room's colour
      const solid = shut * (1 - A.bend);
      hemi.current.groundColor.copy(T.cWarm).lerp(T.cFloor, solid).lerp(T.cBounce, A.room);
      key.current.position.set(mix(-4, -6, solid) + c.px * 5, mix(6, 3.5, solid) - c.py * 4, mix(5, 7, solid));
      fill.current.color.copy(T.cWhite).lerp(T.cBounce, A.room * 0.7);
      fill.current.intensity = mix(0.7, 1.0, A.room);
    }

    // ── strikes: the slat under the pointer, else the one whose centre is nearest on screen ──
    const wrap = cu > 4.9; // slat indices wrap around once the wheel has closed
    if (!reduced) {
      while (S.strikes.length) {
        const s = S.strikes.shift()!;
        let best = T.hit >= 0 && Math.abs(s.x - T.hitX) < 3 && Math.abs(s.y - T.hitY) < 3 ? T.hit : -1;
        if (best < 0) {
          let bd = Infinity;
          for (let i = 0; i < N; i++) {
            const dx = T.proj[i * 2] - s.x;
            const dy = T.proj[i * 2 + 1] - s.y;
            const d = dx * dx + dy * dy;
            if (d < bd) (bd = d), (best = i);
          }
        }
        if (best >= 0) pushWave(T.waves, best, s.amp, now, wrap ? N / 2 : Math.max(best, N - 1 - best));
      }
      // Idle chime: an unprompted soft strike hints that the swoop, the column and the ring are playable.
      if (
        live > 0.5 &&
        now - Math.max(S.lastInput, loop.lastMove) > 7000 &&
        now - T.lastChime > 9000 &&
        S.introAt > 0 &&
        now - S.introAt > 4000
      ) {
        T.lastChime = now;
        const i0 = Math.floor(hash(now) * N);
        pushWave(T.waves, i0, 0.24, now, wrap ? N / 2 : Math.max(i0, N - 1 - i0));
      }
    } else S.strikes.length = 0;
    // a wave is dropped once its envelope has decayed on the slat it reaches last
    for (let w = T.waves.length - 1; w >= 0; w--) if (now > T.waves[w].t1) T.waves.splice(w, 1);

    // ── pass 1: pointer hover and strike waves per slat ──
    const mx = S.mx;
    const my = S.my;
    const pointer = mx > -9000;
    const kh = 1 - Math.exp(-dt * 7);
    let hovMoving = false;
    for (let i = 0; i < N; i++) {
      const dx = T.proj[i * 2] - mx;
      const dy = T.proj[i * 2 + 1] - my;
      const ht = pointer && !reduced ? Math.exp(-(dx * dx + dy * dy) / (150 * 150)) : 0;
      const hv = T.hov[i] + (ht - T.hov[i]) * kh;
      if (Math.abs(hv - T.hov[i]) > 0.002) hovMoving = true;
      T.hov[i] = hv;
      let tw = 0;
      for (let w = 0; w < T.waves.length; w++) {
        const Wv = T.waves[w];
        let d = Math.abs(i - Wv.i0);
        if (wrap) d = Math.min(d, N - d);
        const ta = (now - Wv.t0) / 1000 - d / 70;
        if (ta > 0) tw += Math.exp(-ta * 2.4) * Wv.amp * Math.sin(ta * 15);
      }
      T.tw[i] = tw;
    }

    // ── pass 2: the deck. Group offsets along the spine, and each bundle's turn about it ──
    const deck = cu > 2.6 && cu < 4.5;
    let thumbLive = false;
    if (deck) {
      const gapE = backOut(A.gaps, 1.4);
      for (let g = 0; g < G; g++) {
        // open while the focus is within a quarter of the group, shut by half: one fan closes before the next opens
        T.xg[g] = Math.min(A.fan, 1 - clamp01((Math.abs(skill - g) - 0.25) / 0.25));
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
        acc += gapE * SLAT_T * (2.6 + 3 * smooth(Math.max(T.xg[g], T.xg[g + 1])));
        T.yg[g] = acc;
      }
      for (let g = 0; g < G; g++) T.yg[g] -= acc / 2;
      for (let i = 0; i < N; i++) {
        const g = T.grp[i];
        // leaves peel in turn, top first; a group the focus has moved below shuts top first, so the open zone travels down the stack
        const x = clamp01(T.xg[g] * 1.5 - 0.5 * (skill > g ? 1 - T.fanAt[i] : T.fanAt[i]));
        const open = backOut(x) + 0.14 * T.hg[g] * A.fan * (1 - smooth(T.xg[g]));
        // a strike turns each group as one rigid piece, by the wave at its middle slat
        T.dth[i] = -(T.fanAt[i] - 0.5) * BL.fan * open - T.tw[T.gMid[g]] * 0.2 * wDeck;
        T.yb[i] = T.yg[g] - T.bun[i] * SLAT_T * 0.5 * smooth(x);
      }
    }

    // ── pass 3: forms ──
    const P = T.pose;
    evalPose(Math.min(cu, U.close), P);
    const introT = S.introAt < 0 ? 0 : reduced ? 9 : (now - S.introAt) / 1000;
    T.e.set(P.rx + (c.py * 0.12 + c.tilt) * wI, P.ry + c.px * 0.22 + Math.sin(time * 0.11) * 0.14 * live, P.rz + Math.sin(time * 0.21) * 0.03 * live);
    T.gq.setFromEuler(T.e);
    // The close: the helix untwists into parallel, evenly spaced slats while it glides to the block's place, then the spacing shuts.
    const c1 = smoother(A.untwist);
    const c1h = smoother(A.untwist / 0.6); // the spine lengthens ahead of the untwist so parallel slats never overlap
    const fr = smoother(A.place);
    if (fr > 0) T.gq.slerp(T.gqB, fr);
    const pS = mix(P.s, sB, smoother(A.untwist / 0.75)); // shrinks ahead of the move, so the lengthened spine stays on screen
    const pH = mix(P.H, spineH * (1 + LADDER * (1 - shut)), c1h);
    const pX = mix(P.x, bX, fr);
    const pY = mix(P.y, bY, fr);
    const pZ = mix(P.z, bZ, fr);
    const pR = P.R * (1 - c1);
    const span = P.T * TAU * (1 - c1);
    const twist = P.tw * (1 - c1);
    const pL = mix(P.L, bL, c1);
    const pOff = mix(P.off, bOff, c1);
    const pWd = mix(P.w, bW, c1);
    // spine angle: a slow sway while a helix; the untwist ends at the block's facing
    const turn = Math.sin(time * 0.16) * 0.1 * live * (1 - c1) + BLOCK_TH * c1 + thB * fr + c.spin * (1 - A.stack);
    // slats thicken to close the gaps a stretched helix would leave between neighbours (About onwards)
    const gap = Math.sqrt(pH * pH + pR * pR * span * span) / ((N - 1) * SLAT_T); // spacing along the helix, in slat thicknesses
    // (the shut block's slats overlap by a hair instead, so no crack opens between neighbours)
    const thickS = mix(1, Math.max(1, Math.min(1.3, gap)), ramp(cu, 1.2, 1.7) * (1 - c1)) + 0.03 * shut;

    const needSpine = cu < 4.5;
    const needWheel = cu > 4.33;
    const notch = WHEEL.notch * (1 - A.ring);
    const rot = -roll * ramp(cu, 4.44, U.projects) + c.ringIdle + c.spin * 0.5 * wIII;
    const openAll = A.openAll;
    const hovTwist = 0.55 * wI + 0.45 * wWheel + 0.3 * wIII;
    const hovPush = 0.12 * wI + 0.55 * wIII;
    const twSign = 1 - 2 * wWheel;
    const twLong = 1 - wDeck;
    const cover = T.cover;
    const cov2 = T.cov2;
    const deckShade = deck && A.bend < 0.5 ? 0.3 * wDeck * A.glaze : 0;
    const pivot = bOff * lenB; // world distance from the spine to a block slat's centre
    const cap = 1 - ramp(cu, 4.4, 4.44); // the block's two end faces stay bare while they can be seen

    // pointer ray for the hit test
    const padK = (2.5 * 2 * tanH) / vh; // world units per unit of depth that make 2.5 CSS px
    if (pointer) {
      T.ro.copy(cam.position);
      T.rd.set((mx / vw) * 2 - 1, 1 - (my / vh) * 2, 0.5).unproject(cam).sub(T.ro).normalize();
    }
    let hit = -1;
    let hitT = Infinity;

    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const u0 = t - 0.5;
      const hv = T.hov[i];

      // spine form: swoop, column, block, stack
      if (needSpine) {
        const th = u0 * span + turn + (deck ? T.dth[i] : 0);
        const cth = Math.cos(th);
        const sth = Math.sin(th);
        T.p.set(pR * cth, u0 * pH + (deck ? T.yb[i] : 0), pR * sth);
        T.Y.set(-pR * sth * span, pH, pR * cth * span).normalize();
        T.r.set(cth, 0, sth);
        T.b.crossVectors(T.Y, T.r).normalize();
        const phi = twist * u0 + Math.sin(time * 0.55 + t * 5.5) * 0.16 * live * (1 - c1);
        T.X.copy(T.r).multiplyScalar(Math.cos(phi)).addScaledVector(T.b, Math.sin(phi));
        T.Z.crossVectors(T.X, T.Y);
        const a = expoOut(clamp01((introT - 0.15 - Math.abs(u0) * 1.3) / 1.1));
        const len = pL * mix(0.92 + 0.08 * Math.sin(t * 19.0), 1, c1) * a;
        T.p.addScaledVector(T.X, len * pOff);
        T.p.y += (1 - a) * 0.6;
        T.mat4.makeBasis(T.X, T.Y, T.Z);
        T.hq[i].setFromRotationMatrix(T.mat4).premultiply(T.gq);
        T.hp[i].copy(T.p).multiplyScalar(pS).applyQuaternion(T.gq).add(T.v.set(pX, pY, pZ));
        T.hs[i].set(Math.max(len, 0.0001) * pS, Math.max(a, 0.0001) * pS * thickS, pWd * pS);
      }

      // wheel form: stack bent onto the rim, wheel, ring
      if (needWheel) {
        // slats leave the top of the stack in turn and run clockwise round the hub to their slots
        const xr = clamp01(A.unfurl * 2.1 - 1.1 * (1 - t));
        const e = smoother(xr);
        const mSec = T.sec[i];
        const slot = (mSec + (T.secAt[i] - 0.5) * (1 - notch)) * (TAU / PC);
        const a = mix((u0 * spineH * sB) / stackR, slot, e); // clockwise angle from the focus point
        const th = th0 - a + rot;
        const cth = Math.cos(th);
        const sth = Math.sin(th);
        // focused sector: the blades of its band pitch open in a wave from the leading end, and lengthen
        const dk = project - ((PC - mSec) % PC);
        const xk = 1 - clamp01((Math.abs(dk) - 0.3) / 0.25);
        // the first focus and the ring transit both open blades in a wave running both ways from the focus point
        const away = Math.abs(Math.atan2(Math.sin(a - rot), Math.cos(a - rot))) / Math.PI;
        const xo = Math.min(
          clamp01(xk * 1.6 - 0.6 * (dk < 0 ? 1 - T.secAt[i] : T.secAt[i])),
          clamp01(A.focus * 1.7 - 0.7 * Math.min(1, away * PC))
        );
        const xa = clamp01(openAll * 1.7 - 0.7 * away);
        const bd = T.band[i];
        const open = Math.max(bd * backOut(xo, 1.5), backOut(xa, 1.2));
        const lenS = mix(lenB, lenW * (1 + (bd > 0 ? WHEEL.grow * smooth(xo) * (1 - A.ring) : 0)), e);
        const rcS = mix(stackR, rimW - lenW, e) + lenS / 2;
        const len = mix(lenS, 1.9 + 0.25 * T.seed[i], A.ring);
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
        T.fly[i] = e;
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
        cov2[i * 3] = deckShade;
      }
      cov2[i * 3 + 1] = i === N - 1 ? cap : i === 0 ? -cap : 0;
      // solid while shut in the block or the stack; a slat sheds it as it leaves for the wheel
      cov2[i * 3 + 2] = needWheel ? shut * (1 - smooth(T.fly[i] * 4)) : shut;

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

      // project for the hover field and strike fallback, depth for front-to-back order
      const depth = T.v.subVectors(fp, cam.position).dot(T.fwd);
      T.depth[i] = depth;
      T.p.copy(fp).project(cam);
      const behind = depth < 0.4;
      T.proj[i * 2] = behind ? -1e5 : (T.p.x * 0.5 + 0.5) * vw;
      T.proj[i * 2 + 1] = behind ? -1e5 : (0.5 - T.p.y * 0.5) * vh;

      // hit test: the pointer ray against this slat's box, padded by a few px
      if (pointer && !behind) {
        const pad = depth * padK;
        T.q.copy(fq).invert();
        T.v.subVectors(T.ro, fp).applyQuaternion(T.q);
        T.r.copy(T.rd).applyQuaternion(T.q);
        slabIn = 0;
        slabOut = hitT;
        if (
          slab(T.v.x, T.r.x, fs.x * 0.5 + pad) &&
          slab(T.v.y, T.r.y, fs.y * (SLAT_T / 2) + pad) &&
          slab(T.v.z, T.r.z, fs.z * (SLAT_W / 2) + pad)
        ) {
          hit = i;
          hitT = slabIn;
        }
      }
    }
    T.hit = hit;
    T.hitX = mx;
    T.hitY = my;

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
        cov2[i * 3] = 0.2 * wWheel * clamp01(Math.abs(T.psi[nx]) / 0.4);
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
      ca[j * 4] = cover[i * 4];
      ca[j * 4 + 1] = cover[i * 4 + 1];
      ca[j * 4 + 2] = cover[i * 4 + 2];
      ca[j * 4 + 3] = cover[i * 4 + 3];
      ca2[j * 3] = cov2[i * 3];
      ca2[j * 3 + 1] = cov2[i * 3 + 1];
      ca2[j * 3 + 2] = cov2[i * 3 + 2];
    }
    m.instanceMatrix.needsUpdate = true;
    cv.needsUpdate = true;
    cv2.needsUpdate = true;

    const over = hit >= 0;
    if (over !== T.over) {
      T.over = over;
      S.out.over = over;
      S.onOver?.(over);
    }

    S.settled =
      Math.abs(tpx - c.px) < 0.004 &&
      Math.abs(tpy - c.py) < 0.004 &&
      !S.dragging &&
      !spinLive &&
      !hovMoving &&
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

// Draws the canvas (frameloop="never"): every display frame while anything changes or animates, about 30 fps
// for a form's idle motion, and not at all while a still form is settled or under reduced motion.
// Owns the resolution: device ratio capped by MAX_DPR and the pixel budget, stepped down when busy frames
// run slower than the display's refresh and back up after a calm stretch.
// onFirst runs once, right after the first frame is drawn.
function Scheduler({ onDpr, onFirst }: { onDpr: (dpr: number) => void; onFirst?: () => void }) {
  const advance = useThree((s) => s.advance);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const tier = useRef(0);
  const dims = useRef(size);
  const first = useRef(onFirst);

  useLayoutEffect(() => {
    dims.current = size;
    onDpr(dprFor(size.width, size.height, tier.current));
  }, [size, onDpr]);
  // a resize or resolution change clears the buffer: redraw in the same task
  useLayoutEffect(() => {
    advance(performance.now() / 1000);
    first.current?.();
    first.current = undefined;
  }, [size, dpr, advance]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    let lastDraw = 0;
    let prevBusy = false;
    const start = prev;
    // display refresh interval: lower quartile of recent frame intervals
    const dts = new Float32Array(40);
    let nd = 0;
    let refresh = 1000 / 60;
    let acc = 0;
    let n = 0;
    let calm = 0; // consecutive windows at full rate
    let busyMs = 0;
    let upAt = -1; // busyMs at the last step up
    let locked = false; // a step up that failed is not retried
    const apply = () => onDpr(dprFor(dims.current.width, dims.current.height, tier.current));
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - prev;
      prev = now;
      if (dt < 100) {
        dts[nd++] = dt;
        if (nd === dts.length) {
          dts.sort();
          refresh = dts[10];
          nd = 0;
        }
      }
      const sn = S.seen;
      const moved = sn.cu !== S.cu || sn.px !== S.px || sn.py !== S.py;
      if (moved || S.dragging) loop.lastMove = now;
      const changed =
        moved ||
        seen.skill !== S.skill ||
        seen.hover !== S.skillHover ||
        seen.project !== S.project ||
        seen.roll !== S.roll ||
        seen.pitch !== S.pitch ||
        seen.stacked !== S.stacked ||
        S.dragging ||
        S.strikes.length > 0;
      const busy = changed || !S.settled;
      if (!busy && (S.reduced || loop.resting || now - lastDraw < 32)) {
        prevBusy = false;
        return;
      }
      if (busy && prevBusy && !S.reduced && now - start > 2500 && dt < 250) {
        acc += dt;
        n++;
        if (acc > 1000) {
          const target = Math.max(refresh, 1000 / 120);
          const avg = acc / n;
          busyMs += acc;
          if (avg > target * 1.25 + 0.5 && tier.current < TIERS.length - 1) {
            tier.current++;
            if (upAt >= 0 && busyMs - upAt < 5000) locked = true;
            calm = 0;
            apply();
          } else if (avg < target * 1.08 && tier.current > 0 && !locked) {
            if (++calm >= 8) {
              tier.current--;
              upAt = busyMs;
              calm = 0;
              apply();
            }
          } else calm = 0;
          acc = 0;
          n = 0;
        }
      }
      prevBusy = busy;
      lastDraw = now;
      advance(now / 1000);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [advance, onDpr]);
  return null;
}

export default function Sculpture({ onReady }: { onReady?: () => void }) {
  const [count] = useState(() => (typeof window !== "undefined" && window.innerWidth < 760 ? 120 : 168));
  const [dpr, setDpr] = useState(() =>
    typeof window !== "undefined" ? dprFor(window.innerWidth, window.innerHeight, 0) : 1
  );
  // True once the scene's shaders have compiled; nothing is drawn before then.
  const [warm, setWarm] = useState(false);

  // Compiles the shaders off the main thread (KHR_parallel_shader_compile where available), so the first frame does
  // not block the page while the driver compiles them. Drawing starts anyway after 2 s if the driver never reports
  // the programs ready.
  const onCreated = (st: RootState) => {
    let compiled: Promise<unknown>;
    try {
      compiled = st.gl.compileAsync(st.scene, st.camera);
    } catch {
      compiled = Promise.resolve();
    }
    const timeout = new Promise((done) => setTimeout(done, 2000));
    Promise.race([compiled.catch(() => {}), timeout]).then(() => setWarm(true));
  };

  return (
    <Canvas
      aria-hidden="true"
      dpr={dpr}
      frameloop="never"
      camera={{ fov: BASE_FOV, position: [0, 0, 10], near: 0.3, far: 80 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
      onCreated={onCreated}
      style={{ position: "absolute", inset: 0 }}
    >
      <World count={count} />
      {warm && <Scheduler onDpr={setDpr} onFirst={onReady} />}
    </Canvas>
  );
}
