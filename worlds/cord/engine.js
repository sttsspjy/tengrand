import * as THREE from "three";
import * as S from "./shaders.js";

export const LAY = 7.4, A = 0.464, OFF = 0.536; // lay length of the cord, strand radius, strand offset (cord radius 1)

// Tileable fibre relief: x runs with the fibres, y around the strand. rg = slope, b = height, a = brightness of each fibre.
function bakeFibres(n = 512) {
  const lat = (px, py, seed) => { const g = new Float32Array(px * py); let s = seed; for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
    return (x, y) => { x *= px; y *= py; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i0 = i % px, i1 = (i + 1) % px, j0 = (j % py) * px, j1 = ((j + 1) % py) * px; return (g[j0 + i0] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i0] * (1 - a) + g[j1 + i1] * a) * b; }; };
  const n1 = lat(5, 46, 11), n2 = lat(9, 110, 47), n3 = lat(17, 200, 5), wob = lat(4, 9, 91), slub = lat(3, 6, 77), H = new Float32Array(n * n), F = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, w = (wob(x, y) - 0.5) * 0.07, yy = (((y + w) % 1) + 1) % 1, yarn = Math.pow(Math.abs(Math.sin(Math.PI * 6 * yy)), 0.55);
    const fib = 0.5 * n1(x, yy) + 0.33 * n2(x, yy) + 0.17 * n3(x, yy);
    H[j * n + i] = 0.62 * yarn + 0.5 * fib + 0.12 * slub(x, yy); F[j * n + i] = 0.72 * fib + 0.28 * slub(x, y);
  }
  const d = new Uint8Array(n * n * 4), c = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, gx = H[j * n + ((i + 1) % n)] - H[j * n + ((i + n - 1) % n)], gy = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i];
    d[o * 4] = c(0.5 + gx * 1.6); d[o * 4 + 1] = c(0.5 + gy * 1.6); d[o * 4 + 2] = c(H[o] * 0.85); d[o * 4 + 3] = c((F[o] - 0.18) * 1.5); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

function tubeGeometry(all, sides, every = 1) {
  const rings = Math.floor(all / every);
  const g = new THREE.BufferGeometry(), v = 3 * rings * (sides + 1), ra = new Float32Array(v * 2), k = new Float32Array(v), idx = new Uint32Array(3 * (rings - 1) * sides * 6);
  let p = 0, q = 0;
  for (let s = 0; s < 3; s++) for (let i = 0; i < rings; i++) for (let j = 0; j <= sides; j++, p++) { ra[p * 2] = i * every; ra[p * 2 + 1] = (j / sides) * Math.PI * 2; k[p] = s; if (i < rings - 1 && j < sides) { const a = p, b = p + 1, c = p + sides + 1, d = c + 1; idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c; } }
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3)); g.setAttribute("aRA", new THREE.BufferAttribute(ra, 2)); g.setAttribute("aK", new THREE.BufferAttribute(k, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g;
}

export async function createEngine(canvas, { light, rings = 2000, shadow = 2048 }) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping; R.autoClear = false; R.info.autoReset = false;
  const cam = new THREE.PerspectiveCamera(24, 1, 1, 4000), U = {};
  const u = (o) => { for (const k in o) U[k] = { value: o[k] }; };
  const data = new Float32Array(rings * 9 * 4), path = new THREE.DataTexture(data, rings, 9, THREE.RGBAFormat, THREE.FloatType); path.minFilter = path.magFilter = THREE.NearestFilter; path.needsUpdate = true;
  const paper = await new THREE.TextureLoader().loadAsync(new URL("./paper.jpg", import.meta.url).href); paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.anisotropy = 8;
  const shRT = new THREE.WebGLRenderTarget(shadow, shadow, { depthTexture: new THREE.DepthTexture(shadow, shadow, THREE.UnsignedIntType) }); shRT.texture.minFilter = shRT.texture.magFilter = THREE.NearestFilter; shRT.depthTexture.minFilter = shRT.depthTexture.magFilter = THREE.NearestFilter;
  const ov = [0, 1].map(() => new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: true }));
  u({ uPath: path, uRings: rings, uS0: 0, uDs: 1, uLay: LAY, uL: new THREE.Vector3(...light).normalize(), uKey: new THREE.Color(1.06, 1.0, 0.93), uSky: new THREE.Color(0.9, 0.97, 1.06), uGround: new THREE.Color(), uCord: new THREE.Color(), uTint: new THREE.Color(1, 1, 1),
    uSh: shRT.depthTexture, uShM: new THREE.Matrix4(), uShP: new THREE.Vector4(), uOver: ov[0].texture, uOverBox: new THREE.Vector4(), uRes: new THREE.Vector2(), uGrade: new THREE.Vector4(1.13, 0.74, 0.5, 0), uEdge: new THREE.Vector4(0.8, 0.6, 0.4, 0.2), uLin: 0, uDark: 1, uBlur: 0, uRows: 24, uCan: new THREE.Vector4(1e6, 0, 0, 25), uFib: bakeFibres(), uPaper: paper, uGnd: new THREE.Vector3(0.6, 0.12, 0.2), uN0: 0, uPer: 40, uLen: 0.62, uPx: 1000, uPhase: 0, uSub: 0, uStr: null, uStrX: new THREE.Vector3(0, 1, 0) }); U.uTaps = { value: new Int32Array([12, 22]) };
  const MOM = U.uRows.value, strData = new Float32Array(256 * MOM), strTex = new THREE.DataTexture(strData, 256, MOM, THREE.RedFormat, THREE.FloatType); strTex.minFilter = strTex.magFilter = THREE.NearestFilter; strTex.needsUpdate = true; U.uStr.value = strTex;
  const mat = (v, f, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: v, fragmentShader: f, ...o });
  const geo = tubeGeometry(rings, 12), geoLow = tubeGeometry(rings, 7);
  const M = { cord: mat(S.cordVert, S.cordFrag), depth: mat(S.depthVert, S.depthFrag, { side: THREE.DoubleSide }), over: mat(S.depthVert, S.overFrag), ground: mat(S.groundVert, S.groundFrag), hair: mat(S.hairVert, S.hairFrag, { transparent: true, depthWrite: false, side: THREE.DoubleSide }) };
  const scene = new THREE.Scene(), shScene = new THREE.Scene(), ovScene = new THREE.Scene();
  const mk = (g, m, s) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; s.add(x); return x; };
  const ground = mk(new THREE.PlaneGeometry(1, 1), M.ground, scene); const cord = mk(geo, M.cord, scene); const caster = mk(geoLow, M.depth, shScene); mk(geoLow, M.over, ovScene);
  cord.renderOrder = -1; ground.renderOrder = 0;
  const hg = new THREE.InstancedBufferGeometry(), SEG = 4, hp = [], hi = []; for (let i = 0; i <= SEG; i++) hp.push(i / SEG, -1, i / SEG, 1); for (let i = 0; i < SEG; i++) { const a = i * 2; hi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  hg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3)); hg.setAttribute("aH", new THREE.BufferAttribute(new Float32Array(hp), 2)); hg.setIndex(hi); hg.instanceCount = 1000;
  const hair = mk(hg, M.hair, scene); hair.renderOrder = 2;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qScene = new THREE.Scene(), qCam = new THREE.Camera(); quad.frustumCulled = false; qScene.add(quad);
  const bU = { tMap: { value: null }, uD: { value: new THREE.Vector2() } }; const blur = new THREE.ShaderMaterial({ uniforms: bU, vertexShader: S.quadVert, fragmentShader: S.blurFrag, depthTest: false, depthWrite: false }); quad.material = blur;
  const uMap = new THREE.Vector4(), shut = new THREE.ShaderMaterial({ uniforms: Object.assign({}, U, { tCord: { value: null }, tGround: { value: null }, uMap: { value: uMap } }), vertexShader: S.quadVert, fragmentShader: S.shutterFrag, depthTest: false, depthWrite: false }); let still = null, floor = null;
  const lc = new THREE.OrthographicCamera(), oc = new THREE.OrthographicCamera();
  const E = { R, U, cam, scene, shScene, ovScene, M, ground, hair, data, rings, soft: 0.13, hairs: 40000, W: 1, H: 1, dpr: 1 };

  // ---- strands from a centre line. pts: flat xyz, n points; frame0: start angle; s0: arc length at the start.
  const cum = new Float32Array(20000), cen = new Float32Array(rings * 3);
  E.setPath = (pts, n, { s0 = 0, theta0 = 0, tight = 0, pivot = 0, spread = null, cut0 = false, cut1 = false } = {}) => {
    cum[0] = 0; for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
    const len = cum[n - 1], tipN = cut1 ? 30 : 0, tipL = cut1 ? 1.1 : 0, ds = (len - tipL) / (rings - 1 - tipN), at = (i) => (i < rings - tipN ? i * ds : len - (tipL * (rings - 1 - i)) / tipN); let j = 0;   // closer rings where the cord is cut, so the ends are round
        for (let i = 0; i < rings; i++) { const s = Math.min(len - 1e-4, at(i)); while (j < n - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = Math.max(0, j - 1) * 3, b = j * 3, c = (j + 1) * 3, d = Math.min(n - 1, j + 2) * 3, t2 = t * t, t3 = t2 * t;
      const w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2;
      for (let q = 0; q < 3; q++) cen[i * 3 + q] = pts[a + q] * w0 + pts[b + q] * w1 + pts[c + q] * w2 + pts[d + q] * w3; }
    let nx = 0, ny = 0, nz = 0; extra.fill(0); shade.fill(0);
    for (let i = 0; i < rings; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(rings - 1, i + 1) * 3; let tx = cen[b] - cen[a], ty = cen[b + 1] - cen[a + 1], tz = cen[b + 2] - cen[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (i === 0) { // start frame: straight up, turned by theta0
        const d = tz; let ux = -tx * d, uy = -ty * d, uz = 1 - tz * d; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m; const bx = ty * uz - tz * uy, by = tz * ux - tx * uz, bz = tx * uy - ty * ux, c = Math.cos(theta0), s = Math.sin(theta0); nx = ux * c + bx * s; ny = uy * c + by * s; nz = uz * c + bz * s; }
      else { const d = nx * tx + ny * ty + nz * tz; nx -= tx * d; ny -= ty * d; nz -= tz * d; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m; }
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx, s = s0 + at(i);
      let end = 1; if (cut0) end = Math.min(end, taper(at(i))); if (cut1) end = Math.min(end, taper(len - at(i)));
      for (let k = 0; k < 3; k++) {
        const ph = ((s - pivot) / (LAY * (1 + 0.34 * tight)) + pivot / LAY) * Math.PI * 2 + (k * Math.PI * 2) / 3, c = Math.cos(ph), sn = Math.sin(ph), ox = nx * c + bx * sn, oy = ny * c + by * sn, oz = nz * c + bz * sn, o = (k * 3 * rings + i) * 4, p = o + rings * 4, e = p + rings * 4, r = OFF * (0.82 + 0.18 * end) * (1 - 0.07 * tight);
        let X = cen[i * 3] + ox * r, Y = cen[i * 3 + 1] + oy * r, Z = cen[i * 3 + 2] + oz * r, laid = 1, own = s;
        let fat = 1 - 0.07 * tight; if (spread) { const w = spread(s, k, tmp); if (w > 0) { const ia = Math.max(0, i - 16) * 3, ib = Math.min(rings - 1, i + 16) * 3, ux = cen[ib] - cen[ia], uy = cen[ib + 1] - cen[ia + 1], m = Math.hypot(ux, uy) || 1, lx = -uy / m, ly = ux / m; const free = tmp[3] > 0; X += ((free ? tmp[0] : cen[i * 3] + lx * tmp[0]) - X) * w; Y += ((free ? tmp[2] : cen[i * 3 + 1] + ly * tmp[0]) - Y) * w; if (free) own = tmp[4]; Z += (tmp[1] - Z) * w; laid = Math.max(0, 1 - w * 3); fat = 1 + 0.42 * w; extra[k] += w * ds; shade[k] = w; } else shade[k] = 0; }
        data[e] = extra[k]; data[e + 1] = shade[k];
        data[o] = X; data[o + 1] = Y; data[o + 2] = Z; data[o + 3] = own; data[p] = ox; data[p + 1] = oy; data[p + 2] = oz; data[p + 3] = Math.floor(laid * 200) + 0.6 * end * fat;
      }
    }
    path.needsUpdate = true; U.uS0.value = s0; U.uDs.value = ds; E.len = len; E.cen = cen; return len;
  };
  const tmp = [0, 0, 0, 0, 0], extra = [0, 0, 0], shade = [0, 0, 0], taper = (d) => { const t = Math.min(1, d / 0.55); return Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)); };

  // ---- camera on the ground: target x,y,z, visible height at the target, tilt from straight down, turn
  const v = new THREE.Vector3(), corners = [];
  E.look = (x, y, z, h, tilt, yaw = 0) => {
    const d = h / 2 / Math.tan((cam.fov * Math.PI) / 360), st = Math.sin(tilt), ct = Math.cos(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
    cam.position.set(x + d * st * sy, y - d * st * cy, z + d * ct); cam.up.set(-sy, cy, 0.0001); cam.lookAt(x, y, z); cam.near = d * 0.2; cam.far = d * 6; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    U.uPx.value = (E.H * E.dpr) / 2 / Math.tan((cam.fov * Math.PI) / 360); E.view = h;
  };
  const eye = new THREE.Vector3();
  const footprint = (top) => { corners.length = 0; eye.copy(cam.position); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const z of [0, top]) { v.set(a, b, 0.5).unproject(cam).sub(eye); const t = (z - eye.z) / Math.min(v.z, -0.12 * v.length()); corners.push(new THREE.Vector3(eye.x + v.x * t, eye.y + v.y * t, z)); } return corners; };
  // the string's heights, one row per moment; "on" bends the cord itself, otherwise it is drawn at rest and the shutter moves it
  E.str = strData; E.rows = MOM; E.strung = (x0, x1, on) => { U.uStrX.value.set(x0, 1 / (x1 - x0), on ? 1 : 0); strTex.needsUpdate = true; };
  E.render = (top = 8, ringing = false) => {
    const c = footprint(top); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of c) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    ground.geometry.attributes.position.setXYZ(0, x0 - 5, y1 + 5, 0).setXYZ(1, x1 + 5, y1 + 5, 0).setXYZ(2, x0 - 5, y0 - 5, 0).setXYZ(3, x1 + 5, y0 - 5, 0).needsUpdate = true;
    // light camera around what is visible
    const L = U.uL.value; lc.position.copy(L).multiplyScalar(400).add(v.set((x0 + x1) / 2, (y0 + y1) / 2, 0)); lc.up.set(0, 0, 1); lc.lookAt(v.set((x0 + x1) / 2, (y0 + y1) / 2, 0)); lc.updateMatrixWorld();
    const inv = lc.matrixWorldInverse.copy(lc.matrixWorld).invert(); let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const p of c) { v.copy(p).applyMatrix4(inv); a = [Math.min(a[0], v.x), Math.min(a[1], v.y), Math.min(a[2], v.z)]; b = [Math.max(b[0], v.x), Math.max(b[1], v.y), Math.max(b[2], v.z)]; }
    const half = Math.max(b[0] - a[0], b[1] - a[1]) / 2 + 3, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; lc.left = mx - half; lc.right = mx + half; lc.bottom = my - half; lc.top = my + half; lc.near = -b[2] - 60; lc.far = -a[2] + 5; lc.updateProjectionMatrix();
    U.uShM.value.multiplyMatrices(lc.projectionMatrix, lc.matrixWorldInverse); U.uShP.value.set((E.soft * (lc.far - lc.near)) / (half * 2), Math.max(0.05, (2.2 * half * 2) / shadow), 1 / shadow, Math.min(0.06, (E.soft * top * 1.5) / (half * 2)));
    const os = Math.max(x1 - x0, y1 - y0) + 8, ox = (x0 + x1) / 2, oy = (y0 + y1) / 2; oc.left = -os / 2; oc.right = os / 2; oc.bottom = -os / 2; oc.top = os / 2; oc.near = 0; oc.far = 300; oc.position.set(ox, oy, 200); oc.up.set(0, 1, 0); oc.lookAt(ox, oy, 0); oc.updateProjectionMatrix(); oc.updateMatrixWorld(); U.uOverBox.value.set(ox, oy, 1 / os, 1 / os);
    R.setClearColor(0, 0);
    R.setRenderTarget(shRT); R.clear(); R.render(shScene, lc);
    U.uOver.value = null; R.setRenderTarget(ov[0]); R.clear(); R.render(ovScene, oc);
    const step = Math.min(0.012, 0.42 / os); bU.tMap.value = ov[0].texture; bU.uD.value.set(step, 0); R.setRenderTarget(ov[1]); R.render(qScene, qCam); bU.tMap.value = ov[1].texture; bU.uD.value.set(0, step); R.setRenderTarget(ov[0]); R.render(qScene, qCam); U.uOver.value = ov[0].texture;
    // fibres: density per unit follows what is visible
    const per = Math.min(220, E.hairs / Math.max(E.len, 1)); U.uPer.value = per; U.uN0.value = Math.floor(U.uS0.value * per); hg.instanceCount = Math.min(E.hairs, Math.floor(E.len * per));
    if (!ringing) { R.setRenderTarget(null); R.clear(); R.render(scene, cam); return; }
    // the string rings: ground with its moving shadow, the cord at rest on its own, then both put together through the shutter
    const w = Math.round(E.W * E.dpr), h = Math.round(E.H * E.dpr); if (!still) { still = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); floor = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); shut.uniforms.tCord.value = still.texture; shut.uniforms.tGround.value = floor.texture; } else if (still.width !== w || still.height !== h) { still.setSize(w, h); floor.setSize(w, h); }
    U.uLin.value = 1; U.uBlur.value = 1; cord.visible = hair.visible = false; R.setRenderTarget(floor); R.clear(); R.render(scene, cam);
    cord.visible = hair.visible = true; ground.visible = false; R.setRenderTarget(still); R.clear(); R.render(scene, cam); ground.visible = true; U.uLin.value = 0; U.uBlur.value = 0;
    let near = 0; const mx2 = (x0 + x1) / 2; for (let i = 0; i < rings; i += 24) if (Math.abs(cen[i * 3] - mx2) < Math.abs(cen[near * 3] - mx2)) near = i;
    const X = cen[near * 3], Y = cen[near * 3 + 1], Z = cen[near * 3 + 2], px = v.set(X, Y, Z).project(cam).x * 0.5 + 0.5, py = v.y * 0.5 + 0.5, dx = v.set(X + 1, Y, Z).project(cam).x * 0.5 + 0.5 - px, dy = v.set(X, Y + 1, Z).project(cam).y * 0.5 + 0.5 - py;
    uMap.set(1 / dx, X - px / dx, dy, py); quad.material = shut; R.setRenderTarget(null); R.render(qScene, qCam); quad.material = blur;
  };
  E.resize = (W, H, dpr) => { E.W = W; E.H = H; E.dpr = dpr; R.setPixelRatio(dpr); R.setSize(W, H, false); cam.aspect = W / H; U.uRes.value.set(W * dpr, H * dpr); };
  E.setColours = (p) => { U.uDark.value = p.dark ? 1 : 0; U.uGround.value.setStyle(p.ground, THREE.SRGBColorSpace); U.uCord.value.setStyle(p.accent, THREE.SRGBColorSpace); };
  E.compile = async () => { await Promise.all([[scene, cam], [shScene, lc], [ovScene, oc], [qScene, qCam]].map(([s, c]) => R.compileAsync(s, c))); quad.material = shut; await R.compileAsync(qScene, qCam); quad.material = blur; };
  E.dispose = () => { [geo, geoLow, hg, ground.geometry, quad.geometry, path, paper, U.uFib.value, shRT.depthTexture, shRT, ...ov, blur, shut, strTex, ...(still ? [still, floor] : []), ...Object.values(M)].forEach((x) => x.dispose()); R.dispose(); R.forceContextLoss(); };
  return E;
}
