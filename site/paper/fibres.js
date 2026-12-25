// Pulp: short fibres (red) and the cloudy formation seen against light (green). Returns rgba bytes, bottom row first.
export function fibres(n = 1024) {
  const cv = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: n, height: n }) : new OffscreenCanvas(n, n), g = cv.getContext("2d", { willReadFrequently: true });
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#808080"; g.fillRect(0, 0, n, n); g.lineCap = "round";
  for (let i = 0; i < 5200; i++) {
    const x = R() * n, y = R() * n, a = R() * 6.283, l = 8 + R() * R() * 46, b = (R() - 0.5) * 1.6;
    const long = R() < 0.045;
    g.strokeStyle = R() < 0.5 ? `rgba(255,255,255,${long ? 0.5 : 0.1 + R() * 0.16})` : `rgba(0,0,0,${long ? 0.34 : 0.08 + R() * 0.15})`;
    g.lineWidth = long ? 1.1 : 0.6 + R() * 1.2;
    for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) {
      const X = x + ox, Y = y + oy; if (X < -60 || Y < -60 || X > n + 60 || Y > n + 60) continue;
      g.beginPath(); g.moveTo(X, Y);
      g.quadraticCurveTo(X + Math.cos(a + b) * l * 0.5, Y + Math.sin(a + b) * l * 0.5, X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke();
    }
  }
  const d = g.getImageData(0, 0, n, n).data;
  const oct = [[8, 0.42], [21, 0.3], [55, 0.18], [120, 0.1]].map(([k, w]) => ({ k, w, v: Float32Array.from({ length: k * k }, R) }));
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (const { k, w, v: t } of oct) {
      const fx = (x / n) * k, fy = (y / n) * k, ix = fx | 0, iy = fy | 0, ax = sm(fx - ix), ay = sm(fy - iy), jx = (ix + 1) % k, jy = (iy + 1) % k;
      v += w * ((t[iy * k + ix] * (1 - ax) + t[iy * k + jx] * ax) * (1 - ay) + (t[jy * k + ix] * (1 - ax) + t[jy * k + jx] * ax) * ay);
    }
    d[(y * n + x) * 4 + 1] = v * 255;
  }
  return new Uint8Array(d.buffer);
}
