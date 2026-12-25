// Real blades near the camera: three tile sizes, culled on the CPU, each tile one instance of a few thousand blades.
import * as THREE from "three";
import { HASH, COMMON } from "./glsl.js";

function tileGeometry(size, count, seg, max, seed) {
  let s = seed; const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
  const per = seg * 2 + 1, pos = new Float32Array(count * per * 2), blade = new Float32Array(count * per * 4), idx = new Uint32Array(count * (seg * 2 - 1) * 3); let p = 0, b = 0, k = 0, v = 0;
  for (let i = 0; i < count; i++) { const r = [rnd(), rnd(), rnd(), rnd()];
    for (let j = 0; j <= seg; j++) for (const x of j === seg ? [0] : [-1, 1]) { pos[p++] = x; pos[p++] = j / seg; blade.set(r, b); b += 4; }
    for (let j = 0; j < seg; j++) { const a = v + j * 2; if (j === seg - 1) { idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2; } else { idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2; idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2; } }
    v += per; }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 2)); g.setAttribute("aB", new THREE.BufferAttribute(blade, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const inst = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aT", inst); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.userData = { size, max, inst };
  return g;
}
const VS = HASH + COMMON + /* glsl */`
attribute vec2 aT; attribute vec4 aB; uniform vec4 uLod; uniform vec2 uLodW; uniform float uPx, uTile;   // uLod: fade in a..b, fade out c..d; uLodW: width, press field
centroid varying vec3 vC;
void main(){
  vec2 h=h22(aT*.137+7.7); vec2 b=aT+fract(aB.xy+h)*uTile; float t=position.y;
  // blades gather into tussocks and fan out from them
  float cs=.62; vec2 ci=floor(b/cs); vec2 ch=h22(ci+3.3); vec2 cc=(ci+.2+.6*ch)*cs; vec2 out2=b-cc; float cl=.55*uLodW.x/uLodW.x; b=mix(b,cc,.42*cl*(1.-uLodW.y)*step(uTile,20.)); vec2 fan=out2/cs;
  vec3 base=vec3(b.x,hgt(b),b.y); vec3 toC=cameraPosition-base; float D=length(toC);
  float r1=fract(aB.z*7.31+h.x), r2=aB.w, r3=fract(aB.z*31.7+aB.w*11.3), r4=fract(aB.z*57.1+h.y*3.);
  float keep=smoothstep(uLod.x,uLod.y,D+(r1-.5)*(uLod.y-uLod.x))*(1.-smoothstep(uLod.z,uLod.w,D+(r1-.5)*(uLod.w-uLod.z)*.8));
  vec4 c4=nzl(b/61.+.3); float patchy=nzl(b/19.).r;
  float sg=1.-smoothstep(60.,150.,D); float dens=uGrass.y*mix(1.,smoothstep(.30,.62,patchy*.6+c4.r*.4),uGrass.w); vec3 wn=windAt(b), hd=handAt(b); float pr=uGust.y<.001?0.:maskAt(base)*wn.y; vec3 wr=wearAt(b); dens=mix(dens*mix(1.,.16,uGust.y*uGrass.w)*(1.-drift(b)*(1.-.8*smoothstep(.12,.55,wr.b))),1.,pr*uGrass.w); dens*=1.-smoothstep(.15,.7,wr.r); if(uLodW.y>1.5) dens=step(.45,pr); keep*=step(r3,dens);
  if(keep<.02){ gl_Position=vec4(2.,2.,2.,1.); vC=vec3(0.); return; }
  float stem=step(1.-.045*sg,r2)*step(13.,length(b-vec2(82.,-1284.))), plume=stem*step(.45,r4);                       // tall flowering stems, half of them feather grass
  float H=uGrass.x*(.42+.80*patchy)*(.55+.55*ch.x)*(.50+.85*fract(r2*17.3))*keep; H=mix(H,uGrass.x*(1.15+.65*fract(r2*91.))*(.6+.6*patchy)*keep,stem)*(1.-.72*mown(b))*(1.+.85*wr.b)*(1.-.5*wr.r);
  float r2x=fract(aB.z*77.7+aB.w*3.1); float yaw=aB.z*6.2832; float g=max(gustAt(b)*(1.-.5*uGust.y),wn.x); vec2 wd=uWind.zw;
  float fl=sin(uWind.x*(2.6+r1*2.2)+r2*40.+dot(b,wd)*.9);
  vec2 lean=vec2(cos(yaw),sin(yaw))*(.12+.55*r1*r1)*(1.-.6*stem)+fan*.75*(1.-stem*.6)+wd*(.12+.92*g+.10*fl*(.35+g))+vec2(-wd.y,wd.x)*fl*.06;
  lean+=uLine.zw*wn.x*.75; lean=mix(lean,normalize(hd.yz+wd*.12+1e-4)*(1.30+.18*r1),hd.x);
  float dn=smoothstep(.35,.75,pr), rim=0.; vec3 bN=normalize(textureLod(uNrm,dom(b),0.).xyz);
  if(uGust.y>.001){ lean=mix(lean,uLay*1.4,dn); H=mix(H,uGust.w*(.86+.28*r1)*keep,dn);
    vec2 sh=normalize(uSun.xz), away=normalize(b-cameraPosition.xz); if(dn>.01){ float m1=maskAt(base+vec3(uLay.x,0.,uLay.y)*H*.5), m2=maskAt(base+vec3(uLay.x,0.,uLay.y)*H); H*=mix(.18,1.,min(1.,m1*.55+m2*.45)); }   // nothing hangs over the edge of a stroke
    else { float up1=maskAt(base+vec3(away.x,0.,away.y)*.9); H*=1.-.55*up1*wn.y; rim=max(maskAt(base+vec3(sh.x,.1,sh.y)*uLayS*1.6),maskAt(base+vec3(sh.x,.1,sh.y)*uLayS*3.))*wn.y; } }
  float a=clamp(length(lean),.02,1.5); vec2 dir=lean/a; float s=a*mix(mix(t,t*t*1.15,.35+.5*stem),mix(.8,1.,t),dn)*mix(1.,1.3,plume*t);
  vec3 c=vec3(dir.x*(1.-cos(s))/a,sin(s)/a,dir.y*(1.-cos(s))/a)*H; c=mix(c,vec3(dir.x*sin(s)*.5,cos(s*.5),dir.y*sin(s)*.5)*t*H,.5*(1.-hd.x)); vec3 T=normalize(vec3(dir.x*sin(s),cos(s),dir.y*sin(s)));
  { vec2 ld=normalize(uLay+vec2(-uLay.y,uLay.x)*((r2x-.5)*.22+(nzl(b/11.).g-.5)*.30)); vec3 f=normalize(vec3(ld.x,-(bN.x*ld.x+bN.z*ld.y)/bN.y,ld.y)); c=mix(c,(f*t+bN*(.05+.10*r2x)*sin(t*2.6))*H,dn); T=normalize(mix(T,f,dn)); }
  vec3 V=toC/D; vec3 fl3=vec3(-sin(yaw),0.,cos(yaw)); vec3 side=normalize(mix(fl3*sign(dot(fl3,cross(T,V))+1e-4),normalize(cross(T,V)),.55));
  float blade=(1.-t*t*.94)*(.6+.8*r4), head=mix(.30,1.7*sin(clamp((t-.74)/.26,0.,1.)*3.1416),step(.78,t)), fea=mix(.26,2.1*sin(clamp((t-.5)/.5,0.,1.)*2.9),step(.5,t));
  float wide=mix(uLodW.x*blade,min(uLodW.x,.0072)*mix(head*.46,fea*.72,plume),stem);
  wide=max(wide,uPx*D*mix(.50,.26,t)*mix(1.,.8,stem));
  vec3 P=base+c+side*position.x*wide; P.y-=.03;
  vec3 N=bN; vec3 bn=normalize(cross(side,T)); bn*=sign(dot(bn,V)); 
  vec3 Ns=normalize(mix(bn,N,clamp(.45+D*.012,0.,.93)));
  float vis=ceilVis(base+vec3(0.,.3+H*t,0.))*objVis1(base+vec3(0.,H*t,0.))*cloudVis(b,base.y);
  vec3 alb=grassCol(b,fract(r2*17.3)); float nearK=1.-smoothstep(12.,120.,D);
  vec3 var=mix(alb*(.62+.75*r4),mix(uGC,uPl,.25)*(.55+.5*r1),step(.96-.42*uGrass.z,fract(r1*5.7+r4))*.72); alb=mix(alb,var,nearK*.9+.1);
  float ao=mix(mix(.13,.94,smoothstep(8.,70.,D)),1.12,pow(t,.85)); float flat1=max(wn.x*.8,hd.x); ao=mix(ao,mix(.62,1.2,t),flat1*.8)*(1.-.26*wn.z)+.22*rim*t;
  alb=mix(alb,mix(uGC*.62,uPl*.82,plume),stem*smoothstep(.40,.62,t)*.9);
  float sheen=(g*(1.-.35*uGust.y)+.8*hd.x)*t*t*mix(.4,1.,r1)*(1.-stem)+plume*smoothstep(.5,.7,t)*.30;
  vec3 col=grassLight(alb*ao,Ns,V,vis,t,sheen*(1.-dn))*(1.-.38*uGust.y*(1.-.85*flat1));
  // laid grass: no paint, only blades whose pale side now faces the sky, each with its own tone, in the shade of the grass still standing beside it
  if(dn>.01){ float cb=combAt(b); vec3 pale=mix(uPress,uGC,.35*r4)*(.50+.68*smoothstep(.28,.66,cb))*mix(.94,1.06,r2x)*(.86+.42*wn.x); vec3 Np=normalize(N+vec3(uLay.x,0.,uLay.y)*(cb-.5)*.7+vec3(0.,.35,0.));
    vec3 press=grassLight(pale,Np,V,vis,.40,.06+.40*wn.x)*stand(base); col=mix(col,press,dn); }
  if(hd.x>.01) col=mix(col,grassLight(mix(uPress,uGC,.55)*(.42+.55*r4),normalize(N+vec3(0.,.4,0.)),V,vis,.4,.1),hd.x*.85*(1.-dn));
  col*=1.-.55*wr.g*(1.-t*.6); col+=alb*(.35+.65*t)*lampAt(P,Ns,0.);
  vC=air(col,P); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const FS = /* glsl */`precision highp float; centroid varying vec3 vC; void main(){ gl_FragColor=vec4(clamp(vC,0.,60.),1.); }`;

export function createGrass(U, height, { mobile }) {
  const q = mobile ? .8 : 1;
  const uPx = { value: .001 };
  const tiers = [
    { size: 5, n: 9000 * q, seg: 5, max: 44, lod: [1.0, 2.4, 9, 17], w: .0022, range: 18 },
    { size: 14, n: 11000 * q, seg: 3, max: 80, lod: [8, 16, 50, 80], w: .0050, range: 86 },
    { size: 40, n: 7600 * q, seg: 2, max: 70, lod: [50, 80, 210, 320], w: .042, range: 330 },
  ].map((t, i) => { const g = tileGeometry(t.size, Math.round(t.n), t.seg, t.max, 991 + i * 77);
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx, uTile: { value: t.size }, uLod: { value: new THREE.Vector4(...t.lod) }, uLodW: { value: new THREE.Vector2(t.w, 0) } }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return { ...t, g, m, mesh }; });
  // A finer field on the slope that carries the line, drawn only while the line is near.
  const F = { size: 14, g: tileGeometry(14, Math.round(4200 * q), 2, 230, 4242) };
  F.m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx, uTile: { value: 14 }, uLod: { value: new THREE.Vector4(40, 66, 420, 460) }, uLodW: { value: new THREE.Vector2(.045, 1) } }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });
  F.mesh = new THREE.Mesh(F.g, F.m); F.mesh.frustumCulled = false;
  // The grass that lies down to make the letters: many more blades, kept only where the line is.
  const G = { size: 7, g: tileGeometry(7, Math.round(6800 * q), 2, 240, 771) };
  G.m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx, uTile: { value: 7 }, uLod: { value: new THREE.Vector4(6, 12, 420, 460) }, uLodW: { value: new THREE.Vector2(.060, 2) } }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });
  G.mesh = new THREE.Mesh(G.g, G.m); G.mesh.frustumCulled = false; let fieldTiles = [], lineTiles = [];
  const group = new THREE.Group(); group.add(...tiers.map((t) => t.mesh), F.mesh, G.mesh);
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
  const put = (g, x, z, n) => { g.userData.inst.array[n * 2] = x; g.userData.inst.array[n * 2 + 1] = z; };
  const seen = (x, z, s) => { const y0 = height(x, z), y1 = height(x + s, z), y2 = height(x, z + s), y3 = height(x + s, z + s); box.min.set(x - 1, Math.min(y0, y1, y2, y3) - 2, z - 1); box.max.set(x + s + 1, Math.max(y0, y1, y2, y3) + 4, z + s + 1); return fr.intersectsBox(box); };
  return { group, uPx,
    layField(cam, m, inked, [ax, az, hx, hz, L, D]) { const s = 14, R = L + D, v = new THREE.Vector3(); fieldTiles = []; lineTiles = [];
      for (let z = Math.floor((az - R) / s) * s; z < az + R; z += s) for (let x = Math.floor((ax - R) / s) * s; x < ax + R; x += s) { const px = x + s / 2 - ax, pz = z + s / 2 - az; if (Math.abs(px * hx + pz * hz) > L || Math.abs(px * hz - pz * hx) > D) continue; fieldTiles.push([x, z]); if (Math.hypot(px + ax - cam.position.x, pz + az - cam.position.z) > 230) continue;
        for (const [ox, oz] of [[0, 0], [7, 0], [0, 7], [7, 7]]) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) { const X = x + ox + i * 7, Z = z + oz + j * 7; v.set(X, height(X, Z), Z).applyMatrix4(m); x0 = Math.min(x0, v.x * .5 + .5); x1 = Math.max(x1, v.x * .5 + .5); y0 = Math.min(y0, v.y * .5 + .5); y1 = Math.max(y1, v.y * .5 + .5); }
        if (inked(x0, y0, x1, y1)) lineTiles.push([x + ox, z + oz]); } } },
    update(cam, line) {
      cam.updateMatrixWorld(); pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pv);
      const cx = cam.position.x, cz = cam.position.z, cy = cam.position.y - height(cx, cz);
      for (const t of tiers) { let n = 0; const s = t.size, k = Math.ceil(t.range / s), i0 = Math.floor(cx / s), j0 = Math.floor(cz / s);
        const list = []; for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const x = (i0 + i) * s, z = (j0 + j) * s; const dx = Math.max(x - cx, 0, cx - x - s), dz = Math.max(z - cz, 0, cz - z - s), d = Math.hypot(dx, dz, Math.max(0, cy - 3)); const far = Math.hypot(Math.max(Math.abs(x - cx), Math.abs(x + s - cx)), Math.max(Math.abs(z - cz), Math.abs(z + s - cz)), cy + 6); if (d > t.range || far < t.lod[0] || !seen(x, z, s)) continue; list.push([d, x, z]); }
        list.sort((a, b) => a[0] - b[0]); for (const [, x, z] of list) { if (n >= t.max) break; put(t.g, x, z, n++); }
        t.g.instanceCount = n; t.mesh.visible = n > 0; t.g.userData.inst.needsUpdate = true; }
      for (const [T, list] of [[F, fieldTiles], [G, lineTiles]]) { let n = 0; if (line) for (const [x, z] of list) if (n < T.g.userData.max && seen(x, z, T.size)) put(T.g, x, z, n++); T.g.instanceCount = n; T.mesh.visible = n > 0; T.g.userData.inst.needsUpdate = true; }
    },
    dispose() { for (const t of [...tiers, F, G]) { t.g.dispose(); t.m.dispose(); } } };
}
