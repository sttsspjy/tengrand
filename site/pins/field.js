// Exact distance to the ink edge in pixels, positive inside (Felzenszwalb and Huttenlocher).
export function distanceField(src, w, h) {
  const INF = 1e12;
  const go = (inside) => {
    const g = new Float64Array(w * h);
    for (let i = 0; i < w * h; i++) { const a = src[i * 4] / 255, v = inside ? 1 - a : a; g[i] = v > .5 ? 0 : (v <= 0 ? INF : (0.5 - v) ** 2); }
    const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const edt = (len) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
    return g;
  };
  const a = go(true), b = go(false), out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(a[i]) - Math.sqrt(b[i]);
  return out;
}
