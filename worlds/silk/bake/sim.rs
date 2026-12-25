// Offline cloth for the silk world. No crates. rustc -C opt-level=3 -C target-cpu=native sim.rs
// Method: XPBD with small steps (as in Ten Minute Physics 14/15, MIT), with aerodynamic drag, particle self-collision,
// signed-distance solids, and ray-traced occlusion and light-through per vertex.
use std::fs; use std::io::Write; use std::env;
type V = [f32; 3];
fn sub(a: V, b: V) -> V { [a[0]-b[0], a[1]-b[1], a[2]-b[2]] }
fn sub3(a: V, b: V) -> V { sub(a, b) }
fn add(a: V, b: V) -> V { [a[0]+b[0], a[1]+b[1], a[2]+b[2]] }
fn mul(a: V, s: f32) -> V { [a[0]*s, a[1]*s, a[2]*s] }
fn dot(a: V, b: V) -> f32 { a[0]*b[0]+a[1]*b[1]+a[2]*b[2] }
fn cross(a: V, b: V) -> V { [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]] }
fn len(a: V) -> f32 { dot(a, a).sqrt() }
fn norm(a: V) -> V { let l = len(a).max(1e-9); mul(a, 1.0/l) }
fn lerp(a: f32, b: f32, t: f32) -> f32 { a + (b-a)*t }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = ((x-a)/(b-a)).clamp(0.0, 1.0); t*t*(3.0-2.0*t) }
struct Rng(u32);
impl Rng { fn f(&mut self) -> f32 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 17; self.0 ^= self.0 << 5; (self.0 >> 8) as f32 / 16777216.0 } }
fn hash3(x: i32, y: i32, z: i32) -> f32 { let mut h = (x.wrapping_mul(374761393)).wrapping_add(y.wrapping_mul(668265263)).wrapping_add(z.wrapping_mul(2147483647)) as u32; h = (h ^ (h >> 13)).wrapping_mul(1274126177); h ^= h >> 16; (h & 0xffffff) as f32 / 16777215.0 }
fn noise(p: V) -> f32 { let i = [p[0].floor(), p[1].floor(), p[2].floor()]; let f = [p[0]-i[0], p[1]-i[1], p[2]-i[2]]; let u = [f[0]*f[0]*(3.0-2.0*f[0]), f[1]*f[1]*(3.0-2.0*f[1]), f[2]*f[2]*(3.0-2.0*f[2])];
  let mut s = 0.0; for a in 0..2 { for b in 0..2 { for c in 0..2 { let w = (if a==1 {u[0]} else {1.0-u[0]})*(if b==1 {u[1]} else {1.0-u[1]})*(if c==1 {u[2]} else {1.0-u[2]}); s += w*hash3(i[0] as i32+a, i[1] as i32+b, i[2] as i32+c); } } } s*2.0-1.0 }

struct Cloth { nx: usize, ny: usize, w: f32, h: f32, p: Vec<V>, q: Vec<V>, v: Vec<V>, im: Vec<f32>, n: Vec<V>, stretch: f32, shear: f32, bend: f32, thick: f32, pairs: Vec<(u32, u32)>, rest: f32, rx: f32, ry: f32, rows: Vec<f32>, calm: f32 }
#[inline(always)]
unsafe fn solve(p: *mut V, im: *const f32, i: usize, j: usize, l0: f32, a: f32) {
  let (wi, wj) = (*im.add(i), *im.add(j)); let w = wi + wj; if w == 0.0 { return; }
  let (pi, pj) = (&mut *p.add(i), &mut *p.add(j)); let d = [pi[0]-pj[0], pi[1]-pj[1], pi[2]-pj[2]]; let l = (d[0]*d[0]+d[1]*d[1]+d[2]*d[2]).sqrt().max(1e-7);
  let f = (l0 - l)/(l*(w + a)); let (fi, fj) = (f*wi, f*wj);
  pi[0] += d[0]*fi; pi[1] += d[1]*fi; pi[2] += d[2]*fi; pj[0] -= d[0]*fj; pj[1] -= d[1]*fj; pj[2] -= d[2]*fj;
}
impl Cloth {
  fn new(nx: usize, ny: usize, w: f32, h: f32, place: impl Fn(f32, f32) -> V) -> Self { let mut p = vec![]; for j in 0..ny { for i in 0..nx { p.push(place(i as f32/(nx-1) as f32, j as f32/(ny-1) as f32)); } }
    let n = nx*ny; let dx = w/(nx-1) as f32; Cloth { nx, ny, w, h, q: p.clone(), v: vec![[0.0; 3]; n], im: vec![1.0; n], n: vec![[0.0,0.0,1.0]; n], p, stretch: 0.0, shear: 2e-6, bend: 3e-5, thick: dx*0.9, pairs: vec![], rest: 1.0, rx: 1.0, ry: 1.0, rows: vec![1.0; ny], calm: 0.0 } }
  fn normals(&mut self) { let (nx, ny) = (self.nx, self.ny); for j in 0..ny { for i in 0..nx { let a = self.p[j*nx+(i+1).min(nx-1)]; let b = self.p[j*nx+i.max(1)-1]; let c = self.p[(j+1).min(ny-1)*nx+i]; let d = self.p[(j.max(1)-1)*nx+i]; self.n[j*nx+i] = norm(cross(sub(d, c), sub(a, b))); } } } // v runs downwards; front faces +z
  fn find_pairs(&mut self, margin: f32) { let r = self.thick + margin; let inv = 1.0/r; let n = self.p.len(); let ts = (n*2).next_power_of_two(); let key = |x: i32, y: i32, z: i32| -> usize { ((x.wrapping_mul(92837111)) ^ (y.wrapping_mul(689287499)) ^ (z.wrapping_mul(283923481))) as u32 as usize & (ts-1) };
    let mut st = vec![0u32; ts+1]; let cell = |p: &V| ((p[0]*inv).floor() as i32, (p[1]*inv).floor() as i32, (p[2]*inv).floor() as i32);
    for p in &self.p { let c = cell(p); st[key(c.0, c.1, c.2)] += 1; } let mut s = 0; for x in st.iter_mut() { s += *x; *x = s; } let mut e = vec![0u32; n];
    for (i, p) in self.p.iter().enumerate() { let c = cell(p); let k = key(c.0, c.1, c.2); st[k] -= 1; e[st[k] as usize] = i as u32; }
    self.pairs.clear(); let r2 = r*r; let nx = self.nx as i32;
    for (i, p) in self.p.iter().enumerate() { let c = cell(p); let mut seen = [usize::MAX; 27]; let mut ns = 0; for a in -1..2 { for b in -1..2 { for g in -1..2 { let k = key(c.0+a, c.1+b, c.2+g); if seen[..ns].contains(&k) { continue; } seen[ns] = k; ns += 1; for t in st[k]..st[k+1] { let j = e[t as usize] as usize; if j <= i { continue; } let (di, dj) = ((i as i32 % nx - j as i32 % nx).abs(), (i as i32 / nx - j as i32 / nx).abs()); if di <= 2 && dj <= 2 { continue; } let d = sub(*p, self.p[j]); if dot(d, d) < r2 { self.pairs.push((i as u32, j as u32)); } } } } } }
  }
  // wind(p) is air velocity; collide moves p out of solids and may edit q for friction
  fn step(&mut self, dt: f32, subn: usize, g: V, drag: f32, air: f32, selfc: bool, wind: &dyn Fn(V) -> V, collide: &dyn Fn(&mut V, &mut V)) {
    let (nx, ny) = (self.nx, self.ny); let n = nx*ny; let h = dt/subn as f32; let ih2 = 1.0/(h*h); let r = self.rest; let (dx, dy) = (r*self.rx*self.w/(nx-1) as f32, r*self.ry*self.h/(ny-1) as f32); let keep = (1.0-drag*h).max(0.0);
    let vmax = 0.35*dx/h;
    if selfc { self.find_pairs(dx*0.7); }
    for s in 0..subn {
      if s % 4 == 0 { self.normals(); }
      if selfc && s > 0 && s % 8 == 0 { self.find_pairs(dx*0.7); }
      for i in 0..n { if self.im[i] == 0.0 { continue; } let p = self.p[i]; let mut v = self.v[i]; v = mul(v, keep); v = add(v, mul(g, h));
        if air > 0.0 { let w = wind(p); let nn = self.n[i]; let rel = dot(sub(w, v), nn); v = add(v, mul(nn, (rel*air*h).clamp(-rel.abs(), rel.abs()))); }
        let l = len(v); if l > vmax { v = mul(v, vmax/l); }
        self.q[i] = p; self.p[i] = add(p, mul(v, h)); self.v[i] = v; }
      let (a, sh, b) = (self.stretch*ih2, self.shear*ih2, self.bend*ih2);
      unsafe { let p = self.p.as_mut_ptr(); let im = self.im.as_ptr();
        for j in 0..ny { let dx = dx*self.rows[j]; let dg = (dx*dx+dy*dy).sqrt(); for i in 0..nx { let k = j*nx+i;
          if j+1 < ny { solve(p, im, k, k+nx, dy, a); } if i+1 < nx { solve(p, im, k, k+1, dx, a); }
          if i+1 < nx && j+1 < ny { solve(p, im, k, k+nx+1, dg, sh); solve(p, im, k+1, k+nx, dg, sh); }
          if i+2 < nx { solve(p, im, k, k+2, 2.0*dx, b); } if j+2 < ny { solve(p, im, k, k+2*nx, 2.0*dy, b); }
          if i+5 < nx { solve(p, im, k, k+5, 5.0*dx, b*6.0); } if j+5 < ny { solve(p, im, k, k+5*nx, 5.0*dy, b*6.0); }
        } }
        if selfc { let t = self.thick; for &(i, j) in &self.pairs { let (i, j) = (i as usize, j as usize); let d = sub(*p.add(i), *p.add(j)); let l2 = dot(d, d); if l2 < t*t { let l = l2.sqrt().max(1e-6); let w = *im.add(i) + *im.add(j); if w == 0.0 { continue; } let c = mul(d, (t-l)/(l*w)); 
            let (pi, pj) = (&mut *p.add(i), &mut *p.add(j)); *pi = add(*pi, mul(c, *im.add(i))); *pj = sub(*pj, mul(c, *im.add(j)));
            // layers that were pressed into each other come apart quietly: what exceeds a slow separation adds no speed
            if self.calm > 0.0 { let k = (1.0-self.calm*h/(t-l)).max(0.0); self.q[i] = add(self.q[i], mul(c, *im.add(i)*k)); self.q[j] = sub(self.q[j], mul(c, *im.add(j)*k)); }
            // friction between layers
            let (qi, qj) = (self.q[i], self.q[j]); let vi = sub(*pi, qi); let vj = sub(*pj, qj); let av = mul(add(vi, vj), 0.5); self.q[i] = sub(qi, mul(sub(av, vi), 0.12)); self.q[j] = sub(qj, mul(sub(av, vj), 0.12)); } } }
      }
      for i in 0..n { if self.im[i] == 0.0 { continue; } collide(&mut self.p[i], &mut self.q[i]); self.v[i] = mul(sub(self.p[i], self.q[i]), 1.0/h); }
    }
  }
}
#[derive(Clone, Copy)] struct Ptr<T>(*mut T); unsafe impl<T> Send for Ptr<T> {} unsafe impl<T> Sync for Ptr<T> {} impl<T> Ptr<T> { fn g(&self) -> *mut T { self.0 } }
type Wind<'a> = &'a (dyn Fn(V) -> V + Sync); type Hit<'a> = &'a (dyn Fn(&mut V, &mut V) + Sync);
impl Cloth {
  // The same solver on several threads, for the big sheets without self-collision: rows are split into bands, even bands first, then odd ones.
  fn pstep(&mut self, dt: f32, subn: usize, g: V, drag: f32, air: f32, wind: Wind, collide: Hit) {
    let nt = 10usize; let (nx, ny) = (self.nx, self.ny); let h = dt/subn as f32; let ih2 = 1.0/(h*h); let r = self.rest; let (dx0, dy) = (r*self.rx*self.w/(nx-1) as f32, r*self.ry*self.h/(ny-1) as f32); let keep = (1.0-drag*h).max(0.0); let vmax = 0.35*dx0/h;
    let (a, sh, b) = (self.stretch*ih2, self.shear*ih2, self.bend*ih2); let bands = 2*nt; let row = |k: usize| k*ny/bands; let bar = std::sync::Barrier::new(nt);
    let (pp, qp, vp, np) = (Ptr(self.p.as_mut_ptr()), Ptr(self.q.as_mut_ptr()), Ptr(self.v.as_mut_ptr()), Ptr(self.n.as_mut_ptr())); let im = &self.im[..]; let rows = &self.rows[..]; let bar = &bar;
    std::thread::scope(|s| { for th in 0..nt { s.spawn(move || unsafe { let (p, q, v, n) = (pp.g(), qp.g(), vp.g(), np.g()); let (y0, y1) = (row(2*th), row(2*th+2)); let imp = im.as_ptr();
      for s in 0..subn {
        if air > 0.0 && s % 4 == 0 { for j in y0..y1 { for i in 0..nx { let e = |i: usize, j: usize| *p.add(j*nx+i); *n.add(j*nx+i) = norm(cross(sub(e(i, j.max(1)-1), e(i, (j+1).min(ny-1))), sub(e((i+1).min(nx-1), j), e(i.max(1)-1, j)))); } } bar.wait(); }
        for i in y0*nx..y1*nx { if im[i] == 0.0 { continue; } let o = *p.add(i); let mut w = mul(*v.add(i), keep); w = add(w, mul(g, h)); if air > 0.0 { let nn = *n.add(i); let rel = dot(sub(wind(o), w), nn); w = add(w, mul(nn, (rel*air*h).clamp(-rel.abs(), rel.abs()))); } let l = len(w); if l > vmax { w = mul(w, vmax/l); } *q.add(i) = o; *p.add(i) = add(o, mul(w, h)); *v.add(i) = w; }
        bar.wait();
        for half in 0..2 { for j in row(2*th+half)..row(2*th+half+1) { let dx = dx0*rows[j]; let dg = (dx*dx+dy*dy).sqrt(); for i in 0..nx { let k = j*nx+i;
          if j+1 < ny { solve(p, imp, k, k+nx, dy, a); } if i+1 < nx { solve(p, imp, k, k+1, dx, a); }
          if i+1 < nx && j+1 < ny { solve(p, imp, k, k+nx+1, dg, sh); solve(p, imp, k+1, k+nx, dg, sh); }
          if i+2 < nx { solve(p, imp, k, k+2, 2.0*dx, b); } if j+2 < ny { solve(p, imp, k, k+2*nx, 2.0*dy, b); }
          if i+5 < nx { solve(p, imp, k, k+5, 5.0*dx, b*6.0); } if j+5 < ny { solve(p, imp, k, k+5*nx, 5.0*dy, b*6.0); } } } bar.wait(); }
        for i in y0*nx..y1*nx { if im[i] == 0.0 { continue; } collide(&mut *p.add(i), &mut *q.add(i)); *v.add(i) = mul(sub(*p.add(i), *q.add(i)), 1.0/h); }
        bar.wait(); } }); } }); }
}
// Uniform cubic B-spline of a control grid, the same surface the GPU draws.
fn bspl(f: f32) -> [f32; 4] { let g = 1.0-f; [g*g*g/6.0, (3.0*f*f*f-6.0*f*f+4.0)/6.0, (3.0*g*g*g-6.0*g*g+4.0)/6.0, f*f*f/6.0] }
fn at(p: &[V], nx: i32, ny: i32, i: i32, j: i32) -> V { let (ci, cj) = (i.clamp(0, nx-1), j.clamp(0, ny-1)); let a = p[(cj*nx+ci) as usize]; if ci == i && cj == j { return a; } let (mi, mj) = ((2*ci-i).clamp(0, nx-1), (2*cj-j).clamp(0, ny-1)); sub(mul(a, 2.0), p[(mj*nx+mi) as usize]) }
fn eval(p: &[V], nx: usize, ny: usize, u: f32, v: f32) -> V { let (x, y) = (u*(nx-1) as f32, v*(ny-1) as f32); let (i, j) = (x.floor().min((nx-2) as f32), y.floor().min((ny-2) as f32)); let (a, b) = (bspl(x-i), bspl(y-j)); let mut o = [0.0; 3]; for r in 0..4 { for c in 0..4 { o = add(o, mul(at(p, nx as i32, ny as i32, i as i32+c as i32-1, j as i32+r as i32-1), a[c]*b[r])); } } o }

// ---- occlusion ----
struct Bvh { nodes: Vec<(V, V, u32, u32)>, tris: Vec<[V; 3]> }
impl Bvh { fn new(mut t: Vec<[V; 3]>) -> Self { let mut nodes = vec![]; let n = t.len(); fn rec(t: &mut [[V; 3]], off: usize, nodes: &mut Vec<(V, V, u32, u32)>) -> u32 { let mut lo = [1e9; 3]; let mut hi = [-1e9; 3]; for q in t.iter() { for v in q { for a in 0..3 { lo[a] = v[a].min(lo[a]); hi[a] = v[a].max(hi[a]); } } } let id = nodes.len(); nodes.push((lo, hi, off as u32, t.len() as u32)); if t.len() > 6 { let e = sub(hi, lo); let a = if e[0] > e[1] && e[0] > e[2] {0} else if e[1] > e[2] {1} else {2}; let m = t.len()/2; t.select_nth_unstable_by(m, |x, y| (x[0][a]+x[1][a]+x[2][a]).partial_cmp(&(y[0][a]+y[1][a]+y[2][a])).unwrap()); let (l, r) = t.split_at_mut(m); rec(l, off, nodes); let rr = rec(r, off+m, nodes); nodes[id].2 = rr; nodes[id].3 = 0; } id as u32 } if n > 0 { rec(&mut t, 0, &mut nodes); } Bvh { nodes, tris: t } }
  // count = false: nearest hit distance; count = true: number of crossings
  fn ray(&self, o: V, d: V, tmax: f32, count: bool) -> (f32, u32) { let inv = [1.0/d[0], 1.0/d[1], 1.0/d[2]]; let mut st = [0u32; 64]; let mut sp = 1; let mut best = tmax; let mut c = 0; while sp > 0 { sp -= 1; let id = st[sp] as usize; let nd = &self.nodes[id]; let (mut a, mut b) = (0.0f32, best); for k in 0..3 { let t1 = (nd.0[k]-o[k])*inv[k]; let t2 = (nd.1[k]-o[k])*inv[k]; a = a.max(t1.min(t2)); b = b.min(t1.max(t2)); } if a > b { continue; }
      if nd.3 == 0 { st[sp] = id as u32+1; st[sp+1] = nd.2; sp += 2; } else { for t in &self.tris[nd.2 as usize..(nd.2+nd.3) as usize] { let e1 = sub(t[1], t[0]); let e2 = sub(t[2], t[0]); let p = cross(d, e2); let det = dot(e1, p); if det.abs() < 1e-12 { continue; } let iv = 1.0/det; let s = sub(o, t[0]); let u = dot(s, p)*iv; if u < 0.0 || u > 1.0 { continue; } let q = cross(s, e1); let v = dot(d, q)*iv; if v < 0.0 || u+v > 1.0 { continue; } let tt = dot(e2, q)*iv; if tt > 0.0 && tt < best { if count { c += 1; } else { best = tt; } } } } } (best, c) } }
type Sdf<'a> = &'a (dyn Fn(V) -> f32 + Sync);
struct Scene<'a> { floor: Option<f32>, solid: Option<Sdf<'a>>, back: V, reach: f32 }
fn march(s: Sdf, o: V, d: V, tmax: f32) -> f32 { let mut t = 0.03; for _ in 0..32 { let h = s(add(o, mul(d, t))); if h < 0.004 { return t; } t += h.max(0.008); if t > tmax { break; } } tmax }
fn bake(p: &[V], nx: usize, ny: usize, sc: &Scene, rays: usize) -> Vec<[f32; 3]> { // front ao, back ao, light through from sc.back
  let mut t = vec![]; let (mx, my) = ((nx*2-1).min(nx*2), ny*2-1); let mut m = vec![[0.0; 3]; mx*my]; for j in 0..my { for i in 0..mx { m[j*mx+i] = eval(p, nx, ny, i as f32/(mx-1) as f32, j as f32/(my-1) as f32); } }
  for j in 0..my-1 { for i in 0..mx-1 { let k = j*mx+i; t.push([m[k], m[k+mx], m[k+1]]); t.push([m[k+1], m[k+mx], m[k+mx+1]]); } }
  let b = Bvh::new(t); let n = nx*ny; let mut out = vec![[0.0f32; 3]; n]; let nth = 14; let ch = n.div_ceil(nth); let (b, m) = (&b, &m);
  std::thread::scope(|s| { for (c, o) in out.chunks_mut(ch).enumerate() { s.spawn(move || { let mut r = Rng(12345+c as u32*7919); for (e, x) in o.iter_mut().enumerate() { let k = c*ch+e; let (i, j) = (k%nx*2, k/nx*2); let g = |a: usize, b: usize| m[b*mx+a]; let nr = norm(cross(sub(g(i, j.max(1)-1), g(i, (j+1).min(my-1))), sub(g((i+1).min(mx-1), j), g(i.max(1)-1, j)))); let pt = g(i, j);
      for side in 0..2 { let nn = if side == 0 { nr } else { mul(nr, -1.0) }; let o = add(pt, mul(nn, 0.012)); let mut vis = 0.0; for _ in 0..rays { let (a, z) = (r.f()*6.2831853, r.f()*2.0-1.0); let q = (1.0-z*z).max(0.0).sqrt(); let d = norm(add(nn, mul([q*a.cos(), q*a.sin(), z], 0.999))); let mut h = b.ray(o, d, sc.reach, false).0; if let Some(so) = sc.solid { h = h.min(march(so, o, d, sc.reach)); } if let Some(f) = sc.floor { if d[1] < 0.0 { let tt = (o[1]-f)/(-d[1]); if tt < h { h = sc.reach*(0.35+0.65*(tt/sc.reach).clamp(0.0, 1.0)).max(h.min(0.0)); } } } let q = (h/sc.reach).min(1.0); vis += q.sqrt(); } x[side] = vis/rays as f32; }
      // light through: from behind, soft lamp
      let mut tr = 0.0; let nb = if dot(nr, sc.back) > 0.0 { nr } else { mul(nr, -1.0) }; for _ in 0..12 { let d = norm(add(sc.back, mul([r.f()-0.5, r.f()-0.5, r.f()-0.5], 0.35))); let o = add(pt, mul(nb, 0.012)); if let Some(so) = sc.solid { if march(so, o, d, 6.0) < 6.0 { continue; } } let c = b.ray(o, d, 30.0, true).1; tr += 0.42f32.powi(c as i32); } x[2] = tr/12.0; } }); } });
  // one light blur over the grid to remove ray noise
  for _ in 0..2 { let s = out.clone(); for j in 0..ny { for i in 0..nx { let mut a = [0.0; 3]; let mut w = 0.0; for dj in -1i32..2 { for di in -1i32..2 { let (x, y) = (i as i32+di, j as i32+dj); if x < 0 || y < 0 || x >= nx as i32 || y >= ny as i32 { continue; } let g = if di == 0 { 2.0 } else { 1.0 } * if dj == 0 { 2.0 } else { 1.0 }; let q = s[(y*nx as i32+x) as usize]; a = add(a, mul(q, g)); w += g; } } out[j*nx+i] = mul(a, 1.0/w); } } }
  out }
// occlusion of the floor around a cloth, seen from the floor: square map centred at c
fn bake_floor(p: &[V], nx: usize, ny: usize, res: usize, c: [f32; 2], size: f32, y: f32, solid: Option<Sdf>) -> Vec<f32> { let mut t = vec![]; for j in 0..ny-1 { for i in 0..nx-1 { let k = j*nx+i; t.push([p[k], p[k+nx], p[k+1]]); t.push([p[k+1], p[k+nx], p[k+nx+1]]); } } let b = Bvh::new(t); let b = &b; let mut out = vec![0.0f32; res*res]; let ch = (res*res).div_ceil(14);
  std::thread::scope(|s| { for (k, o) in out.chunks_mut(ch).enumerate() { s.spawn(move || { let mut r = Rng(777+k as u32*31); for (e, x) in o.iter_mut().enumerate() { let id = k*ch+e; let pt = [c[0]+((id%res) as f32+0.5)/res as f32*size-size/2.0, y+0.004, c[1]+((id/res) as f32+0.5)/res as f32*size-size/2.0]; let mut v = 0.0; for _ in 0..160 { let (a, z) = (r.f()*6.2831853, r.f()*2.0-1.0); let q = (1.0-z*z).max(0.0).sqrt(); let d = norm(add([0.0, 1.0, 0.0], mul([q*a.cos(), z, q*a.sin()], 0.999))); let mut h = b.ray(pt, d, 3.0, false).0; if let Some(so) = solid { h = h.min(march(so, pt, d, 3.0)); } v += (h/3.0).min(1.0).sqrt(); } *x = v/160.0; } }); } });
  let mut o2 = out.clone(); for _ in 0..2 { let s = o2.clone(); for j in 0..res { for i in 0..res { let mut a = 0.0; let mut w = 0.0; for dj in -1i32..2 { for di in -1i32..2 { let (x, y) = (i as i32+di, j as i32+dj); if x < 0 || y < 0 || x >= res as i32 || y >= res as i32 { continue; } let g = if di == 0 { 2.0 } else { 1.0 } * if dj == 0 { 2.0 } else { 1.0 }; a += s[y as usize*res+x as usize]*g; w += g; } } o2[j*res+i] = a/w; } } } o2 }

fn save(name: &str, nx: usize, ny: usize, frames: &[Vec<V>], ao: &[Vec<[f32; 3]>]) { let mut f = std::io::BufWriter::new(fs::File::create(name).unwrap()); for x in [nx, ny, frames.len()] { f.write_all(&(x as u32).to_le_bytes()).unwrap(); } for (fr, a) in frames.iter().zip(ao) { for (p, q) in fr.iter().zip(a) { for v in p.iter().chain(q.iter()) { f.write_all(&v.to_le_bytes()).unwrap(); } } } println!("{name}: {nx}x{ny} x{}", frames.len()); }
fn save_floor(name: &str, res: usize, c: [f32; 2], size: f32, frames: &[Vec<f32>]) { let mut f = std::io::BufWriter::new(fs::File::create(name).unwrap()); for x in [res, frames.len()] { f.write_all(&(x as u32).to_le_bytes()).unwrap(); } for x in [c[0], c[1], size] { f.write_all(&x.to_le_bytes()).unwrap(); } for fr in frames { for v in fr { f.write_all(&v.to_le_bytes()).unwrap(); } } }
fn load(name: &str) -> (usize, usize, Vec<Vec<V>>) { let b = fs::read(name).unwrap(); let u = |i: usize| u32::from_le_bytes(b[i*4..i*4+4].try_into().unwrap()) as usize; let (nx, ny, n) = (u(0), u(1), u(2)); let g = |i: usize| f32::from_le_bytes(b[i*4..i*4+4].try_into().unwrap()); let mut o = vec![]; let mut k = 3; for _ in 0..n { let mut fr = vec![]; for _ in 0..nx*ny { fr.push([g(k), g(k+1), g(k+2)]); k += 6; } o.push(fr); } (nx, ny, o) }

// ---- the curtain ----
const CW: f32 = 13.8; const CH: f32 = 5.62; const RAIL: f32 = 5.62; const BACK: V = [0.35, 0.30, -0.88];
fn curtain(dir: &str) { let (nx, ny) = (236usize, 98usize); let span = 11.6f32; // hanging width
  let pleats = 17.0f32; let full = span/(nx-1) as f32; let tight = 3.0/(nx-1) as f32; let stretchp = 9.6/(nx-1) as f32;
  // pin x at time t; leading edge is column 0 (left)
  let t_open = 2.8f32; let t_hold = 1.6f32; let t_sweep = 2.7f32; let t0 = 5.0f32;
  let xs = |t: f32| -> Vec<f32> { let mut x: Vec<f32> = (0..nx).map(|i| -span/2.0 + i as f32*full).collect(); if t <= 0.0 { return x; }
    let e = |s: f32| { let s = s.clamp(0.0, 1.0); s*s*s*(s*(s*6.0-15.0)+10.0) };
    let right = 5.8; let lead = lerp(-span/2.0, right-tight*(nx-1) as f32, e(t/t_open)); let k = 0.10; for i in 0..nx { let a = lead + i as f32*tight; let d = a - x[i]; x[i] += 0.5*(d + (d*d+k*k).sqrt()); }
    for i in 0..nx { x[i] = x[i].min(right-(nx-1-i) as f32*tight + 0.45*((nx-1-i) as f32/(nx-1) as f32)*0.0 + 0.0).max(-99.0); }
    let s = t - t_open - t_hold; if s > 0.0 { let l0 = x[0]; let lead = lerp(l0, -17.5, { let q = (s/t_sweep).clamp(0.0, 1.0); q*q*(1.6-0.6*q) }); for i in 0..nx { let a = lead + i as f32*stretchp; let d = x[i]-a; x[i] -= 0.5*(d + (d*d+k*k).sqrt()); } }
    x };
  let zz = |i: usize, sp: f32| -> f32 { // depth of the rail zigzag from the local spacing: keeps the cloth length
    let r = (sp/(CW/(nx-1) as f32)).clamp(0.05, 1.0); let l = CW/pleats; let amp = l*0.5*0.62*(1.0-r*r).max(0.0).sqrt(); amp*(i as f32/(nx-1) as f32*pleats*6.2831853).cos() };
  let x0 = xs(0.0); let mut c = Cloth::new(nx, ny, CW, CH, |u, v| [(u-0.5)*span, RAIL-v*CH, 0.10*(u*pleats*6.2831853).cos()*(1.0-0.3*v) + 0.05*noise([u*9.0, v*3.0, 1.0])]);
  for i in 0..nx { c.im[i] = 0.0; } c.bend = 2.5e-5; c.shear = 4e-6; c.thick = 0.05; c.ry = par("RY", 1.0); // longer than the room is high, so the hem rests on the floor
  let dt = 1.0/60.0; let total = t0 + t_open + t_hold + t_sweep; let n = (total/dt) as usize; let mut fr = vec![]; let every = 6; let keep0 = (t0/dt) as usize;
  let _ = x0; for f in 0..=n { let t = f as f32*dt - t0; if t >= -1e-4 && (f-keep0)%every == 0 { fr.push(c.p.clone()); }
    let xa = xs(t); let xb = xs(t+dt); let sp = |x: &Vec<f32>, i: usize| { let a = i.max(1)-1; let b = (i+1).min(nx-1); (x[b]-x[a])/(b-a) as f32 };
    // pins move in 4 sub-blocks
    for k in 0..5 { let s = (k as f32+1.0)/5.0; for i in 0..nx { let x = lerp(xa[i], xb[i], s); let z = lerp(zz(i, sp(&xa, i)), zz(i, sp(&xb, i)), s); c.p[i] = [x, RAIL, z]; c.q[i] = c.p[i]; }
      let tt = t; c.step(dt/5.0, 5, [0.0, -9.8, 0.0], if t < -1.5 { 2.0 } else { 0.25 }, 1.6, true, &|p| [0.0, 0.0, 0.25*noise([p[0]*0.5+tt*0.7, p[1]*0.4, tt*0.6])], &|p, q| { if p[1] < 0.012 { p[1] = 0.012; for a in [0, 2] { q[a] += (p[a]-q[a])*0.3; } } }); }
    if f % 60 == 0 { let hem = c.p[(ny-1)*nx+nx/2]; eprintln!("curtain {t:.2} hem {:.2} {:.2} {:.2}", hem[0], hem[1], hem[2]); } }
  let sc = Scene { floor: Some(0.0), solid: None, back: norm(BACK), reach: 0.9 }; let ao: Vec<_> = fr.iter().map(|p| bake(p, nx, ny, &sc, 72)).collect(); save(&format!("{dir}/curtain{}.f32", env::var("TAG").unwrap_or_default()), nx, ny, &fr, &ao); }

// ---- letters ----
struct Mask { w: usize, h: usize, d: Vec<f32>, mm: f32 }
fn mask(name: &str, mm: f32) -> Mask { let b = fs::read(name).unwrap(); let mut it = 0; let mut toks = vec![]; while toks.len() < 4 { let s = it; while !b[it].is_ascii_whitespace() { it += 1; } toks.push(String::from_utf8_lossy(&b[s..it]).to_string()); it += 1; } let (w, h): (usize, usize) = (toks[1].parse().unwrap(), toks[2].parse().unwrap()); let px = &b[it..]; let ins: Vec<bool> = px.iter().map(|&v| v > 127).collect();
  let edt = |set: bool| -> Vec<f32> { let inf = 1e12f32; let mut g = vec![0.0f32; w*h]; let line = |f: &[f32]| -> Vec<f32> { let n = f.len(); let mut v = vec![0usize; n]; let mut z = vec![0f32; n+1]; let mut k = 0; z[0] = -1e20; z[1] = 1e20; for q in 1..n { loop { let r = v[k]; let s = ((f[q]+(q*q) as f32)-(f[r]+(r*r) as f32))/(2.0*(q as f32-r as f32)); if s <= z[k] && k > 0 { k -= 1; } else { if s > z[k] { k += 1; } v[k] = q; z[k] = s; z[k+1] = 1e20; break; } } } let mut o = vec![0.0; n]; let mut k = 0; for q in 0..n { while z[k+1] < q as f32 { k += 1; } let d = q as f32-v[k] as f32; o[q] = d*d+f[v[k]]; } o };
    for x in 0..w { let f: Vec<f32> = (0..h).map(|y| if ins[y*w+x] == set { 0.0 } else { inf.min(4e7) }).collect(); let o = line(&f); for y in 0..h { g[y*w+x] = o[y]; } } for y in 0..h { let o = line(&g[y*w..(y+1)*w].to_vec()); g[y*w..(y+1)*w].copy_from_slice(&o); } g.iter().map(|v| v.sqrt()).collect() };
  let a = edt(true); let b2 = edt(false); Mask { w, h, d: a.iter().zip(&b2).map(|(x, y)| (x-y)*mm).collect(), mm } }
impl Mask { fn at(&self, x: f32, y: f32) -> f32 { let (fx, fy) = ((x/self.mm+self.w as f32/2.0).clamp(0.0, self.w as f32-1.01), (self.h as f32/2.0-y/self.mm).clamp(0.0, self.h as f32-1.01)); let (i, j) = (fx as usize, fy as usize); let (a, b) = (fx-i as f32, fy-j as f32); let g = |i: usize, j: usize| self.d[j*self.w+i]; lerp(lerp(g(i, j), g(i+1, j), a), lerp(g(i, j+1), g(i+1, j+1), a), b) } }
fn par(k: &str, d: f32) -> f32 { env::var(k).ok().and_then(|v| v.parse().ok()).unwrap_or(d) }
struct LetterOpt { mask: &'static str, out: &'static str, cy: f32, w: f32, step: f32, scale: f32, half: f32 }
// The name stands behind the hanging folds, comes forward into them, and the band around it is drawn sideways until it is nearly taut.
// A coarse pass finds the big folds, a second one on twice the grid finds the short wrinkles between the letters.
fn letters(dir: &str, o: LetterOpt) { let (hx, hy, fr) = load(&format!("{dir}/hang.f32")); let rest = &fr[0]; let m = mask(&format!("{dir}/{}.pgm", o.mask), 0.0025); let tag = env::var("TAG").unwrap_or_default(); let sc = o.scale; let full = par("FULL", 1.36);
  let u0 = 0.5-o.w/2.0/11.6; let du = o.w/11.6; let ev = |u: f32, v: f32| eval(rest, hx, hy, u0+u*du, v); let flat = |u: f32, v: f32| -> V { [(u0+u*du-0.5)*11.6, RAIL-v*CH, 0.0] };
  // each letter stands at its own depth: runs of ink along x
  let mut runs: Vec<(f32, f32)> = vec![]; { let mut on = false; for x in 0..m.w { let ink = (0..m.h).any(|y| m.d[y*m.w+x] < 0.0); let wx = (x as f32-m.w as f32/2.0)*m.mm; if ink && !on { runs.push((wx, wx)); } if ink { runs.last_mut().unwrap().1 = wx; } on = ink; } }
  let back = [0.13f32, 0.02, 0.09, 0.0, 0.07, 0.01, 0.08, 0.05]; let set = |x: f32| -> f32 { if o.mask != "wide" { return 0.0; } let mut s = 0.0; let mut w = 0.0; for (i, r) in runs.iter().enumerate() { let d = (r.0-x).max(x-r.1).max(0.0); let k = 1.0/(d*d+1e-5); s += k*back[i.min(7)]; w += k; } s/w };
  let depth = par("DEPTH", 0.40)*sc; let round = par("ROUND", 0.05)*sc.sqrt(); let crown = par("CROWN", 0.035)*sc.sqrt(); let wall = par("WALL", -0.22); let pr = par("PRESS", 60.0); let taut = par("TAUT", 1.05); let mu = par("MU", 0.02); let reach = par("REACH", 0.34)*sc; let cy = o.cy; let dt = 1.0/60.0; let mut prev: Option<(usize, usize, Vec<V>)> = None;
  for level in 0..2 { let st = o.step*[2.0, 1.0][level]; let (nx, ny) = ((o.w/st) as usize+1, (CH/st) as usize+1); let mut c = Cloth::new(nx, ny, o.w, CH, ev); let pins = c.p.clone(); if let Some((ax, ay, p)) = &prev { for j in 0..ny { for i in 0..nx { c.p[j*nx+i] = eval(p, *ax, *ay, i as f32/(nx-1) as f32, j as f32/(ny-1) as f32); } } }
    for i in 0..nx { c.im[i] = 0.0; } for j in 0..ny { c.im[j*nx] = 0.0; c.im[j*nx+nx-1] = 0.0; } for k in 0..nx*ny { if c.im[k] == 0.0 { c.p[k] = pins[k]; } } c.q = c.p.clone(); c.rx = full; c.ry = par("RY", 1.0); c.stretch = 1e-7; c.bend = par("BEND", 8e-6)*[1.0, 0.6][level]; c.shear = 3e-6;
    let band = |j: usize| -> f32 { let y = RAIL-CH*j as f32/(ny-1) as f32-cy; let hb = 0.70*o.half; ss(hb+par("UP", 0.95)*sc.sqrt(), hb-0.05, y)*ss(-hb-par("DOWN", 1.0)*sc.sqrt(), -hb+0.05, y) };
    let (n, subn) = if level == 0 { (270, 20) } else { (par("FINE", 90.0) as i32, 30) }; let hh = dt/subn as f32;
    for f in 0..n { let t = if level == 0 { f as f32*dt } else { 9.0 }; let zf = lerp(-0.9, depth, ss(0.2, 2.6, t)); let press = pr*ss(1.0, 2.8, t); let wl = lerp(-0.9, wall, ss(0.8, 2.6, t)); let pull = ss(0.0, 1.6, t); for j in 0..ny { c.rows[j] = lerp(1.0, taut/full, band(j)*pull); }
      let zl = |x: f32| zf - set(x)*depth; let sdf = |p: V, zf: f32| -> f32 { let d2 = m.at(p[0], p[1]-cy) + round; let dz = p[2]-(zf-round) - crown*ss(0.0, 0.13*sc.sqrt(), round-d2); let (a, b) = (d2.max(0.0), dz.max(0.0)); (a*a+b*b).sqrt() + d2.max(dz).min(0.0) - round };
      c.pstep(dt, subn, [0.0, -9.8, 0.0], if t > 3.2 { 7.0 } else { 5.0 }, 0.6, &|_| [0.0; 3], &|p, q| { let z = zl(p[0]); let d = sdf(*p, z) - 0.010; if d < 0.0 { let e = 0.004; let g = norm([sdf([p[0]+e, p[1], p[2]], z)-sdf([p[0]-e, p[1], p[2]], z), sdf([p[0], p[1]+e, p[2]], z)-sdf([p[0], p[1]-e, p[2]], z), sdf([p[0], p[1], p[2]+e], z)-sdf([p[0], p[1], p[2]-e], z) + 1e-6]); *p = sub3(*p, mul(g, d)); for a in 0..3 { q[a] += (p[a]-q[a])*mu; } }
        let k = 1.0 - ss(0.12*sc, reach, m.at(p[0], p[1]-cy)); if k > 0.0 { p[2] -= press*k*hh*hh; } let wl = wl - (1.0-k)*2.5; if p[2] < wl { p[2] = wl; for a in 0..2 { q[a] += (p[a]-q[a])*mu; } } });
      if f % 90 == 0 { eprintln!("letters {level} {t:.1}"); } }
    prev = Some((nx, ny, c.p)); }
  let (nx, ny, mut p) = prev.unwrap(); smooth(&mut p, nx, ny, 0.35, 1); let nyc = (0.965*(ny-1) as f32) as usize+1; p.truncate(nx*nyc); let v1 = (nyc-1) as f32/(ny-1) as f32;
  let scn = Scene { floor: None, solid: None, back: norm(BACK), reach: 0.7 }; let ao = bake(&p, nx, nyc, &scn, 160); let d: Vec<V> = p.iter().enumerate().map(|(k, a)| sub(*a, flat((k%nx) as f32/(nx-1) as f32, (k/nx) as f32/(ny-1) as f32))).collect();
  fs::write(format!("{dir}/{}{tag}.json", o.out), format!("[{},{},{},{}]", u0, u0+du, 0.0, v1)).unwrap(); save(&format!("{dir}/{}{tag}.f32", o.out), nx, nyc, &[d], &[ao]); }

// ---- a hand behind the cloth ----
fn capsule(p: V, a: V, b: V, ra: f32, rb: f32) -> f32 { let (pa, ba) = (sub(p, a), sub(b, a)); let h = (dot(pa, ba)/dot(ba, ba)).clamp(0.0, 1.0); len(sub(pa, mul(ba, h))) - lerp(ra, rb, h) }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = (k-(a-b).abs()).max(0.0)/k; a.min(b) - h*h*k*0.25 }
// A right hand in units of its own length: wrist at the origin, middle fingertip near y = 1, +z towards the cloth. `o` opens the fingers a little and presses the tips.
fn hand_parts(o: f32) -> Vec<(V, V, f32, f32, f32)> { let mut v = vec![]; // a, b, radius a, radius b, blend
  for (bx, by, l, sp, z, r) in [(-0.140f32, 0.485f32, 0.405f32, -0.27f32, 0.112f32, 0.0455f32), (-0.045, 0.515, 0.455, -0.055, 0.125, 0.0470), (0.052, 0.495, 0.415, 0.15, 0.115, 0.0450), (0.150, 0.435, 0.345, 0.32, 0.100, 0.0400)] {
    let sp = sp*(1.0+0.13*o); let dir = [sp.sin(), sp.cos()]; let tip = z + 0.03*o; v.push(([bx*0.40, 0.03, -0.035], [bx, by, 0.004], 0.066, 0.056, 0.055)); // through the palm
    // the finger: straight out of the knuckle, bowed back a touch, the pad pressing forward
    let pt = |t: f32| -> V { let z = 0.004 + (tip-0.004)*t*t*(1.55-0.55*t) - 0.022*(t*3.14159).sin(); [bx+dir[0]*l*t, by+dir[1]*l*t, z] }; let rad = |t: f32| r*(1.13 - 0.17*t + 0.045*(t*9.4).cos()*(1.0-t) + 0.20*ss(0.70, 0.97, t)); let m = 9; for k in 0..m { let (s, t) = (k as f32/m as f32, (k+1) as f32/m as f32); v.push((pt(s), pt(t), rad(s), rad(t), if k == 0 { 0.045 } else { 0.022 })); } }
  let th = |t: f32| -> V { let g = 1.0-t; let (a, b, c) = ([-0.075f32, 0.10f32, -0.01f32], [-0.255, 0.225, 0.03], [-0.385-0.02*o, 0.475-0.01*o, 0.075+0.02*o]); [g*g*a[0]+2.0*g*t*b[0]+t*t*c[0], g*g*a[1]+2.0*g*t*b[1]+t*t*c[1], g*g*a[2]+2.0*g*t*b[2]+t*t*c[2]] };
  for k in 0..8 { let (s, t) = (k as f32/8.0, (k+1) as f32/8.0); let rad = |t: f32| lerp(0.085, 0.0455, ss(0.0, 0.75, t)); v.push((th(s), th(t), rad(s), rad(t), 0.05)); }
  v.push(([0.10, 0.10, -0.01], [0.125, 0.30, 0.0], 0.062, 0.055, 0.06)); v.push(([0.0, 0.05, -0.045], [0.05, -0.9, -0.13], 0.090, 0.128, 0.14)); v.push(([0.05, -0.9, -0.13], [0.05, -1.6, -0.60], 0.128, 0.150, 0.05)); v }
fn hand_sdf(parts: &[(V, V, f32, f32, f32)], p: V) -> f32 { let mut d = 1e9f32; for (a, b, ra, rb, k) in parts { let x = capsule(p, *a, *b, *ra, *rb); d = if d > 1e8 { x } else { smin(d, x, *k) }; } d }
// a distance field sampled once on a grid, so a detailed shape costs the solver no more than a simple one
struct Vox { o: V, s: f32, n: [usize; 3], d: Vec<f32> }
impl Vox { fn new(o: V, hi: V, s: f32, f: &(dyn Fn(V) -> f32 + Sync)) -> Self { let n = [((hi[0]-o[0])/s) as usize+1, ((hi[1]-o[1])/s) as usize+1, ((hi[2]-o[2])/s) as usize+1]; let mut d = vec![0.0f32; n[0]*n[1]*n[2]]; let sl = n[0]*n[1]; let ch = n[2].div_ceil(14)*sl;
    std::thread::scope(|t| { for (c, x) in d.chunks_mut(ch).enumerate() { t.spawn(move || for (e, x) in x.iter_mut().enumerate() { let k = c*ch+e; *x = f([o[0]+(k%n[0]) as f32*s, o[1]+(k/n[0]%n[1]) as f32*s, o[2]+(k/sl) as f32*s]); }); } }); Vox { o, s, n, d } }
  fn at(&self, p: V) -> f32 { let mut i = [0usize; 3]; let mut f = [0.0f32; 3]; for a in 0..3 { let x = ((p[a]-self.o[a])/self.s).clamp(0.0, self.n[a] as f32-1.001); i[a] = x as usize; f[a] = x-i[a] as f32; } let (nx, sl) = (self.n[0], self.n[0]*self.n[1]); let k = i[0]+i[1]*nx+i[2]*sl; let g = |o: usize| self.d[k+o];
    let z = |o: usize| lerp(lerp(g(o), g(o+1), f[0]), lerp(g(o+nx), g(o+nx+1), f[0]), f[1]); lerp(z(0), z(sl), f[2]) }
  fn grad(&self, p: V) -> V { let e = self.s; norm([self.at([p[0]+e, p[1], p[2]])-self.at([p[0]-e, p[1], p[2]]), self.at([p[0], p[1]+e, p[2]])-self.at([p[0], p[1]-e, p[2]]), self.at([p[0], p[1], p[2]+e])-self.at([p[0], p[1], p[2]-e])+1e-6]) } }
const HAND_AT: [f32; 2] = [1.95, 2.72]; const HAND_W: f32 = 4.6;
// The hand comes through the hanging folds. Saved relative to a flat sheet, so the patch can travel with the hand.
fn hand(dir: &str) { let (hx, hy, fr0) = load(&format!("{dir}/hang.f32")); let rest = &fr0[0]; let (nx, ny) = (par("HN", 369.0) as usize, par("HM", 449.0) as usize); let s = par("SIZE", 2.25); let rot = par("ROT", -0.12); let (cr, sr) = (rot.cos(), rot.sin()); let push = par("PUSH", 0.62); let press = par("PRESS", 60.0); let near = par("NEAR", 0.30); let full = par("FULL", 1.36); let dt = 1.0/60.0;
  let u0 = HAND_AT[0]/11.6+0.5-HAND_W/2.0/11.6; let du = HAND_W/11.6; let mut c = Cloth::new(nx, ny, HAND_W, CH, |u, v| eval(rest, hx, hy, u0+u*du, v)); let pin = c.p.clone(); c.rx = full*par("RX", 1.0); c.ry = par("RY", 1.0); c.bend = par("BEND", 6e-6); c.shear = 3e-6; c.stretch = 1e-7;
  for i in 0..nx { c.im[i] = 0.0; } for j in 0..ny { c.im[j*nx] = 0.0; c.im[j*nx+nx-1] = 0.0; }
  let vox: Vec<Vox> = [0.0f32, 1.0].iter().map(|&o| { let parts = hand_parts(o); Vox::new([-1.7, -3.2, -1.6], [1.5, 1.9, 1.1], 0.016, &|p: V| { let q = [(p[0]*cr+p[1]*sr)/s, (-p[0]*sr+p[1]*cr)/s+0.52, p[2]/s+0.12]; hand_sdf(&parts, q)*s }) }).collect();
  // the push stops at each saved moment and lets the cloth come to rest, so every keyframe is a calm one
  let marks = [0.18f32, 0.36, 0.55, 0.77, 1.0, 1.0]; let (mv, st) = (46, par("REST", 44.0) as i32); let mut fr = vec![pin.clone()]; let subn = par("SUB", 26.0) as usize; let hh = dt/subn as f32;
  for (m, &k1) in marks.iter().enumerate() { let k0 = if m == 0 { 0.0 } else { marks[m-1] }; let rest = if m >= 4 { st*2+30 } else { st };
    for f in 0..mv+rest { let q = ss(0.0, mv as f32, f as f32); let zf = lerp(-0.62, push, lerp(k0, k1, q)); let open = if m == 5 { q } else { 0.0 }; let sdf = |p: V| -> f32 { let q = [p[0]-HAND_AT[0], p[1]-HAND_AT[1], p[2]-zf]; let a = vox[0].at(q); if open > 0.0 { lerp(a, vox[1].at(q), open) } else { a } };
      c.pstep(dt, subn, [0.0, -9.8, 0.0], 7.0, 0.8, &|_| [0.0; 3], &|p, q| { let d = sdf(*p)-0.012; if press > 0.0 { p[2] -= press*hh*hh*(1.0-ss(0.03, near, d)); } if d < 0.0 { let q3 = [p[0]-HAND_AT[0], p[1]-HAND_AT[1], p[2]-zf]; let g = vox[(open > 0.5) as usize].grad(q3); let g = if g[2] < 0.0 { [0.0, 0.0, 1.0] } else { g }; *p = sub3(*p, mul(g, d)); for a in 0..3 { q[a] += (p[a]-q[a])*0.03; } } }); }
    eprintln!("hand mark {m}"); fr.push(c.p.clone()); }
  let flat = |k: usize| -> V { [((k%nx) as f32/(nx-1) as f32*du+u0-0.5)*11.6, RAIL-(k/nx) as f32/(ny-1) as f32*CH, 0.0] };
  let sc = Scene { floor: None, solid: None, back: norm(BACK), reach: 0.7 }; let mut ao = vec![]; let mut out = vec![]; for p in &fr { let mut p = p.clone(); smooth(&mut p, nx, ny, 0.35, 1);
    // below the palm the cloth bunches up in short ripples; they are ironed out there and nowhere else
    for _ in 0..26 { let s = p.clone(); for j in 1..ny-1 { let y = RAIL-j as f32/(ny-1) as f32*CH-HAND_AT[1]; let k = 0.8*ss(-0.55, -1.25, y); if k <= 0.0 { continue; } for i in 1..nx-1 { let q = j*nx+i; let m = mul(add(add(s[q-1], s[q+1]), add(s[q-nx], s[q+nx])), 0.25); p[q] = add(mul(s[q], 1.0-k), mul(m, k)); } } }
    ao.push(bake(&p, nx, ny, &sc, 112)); out.push(p.iter().enumerate().map(|(k, a)| sub(*a, flat(k))).collect::<Vec<V>>()); }
  println!("hand frames {}", out.len()); save(&format!("{dir}/hand{}.f32", env::var("TAG").unwrap_or_default()), nx, ny, &out, &ao); }
fn smooth(p: &mut Vec<V>, nx: usize, ny: usize, k: f32, times: usize) { for _ in 0..times { let s = p.clone(); for j in 1..ny-1 { for i in 1..nx-1 { let q = j*nx+i; let m = mul(add(add(s[q-1], s[q+1]), add(s[q-nx], s[q+nx])), 0.25); p[q] = add(mul(s[q], 1.0-k), mul(m, k)); } } } }

// ---- a banner: hangs gathered in deep folds, then opens and fills like a sail, held only by its rail and the weight in its two lower corners ----
fn banner(dir: &str, kind: usize) { let (nx, ny) = (76usize, 126usize); let (w, h) = (2.50f32, 4.20f32); let pl = [2.7f32, 3.4, 2.2][kind]; let phase = [0.5f32, 2.2, 3.9][kind]; let skew = [0.040f32, -0.05, 0.055][kind]; let narrow = [1.42f32, 1.36, 1.48][kind]; let tw = [0.10f32, -0.09, 0.13][kind]; let sag = [0.10f32, 0.06, 0.12][kind];
  let pin = |o: f32, u: f32| -> V { let ww = lerp(narrow, 2.20, o); let u2 = u + skew*(u*9.0+0.7+phase).sin()*(u*3.14159).sin(); let r = ww/w; let amp = w/pl*0.5*0.62*(1.0-r*r).max(0.0).sqrt(); let a = -o*par("FACE", 0.20) + tw*(1.0-o); let x = (u2-0.5)*ww; let z = amp*(u2*pl*6.2831853+phase).cos()*(0.80+0.40*(u*4.1+phase).sin())*(1.0-0.80*o) + o*0.34*(u*3.14159).sin(); [x*a.cos()+z*a.sin(), RAIL, z*a.cos()-x*a.sin()] };
  // the hem is cut in a shallow curve
  let mut c = Cloth::new(nx, ny, w, h, |u, v| { let p = pin(0.0, u); [p[0], RAIL-v*h*(1.0+sag*0.3*(u*3.14159).sin()), p[2]*(1.0-0.15*v)] }); for i in 0..nx { c.im[i] = 0.0; } c.bend = par("BEND", 1.6e-5); c.shear = 3e-6; c.thick = 0.03;
  let dt = 1.0/60.0; let t0 = 3.6f32; let mut fr = vec![]; let n = ((t0+4.4)/dt) as usize; let gust = [0.0f32, 1.7, 3.1][kind]; let subn = 4; let push = par("PUSH", 1.7); let curl = par("CURL", 20.0); let lift = [0.34f32, 0.42, 0.38][kind];
  for f in 0..=n { let t = f as f32*dt-t0; if t > -1e-3 && (f-(t0/dt) as usize)%11 == 0 { fr.push(c.p.clone()); }
    for k in 0..subn { let tt = t + dt*(k as f32+1.0)/subn as f32; let o = ss(0.0, 1.9, tt); for i in 0..nx { c.p[i] = pin(o, i as f32/(nx-1) as f32); c.q[i] = c.p[i]; }
      let g = ss(0.1, 2.0, tt); // the two lower corners
      if o > 0.0 { for (side, i0) in [(-1.0f32, 0usize), (1.0, nx-1)] { let up = lift*if side > 0.0 { 1.0 } else { 0.72 }; let to = [side*0.98, RAIL-h+up, if side > 0.0 { 0.30 } else { 0.02 }]; for j in ny-18..ny { for m in 0..14 { let i = if side < 0.0 { i0+m } else { i0-m }; let e = o*0.035*(1.0-m as f32/14.0).powi(2)*(1.0-(ny-1-j) as f32/18.0).powi(2); let q = &mut c.p[j*nx+i]; let off = [-(side)*m as f32*w/(nx-1) as f32*0.9, (ny-1-j) as f32*h/(ny-1) as f32, 0.0]; for a in 0..3 { q[a] += (to[a]+off[a]-q[a])*e; } } } } }
      // the wind gets under the hem and turns it up
      let cu = ss(0.8, 2.2, tt)*curl; if cu > 0.0 { let hh = dt/subn as f32; for j in ny-17..ny { let v = ss(0.0, 1.0, (j+17-ny) as f32/16.0); for i in 1..nx-1 { let u = i as f32/(nx-1) as f32; let k = cu*v*(0.35+0.65*(0.5+0.5*(u*4.4+phase*1.7).sin()))*hh; let q = &mut c.v[j*nx+i]; q[1] += k; q[2] += k*0.35; } } }
      let tq = (1.0-o)*ss(-3.6, -2.2, tt); if tq > 0.0 { let hh = dt/subn as f32; for j in ny/2..ny { let v = j as f32/(ny-1) as f32; for i in 0..nx { let q = &mut c.p[j*nx+i]; let f = tw*9.0*v*tq*hh*hh*0.5; let (x, z) = (q[0], q[2]); q[0] += z*f*4.0; q[2] -= x*f*4.0; } } }
      c.step(dt/subn as f32, 7, [0.0, -9.8, 0.0], if t < -1.0 { 2.0 } else { 0.8 }, 2.2, true, &|p| { let y = ((RAIL-p[1])/h).clamp(0.0, 1.0); let n1 = noise([p[0]*0.9+gust, p[1]*0.8-tt*1.2, tt*0.7]); [0.0, 0.6*g*y, (push*(0.25+(y*2.6).sin().max(0.0))*y.min(0.35)/0.35+0.7*n1*y)*g + 0.12*n1*y] }, &|_, _| {}); }
    if f%60 == 0 { let m = c.p[(ny-1)*nx+nx/2]; let b = c.p[(ny*6/10)*nx+nx/2]; eprintln!("banner {t:.1} hem {:.2} {:.2} {:.2}  belly {:.2}", m[0], m[1], m[2], b[2]); } }
  // the first hand's breadth under the rail is quiet
  for p in fr.iter_mut() { let mut s = p.clone(); smooth(&mut s, nx, ny, 0.5, 14); for j in 0..ny { let k = 1.0-ss(0.04, 0.34, j as f32/(ny-1) as f32); for i in 0..nx { let q = j*nx+i; for a in 0..3 { p[q][a] = lerp(p[q][a], s[q][a], k); } } } }
  let sc = Scene { floor: None, solid: None, back: norm(BACK), reach: 0.9 }; let ao: Vec<_> = fr.iter().map(|p| bake(p, nx, ny, &sc, 128)).collect(); save(&format!("{dir}/banner{kind}{}.f32", env::var("TAG").unwrap_or_default()), nx, ny, &fr, &ao); }

// ---- draped objects ----
const PL: f32 = 0.25;
fn rbox(p: V, c: V, h: V, r: f32) -> f32 { let q = [(p[0]-c[0]).abs()-h[0]+r, (p[1]-c[1]).abs()-h[1]+r, (p[2]-c[2]).abs()-h[2]+r]; len([q[0].max(0.0), q[1].max(0.0), q[2].max(0.0)]) + q[0].max(q[1].max(q[2])).min(0.0) - r }
fn rcyl(p: V, c: V, rad: f32, hh: f32, r: f32) -> f32 { let d = [((p[0]-c[0]).powi(2)+(p[2]-c[2]).powi(2)).sqrt()-rad+r, (p[1]-c[1]).abs()-hh+r]; (d[0].max(0.0).powi(2)+d[1].max(0.0).powi(2)).sqrt() + d[0].max(d[1]).min(0.0) - r }
const TURN: [f32; 4] = [0.0, 0.42, 0.0, -0.44];
// Meridian: x, z, width, depth, height
const COLS: [[f32; 5]; 11] = [[-0.36, 0.22, 0.12, 0.12, 0.22], [-0.36, 0.02, 0.12, 0.22, 0.40], [-0.21, 0.17, 0.12, 0.22, 0.54], [-0.21, -0.08, 0.12, 0.22, 0.80], [-0.05, 0.21, 0.14, 0.14, 0.70], [-0.05, -0.02, 0.14, 0.26, 1.02], [0.11, 0.13, 0.12, 0.26, 0.88], [0.11, -0.13, 0.12, 0.20, 1.34], [0.27, 0.15, 0.14, 0.20, 0.58], [0.27, -0.07, 0.14, 0.18, 1.10], [0.41, 0.03, 0.08, 0.18, 0.32]];
fn object(k: usize, p: V) -> f32 { let q = turned(k, p); match k {
  0 => rcyl(q, [0.0, 0.03, 0.0], 0.30, 0.03, 0.02).min(capsule(q, [0.0, 0.05, 0.0], [0.0, 0.4, 0.0], 0.05, 0.05)).min(rcyl(q, [0.0, 0.60, 0.0], 0.195, 0.24, 0.03)).min(rcyl(q, [0.0, 1.02, 0.0], 0.205, 0.22, 0.12)),
  1 => { let wall = rbox(q, [0.0, 0.31, 0.0], [0.44, 0.31, 0.37], 0.02); let (nx, ny) = (0.681, 0.732); let roof = (q[0].abs()*nx + (q[1]-1.03)*ny).max(q[2].abs()-0.37).max(0.50-q[1]); wall.min(roof) }
  _ => { let mut d = 1e9f32; for c in COLS { d = d.min(rbox(q, [c[0], c[4]*0.5, c[1]], [c[2]*0.5+0.012, c[4]*0.5, c[3]*0.5+0.012], 0.02)); } d } } }
fn turned(k: usize, p: V) -> V { let (c, s) = (TURN[k].cos(), TURN[k].sin()); [p[0]*c-p[2]*s, p[1]-PL, p[0]*s+p[2]*c] }
fn hull(k: usize, p: V) -> f32 { let q = [p[0], p[1]-PL, p[2]]; match k { 2 => smin(rbox(q, [0.02, 0.56, 0.02], [0.40, 0.56, 0.19], 0.16), capsule(q, [-0.36, 1.04, 0.16], [0.12, 1.20, 0.0], 0.15, 0.14), 0.12).min(capsule(q, [-0.41, 0.89, 0.28], [-0.30, 1.01, 0.18], 0.27, 0.12).max(((q[0]+0.43)*-0.58+(q[1]-0.87)*-0.64+(q[2]-0.295)*0.51)-0.02)), 3 => { let r = turned(3, p); COLS.iter().fold(9.0f32, |m, c| smin(m, rbox(r, [c[0], c[4]*0.5, c[1]], [c[2]*0.5+0.02, c[4]*0.5+0.01, c[3]*0.5+0.02], 0.045), 0.08)) } _ => object(k, p) } }
fn path(pts: &[V], q: f32) -> V { let n = pts.len()-1; let x = q.clamp(0.0, 1.0)*n as f32; let i = (x.floor() as usize).min(n-1); let f = x-i as f32; let g = |k: i32| pts[k.clamp(0, n as i32) as usize]; let (a, b, c, d) = (g(i as i32-1), g(i as i32), g(i as i32+1), g(i as i32+2)); let mut o = [0.0; 3]; for k in 0..3 { o[k] = 0.5*(2.0*b[k]+(c[k]-a[k])*f+(2.0*a[k]-5.0*b[k]+4.0*c[k]-d[k])*f*f+(3.0*b[k]-a[k]-3.0*c[k]+d[k])*f*f*f); } o }
fn drape(dir: &str, k: usize) { let n = [104usize, 104, 104, 118][k]; let w = [2.9f32, 2.9, 2.9, 3.3][k]; let turn = [0.32f32, -0.25, 0.42, 0.10][k]; let (ct, st) = (turn.cos(), turn.sin());
  let top = PL + [1.30, 1.10, 1.36, 1.40][k] + 0.06; let mut c = Cloth::new(n, n, w, w, |u, v| { let (x, z) = ((u-0.5)*w, (v-0.5)*w); [x*ct-z*st, top + 0.015*noise([u*7.0, v*7.0, k as f32]), x*st+z*ct] }); c.bend = 1.6e-5; c.shear = 3e-6; c.thick = 0.024;
  let solid = move |p: V| -> f32 { hull(k, p).min(rbox(p, [0.0, PL*0.5, 0.0], [0.62, PL*0.5, 0.62], 0.03)) };
  let grab = std::cell::Cell::new(0.35f32); let mu = std::cell::Cell::new(0.02f32); let hit = |p: &mut V, q: &mut V| { let d = solid(*p)-[0.042, 0.030, 0.026, 0.040][k]; if d < 0.0 { let e = 0.003; let g = norm([solid([p[0]+e, p[1], p[2]])-solid([p[0]-e, p[1], p[2]]), solid([p[0], p[1]+e, p[2]])-solid([p[0], p[1]-e, p[2]]), solid([p[0], p[1], p[2]+e])-solid([p[0], p[1], p[2]-e])]); *p = sub3(*p, mul(g, d.max(-0.03))); let m = if k == 3 && p[1] > 1.05 { mu.get().max(grab.get()) } else { mu.get() }; for a in 0..3 { q[a] += (p[a]-q[a])*m; } } if p[1] < 0.012 { p[1] = 0.012; for a in [0, 2] { q[a] += (p[a]-q[a])*0.18; } } };
  let dt = 1.0/60.0; let settle = 4.2f32; let mut f = 0; let mut t = 0.0; while t < settle { c.step(dt, 26, [0.0, -9.8, 0.0], if t > 2.2 { 4.0 } else { 0.8 }, 0.8, true, &|_| [0.0; 3], &hit); t += dt; f += 1; if f%60 == 0 { eprintln!("drape {k} settle {t:.1}"); } }
  // 0 to 2: the crown is taken between two fingers, drawn off, and laid down beside the plinth. 3: two corners are taken from behind and lifted, so the cloth ends as a hanging behind the piece.
  let pinch = |bp: V, r: f32, c: &Cloth| -> Vec<(usize, V)> { (0..n*n).filter(|&i| len(sub(c.p[i], bp)) < r).map(|i| (i, sub(c.p[i], bp))).collect() };
  let best = |s: &dyn Fn(V) -> f32, c: &Cloth| -> usize { (0..n*n).max_by(|a, b| s(c.p[*a]).partial_cmp(&s(c.p[*b])).unwrap()).unwrap() };
  let grips: Vec<(Vec<(usize, V)>, Vec<V>)> = if k < 3 { let b = c.p[best(&|p| p[1]*2.0 - (p[0]+0.05).hypot(p[2]+0.03), &c)]; let to = |x: f32, y: f32, z: f32| -> V { [b[0]+x, y, b[2]+z] };
      let pts = match k { 0 => vec![b, to(0.02, b[1]+0.55, -0.03), to(0.10, b[1]+1.12, -0.16), to(0.50, b[1]+1.32, -0.64), to(0.98, b[1]+0.95, -1.12), to(1.20, b[1]+0.05, -1.20), to(1.18, 0.72, -1.06), to(1.12, 0.16, -0.98)], 1 => vec![b, to(0.12, b[1]+0.42, -0.25), to(0.55, b[1]+0.52, -0.95), to(1.10, b[1]-0.05, -1.80), to(1.25, 0.62, -1.62), to(1.18, 0.10, -1.28)], _ => vec![b, to(-0.02, b[1]+0.55, -0.05), to(0.02, b[1]+1.15, -0.22), to(0.36, b[1]+1.38, -0.80), to(0.92, b[1]+0.85, -1.36), to(1.42, b[1]-0.25, -1.62), to(1.52, 0.52, -1.42), to(1.22, 0.12, -0.92)] }; vec![(pinch(b, 0.10, &c), pts)] }
    else { [(0usize, -1.38f32), (n-1, 1.60)].iter().map(|&(i, x)| { let b = c.p[i]; let y0 = b[1]; (pinch(b, 0.12, &c), vec![b, [lerp(b[0], x, 0.1), y0+0.60, b[2]-0.10], [lerp(b[0], x, 0.45), y0+1.75, b[2]*0.65-0.50], [lerp(b[0], x, 0.8), y0+3.30, -1.10], [x, y0+4.85, -1.15], [x, y0+4.95, -1.30], [x, y0+4.0, -1.25], [x, 3.36, -1.05]]) }).collect() };
  mu.set(0.004); grab.set(0.0); let mut fr = vec![c.p.clone()]; let pull = [3.1f32, 2.05, 3.1, 3.3][k]; let every = [10, 8, 10, 11][k]; let subn = [6usize, 4, 6, 6][k]; let n2 = 25*every; for f in 1..=n2 { let t = f as f32*dt; let hold = t < pull || k == 3;
    for s in 0..subn { let tt = t-dt+dt*(s as f32+1.0)/subn as f32; for (g, pts) in &grips { if hold { let q = (tt/pull).clamp(0.0, 1.0); let q = q*q*(3.0-2.0*q)*0.35 + q*0.65; let at = path(pts, q); let tight = 1.0-0.45*ss(0.0, 0.3, q); for (i, o) in g { c.im[*i] = 0.0; c.p[*i] = add(at, mul(*o, tight)); c.q[*i] = c.p[*i]; } } else { for (i, _) in g { c.im[*i] = 1.0; } } }
      c.step(dt/subn as f32, 28/subn, [0.0, -9.8, 0.0], if k == 1 || k == 3 { if t > pull+0.45 { 3.5 } else { 0.25 } } else { 0.25+11.0*ss(pull+0.05+if k == 2 { 0.12 } else { 0.0 }, pull+0.45+if k == 2 { 0.12 } else { 0.0 }, t) }, 0.9, true, &|_| [0.0; 3], &hit); }
    if f%every == 0 { fr.push(c.p.clone()); } if f%60 == 0 { eprintln!("drape {k} pull {t:.1}"); } }
  if k == 2 { fr.truncate(21); } // it lies best here; later it springs up again
  let sf: Sdf = &solid; let sc = Scene { floor: Some(0.0), solid: Some(sf), back: norm(BACK), reach: 0.8 }; let ao: Vec<_> = fr.iter().map(|p| bake(p, n, n, &sc, 96)).collect(); save(&format!("{dir}/drape{k}{}.f32", env::var("TAG").unwrap_or_default()), n, n, &fr, &ao);
  let ctr = [[0.6f32, 0.2f32], [0.3, -0.6], [0.4, -0.2], [0.1, -0.5]][k]; let fl: Vec<_> = fr.iter().map(|p| bake_floor(p, n, n, 80, ctr, 6.0, 0.0, Some(sf))).collect(); save_floor(&format!("{dir}/floor{k}.f32"), 80, ctr, 6.0, &fl); }

// ---- the last sheet folds itself in half twice and turns one corner back. The shape is a formula, the same one as FOLD_POSE in curtain.js
// (the page draws it at any moment); only its occlusion is baked here.
// A sheet rolled back over itself: s is the way along the sheet, c where it leaves the ground, r the size of the roll, h the height it comes to rest at.
fn roll(s: f32, c: f32, r: f32, h: f32) -> [f32; 4] { if s <= c { return [s, 0.0, 0.0, 1.0]; } let q = s-c; let d = ((h+2.0*r)/(4.0*r)).clamp(0.0, 1.0).acos(); let pi = 3.14159265f32; let a = pi+d; let (a1, a2) = (r*a, 3.0*r*d);
  if q < a1 { let t = q/r; return [c+r*t.sin(), r*(1.0-t.cos()), -t.sin(), t.cos()]; } let (x1, y1) = (c+r*a.sin(), r*(1.0-a.cos())); let f = ((q-a1)/(3.0*r)).min(d); let t = a-f; [x1+3.0*r*(a.sin()-t.sin())-(q-a1-a2).max(0.0), y1+3.0*r*(t.cos()-a.cos()), -t.sin(), t.cos()] }
const FS: f32 = 2.16;
fn fold_pose(u: f32, v: f32, t: f32) -> V { let l = FS*0.5; let pi = 3.14159265f32; let e = |a: f32, b: f32, x: f32| -> f32 { let t = ((x-a)/(b-a)).clamp(0.0, 1.0); t*t*t*(t*(t*6.0-15.0)+10.0) }; let hump = |p: f32| -> f32 { (p*pi).sin().max(0.0).powf(0.7) };
  let (x0, z0) = ((0.5-u)*FS, (v-0.5)*FS); let end = |r: f32, h: f32| -> f32 { let d = ((h+2.0*r)/(4.0*r)).clamp(0.0, 1.0).acos(); r*(4.0*d.sin()-4.0*d-pi)*0.5 }; // where the fold has to stop for the edges to meet
  // first half: the near edge goes over to the far one
  let p1 = e(0.04, 0.42, t-0.018*(x0*2.1+0.7).sin()); let a = { let r = 0.020+0.085*hump(p1); roll(z0, lerp(l, end(r, 0.029), p1), r, 0.029) }; let (z1, y1) = (a[0], a[1]);
  // second half: the left edge goes over to the right one, with both layers
  let p2 = e(0.44, 0.82, t-0.016*(z1*2.6+1.9).sin()); let b = { let r = 0.050+0.106*hump(p2); roll(-x0, lerp(l, end(r, 0.080), p2), r, 0.080) }; let mut x2 = -(b[0]+b[2]*y1); let mut y2 = b[1]+b[3]*y1; let mut z2 = z1;
  // the free corner of the top layer is turned back
  let p3 = e(0.80, 1.0, t); if p3 > 0.0 && x0 < 0.0 && z0 < 0.0 { let (cx, cz) = (l, -l); let k = 0.70710678f32; let dd = 0.27f32; let s = ((x2-cx)-(z2-cz))*k+dd; if s > 0.0 { let r = roll(s, dd*(1.0-p3), 0.019+0.050*hump(p3), 0.030); let m = r[0]-s; x2 += m*k; z2 -= m*k; y2 += r[1]; } }
  // cloth is never flat: the layers are loose, and short creases run out of the corner where both folds meet
  let w = (4.1*x2+1.7*z2+0.6).sin()*(3.3*z2-1.9*x2+0.4).sin(); let w2 = (9.0*x2-5.0*z2+2.0).sin()*(6.1*z2+3.0*x2).sin(); let (qx, qz) = (x2+0.05, z2-0.03); let rr = (qx*qx+qz*qz).sqrt(); let fan = (qz.atan2(qx)*11.0+2.0*rr).sin()*(-rr*2.4).exp()*ss(0.05, 0.35, rr);
  // a few long soft folds the hands left in the layers
  let ridge = |ax: f32, az: f32, dx: f32, dz: f32, bow: f32, len: f32, wd: f32| -> f32 { let (px, pz) = (x2-ax, z2-az); let g = px*dx+pz*dz; let o = pz*dx-px*dz+bow*g*g; let q = g/len; if q <= 0.0 || q >= 1.0 { return 0.0; } let k = (o/(wd*(0.55+0.9*q))).powi(2); (-k).exp()*(q*pi).sin().powf(1.6) };
  let folds = 0.023*ridge(0.02, 0.02, 0.80, -0.60, 0.35, 0.95, 0.050)+0.015*ridge(0.00, -0.05, 0.34, -0.94, -0.45, 0.90, 0.055)+0.016*ridge(0.06, 0.06, 0.985, -0.174, 0.25, 0.92, 0.045)+0.010*ridge(0.05, -0.02, 0.60, -0.80, 0.2, 0.7, 0.035)-0.012*ridge(0.30, -0.10, 0.70, -0.714, 0.3, 0.75, 0.07);
  let loose = 1.0+0.20*w+0.07*w2; let air = 0.16*(1.0-e(-0.35, 0.16, t))*((1.0-(x0/l).powi(2)).max(0.0)*(1.0-(z0/l).powi(2)).max(0.0)); let y = 0.010 + y2*loose + 0.007*(1.0+w) + 0.0035*(1.0+w2) + (0.0045*(1.0+fan)+folds)*ss(0.0, 0.10, y2) + air;
  let edge = 0.007*(z2*5.0+1.0).sin(); let edge2 = 0.007*(x2*4.4+2.0).sin(); let (x, z) = (x2+edge-0.52, z2+edge2+0.52); let (c, s) = (FYAW.cos(), FYAW.sin()); [x*c+z*s, y, z*c-x*s] }
const FYAW: f32 = -0.42;
fn fold(dir: &str) { let n = 121usize; let nf = 40usize; let mut fr: Vec<Vec<V>> = vec![]; let off = vec![vec![[0.0f32; 3]; n*n]; nf];
  for f in 0..nf { let t = f as f32/(nf-1) as f32; fr.push((0..n*n).map(|k| fold_pose((k%n) as f32/(n-1) as f32, (k/n) as f32/(n-1) as f32, t)).collect()); }
  let sc = Scene { floor: Some(0.0), solid: None, back: norm(BACK), reach: 0.45 }; let ao: Vec<_> = fr.iter().map(|p| bake(p, n, n, &sc, 128)).collect(); if env::var("POS").is_ok() { save(&format!("{dir}/foldpos.f32"), n, n, &fr, &ao); }
  save(&format!("{dir}/fold{}.f32", env::var("TAG").unwrap_or_default()), n, n, &off, &ao);
  let fl: Vec<_> = fr.iter().step_by(3).map(|p| bake_floor(p, n, n, 80, [0.0, 0.0], 4.2, 0.0, None)).collect(); save_floor(&format!("{dir}/floorf.f32"), 80, [0.0, 0.0], 4.2, &fl); }

// ---- the hanging pose, fine: the same curtain at rest with real fullness, before anything touches it ----
const PLEATS: f32 = 17.0;
fn hang(dir: &str) { let full = par("FULL", 1.36); let dt = 1.0/60.0; let mut prev: Option<(usize, usize, Vec<V>)> = None;
  // pleats of unequal width and depth; the phase stays close to the coarse take, so one can be blended into the other
  let ph = |u: f32| -> f32 { 6.2831853*(PLEATS*u + par("WARP", 0.30)*(u*13.0+0.6).sin() + 0.16*(u*31.0+2.0).sin()) };
  let amp = |u: f32| -> f32 { let l = 11.6/PLEATS; let a = ((full-1.0).max(0.0)*4.0).sqrt()/(6.2831853/l); a*(1.0 + 0.26*(u*21.0+1.0).sin() + 0.16*(u*47.0).sin()) };
  let zed = |u: f32, k: f32| -> f32 { let p = ph(u); amp(u)*k*(p.cos() + 0.22*(p*2.0+1.1+3.0*(u*7.0).sin()).cos()) };
  for level in 0..2 { let k = 1+level; let (nx, ny) = (430*k+1, 194*k+1); let mut c = Cloth::new(nx, ny, 11.6, CH, |u, v| [(u-0.5)*11.6, RAIL-v*CH, zed(u, 1.0-0.25*v) + 0.03*noise([u*30.0, v*4.0, 2.0])*v]);
    if let Some((ax, ay, p)) = &prev { for j in 0..ny { for i in 0..nx { c.p[j*nx+i] = eval(p, *ax, *ay, i as f32/(nx-1) as f32, j as f32/(ny-1) as f32); } } c.q = c.p.clone(); }
    c.rx = full; c.bend = par("BEND", 8e-6)*[1.0, 0.6][level]; c.shear = 3e-6; c.stretch = 1e-7; c.thick = 0.03; for i in 0..nx { c.im[i] = 0.0; }
    let (n, sub) = if level == 0 { (par("N0", 300.0) as i32, 16) } else { (par("FINE", 50.0) as i32, 26) };
    for f in 0..n { let t = if level == 0 { f as f32*dt } else { 9.0 }; let gust = par("GUST", 1.3)*(1.0-ss(1.2, 3.2, t));
      for i in 0..nx { let u = i as f32/(nx-1) as f32; c.p[i] = [(u-0.5)*11.6 + 0.10*(u*17.0+0.4).sin()*0.6, RAIL, zed(u, 1.0)]; c.q[i] = c.p[i]; }
      c.pstep(dt, sub, [0.0, -9.8, 0.0], if t > 2.6 { 4.0 } else { 0.8 }, 1.6, &|p| { let y = (RAIL-p[1])/CH; [gust*(0.8*noise([p[0]*0.35, p[1]*0.3, t*0.5]))*y, 0.0, gust*(noise([p[0]*0.8+4.0, p[1]*0.5, t*0.8]) + 0.4*noise([p[0]*2.0, p[1]*0.7, t]))*y] }, &|p, q| { if p[1] < 0.012 { p[1] = 0.012; for a in [0, 2] { q[a] += (p[a]-q[a])*0.3; } } });
      if f % 60 == 0 { eprintln!("hang {level} {f}"); } }
    prev = Some((nx, ny, c.p)); }
  let (nx, ny, p) = prev.unwrap(); let sc = Scene { floor: Some(0.0), solid: None, back: norm(BACK), reach: 0.7 }; let ao = bake(&p, nx, ny, &sc, 128); save(&format!("{dir}/hang{}.f32", env::var("TAG").unwrap_or_default()), nx, ny, &[p], &[ao]); }

fn main() { let a: Vec<String> = env::args().collect(); let dir = &a[1]; for k in &a[2..] { let t = std::time::Instant::now(); match k.as_str() {
  "curtain" => curtain(dir), "hang" => hang(dir),
  "wide" => letters(dir, LetterOpt { mask: "wide", out: "letters", cy: 3.40, w: 10.4, step: par("STEP", 0.0125), scale: 1.0, half: 1.0 }),
  "tall" => letters(dir, LetterOpt { mask: "tall", out: "letters-m", cy: 3.35, w: 3.6, step: par("STEP", 0.0075), scale: 0.42, half: 1.2 }),
  "hand" => hand(dir), "banner0" => banner(dir, 0), "banner1" => banner(dir, 1), "banner2" => banner(dir, 2), "fold" => fold(dir), "drape0" => drape(dir, 0), "drape1" => drape(dir, 1), "drape2" => drape(dir, 2), "drape3" => drape(dir, 3),
  _ => panic!("?") } eprintln!("{k} took {:.1}s", t.elapsed().as_secs_f32()); } }
