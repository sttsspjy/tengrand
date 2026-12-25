// Sky: a graded dome, two offline-rendered cloud layers relit by the hour, stars.
import * as THREE from "three";
import { COMMON, HASH } from "./glsl.js";
const src = {
  cs: new URL("./assets/cumulus-sun.jpg", import.meta.url).href, ck: new URL("./assets/cumulus-sky.jpg", import.meta.url).href,
  ss: new URL("./assets/sheet-sun.jpg", import.meta.url).href, sk: new URL("./assets/sheet-sky.jpg", import.meta.url).href,
};
// Plane of the Milky Way: through the horizon at heading 236, leaning to the right as it climbs.
const BAND = (() => { const r = Math.PI / 180, at = (h, e) => new THREE.Vector3(Math.sin(h * r) * Math.cos(e * r), Math.sin(e * r), -Math.cos(h * r) * Math.cos(e * r)); const a = at(233, 0), b = at(249, 42), n = a.clone().cross(b).normalize(); return [n, a, n.clone().cross(a).normalize()]; })();
export async function createSky(renderer, U) {
  const load = async (url) => { const blob = await (await fetch(url)).blob(); const bmp = await createImageBitmap(blob, { imageOrientation: "flipY", colorSpaceConversion: "none", premultiplyAlpha: "none" }); const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; renderer.initTexture(t); return t; };
  const [cs, ck, ss, sk] = await Promise.all([load(src.cs), load(src.ck), load(src.ss), load(src.sk)]);
  const u = { uCS: { value: cs }, uCK: { value: ck }, uSS: { value: ss }, uSK: { value: sk }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
    uMixW: { value: new THREE.Vector3(1, 0, 0) }, uCum: { value: new THREE.Vector4() }, uSheet: { value: new THREE.Vector4() }, uCSun: { value: new THREE.Color() }, uCAmb: { value: new THREE.Color() }, uDisc: { value: 0 }, uMilk: { value: 0 }, uFlip: { value: 1 }, uClear: { value: new THREE.Vector4(-36, 9, 0, 7) }, uBand: { value: BAND[0] }, uBandA: { value: BAND[1] }, uBandB: { value: BAND[2] } };
  const dome = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { ...U, ...u }, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    vertexShader: `uniform mat4 uInv; varying vec3 vD; void main(){ vec2 p=vec2(float((gl_VertexID&1)*4-1),float((gl_VertexID>>1)*4-1)); vec4 q=uInv*vec4(p,1.,1.); vD=q.xyz/q.w-cameraPosition; gl_Position=vec4(p,.999999,1.); }`,
    fragmentShader: COMMON + HASH + /* glsl */`
      uniform sampler2D uCS,uCK,uSS,uSK; uniform vec3 uMixW,uCSun,uCAmb; uniform vec4 uCum,uSheet; uniform vec3 uBand,uBandA,uBandB; uniform float uDisc,uMilk,uFlip; uniform vec4 uClear; varying vec3 vD;  // layer: amount, azimuth shift, edge, horizon haze
      vec3 cloud(vec3 c,sampler2D S,sampler2D K,vec4 k,float mx,float az,float el,vec3 hz,float lum){
        vec2 uv=vec2((az+k.y+100.)/200.,el*1.22/mx); if(k.x<.003) return c;
        vec3 l=texture(S,uv).rgb; vec3 o=texture(K,uv).rgb; l*=l; float al=smoothstep(k.z,1.,o.g)*k.x*smoothstep(mx/1.22-.5,mx/1.22-8.,el)*(1.-uClear.z*(1.-smoothstep(uClear.x,uClear.x+uClear.y,az))*smoothstep(uClear.w,uClear.w+5.,el));   // open sky where the words stand
        float sun=dot(l*vec3(6.,4.,8.),uMixW)*lum; vec3 col=uCSun*sun+uCAmb*o.b*o.b*1.3;
        float f=exp(-max(el,0.)*k.w); col=mix(col,hz,clamp(f,0.,1.)); return mix(c,col,al*(1.-f*.55)); }
      void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float el=degrees(asin(clamp(d.y,-1.,1.))); float az=degrees(atan(d.x,-d.z));
        if(uMilk>0.&&d.y>0.){ // the Milky Way: a grainy river of light with a dark rift down its middle, rising to the right of the house
          float b=dot(d,uBand), l=atan(dot(d,uBandB),dot(d,uBandA)); vec2 q=vec2(l*.70+b*.72,b*.72-l*.70); float n1=nz(q*1.1).r, n2=nz(q*2.6+.21).r, n3=nz(q*6.7+.6).r, n4=nz(q*17.+.13).r, n5=nz(q*43.+.7).r; float f=n2*.42+n3*.28+n4*.18+n5*.12;
          float w=b+(n1-.5)*.11; float core=exp(-w*w*150.), mid=exp(-w*w*46.), wide=exp(-w*w*11.), heart=exp(-pow((l-.52)/.34,2.));
          float rb=b+.004+(n1-.5)*.15+(n2-.5)*.07; float lane=exp(-rb*rb*420.)*smoothstep(.36,.60,f+.05)+.55*exp(-rb*rb*70.)*smoothstep(.50,.66,f); lane=clamp(lane,0.,1.);
          float m=(core*(.52+.75*heart)+mid*.34+wide*.13)*(.55+.90*f)*(1.-.74*lane); vec3 tint=mix(vec3(.50,.68,1.),vec3(1.,.84,.64),clamp(core*.75*(.45+.8*heart)+lane*.30,0.,1.));
          c+=tint*m*.085*uMilk*smoothstep(1.,17.,el); }
        float m=dot(d,uSun); c+=uGlow*uDisc*smoothstep(.99988,.99996,m)*9.;
        c=cloud(c,uSS,uSK,uSheet,50.,az*uFlip,max(el,.05),c,.30); c=cloud(c,uCS,uCK,uCum,36.,az,max(el,.05),c,.36);
        // the haze and mist of the land carry on into the lowest sky
        if(uMist.x>0.){ float mm=uMist.x/uMist.y*exp(-(cameraPosition.y-uMist.z)*uMist.y)/max(abs(d.y),.0025); float lit=.6; vec3 mc=mix(skyBase(normalize(vec3(d.x,.012,d.z))),skyBase(normalize(vec3(d.x,.16,d.z))),.62); c=mix(c,mc,(1.-exp(-mm))*smoothstep(.05,0.,d.y)); }
        gl_FragColor=vec4(c,1.); }` }));
  dome.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)); dome.frustumCulled = false; dome.renderOrder = 5;

  // Stars: brightness follows the real count (three times as many for every step fainter), crowding towards the Milky Way.
  const n = 120000, p = new Float32Array(n * 3), a = new Float32Array(n * 4); let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const dir = new THREE.Vector3();
  for (let i = 0; i < n; ) { const y = .012 + r() * .988, t = r() * 6.2832, q = Math.sqrt(1 - y * y); dir.set(Math.cos(t) * q, y, Math.sin(t) * q); const b = dir.dot(BAND[0]); if (r() > .10 + .90 * Math.exp(-b * b * 95)) continue;
    const mag = Math.min(2.4, .042 * Math.pow(1 - r() * .99999, -.80) + .075 * Math.exp(-b * b * 120) * r()); p.set([dir.x, dir.y, dir.z], i * 3); a.set([mag, r(), r(), y], i * 4); i++; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aS", new THREE.BufferAttribute(a, 4));
  const uStar = { value: 0 }, uPr = { value: 1 };
  const uQuiet = { value: new THREE.Vector3(-.2, .2, 0) };   // no bright star stands behind the words, only faint dust: right edge, lower edge, strength
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uWind: U.uWind, uStar, uPr, uQuiet }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform float uStar,uPr; uniform vec4 uWind; uniform vec3 uQuiet; varying vec3 vC; void main(){ vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=vec4(q.xy,q.w*.99999,q.w);
      float tw=1.-.25*(1.-aS.w)*(.5+.5*sin(uWind.x*(1.5+aS.z*3.)+aS.z*60.)); float b=aS.x, m=b; gl_PointSize=uPr*(1.45+1.75*smoothstep(.12,2.,b)); b=.02+b*1.15;
      vec3 hue=aS.y<.16?vec3(1.,.74,.50):aS.y<.42?vec3(1.,.93,.82):aS.y<.75?vec3(.86,.92,1.):vec3(.66,.79,1.); vC=mix(vec3(.84,.90,1.),hue,clamp(m*1.6+.15,0.,1.))*b*tw*uStar*smoothstep(.01,.20,aS.w);
      vec2 s=q.xy/q.w; float qt=uQuiet.z*smoothstep(.30,-.02,s.x-uQuiet.x)*smoothstep(-.34,.04,s.y-uQuiet.y); vC*=1.-qt*mix(.62,1.,smoothstep(.03,.16,m)); }`,
    fragmentShader: `precision highp float; varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float k=exp(-dot(q,q)*3.0)*(1.-smoothstep(.7,1.,length(q))); gl_FragColor=vec4(vC*k*1.7,1.); }` }));
  stars.frustumCulled = false; stars.renderOrder = 6;
  return { dome, stars, u, uStar, uPr, uQuiet,
    aim(cam) { u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); stars.visible = uStar.value > .002; },
    dispose() { for (const t of [cs, ck, ss, sk]) { t.source.data.close?.(); t.dispose(); } dome.geometry.dispose(); dome.material.dispose(); g.dispose(); stars.material.dispose(); } };
}
