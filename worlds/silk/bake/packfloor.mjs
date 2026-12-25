// node packfloor.mjs out.bin a.f32 b.f32 ... : 8-bit occlusion maps of the ground, one after the other
import fs from "node:fs"; import zlib from "node:zlib"; const [, , out, ...src] = process.argv; const parts = [];
for (const f of src) { const b = fs.readFileSync(f), res = b.readUInt32LE(0), n = b.readUInt32LE(4), N = res * res, v = new Float32Array(b.buffer.slice(b.byteOffset + 20, b.byteOffset + b.length)); let prev = new Uint8Array(N); const o = new Uint8Array(N * n);
  for (let k = 0; k < n; k++) { const q = Uint8Array.from({ length: N }, (_, i) => Math.round(Math.min(1, v[k * N + i]) * 255)); for (let i = 0; i < N; i++) o[k * N + i] = q[i] - prev[i]; prev = q; } parts.push(b.subarray(0, 20), Buffer.from(o)); }
const z = zlib.gzipSync(Buffer.concat(parts), { level: 9 }); fs.writeFileSync(out, z); console.log(out, (z.length / 1024).toFixed(0) + " KB");
