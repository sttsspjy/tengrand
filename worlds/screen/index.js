// SCREEN: Yi Taek-gyun's painted bookcase as a real folding screen.
import * as THREE from "three";
import "@fontsource-variable/hanken-grotesk/wght.css";
import "./style.css";
import { profile, quotes, skills, projects } from "../../player/content.js";
import { surface, FINAL, BEAM, NEAR, FAR } from "./glsl.js";
import { loadAssets, buildScreen, makeNiche, makeDrawers, makeBoard, DATA, W } from "./parts.js";
import { buildObjects } from "./objects.js";
import { buildNarcissus, NARC } from "./flowers.js";
import { palettes, looks } from "./looks.js";
import { story, POSE, layoutText } from "./story.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const RAD = Math.PI / 180;

export default {
  id: "screen",
  name: "Screen",
  line: "A painted Joseon bookcase whose shelves open.",
  theme: { ground: palettes[0].ground, ink: palettes[0].ink, accent: palettes[0].accent, dark: true },
  palettes,
  scenes: [
    { id: "hero", role: "hero", name: "The screen", len: 1.7, hold: [0, 0.44], still: 0.12 },
    { id: "quote", role: "quote", name: "Alive", len: 2.1, hold: [0.4, 0.78], still: 0.6 },
    { id: "about", role: "about", name: "Along the shelves", len: 2.1, hold: [0.38, 0.76], still: 0.55 },
    { id: "skills", role: "skills", name: "Six niches", len: 4.4, hold: [0.12, 0.865], still: 0.2 },
    { id: "projects", role: "projects", name: "On the blue", len: 6.2, hold: [0.13, 0.93], still: 0.22 },
    { id: "contact", role: "contact", name: "Folded", len: 2.3, hold: [0.68, 1], still: 0.9 },
  ],
  async mount(root, { palette, reduced, width, height }) {
    root.classList.add("scr");
    root.innerHTML = markup();
    const canvas = root.querySelector("canvas"), T = layoutText(root);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.08, 24);
    const [A] = await Promise.all([loadAssets(renderer), document.fonts.load('400 20px "Hanken Grotesk Variable"'), document.fonts.load('500 60px "Hanken Grotesk Variable"')]);

    // colours shared by every material: one object, changed in place by setPalette
    const col = () => ({ value: new THREE.Color() });
    const G = { cSilk: col(), cPlum: col(), cLine: col(), cPipe: col(), cEdge: col(), cBack: col(), cBrass: col(), cFoot: col(), cWall: col(), cLedge: col(), uGold: { value: 0 }, uDam: { value: 1 }, uSat: { value: 1.2 }, uGain: { value: 1 }, uBlue: { value: 1 }, uSheen: { value: 1 }, uCalm: { value: 0 }, uSlit: { value: 1 } };

    const S = buildScreen(A, G); scene.add(S.root);
    // while the shelf is open behind the flat screen its lit front edge must not show through the seams
    const caulkG = new THREE.PlaneGeometry(0.005, 1.7).translate(0, 0.85, -0.0001), caulkM = new THREE.MeshBasicMaterial({ color: "#050406" }), caulk = S.panels.slice(1).map((p) => { const m = new THREE.Mesh(caulkG, caulkM); m.visible = false; p.g.add(m); return m; });
    const niches = {};
    for (const k of ["chime", "narc", "cens", "brush", "mag", "seal", "scr", "pea"]) { const n = makeNiche(A, G, k); niches[k] = n; S.panels[n.panel].g.add(n.g); }
    niches.pea.base = { featherL: 0.42, featherR: 0.42, coral: 0.45, vase: 0.48, bowl: 0.3 };
    niches.narc.base = { dish: "case", leavesL: "case 0.03", leavesR: "case 0.02" }; niches.chime.base = { pendant: "staff" }; niches.brush.base = Object.fromEntries(["back", "b2", "b4", "b3", "b1", "b5"].map((n, i) => [n, "pot " + [0.06, 0.05, 0.03, 0.04, 0.02, 0.01][i]])); niches.mag.base = { spray: "vase 0.02" };
    const plant = buildNarcissus(A, G); niches.narc.g.add(plant.mesh);
    const drawers = makeDrawers(A, G, S.panels[4].u); S.panels[4].g.add(drawers.g);

    // ------------------------------------------------ four things on the shelf
    const stage = new THREE.Group(), O = buildObjects(A, G), board = makeBoard(G, S.panels[3].u, "chime"); scene.add(stage, board.mesh);
    // where each stands in its niche (metres on the panel), how large it is on the shelf, and where along the shelf
    const chime = { g: O.chime.g, home: [0.04326 + (O.chime.cx - 97) * 0.0003, 0.8444 - (O.chime.fl - 149) * 0.0003], scale: 1.14, x: 0 }, tea = { g: O.tea.g, scale: 1.5, x: 0.66 }, brush = { g: O.brush.g, scale: 1.8, x: 1.43 }, pea = { g: O.pea.g, home: [0.16283 + (O.pea.cx - 494.5) * 0.0003, 1.27693 - (O.pea.fl - 477) * 0.0003], scale: 1.08, x: 2.13, lift: 0.0045 };
    const things = [chime, tea, brush, pea], SPX = things.map((t) => t.x); for (const t of things) { stage.add(t.g); t.g.position.x = t.x; }
    const FT = [[-0.040, -0.014, 0.011], [0.033, -0.027, 0.011], [0.006, 0.042, 0.011], [0, 0, 0.03]].map(([x, z, r]) => [chime, x, z, r, 0.9]).concat([[tea, -0.036, 0, 0.026, 1], [tea, 0.094, 0.03, 0.0165, 1], [brush, 0, 0, 0.0305, 1], [pea, 0, 0, 0.043, 1]]);

    // ------------------------------------------------ room
    const room = { uRef: { value: null }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 }, cFloor: col(), cRoom: col(), uWash: { value: 0 }, uGloss: { value: 0.5 }, uGrain: { value: 1 }, uSeg: { value: Array.from({ length: 11 }, () => new THREE.Vector2()) }, uBlock: { value: 0 }, uTex: { value: new THREE.Vector2() } };
    const wp = "varying vec3 vW;", wpos = "vec3 transformed = position; vW = (modelMatrix * vec4(position, 1.)).xyz;";
    const floorMat = surface("floor", room, { params: { roughness: 0.42 }, vPars: wp + "varying vec4 vR; uniform mat4 uRefM;", vPos: wpos + " vR = uRefM * vec4(vW, 1.);",
      fPars: /* glsl */ `varying vec3 vW; varying vec4 vR; uniform sampler2D uRef; uniform vec3 cFloor; uniform float uRefOn, uGloss, uGrain; uniform vec2 uSeg[11];
        float contact(vec2 p){ float d = 9.; for (int i = 0; i < 10; i++) { vec2 a = uSeg[i], b = uSeg[i+1] - a, q = p - a; d = min(d, length(q - b * clamp(dot(q, b) / max(dot(b, b), 1e-5), 0., 1.))); } return d; }`,
      fColor: /* glsl */ `
        float pl = vW.z / .19, id = floor(pl), sx = vW.x / 3.4 + h21(vec2(id, 3.)) * 9.; float grain = fbm(vec2(vW.x * .8 + id * 13., vW.z * 52.)) , big = fbm(vW.xz * 1.3 + 4.);
        float gapZ = min(fract(pl), 1. - fract(pl)) * .19, fz = fwidth(vW.z) + .0004, gapX = min(fract(sx), 1. - fract(sx)) * 3.4, fx = fwidth(vW.x) + .0005;
        float seam = max((1. - smoothstep(.0006, .0006 + fz, gapZ)) * min(1., .0022 / fz), (1. - smoothstep(.0006, .0006 + fx, gapX)) * min(1., .002 / fx));
        float cd = contact(vW.xz);
        diffuseColor.rgb = cFloor * (.87 + uGrain * (.22 * (h21(vec2(id, floor(sx))) - .5) + .42 * (grain - .5))) * (1. - .42 * seam);
        roughAdd = (big - .5) * .22 + (grain - .5) * .12;`,
      fNormal: "", fAo: "ao *= .28 + .72 * smoothstep(0., .22, cd);",
      fOut: /* glsl */ `if (uRefOn > .001) {
          vec2 r = vR.xy / vR.w; vec3 V = normalize(cameraPosition - vW); float fr = .035 + .965 * pow(1. - clamp(V.y, 0., 1.), 5.);
          float dist = clamp(vW.z + .1, 0., 4.); float k = (.0012 + .011 * smoothstep(0., 1.6, dist)) * (1. + (big - .5) * 1.2); vec3 acc = vec3(0.); float ph = h21(gl_FragCoord.xy) * 6.283;
          for (int i = 0; i < 9; i++) { float a = ph + float(i) * 2.39996, q = sqrt((float(i) + .5) / 9.); vec3 rc = textureLod(uRef, r + vec2(cos(a) * .55, sin(a) * 1.5) * q * k, clamp(dist * 1.6, 0., 3.)).rgb; acc += rc * min(1., .62 / max(max(rc.r, max(rc.g, rc.b)), .001)); }
          outgoingLight = outgoingLight * (1. - fr * .6) + (acc / 9.) * mix(fr, 1., .0) * uGloss * (1. - .7 * seam) * (.86 + .28 * grain) * uRefOn; }` });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 9).rotateX(-Math.PI / 2), floorMat); floor.position.set(0, 0, 1.6); floor.receiveShadow = true;
    const wallMat = surface("wall", room, { params: { roughness: 0.95 }, vPars: wp, vPos: wpos, fPars: "varying vec3 vW; uniform vec3 cRoom; uniform float uWash; vec2 wg;",
      fColor: /* glsl */ `vec2 q = vW.xy; float n = fbm(q * 2.1), f = 1. - smoothstep(.002, .012, fwidth(q.x)); wg = (vec2(fbm(q * 9. + .02), fbm(q * 9. + vec2(0., .02))) - fbm(q * 9.)) + (vec2(vn(q * 130. + .3), vn(q * 130. + vec2(5.3, .3))) - .5) * .05 * f;
        diffuseColor.rgb = cRoom * (.92 + .16 * n) * (1. - .8 * (1. - smoothstep(.004, .012, vW.y)));
        vec2 pool = vec2(vW.x - 1.05 - (vW.y - 1.) * .35, vW.y - 1.75) / vec2(.95, .8); diffuseColor.rgb *= mix(1., .4 + 1.15 * exp(-dot(pool, pool)), uWash); // a wall lamp above the words`,
      fNormal: "normal = normalize(normal - vec3(wg, 0.) * .5);", fAo: "ao *= mix(.4, 1., smoothstep(0., .5, vW.y));" });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), wallMat); wall.receiveShadow = true; wall.position.set(0, 3.5, -1.2);
    scene.add(floor, wall);
    const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
    const side = new THREE.DirectionalLight("#b9c8ff", 1); side.position.set(3.2, 1.4, 4); scene.add(side);
    const mk = (size) => { const l = new THREE.SpotLight(0xffffff, 1, 0, 0.5, 1, 2); l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.camera.near = NEAR; l.shadow.camera.far = FAR; l.shadow.bias = 1; l.shadow.normalBias = 0.0008; scene.add(l, l.target); return l; };
    const key = mk(2048), lamp = mk(1024), lcam = new THREE.PerspectiveCamera();
    // a few soft windows for the brass to look at
    const env = envMap(renderer); S.corners.material.envMap = env.texture; S.feet.material.envMap = env.texture; S.feet.material.envMapIntensity = 0.35; O.mat.envMap = env.texture; O.mat.envMapIntensity = 0.3;

    // ------------------------------------------------ targets and final pass
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    room.uRef.value = refl.texture;
    const fin = new THREE.ShaderMaterial({ ...FINAL, depthTest: false, depthWrite: false, uniforms: { tex: { value: rt.texture }, uPx: { value: new THREE.Vector2(1e-3, 1e-3) }, uLift: { value: new THREE.Color(0, 0, 0) }, uExp: { value: 1 }, uContrast: { value: 0.2 }, uSat: { value: 1 }, uVig: { value: 0.3 }, uMask: { value: new THREE.Vector4(1, 0, 0.42, 0) }, uMaskW: { value: 0.16 }, uSeed: { value: 0 }, uShadow: { value: new THREE.Color(1, 1, 1) }, uHigh: { value: new THREE.Color(1, 1, 1) } } });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fin); quad.frustumCulled = false; const post = new THREE.Scene(); post.add(quad); const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mirror = new THREE.PerspectiveCamera(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

    let look = looks[palettes[0].id], Wd = width, Hd = height, portrait = height > width;
    function setPalette(id) {
      const p = palettes.find((x) => x.id === id) ?? palettes[0]; look = looks[p.id];
      for (const k in look.c) (G[k] ?? room[k]).value.set(look.c[k]);
      G.uGold.value = look.gold; G.uDam.value = look.dam; G.uSat.value = look.sat; G.uGain.value = look.gain; G.uBlue.value = look.blue; room.uGrain.value = look.grain; G.uSheen.value = look.sheen; room.uGloss.value = look.gloss; fin.uniforms.uExp.value = look.exp; fin.uniforms.uContrast.value = look.contrast; fin.uniforms.uVig.value = look.vig; fin.uniforms.uShadow.value.set(...look.shadow); fin.uniforms.uHigh.value.set(...look.high);
      hemi.color.set(look.sky); hemi.groundColor.set(look.ground); S.corners.material.envMapIntensity = look.brassEnv;
      scene.background = new THREE.Color(look.c.cRoom).multiplyScalar(0.2);
      for (const [k, v] of Object.entries(look.css)) root.style.setProperty(k, v);
    }
    setPalette(palette);

    // ------------------------------------------------ state that answers the hand
    const more = [...root.querySelectorAll(".sk .more")];
    const st = { px: 0, py: 0, sw: 0, swv: 0, lean: 0, bend: [0, 0], pick: null, pickU: 0, s: null, lastU: -9, kick: 0 };
    const buttons = [...root.querySelectorAll(".sk button")];
    let curU = 0; const cleanup = [];
    buttons.forEach((b, i) => { const on = () => { st.pick = i; st.pickU = curU; }; b.addEventListener("click", on); b.addEventListener("focus", on); const mv = (e) => { if (e.pointerType === "mouse") on(); }; b.addEventListener("pointerenter", mv); cleanup.push(() => { b.removeEventListener("click", on); b.removeEventListener("focus", on); b.removeEventListener("pointerenter", mv); }); });

    const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), E = new THREE.Vector3(), rest = new THREE.Vector3(), camP = new THREE.Vector3(), camL = new THREE.Vector3(), q1 = new THREE.Quaternion();
    const E1 = new THREE.Vector3(), H0 = { x: 0, y: 0, z: 0, sc: 1 };
    /** Puts a form where its picture is painted: pushed back along the line of sight, so from the resting eye nothing changes. */
    function into(t, n, e, D, open, place = true) {
      const hy = t.home[1] + (t.lift ?? 0) * open, z = -D * n.floorT(e, D, hy) * open, sc = (e.z - z) / e.z; H0.x = e.x + (t.home[0] - e.x) * sc; H0.y = e.y + (hy - e.y) * sc; H0.z = z; H0.sc = sc;
      if (place) { if (t.g.parent !== n.g) n.g.add(t.g); t.g.visible = true; t.g.position.set(H0.x, H0.y, H0.z + 0.0016 * (1 - open)); t.g.scale.set(sc, sc, sc * Math.max(0.03, open)); t.g.rotation.y = 0; }
      return H0;
    }
    const angles = new Array(10).fill(0);
    const panelX = (i) => S.panels[i].g.position;
    const SKN = ["grid", "cens", "brush", "mag", "seal", "scr"];

    function frame(u, time, dt, ptr, dry) {
      if (!dry && warm && dt > 0) { slow = lerp(slow, dt > 0.024 ? 1 : 0, 0.02); if (slow > 0.7 && quality > 0.55) { quality *= 0.8; slow = 0; resize(Wd, Hd); } }
      curU = u; const P = portrait ? POSE.p : POSE.l, D = Math.min(dt, 0.05), tt = reduced ? 0 : time;
      const jump = Math.abs(u - st.lastU) > 0.25; st.lastU = u;
      if (st.pick != null && (Math.abs(u - st.pickU) > 0.03 || u < 3 || u >= 4)) st.pick = null;
      const act = ptr?.active ? 1 : 0; ptr ??= { x: 0.5, y: 0.5, dx: 0, dy: 0 }; st.px = damp(st.px, act * clamp((ptr.x - 0.5) * 2, -1, 1), 4, D); st.py = damp(st.py, act * clamp((ptr.y - 0.5) * 2, -1, 1), 4, D);
      story.s.wide = look.key.angle; story.s.hand = st.px; const s = story(u, P); // every number that depends on the scroll

      // the group that is open: follows the scroll, or the hand
      const want = st.pick != null ? st.pick : s.skill; if (st.s == null || jump || u < 2.7 || u > 4.3) st.s = want; else if (st.pick != null || Math.abs(st.s - want) > 0.02) st.s = damp(st.s, want, 5.5, D); else st.s = want;

      // ---- the screen folds
      for (let i = 0; i < 10; i++) angles[i] = s.fold(i) * RAD;
      S.fold(angles, s.anchor); S.root.rotation.y = s.yaw; S.root.position.set(s.shift[0], 0, s.shift[1]); S.root.updateMatrixWorld(true);
      S.panels.forEach((p, i) => { room.uSeg.value[i].set(p.g.position.x, p.g.position.z).rotateAround(ZERO, -s.yaw).add(v2D.set(s.shift[0], s.shift[1])); if (i === 9) { const a = p.g.rotation.y; room.uSeg.value[10].set(p.g.position.x + Math.cos(a) * p.w, p.g.position.z - Math.sin(a) * p.w).rotateAround(ZERO, -s.yaw).add(v2D); } });

      // ---- camera
      s.camera(camP, camL, st.s, S, W);
      rest.copy(camP);
      const amp = s.sway; camP.x += (st.px * amp[0] + Math.sin(tt * 0.31) * amp[0] * 0.16); camP.y += (-st.py * amp[1] + Math.sin(tt * 0.23 + 1) * amp[1] * 0.16);
      const inStage = s.stage;

      // ---- niches: open depth, lamp
      const openOf = {}; for (const k in niches) openOf[k] = 0; let gridOpen = 0;
      openOf.chime = Math.max(s.al.chime, s.enter); openOf.narc = s.al.narc; openOf.cens = s.al.cens; openOf.pea = s.exit;
      const lampOf = {}; let lampN = null, lampW = 0;
      SKN.forEach((k, i) => { const w = s.lampOn * sm(0.62, 0.12, Math.abs(st.s - i)); if (k === "grid") gridOpen = w; else openOf[k] = Math.max(openOf[k], w); lampOf[k] = w; if (w > 0.01) S.panels[(k === "grid" ? drawers : niches[k]).panel].u.spill = w; if (w > lampW) { lampW = w; lampN = k === "grid" ? drawers : niches[k]; } });
      for (const p of S.panels) { p.u.uHoleA.value.set(9, 9, 9, 9); p.u.uHoleB.value.set(9, 9, 9, 9); p.mesh.material.userData.u.uLampK.value = (p.u.spill ?? 0) * 0.3; p.u.spill = 0; }
      const hole = (n) => { const h = S.panels[n.panel].u, r = n.rect, t = h.uHoleA.value.x > 8 ? h.uHoleA.value : h.uHoleB.value; t.set(r[0], r[1], r[2], r[3]); };
      for (const k in niches) {
        const n = niches[k], o = openOf[k]; n.g.visible = o > 0.002; if (!n.g.visible) continue; hole(n);
        // reference eye: the resting camera of the scene, seen from this panel
        const pg = S.panels[n.panel].g; E.copy(k === "chime" && s.enter > 0 ? s.eye.chime : k === "pea" ? s.eye.pea : s.alive > 0 ? s.eye.alive : v1.set(0, 0, 0)); if (s.lampOn > 0 && k !== "chime" && k !== "pea" && s.alive === 0) E.copy(s.eye.skill(SKN.indexOf(k)));
        pg.updateWorldMatrix(true, false); pg.worldToLocal(E); E.x -= n.ox; E.z = Math.max(E.z, 0.5);
        n.set(E, s.depth, smoother(0, 1, o));
        const lk = lampOf[k] ?? 0, st2 = k === "chime" ? s.enterLamp : k === "pea" ? s.exitLamp : 0;
        n.box.u.uLampK.value = Math.max(lk, st2); n.box.u.uKeyK.value = s.keyIn; n.box.u.uGrow.value = 0;
        n.rim.uLampK.value = Math.max(lk, st2); n.rim.uKeyK.value = s.keyIn; n.box.u.uAmb.value = lk * 0.16 + (k === "pea" ? 0.3 * Math.min(1, s.exit * 2) * s.keyIn : 0); /* the room gets into the last shelf as we leave it */ for (const l of Object.values(n.layers)) { l.u.uLampK.value = Math.max(lk, st2); l.u.uKeyK.value = s.keyIn; l.u.uAmb.value = lk * 0.10; l.u.uFade.value = 1; l.mesh.visible = !(k === "chime" && l.name !== "stack"); l.u.uOff.value.set(0, 0, 0); }
      }
      if (niches.chime.g.visible && !inStage) { into(chime, niches.chime, E1.copy(niches.chime.box.u.uE.value), s.depth, smoother(0, 1, openOf.chime)); { const t = niches.chime.box.u.uO.value; t.set(H0.x - 0, H0.y, H0.z); } if (s.al.chime > 0) { const F = niches.chime.box.open, w = s.al.chime, e = E1, fy = F[1] + (e.y + (niches.chime.box.back[1] - e.y) * (e.z + s.depth) / e.z - F[1]) * (0.05 / s.depth); chime.g.position.x += 0.004 * w; chime.g.position.y = lerp(chime.g.position.y, fy, w); chime.g.position.z = lerp(chime.g.position.z, -0.05, w); chime.g.rotation.y = 0.62 * w; } O.mat.userData.u.uKeyK.value = s.keyIn; O.mat.userData.u.uLampK.value = s.enterLamp; O.mat.userData.u.uBounce.value = 0; }
      else if (!inStage) chime.g.visible = false;
      drawers.g.visible = gridOpen > 0.002; if (drawers.g.visible) { hole(drawers); drawers.set(smoother(0, 0.6, gridOpen), smoother(0.15, 1, gridOpen)); for (const d of [...drawers.items.map((q) => q.u), ...drawers.lampU]) { d.uLampK.value = lampOf.grid; d.uAmb.value = lampOf.grid * 0.1; } }

      // ---- things that move because they could
      const dvx = ptr ? ptr.dx : 0, hang = st.px * 0.11 * s.ql; // the stone hangs from a cord: it is drawn towards the hand, and pushed when the hand passes
      st.swv += ((hang - st.sw) * 7 - st.swv * 1.7 + (reduced ? 0 : dvx * 34)) * D; st.sw = clamp(st.sw + st.swv * D, -0.24, 0.24);
      const swing = st.sw + (reduced ? 0 : Math.sin(tt * 1.35) * 0.02) + s.swing;
      // stems follow the hand one after the other, slowly
      st.bend[0] = damp(st.bend[0], st.px, 2.6, D); st.bend[1] = damp(st.bend[1], st.px, 1.7, D); st.lean = st.bend[0] * 0.5;
      const stirL = (ph) => (reduced ? 0 : Math.sin(tt * 0.9 + ph) * 0.012 + Math.sin(tt * 1.7 + ph * 2.1) * 0.006) + st.lean * 0.1;
      const cw = s.al.chime, face = inStage ? 0 : -0.62 * cw; O.chime.swing.rotation.set(-0.12 * cw - Math.abs(swing) * 0.3 * cw, face + swing * 0.8 + (reduced ? 0 : Math.sin(tt * 0.7) * 0.07), swing);
      if (niches.narc.g.visible) { // the narcissus stands up out of its bulbs, comes forward and turns to the hand
        const w = s.al.narc, l = niches.narc.layers.dish, e = l.u.uE.value, o = smoother(0, 1, w), z = l.u.uZb.value * o, sc = (e.z - z) / e.z; niches.narc.layers.leavesL.mesh.visible = niches.narc.layers.leavesR.mesh.visible = false;
        plant.mesh.position.set(e.x + (NARC.ox - e.x) * sc, e.y + (NARC.oy - e.y) * sc, z + 0.004 * (1 - o) + 0.007 * o); plant.mesh.scale.set(sc, sc, sc); plant.u.uOpen.value = o; plant.u.uT.value = tt; plant.u.uKeyK.value = s.keyIn;
        const f = st.bend[0] * 0.3 * w, q = st.bend[1] * 0.34 * w, v = st.py * 0.22 * w; for (const i of [0, 1]) { plant.u.uB0.value[i].set(f * (i ? 1 : 0.85), v); plant.u.uB1.value[i].set(q * (i ? 0.85 : 1), v * 0.8); } }
      if (niches.cens.g.visible) { const w = s.al.cens, l = niches.cens.layers.bowl; l.u.uPivot.value.set((l.rect[0] + l.rect[2]) / 2, 0.664); l.u.uLen.value = 0.07; l.u.uBend.value.set((0.03 + st.bend[1] * 0.05) * w, (1.15 + st.lean * 0.05) * w); }
      if (niches.mag.g.visible) { const l = niches.mag.layers.spray; l.u.uPivot.value.set(0.12, l.rect[1]); l.u.uLen.value = 0.19; l.u.uBend.value.set(stirL(0.4) * 0.9, 0.03); }
      if (niches.pea.g.visible) { const w = stirL(0.8) * 0.8 * s.exit; for (const n of ["featherL", "featherR"]) { const l = niches.pea.layers[n]; l.u.uPivot.value.set(0.2, l.rect[1]); l.u.uRot.value = w; } }

      // ---- the blue room behind the shelves
      stage.visible = inStage > 0; const far = u < 4.5 ? "chime" : "pea"; board.mesh.visible = false;
      if (stage.visible) {
        const N = niches[far], pg = S.panels[N.panel].g, g = s.grow, th = far === "chime" ? chime : pea, op = smoother(0, 1, openOf[far]); pg.getWorldPosition(v1); v1.x += N.ox;
        N.set(E.copy(s.eye[far]).sub(v1), s.depth, op); const e = N.box.u.uE.value;
        // the thing starts where it stands in its niche and is carried to its place on the long shelf
        const h = into(th, N, e, s.depth, op, false), gx = lerp(h.x, h.x, g), zz = lerp(h.z, s.stageZ, g), oy = lerp(h.y, h.y, g);
        stage.position.set(v1.x + gx - th.x, v1.y + oy, v1.z + zz); if (th.g.parent !== stage) stage.add(th.g); things.forEach((t) => { t.g.position.set(t.x, 0, 0); t.g.scale.setScalar(t.scale); }); { const k = lerp(h.sc, th.scale, g); th.g.scale.set(k, k, k * lerp(Math.max(0.03, op), 1, g)); }
        s.origin.copy(stage.position);
        // the front edge travels just ahead of the camera, so the shelf is always whole
        s.stageCamera(camP, camL, rest, st, tt, SPX, s.at);
        const front = Math.min(-0.0004, Math.max(camP.z - P.stage.edge, stage.position.z + 0.135)), back = s.stageZ - P.stage.back;
        N.box.u.uShad.value = lerp(1, 0.84, g); const b = N.box.u, gg = Math.max(g, 1e-4); b.uGrow.value = g; b.uS.value.set(gx - th.x - 5, h.y, gx - th.x + 8, h.y + 4); b.uSz.value.set(front / gg > back + 0.05 ? front / gg : back + 0.05, back); b.uO.value.set(gx - th.x, h.y, zz);
        if (g > 0.0005) { const F = N.box.open, fy = lerp(F[1], h.y, g); board.mesh.visible = true; board.set(v1.x + lerp(F[0], b.uS.value.x, g), v1.x + lerp(F[2], b.uS.value.z, g), v1.y + fy, v1.z + front + 0.0002, v1.x); board.u.uLampK.value = 1; board.u.uKeyK.value = s.keyIn; }
        b.uFeet.value.forEach((f, i) => { const [t, x, z, r, w] = FT[i], a = t.g.rotation.y, k = t.g.scale.x; f.set(stage.position.x - v1.x + t.x + (x * Math.cos(a) + z * Math.sin(a)) * k, zz + (z * Math.cos(a) - x * Math.sin(a)) * k, r * k, t.g.visible ? w : 0); });
        for (const n in N.layers) { const l = N.layers[n], side = n === (far === "chime" ? "stack" : "bowl"); l.mesh.visible = side && g < 0.9; if (side) l.u.uOff.value.set((far === "chime" ? 1 : -1) * 0.8 * g, 0, 0); }
        for (const m of [O.mat, O.fm]) { m.userData.u.uLampK.value = 1; m.userData.u.uKeyK.value = s.keyIn; m.userData.u.uBounce.value = g * look.bounce; }
        things.forEach((t, i) => { t.g.visible = t === th || (g > 0.5 && Math.abs(s.at - i) < 1.7); t.g.rotation.y = st.px * 0.42 * smoother(0.9, 0.2, Math.abs(s.at - i)) + (reduced ? 0 : Math.sin(tt * 0.27 + i) * 0.03) * g; });
        chime.g.rotation.y += s.turn * g;
        // brushes: loose ideas that settle into one pot
        O.brush.rods.forEach((r, i) => { const q = 1 - smoother(0, 1, clamp(s.brushes * 1.9 - i * 0.2)), d = r.userData; r.position.set(d.x + [0.016, 0.034, 0, -0.03, -0.012][i] * q * 0.8, d.y + [0.085, 0.06, 0.12, 0.075, 0.1][i] * q, d.z + [0.02, 0.03, 0.03, 0.02, 0.03][i] * q); r.rotation.z = [0.14, -0.34, 0.12, 0.3, 0.22][i] * q + st.lean * 0.03 * (i % 2 ? 1 : -1); });
        // feathers: each eye is a reading, and a slow wave runs through the fan like live numbers
        // before we leave the shelf the fan folds into the two feathers of the painting, and those two go back with the vase
        O.pea.feathers.forEach((f) => { const k = f.k, kf = smoother(0, 1, clamp(s.fan * 1.45 - Math.abs(k) * 0.12)), wave = reduced ? 0 : Math.sin(tt * 1.1 - k * 0.8), a = k * P.stage.fan, two = smoother(0, 1, clamp(s.two * 1.3 - (3 - Math.abs(k)) * 0.09)), L = k < 0, m = (x, y) => lerp(x, y, two), liv = 1 - two; f.mesh.visible = kf > 0.004 && (s.two < 0.9999 || k === -1 || k === 1);
          const len = (0.262 - 0.0048 * k * k + wave * 0.0045 * liv) * lerp(0.35, 1, kf) * P.stage.plume;
          f.shape(m(k * 0.0066, -0.001), m(0.108, 0.1), -0.004 - Math.abs(k) * 0.002 * liv + (L ? 0.001 : 0) * two, m(lerp(k * 0.05, a * 0.74, kf) + wave * 0.012 + st.lean * 0.06, L ? -0.47 : 0.29), m(len, L ? 0.171 : 0.148), m(a * 0.42 * kf + wave * 0.03, L ? -0.5 : 0.55), m([-0.12, 0.1, -0.05, 0.16, -0.05, 0.1, -0.12][k + 3], 0.05), m([0.35, -0.2, 0.25, 0, -0.25, 0.2, -0.35][k + 3], L ? 0.1 : -0.1)); });
      }
      const hideScreen = inStage > 0 && camP.z < -0.25; S.root.visible = true; for (const [i, p] of S.panels.entries()) { p.mesh.visible = !hideScreen; } S.corners.visible = S.feet.visible = !hideScreen; for (const m of caulk) m.visible = inStage > 0 && !hideScreen;
      wall.visible = !hideScreen && !(inStage > 0 && s.grow > 0.0005); floor.visible = !hideScreen;


      // ---- lights
      wallMat.userData.u.uShad.value = 1 - 0.5 * s.about; room.uWash.value = s.about * (look.wash ?? 1);
      const kv = look.key, kp = s.key; key.color.set(kv.color); key.intensity = kv.power * kp.gain; key.angle = kp.angle; key.penumbra = 0.9; key.position.set(...kp.pos(kv.pos)); key.position.x += st.px * 1.1 * s.ql; key.position.y -= st.py * 0.6 * s.ql; key.target.position.set(...kp.at); key.shadow.focus = kp.focus; key.shadow.bias = 2 * Math.tan(kp.angle * kp.focus); key.shadow.radius = kv.size * (1 + 1.2 * s.endK) / key.shadow.bias; key.target.updateMatrixWorld();
      { // the beam: aimed at a point in the room, as wide as it would be there
        const b = look.beam, tan2 = 2 * Math.tan(key.angle), B = BEAM.uBeamC.value, R = BEAM.uBeamR.value; key.updateMatrixWorld(); lcam.position.copy(key.position); lcam.up.set(0, 1, 0); lcam.lookAt(key.target.position); lcam.updateMatrixWorld();
        v1.set(...kp.beam).applyMatrix4(lcam.matrixWorldInverse); const d = -v1.z * tan2; B.set(v1.x / d + 0.5, v1.y / d + 0.5, b.w * kp.beamW / d, b.h * kp.beamW / d); R.set(Math.cos(b.tilt), Math.sin(b.tilt), b.floor, b.k * kp.beamK); }
      hemi.intensity = look.fill * s.fill; side.intensity = look.side * s.fill;
      const lv = look.lamp; lamp.color.set(lv.color); let lp = 0;
      if (s.lampOn > 0 && lampN && inStage === 0) { const pg = S.panels[lampN.panel].g, r = lampN.rect, cx = (r[0] + r[2]) / 2; const hh = r[3] - r[1]; pg.localToWorld(lamp.position.set(cx - 0.045, r[3] - 0.012, 0.085)); pg.localToWorld(lamp.target.position.set(cx + 0.012, r[1] + hh * 0.36, -0.10)); lamp.angle = 1.18; lamp.decay = 1.15; lp = lv.power * 0.15; lamp.penumbra = 1; /* a small lamp behind the top front edge of the shelf */ lamp.shadow.focus = 1; lamp.shadow.radius = 0.022 / (2 * Math.tan(lamp.angle)); }
      if (inStage > 0) { const g = s.grow; lamp.decay = 2; const cx = stage.position.x + s.along(SPX, s.at), cy = stage.position.y, cz = stage.position.z; lamp.position.set(cx - lerp(0.2, 1.15, g), cy + lerp(0.45, 1.25, Math.pow(g, 0.6)), cz + lerp(0.4, 1.35, Math.pow(g, 0.5))); lamp.target.position.set(cx + 0.1 * g, cy + 0.16, cz - 0.05); lamp.angle = lerp(0.62, 0.47, g) + 0.62 * Math.sin(Math.PI * Math.pow(g, 0.7)); lamp.penumbra = 1; lp = lerp(lv.power * 0.24, lv.stage, g) * Math.max(s.enterLamp, s.exitLamp); lamp.shadow.focus = 1; lamp.shadow.radius = lerp(0.035, 0.1, g) / (2 * Math.tan(lamp.angle)); }
      let spill = 0;
      if (inStage === 0 && s.endK > 0) { // a warm lamp left on inside the closed block
        const p0 = S.panels[0].g; p0.localToWorld(lamp.position.set(0.2, 0.86, 0.075)); p0.localToWorld(lamp.target.position.set(-0.42, 0.62, 0.3)); lamp.angle = 1.22; lamp.decay = 1.1; lamp.penumbra = 1; lamp.shadow.radius = 0.12 / (2 * Math.tan(lamp.angle)); lp = lv.end * s.endK * (portrait ? 0.7 : 1); spill = s.endK; }
      floorMat.userData.u.uLampK.value = wallMat.userData.u.uLampK.value = spill; if (spill) for (const p of S.panels) p.mesh.material.userData.u.uLampK.value = spill;
      lamp.intensity = lp; lamp.shadow.bias = 2 * Math.tan(lamp.angle); lamp.shadow.intensity = lp > 0.001 ? 1 : 0; key.shadow.intensity = key.intensity > 0.5 ? 1 : 0; lamp.target.updateMatrixWorld();
      for (const p of S.panels) p.mesh.castShadow = inStage === 0;

      // ---- draw
      cam.position.copy(camP); cam.up.set(0, 1, 0); cam.lookAt(camL); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      if (s.lift) { cam.projectionMatrix.elements[9] = s.lift * cam.projectionMatrix.elements[5]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
      if (dry) return;
      const showFloor = !hideScreen && s.floor > 0; room.uRefOn.value = showFloor ? 1 : 0;
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
      if (showFloor) {
        mirror.projectionMatrix.copy(cam.projectionMatrix); mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mirror.position.set(camP.x, -camP.y, camP.z); mirror.up.set(0, -1, 0); mirror.lookAt(v1.set(camL.x, -camL.y, camL.z)); mirror.updateMatrixWorld();
        // looking from under the floor, upside down: mirror x back so faces keep their winding
        room.uRefM.value.multiplyMatrices(bias, mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
        floor.visible = false; renderer.setRenderTarget(refl); renderer.render(scene, mirror); floor.visible = true; renderer.shadowMap.needsUpdate = false;
      }
      renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
      { const m = fin.uniforms.uMask.value; portrait ? m.set(0, -1, -0.6, s.mask * 0.75) : m.set(1, 0, 0.40, s.mask * 0.93); } fin.uniforms.uMaskW.value = portrait ? 0.28 : 0.16; fin.uniforms.uLift.value.setRGB(...look.lift).multiplyScalar(s.dim * (1 - (s.stage ? s.grow : 0))); G.uCalm.value = s.calm; G.uSlit.value = s.slit; fin.uniforms.uSeed.value = reduced ? 0 : (time * 60) % 61; renderer.render(post, ortho);
      T.update(u, st.s, s, portrait);
    }
    let warm = false, quality = 1, slow = 0; const ZERO = new THREE.Vector2(), v2D = new THREE.Vector2();
    function resize(w, h) {
      Wd = w; Hd = h; portrait = h > w * 0.95; const pr = Math.min(devicePixelRatio, w * h > 2.2e6 ? 1.5 : 2); renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
      // the picture is drawn larger than the page and scaled down, which keeps brass and gold thread calm; slow machines get fewer pixels
      const x = Math.round(w * pr), y = Math.round(h * pr), over = Math.min(1.5, Math.max(1, Math.sqrt((portrait ? 2.2e6 : 3.3e6) / (x * y)))) * quality; rt.setSize(Math.round(x * over), Math.round(y * over)); fin.uniforms.uPx.value.set(1 / x, 1 / y); refl.setSize(x >> 1, y >> 1);
      const asp = w / h; cam.aspect = asp; cam.fov = portrait ? 34 : asp < 1.6 ? (2 * Math.atan(Math.tan(13 * RAD) * 1.6 / asp)) / RAD : 26; cam.updateProjectionMatrix(); root.classList.toggle("port", portrait); if (warm) { fitQuote(); fitSkills(); }
    }
    // The sentence stands under the middle shelf and is exactly as wide as that shelf.
    const qp = root.querySelector(".quote p"), qbox = root.querySelector(".quote"), q1st = qp.firstElementChild;
    function fitQuote() {
      frame(1.56, 0, 0, null, true); const F = niches.narc.rect, edge = (x) => (S.panels[4].g.localToWorld(v1.set(x, 0.25, 0)).project(cam).x * 0.5 + 0.5) * Wd, a = edge(F[0] - 0.002), w = edge(F[2] + 0.002) - a;
      qp.style.fontSize = "100px"; const size = (100 * w) / q1st.getBoundingClientRect().width; qp.style.fontSize = size.toFixed(2) + "px"; qbox.style.left = (a - size * 0.012).toFixed(1) + "px"; st.lastU = -9; st.s = null;
    }
    /** each open group takes exactly the height of its own words */
    function fitSkills() { more.forEach((m) => m.style.setProperty("--mh", `${m.firstElementChild.offsetHeight + m.lastElementChild.offsetHeight}px`)); }
    resize(width, height);
    // warm everything up once, at the positions where new things appear
    for (const o of Object.values(niches)) o.g.visible = true; drawers.g.visible = true;
    await renderer.compileAsync(scene, cam);
    for (const u of [0.1, 1.5, 3.3, 4.2]) frame(u, 0, 0.016, null);
    warm = true; fitQuote(); fitSkills(); st.lastU = -9; st.s = null;

    return {
      frame, resize, setPalette,
      press() { st.swv += (st.px >= 0 ? -1 : 1) * 1.1; },
      dispose() { cleanup.forEach((f) => f()); scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); o.customDepthMaterial?.dispose(); }); for (const t of Object.values(A)) t.dispose?.(); env.dispose(); rt.dispose(); refl.dispose(); fin.dispose(); quad.geometry.dispose(); key.dispose(); lamp.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.innerHTML = ""; root.classList.remove("scr", "port"); },
    };
  },
};

function envMap(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0.02, 0.02, 0.025);
  const box = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c * 0.94, c * 0.86), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(-5, 4, 4, 3, 5, 9); box(6, 1, 3, 1.2, 6, 2); box(0, 6, 0, 6, 2, 1.2); box(0, -4, 2, 8, 4, 0.12);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.03); g.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

/** "Interactions that" / "feel alive." */
function twoLines(t) { const w = t.split(" "), k = Math.ceil(w.length / 2); return `<span>${w.slice(0, k).join(" ")}</span><br><span>${w.slice(k).join(" ")}</span>`; }
function markup() {
  const li = (a) => a.map((x, i) => `<span class="nb">${x}${i < a.length - 1 ? "," : ""}</span>`).join(" ");
  return `<canvas aria-hidden="true"></canvas><div class="shade" aria-hidden="true"></div>
  <section class="hero"><h1>${profile.name}</h1><p class="role">${profile.role}</p><p class="say">${profile.statement}</p></section>
  <section class="quote"><p>${twoLines(quotes.alive)}</p></section>
  <section class="about">${profile.about.map((p) => `<p>${p}</p>`).join("")}</section>
  <section class="sk"><h2>Skills</h2><ul>${skills.map((s) => `<li><button type="button"><span>${s.title}</span></button><div class="more"><p>${s.line}</p><p class="items">${li(s.items)}</p></div></li>`).join("")}</ul></section>
  ${projects.map((p) => `<section class="pj"><h2>${p.name}</h2><p class="kind">${p.kind}, ${p.year}</p><p class="desc">${p.desc}</p><p class="stack">${li(p.stack)}</p>${p.link ? `<a href="${p.link}" target="_blank" rel="noopener">${p.link.replace("https://", "")}</a>` : p.status ? `<p class="status">${p.status}</p>` : ""}</section>`).join("")}
  <section class="end"><a class="mail" href="mailto:${profile.email}">${profile.email}</a><a class="git" href="${profile.github}" target="_blank" rel="noopener">GitHub</a><p class="credit">Painting: Yi Taek-gyun, Books and Scholars\u2019 Accoutrements, late 1800s. The Cleveland Museum of Art, CC0.</p></section>`;
}
