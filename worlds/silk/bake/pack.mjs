// node pack.mjs <in.f32> <out.bin> <step in metres> [frameStride] [meta.json] [shadeDiv] : quantise, predict, gzip
// Occlusion is soft, so it is kept on every second point (shadeDiv 2) in 60 steps.
import fs from "node:fs"; import zlib from "node:zlib";
const [,, src, out, stepS, strideS = "1", meta, divS = "2"] = process.argv; const step = +stepS, stride = +strideS, div = +divS;
const b = fs.readFileSync(src); const nx = b.readUInt32LE(0), ny = b.readUInt32LE(4), n0 = b.readUInt32LE(8); const f = new Float32Array(b.buffer.slice(b.byteOffset + 12, b.byteOffset + b.length));
const fr = []; for (let k = 0; k < n0; k += stride) fr.push(k); const nf = fr.length, N = nx * ny, planes = [], heads = [];
const sx = Math.floor((nx - 1) / div) + 1, sy = Math.floor((ny - 1) / div) + 1;
const zz = (v) => (v << 1) ^ (v >> 31);
for (let c = 0; c < 6; c++) { let a = null, a2 = null; const P = c < 3, w = P ? nx : sx, h = P ? ny : sy, M = w * h, q = P ? 1 / step : 60;
  for (const k of fr) { const v = new Int32Array(M), F = (i) => f[(k * N + i) * 6 + c];
    if (P || div === 1) for (let i = 0; i < M; i++) v[i] = Math.round(F(i) * q);
    else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x * (nx - 1) / (w - 1), Y = y * (ny - 1) / (h - 1); let s = 0, W = 0; for (let j = Math.max(0, Math.ceil(Y - div)); j <= Math.min(ny - 1, Y + div); j++) for (let i = Math.max(0, Math.ceil(X - div)); i <= Math.min(nx - 1, X + div); i++) { const g = (1 - Math.abs(i - X) / (div + .01)) * (1 - Math.abs(j - Y) / (div + .01)); s += F(j * nx + i) * g; W += g; } v[y * w + x] = Math.round(s / W * q); }
    let best = null, bs = Infinity, bm = 0;
    for (let m = 0; m < 9; m++) { const T = m % 3, S = Math.floor(m / 3); if ((T >= 1 && !a) || (T === 2 && !a2)) continue;
      const d = new Int32Array(M); for (let i = 0; i < M; i++) d[i] = T === 0 ? v[i] : T === 1 ? v[i] - a[i] : v[i] - 2 * a[i] + a2[i];
      const r = new Int32Array(M); let s = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, L = x ? d[i - 1] : 0, U = y ? d[i - w] : 0, D = x && y ? d[i - w - 1] : 0;
        const p = !x ? U : !y ? L : S === 0 ? L + U - D : S === 1 ? (L + U) >> 1 : x > 1 && y > 1 ? L + U - D + ((L - d[i - 2] - (d[i - w - 1] - d[i - w - 2])) >> 1) : L + U - D; r[i] = zz(d[i] - p); s += Math.log2(1 + r[i]); }
      if (s < bs) { bs = s; best = r; bm = m; } }
    heads.push(bm); planes.push([c, best]); a2 = a; a = v; } }
const hd = Buffer.alloc(20); hd.writeUInt32LE(nx, 0); hd.writeUInt32LE(ny, 4); hd.writeUInt32LE(nf, 8); hd.writeFloatLE(step, 12); hd.writeUInt32LE(div, 16); 
const lo = planes.map(([, r]) => Uint8Array.from(r, (v) => v & 255)), hi = planes.filter(([c]) => c < 3).map(([, r]) => Uint8Array.from(r, (v) => { if (v > 65535) throw Error("range"); return v >> 8; }));
const uv = Buffer.from(new Float32Array(meta ? JSON.parse(fs.readFileSync(meta)) : [0, 1, 0, 1]).buffer);
const raw = Buffer.concat([hd, uv, Uint8Array.from(heads), ...lo, ...hi]); const z = zlib.gzipSync(raw, { level: 9 }); fs.writeFileSync(out, z);
console.log(out.split("/").pop(), nx, ny, nf, (z.length / 1024).toFixed(0) + " KB", (z.length / N / nf).toFixed(2) + " B/vert");
