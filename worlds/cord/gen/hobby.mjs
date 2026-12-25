// John Hobby's curve through points, as Metafont draws letters: smooth, round, and it takes a direction where a letter needs one.
// Knots: [x, y, angle in degrees or null, extra]. Returns samples [x, y, extra of the knot span].
export function hobby(K, per = 40) {
  const out = []; let a = 0;
  while (a < K.length - 1) { let b = a + 1; while (b < K.length - 1 && K[b][2] == null) b++; seg(K.slice(a, b + 1), per, out); a = b; }
  const e = K.at(-1); out.push([e[0], e[1], K.at(-2)[3]]); return out;
}
const wrap = (v) => { while (v > Math.PI) v -= 2 * Math.PI; while (v <= -Math.PI) v += 2 * Math.PI; return v; }, R = Math.PI / 180;
function seg(z, per, out) {
  const n = z.length - 1, d = [], c = [], psi = Array(n + 1).fill(0); for (let k = 0; k < n; k++) { d[k] = Math.hypot(z[k + 1][0] - z[k][0], z[k + 1][1] - z[k][1]); c[k] = Math.atan2(z[k + 1][1] - z[k][1], z[k + 1][0] - z[k][0]); } for (let k = 1; k < n; k++) psi[k] = wrap(c[k] - c[k - 1]);
  const A = Array.from({ length: n + 1 }, () => [0, 1, 0, 0]);
  A[0] = z[0][2] != null ? [0, 1, 0, wrap(z[0][2] * R - c[0])] : [0, 1, 1, -psi[1]]; A[n] = z[n][2] != null ? [0, 1, 0, wrap(z[n][2] * R - c[n - 1])] : [1, 1, 0, 0];
  for (let k = 1; k < n; k++) A[k] = [1 / d[k - 1], 2 / d[k - 1] + 2 / d[k], 1 / d[k], -(2 / d[k - 1]) * psi[k] - (1 / d[k]) * psi[k + 1]];
  for (let k = 1; k <= n; k++) { const m = A[k][0] / A[k - 1][1]; A[k][1] -= m * A[k - 1][2]; A[k][3] -= m * A[k - 1][3]; } const th = Array(n + 1); th[n] = A[n][3] / A[n][1]; for (let k = n - 1; k >= 0; k--) th[k] = (A[k][3] - A[k][2] * th[k + 1]) / A[k][1];
  for (let k = 0; k < n; k++) { const t = th[k], f = k === n - 1 ? -th[n] : -psi[k + 1] - th[k + 1], rho = (t, f) => { const a = Math.SQRT2 * (Math.sin(t) - Math.sin(f) / 16) * (Math.sin(f) - Math.sin(t) / 16) * (Math.cos(t) - Math.cos(f)); return (2 + a) / (1 + 0.5 * (Math.sqrt(5) - 1) * Math.cos(t) + 0.5 * (3 - Math.sqrt(5)) * Math.cos(f)); };
    const r = (rho(t, f) * d[k]) / 3, s = (rho(f, t) * d[k]) / 3, p0 = z[k], p3 = z[k + 1], p1 = [p0[0] + r * Math.cos(c[k] + t), p0[1] + r * Math.sin(c[k] + t)], p2 = [p3[0] - s * Math.cos(c[k] - f), p3[1] - s * Math.sin(c[k] - f)];
    for (let i = 0; i < per; i++) { const u = i / per, v = 1 - u; out.push([v ** 3 * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u ** 3 * p3[0], v ** 3 * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u ** 3 * p3[1], p0[3]]); } }
}
