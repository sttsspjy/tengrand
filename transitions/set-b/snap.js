// A small live copy of a scene layer (its canvases, pictures and text) for soft uses only: lens blur and floor reflections.
// Call it in the same frame the scene was drawn, so its WebGL canvas can still be read.
const STEPS = [50, 62.5, 75, 87.5, 100, 112.5, 125, 150, 200], WIDTHS = ["ultra-condensed", "extra-condensed", "condensed", "semi-condensed", "normal", "semi-expanded", "expanded", "extra-expanded", "ultra-expanded"];
export function snapper(layer, height = 450) {
  const out = document.createElement("canvas"), x = out.getContext("2d", { alpha: false });
  let items = [], base = "#000", k = 1, W = 1, H = 1;
  const clearColour = (c) => !c || c === "transparent" || /,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
  const s = {
    canvas: out, get items() { return items; },
    // Reads the layout once. Do it while the layer has no transform of ours.
    read(w, h) {
      W = w; H = h; k = height / h; const cw = Math.max(2, Math.round(w * k)); if (out.width !== cw || out.height !== height) { out.width = cw; out.height = height; }
      items = []; base = "#000";
      const vis = layer.style.visibility; layer.style.visibility = "visible";
      const o = layer.getBoundingClientRect(), range = document.createRange();
      const walk = (el, alpha, clip) => {
        const st = getComputedStyle(el); if (st.display === "none") return;
        const a = el === layer ? 1 : alpha * parseFloat(st.opacity || 1); if (a < 0.01) return;
        const r = el.getBoundingClientRect(), box = [r.left - o.left, r.top - o.top, r.width, r.height], shown = st.visibility !== "hidden";
        if (st.overflowX !== "visible" && el !== layer) { const x0 = Math.max(clip[0], box[0]), y0 = Math.max(clip[1], box[1]); clip = [x0, y0, Math.min(clip[0] + clip[2], box[0] + box[2]) - x0, Math.min(clip[1] + clip[3], box[1] + box[3]) - y0]; if (clip[2] <= 0 || clip[3] <= 0) return; }
        if (shown && !clearColour(st.backgroundColor) && r.width) items.push({ rect: box, fill: st.backgroundColor, a, clip });
        if (shown && /^(CANVAS|IMG|VIDEO)$/.test(el.tagName)) { items.push({ rect: box, el, a, clip, fit: st.objectFit }); return; }
        if (el.tagName === "svg") return;
        for (const n of el.childNodes) {
          if (n.nodeType === 1) walk(n, a, clip);
          else if (n.nodeType === 3 && shown && n.data.trim()) {
            const font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
            for (const m of n.data.matchAll(/\S+/g)) { range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); const q = range.getClientRects()[0]; if (q && q.width) items.push({ text: st.textTransform === "uppercase" ? m[0].toUpperCase() : m[0], font, ls: st.letterSpacing, stretch: st.fontStretch, color: st.color, x: q.left - o.left, y: q.top - o.top, w: q.width, a, clip }); }
          }
        }
      };
      walk(layer, 1, [0, 0, w, h]);
      layer.style.visibility = vis;
      return s;
    },
    draw(noText) {
      x.setTransform(k, 0, 0, k, 0, 0); x.globalAlpha = 1; x.fillStyle = base; x.fillRect(0, 0, W, H);
      for (const it of items) {
        if (noText && it.text) continue; x.globalAlpha = it.a; const c = it.clip, cut = c[0] > 0.5 || c[1] > 0.5 || c[2] < W - 1 || c[3] < H - 1;
        if (cut) { x.save(); x.beginPath(); x.rect(...c); x.clip(); }
        if (it.fill) { x.fillStyle = it.fill; x.fillRect(...it.rect); }
        else if (it.el) {
          const e = it.el, iw = e.naturalWidth ?? e.videoWidth ?? e.width, ih = e.naturalHeight ?? e.videoHeight ?? e.height, [rx, ry, rw, rh] = it.rect;
          if (iw && ih && rw && rh) try {
            if (it.fit === "cover" && e.tagName !== "CANVAS") { const z = Math.max(rw / iw, rh / ih), sw = rw / z, sh = rh / z; x.drawImage(e, (iw - sw) / 2, (ih - sh) / 2, sw, sh, rx, ry, rw, rh); } else x.drawImage(e, rx, ry, rw, rh);
          } catch { /* a picture that cannot be read stays out of the blur */ }
        } else { x.font = it.font; if ("letterSpacing" in x) x.letterSpacing = it.ls === "normal" ? "0px" : it.ls; x.fillStyle = it.color; if ("fontStretch" in x) x.fontStretch = WIDTHS[STEPS.reduce((b, v, i) => (Math.abs(v - parseFloat(it.stretch)) < Math.abs(STEPS[b] - parseFloat(it.stretch)) ? i : b), 4)];
          if (it.asc === undefined) { it.asc = x.measureText("x").fontBoundingBoxAscent; const m = x.measureText(it.text).width; it.fit = m > 1 ? it.w / m : 1; }   // canvas text has no width axis: fit each word to the width it has on the page
          x.save(); x.translate(it.x, it.y + it.asc); x.scale(it.fit, 1); x.fillText(it.text, 0, 0); x.restore(); }
        if (cut) x.restore();
      }
      return out;
    },
  };
  return s;
}

// The first rows of a scene as one line of 256 colours, to carry its sky further up. Call draw() again to follow a moving scene.
// detail says how uneven that line is (0 a plain sky, 1 folds or edges); whole is the mean of the picture in linear light.
export function topStrip(layer, w, h) {
  const snap = snapper(layer, 300).read(w, h), canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 1;
  const x = canvas.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high";
  // An object that touches the top edge (a hard edge in the strip) would be smeared up the sky like smoke: in one or two places it is filled in from both sides. Folds of cloth do it everywhere, clouds are soft, and both stay.
  let hide = null, drawn = 0;
  const find = (q) => {
    const out = new Uint8Array(256), win = 60; let runs = 0, n = 0, hard = 0;
    for (let i = 2; i < 256; i++) for (let j = 0; j < 3; j++) hard = Math.max(hard, Math.abs(q[i * 4 + j] - q[i * 4 - 8 + j])); if (hard < 24) return null;
    const med = (i, j) => { const v = [], lo = Math.max(0, Math.min(255 - 2 * win, i - win)); for (let k = lo; k <= lo + 2 * win; k += 3) v.push(q[k * 4 + j]); return v.sort((p, r) => p - r)[v.length >> 1]; };
    for (let i = 0; i < 256; i++) if (Math.max(...[0, 1, 2].map((j) => Math.abs(q[i * 4 + j] - med(i, j)))) > 14) for (let k = Math.max(0, i - 7); k <= Math.min(255, i + 7); k++) out[k] = 1;
    for (let i = 0; i < 256; i++) { n += out[i]; if (out[i] && !out[i - 1]) runs++; } return !n || runs > 2 || n > 110 ? null : out;
  };
  const patch = () => {
    const look = drawn++ % 40 === 0; if (!look && !hide) return; const im = x.getImageData(0, 0, 256, 1), q = im.data; if (look) hide = find(q); if (!hide) return;
    for (let i = 0; i < 256; i++) if (hide[i]) { let l = i, r = i; while (l >= 0 && hide[l]) l--; while (r < 256 && hide[r]) r++; for (let j = 0; j < 3; j++) { const p = q[(l < 0 ? r : l) * 4 + j], w = q[(r > 255 ? l : r) * 4 + j]; q[i * 4 + j] = p + (w - p) * (l < 0 || r > 255 ? 0 : (i - l) / (r - l)); } }
    x.putImageData(im, 0, 0);
  };
  const strip = { canvas, draw() { const c = snap.draw(); x.drawImage(c, 0, 0, c.width, 2, 0, 0, 256, 1); patch(); return c; } }, c = strip.draw();
  const d = x.getImageData(0, 0, 256, 1).data, one = document.createElement("canvas"); one.width = 16; one.height = 9;
  const y = one.getContext("2d", { willReadFrequently: true }); y.imageSmoothingQuality = "high"; y.drawImage(c, 0, 0, 16, 9); const all = y.getImageData(0, 0, 16, 9).data;
  const lin = (v) => ((v /= 255), v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), avg = (q, n) => [0, 1, 2].map((j) => { let s = 0; for (let i = 0; i < n; i++) s += lin(q[i * 4 + j]); return s / n; });
  let rough = 0; for (let i = 6; i < 256; i++) rough += Math.abs(d[i * 4] - d[i * 4 - 24]) + Math.abs(d[i * 4 + 1] - d[i * 4 - 23]) + Math.abs(d[i * 4 + 2] - d[i * 4 - 22]);
  // A wall or a ceiling instead of a sky: a hard level edge across much of the picture close to its top. Such a scene cannot be carried upward.
  const rows = 84, near = c.getContext("2d").getImageData(0, 0, c.width, rows).data; strip.closed = false;
  for (let y = 0; y < rows - 3 && !strip.closed; y++) { let hit = 0, n = 0; for (let X = 0; X < c.width; X += 3) { const o = (y * c.width + X) * 4, q = o + 3 * c.width * 4; n++; if (Math.abs(near[o] - near[q]) + Math.abs(near[o + 1] - near[q + 1]) + Math.abs(near[o + 2] - near[q + 2]) > 42) hit++; } strip.closed = hit / n > 0.34; }
  strip.mean = avg(d, 256); strip.whole = avg(all, 144); strip.detail = Math.min(1, Math.max(0, rough / 250 / 3 / 255 / 0.05 - 0.25));
  // Fine texture (a crowd, gravel) would turn into a barcode. Neighbours there differ as much as places further apart; in folds of cloth they do not. It gets -1: only its broad tones are carried on.
  let fine = 0; for (let i = 6; i < 256; i++) fine += Math.abs(d[i * 4] - d[i * 4 - 4]) + Math.abs(d[i * 4 + 1] - d[i * 4 - 3]) + Math.abs(d[i * 4 + 2] - d[i * 4 - 2]);
  strip.fine = rough ? fine / rough : 0; if (strip.detail > 0.05 && strip.fine > 0.5) strip.detail = -1; return strip;
}

// Where a ring or a lamp of the given radius (in half frame heights) should rest: on the scene's object if it has one that stands out, otherwise on its largest words. Found by edges, not by brightness.
// reach is how far out the middle of the ring may go, as a share of the way to the edge.
export function focusOf(layer, w, h, radius, reach = 0.55) {
  const R = 48, asp = w / h, snap = snapper(layer, 192).read(w, h), n = Math.max(8, Math.round(R * asp)), t = document.createElement("canvas"); t.width = n; t.height = R;
  const x = t.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high";
  const rp = (radius * R) / 2 * 0.92, mx = Math.max(0.3, 1 - (radius * reach) / asp), my = Math.max(0.12, 1 - radius * (reach + 0.07));
  const edges = (noText) => {
    x.drawImage(snap.draw(noText), 0, 0, n, R); const d = x.getImageData(0, 0, n, R).data, px = (X, Y, j) => d[(Math.min(R - 1, Math.max(0, Y)) * n + Math.min(n - 1, Math.max(0, X))) * 4 + j] / 255, map = new Float32Array(n * R); let mean = 0;
    for (let y = 0; y < R; y++) for (let X = 0; X < n; X++) { let g = 0; for (let j = 0; j < 3; j++) g += Math.hypot(px(X + 1, y, j) - px(X - 1, y, j), px(X, y + 1, j) - px(X, y - 1, j)); mean += map[y * n + X] = Math.min(0.6, g / 3); }
    return { map, mean: mean / (n * R) };
  };
  const seek = (map) => {
    let best = -1, at = [0, 0], raw = 0;
    for (let cy = 0; cy < R; cy++) for (let cx = 0; cx < n; cx++) {
      const ux = ((cx + 0.5) / n) * 2 - 1, uy = 1 - ((cy + 0.5) / R) * 2; if (Math.abs(ux) > mx || Math.abs(uy) > my) continue;
      let k = 0, e = 0; for (let y = Math.max(0, Math.ceil(cy - rp)); y <= Math.min(R - 1, cy + rp); y++) for (let z = Math.max(0, Math.ceil(cx - rp)); z <= Math.min(n - 1, cx + rp); z++) { const q = ((z - cx) ** 2 + (y - cy) ** 2) / (rp * rp); if (q > 1) continue; const u = 1 - q * 0.75; k += u; e += map[y * n + z] * u; }
      const score = (e / k) * (1 - 0.24 * Math.hypot(ux, uy - 0.15)) * (1 + 0.08 * uy); if (score > best) { best = score; raw = e / k; at = [ux * asp, uy]; }
    }
    // slide on to the middle of the whole object, not of its busiest part
    let cx = ((at[0] / asp + 1) / 2) * n - 0.5, cy = ((1 - at[1]) / 2) * R - 0.5; const far = rp * 1.7;
    for (let i = 0; i < 6; i++) { let k = 0, sx = 0, sy = 0; for (let y = Math.max(0, Math.ceil(cy - far)); y <= Math.min(R - 1, cy + far); y++) for (let z = Math.max(0, Math.ceil(cx - far)); z <= Math.min(n - 1, cx + far); z++) { const q = ((z - cx) ** 2 + (y - cy) ** 2) / (far * far); if (q > 1) continue; const u = Math.min(0.25, map[y * n + z]) ** 1.5 * (1 - q * q); k += u; sx += u * z; sy += u * y; } if (k) { cx += (sx / k - cx) * 0.7; cy += (sy / k - cy) * 0.7; } }
    const lim = (v, m) => Math.min(m, Math.max(-m, v)); at = [lim(((cx + 0.5) / n) * 2 - 1, mx) * asp, lim(1 - ((cy + 0.5) / R) * 2, my)];
    return { at, raw };
  };
  const pic = edges(true), object = seek(pic.map); focusOf.last = { raw: object.raw, mean: pic.mean };
  if (object.raw > 0.05 && object.raw > pic.mean * 1.9) return object.at;
  const { map } = edges(false), size = (f) => +(f.match(/([\d.]+)px/)?.[1] ?? 0), words = snap.items.filter((i) => i.text), big = Math.max(0, ...words.map((i) => size(i.font)));
  for (const it of words) { if (size(it.font) < big * 0.92 || size(it.font) < h * 0.035) continue; const f = size(it.font), k = R / h; for (let y = Math.max(0, Math.floor(it.y * k)); y < Math.min(R, (it.y + f) * k); y++) for (let X = Math.max(0, Math.floor(it.x * k)); X < Math.min(n, (it.x + it.w) * k); X++) map[y * n + X] += 0.16; }
  return seek(map).at;
}
