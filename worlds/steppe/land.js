// The ground: height field made once on the GPU, a soft sun-shadow ceiling redrawn as the sun moves, and the terrain mesh.
import * as THREE from "three";
import { HASH, COMMON, FULL_VS } from "./glsl.js";

export const DOM = new THREE.Vector3(100, -1100, 6144);
// Hills placed by hand: x, z, half length, half depth, heading of the short axis (deg), height, squareness, how far it smooths the folds under it (as if this high).
const HILLS = [
  [172, -494, 112, 66, 44, 56, 1.0],     // the slope that carries the line
  [470, -560, 300, 120, 70, 74, 1.0],
  [-430, -760, 300, 110, -30, 21, 1.0, 44],  // shoulders behind the letters
  [-760, -1150, 420, 150, -34, 42, 1.0, 88],
  [82, -1284, 120, 66, 25, 17, 1.0],     // the house
  [262, -1334, 170, 44, 112, 9, 1.0],    // the masts
  [-345, -1130, 124, 74, -33, 38, 1.0],  // stands dark behind the stones
  [-600, -1640, 330, 170, -40, 46, 1.0],
  [520, -1815, 420, 170, 60, 70, 1.0],
  [330, -985, 120, 62, 14, 31, .72, -1],   // a ridge line behind the masts as the view turns to the house
  [340, -700, 120, 70, -9, 52, .74, -1],
];
// Level places: from x, z to x, z, radius, height.
const PADS = [[-88, -160, -16, -209, 20, 3.4], [-20, -84, 6, -96, 34, -2.4], [0, 0, 2, -14, 24, 2.4], [2, -876, -3, -892, 26, 6.5], [-100, -990, -40, -1030, 30, 5], [-95, -917, 18, -991, 11, 14.8], [70, -1472, 104, -1326, 15, 18.5], [-12, -1038, -37, -1106, 24, 7], [81, -1282, 83, -1285, 11, 21.5]];
const PATH = [[0, 60], [10, -300], [-20, -640], [0, -900], [-15, -1060], [27, -1180], [35, -1374], [157, -1352], [240, -1318]];
// Lanes kept low so the rising and setting sun reach the ground: x, z, x, z, half width.
const LANES = [[-50, -186, -2200, -1328, 300], [0, -1060, 2300, -2140, 420]];

const heightFS = /* glsl */`
precision highp float; uniform vec3 uDom; uniform float uN; uniform vec4 uHA[${HILLS.length}]; uniform vec4 uHB[${HILLS.length}]; uniform vec4 uPads[${PADS.length}]; uniform vec2 uPadR[${PADS.length}]; uniform vec4 uLn[2]; uniform vec2 uLw; uniform vec2 uPath[${PATH.length}];
${HASH}
vec3 nd(vec2 x){ vec2 i=floor(x),f=fract(x); vec2 u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.); float a=h12(i),b=h12(i+vec2(1,0)),c=h12(i+vec2(0,1)),d=h12(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
// Later octaves are held back where the slope is already steep, which gives smooth folded flanks and soft gullies.
float folds(vec2 p,int n){ float s=0.,a=1.; vec2 d=vec2(0.); mat2 m=mat2(.8,-.6,.6,.8); for(int i=0;i<n;i++){ vec3 q=nd(p); d+=q.yz*a; s+=a*(q.x-.5)/(1.+dot(d,d)*.85); a*=.47; p=m*p*2.07+17.3; } return s; }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
void main(){
  vec2 p=((gl_FragCoord.xy)/uN-.5)*uDom.z+uDom.xy; float dc=1e9; for(int i=0;i<${PATH.length - 1};i++) dc=min(dc,seg(p,uPath[i],uPath[i+1]));
  vec2 w=vec2(nd(p/700.).x,nd(p/700.+31.).x)-.5;
  float open=smoothstep(160.,1300.,dc), wide=smoothstep(900.,2500.,dc); float lane=1.; for(int i=0;i<2;i++) lane=min(lane,smoothstep(uLw[i]*.35,uLw[i]*1.6,seg(p,uLn[i].xy,uLn[i].zw)));
  float h=folds((p+w*260.)/700.,7)*mix(9.,104.,open)*mix(.30,1.,lane)+open*8.*lane;
  h+=wide*mix(.10,1.,lane)*(150.*pow(clamp(1.-abs(folds((p+w*600.)/1700.+7.,6))*2.4,0.,1.),1.6)+80.*folds(p/800.+3.,7));
  h+=(nd(p/64.).x-.5)*3.2+(nd(p/25.).x-.5)*.9;
  float add=0.,calm=0.; for(int i=0;i<${HILLS.length};i++){ vec4 a=uHA[i],b=uHB[i]; vec2 q=p-a.xy; float cs=cos(b.x),sn=sin(b.x); vec2 al=vec2(cs,sn),de=vec2(sn,-cs);
    vec2 e=vec2(dot(q,al)/a.z,dot(q,de)/a.w); e+=(vec2(nd(p/150.+float(i)*7.).x,nd(p/110.+float(i)*3.).x)-.5)*vec2(.35,.28);
    float k=exp(-pow(dot(e,e)*.5,b.z)); if(b.w<0.) k*=1.+1.3*folds(p/170.+9.,6); add+=b.y*k; calm+=max(b.w,0.)*k; }
  h=h*mix(1.,.45,smoothstep(6.,30.,calm))*mix(1.,.22,smoothstep(200.,120.,length(p-vec2(140.,-470.))))+add;
  for(int i=0;i<${PADS.length};i++){ vec4 a=uPads[i]; float k=1.-smoothstep(uPadR[i].x*.45,uPadR[i].x*1.8,seg(p,a.xy,a.zw)); h=mix(h,uPadR[i].y+(nd(p/64.).x-.5)*1.2+(nd(p/17.).x-.5)*.35,k); }
  gl_FragColor=vec4(h,0.,0.,1.); }`;
const normalFS = /* glsl */`
precision highp float; uniform sampler2D uSrc; uniform float uN; uniform vec3 uDom;
void main(){ ivec2 c=ivec2(gl_FragCoord.xy); int m=int(uN)-1;
  #define T(x,y) texelFetch(uSrc,clamp(c+ivec2(x,y),ivec2(0),ivec2(m)),0).r
  float s=uDom.z/uN; float l=T(-1,0),r=T(1,0),d=T(0,-1),u=T(0,1); vec3 n=normalize(vec3(l-r,2.*s,d-u));
  float hollow=(T(-6,0)+T(6,0)+T(0,-6)+T(0,6))*.25-T(0,0); gl_FragColor=vec4(n,clamp(hollow/6.,-1.,1.)); }`;
const copyFS = /* glsl */`precision highp float; uniform sampler2D uSrc; uniform float uN; void main(){ gl_FragColor=vec4(texture(uSrc,gl_FragCoord.xy/uN).r); }`;
// Height below which the sun is hidden, for every place on the map. Letters and stones can then be lit from the top down.
const ceilFS = /* glsl */`
precision highp float; uniform sampler2D uSrc; uniform float uN; uniform vec3 uDom,uSun;
void main(){ vec2 uv=gl_FragCoord.xy/uN; vec2 dir=normalize(uSun.xz); float tn=uSun.y/length(uSun.xz); float c=-200.,s=14.;
  for(int i=0;i<30;i++){ vec2 q=uv+dir*s/uDom.z; c=max(c,textureLod(uSrc,q,0.).r-s*tn); s=s*1.17+5.; }
  gl_FragColor=vec4(c); }`;
const noiseFS = /* glsl */`
precision highp float; uniform float uN; ${HASH}
float vn(vec2 x,float per){ x*=per; vec2 i=floor(x),f=fract(x); vec2 u=f*f*f*(f*(f*6.-15.)+10.); 
  #define G(o) dot(h22(mod(i+o,per)+per*1.7)*2.-1.,f-o)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y); }
float fb(vec2 p,float per){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*vn(p,per); per*=2.; a*=.5; } return clamp(s*1.15+.5,0.,1.); }
float tuft(vec2 x,float per){ x*=per; vec2 i=floor(x),f=fract(x); float d=9.; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){ vec2 o=vec2(a,b); vec2 r=h22(mod(i+o,per)+3.1)+o-f; d=min(d,dot(r,r)); } return 1.-min(sqrt(d),1.); }
float mixT(vec2 p){ return tuft(p,30.)*.5+tuft(p,63.)*.32+tuft(p,128.)*.18; }
void main(){ vec2 p=gl_FragCoord.xy/uN; float e=1./uN; float t=mixT(p);
  gl_FragColor=vec4(fb(p,4.),t,mixT(p+vec2(e,0.))-t,mixT(p+vec2(0.,e))-t); }`;

export function createLand(renderer, U, { mobile }) {
  const N = mobile ? 1024 : 2048, CPU = 1024, CN = mobile ? 512 : 768;
  const quad = new THREE.Mesh(new THREE.BufferGeometry(), null); quad.frustumCulled = false;
  quad.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
  const cam = new THREE.Camera();
  const pass = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
  const draw = (mat, rt) => { quad.material = mat; renderer.setRenderTarget(rt); renderer.render(quad, cam); renderer.setRenderTarget(null); };
  const rt = (n, format, type, extra) => new THREE.WebGLRenderTarget(n, n, { format, type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...extra });
  const linear = renderer.extensions.has("OES_texture_float_linear");
  const hT = rt(N, THREE.RedFormat, linear ? THREE.FloatType : THREE.HalfFloatType), nT = rt(N, THREE.RGBAFormat, THREE.HalfFloatType), cT = rt(CN, THREE.RedFormat, THREE.HalfFloatType);
  const zT = rt(512, THREE.RGBAFormat, THREE.HalfFloatType, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  const mH = pass(heightFS, { uDom: { value: DOM }, uN: { value: N }, uHA: { value: HILLS.map((h) => new THREE.Vector4(h[0], h[1], h[2], h[3])) }, uHB: { value: HILLS.map((h) => new THREE.Vector4(h[4] * Math.PI / 180, h[5], h[6], h[7] ?? h[5])) }, uPads: { value: PADS.map((p) => new THREE.Vector4(p[0], p[1], p[2], p[3])) }, uPadR: { value: PADS.map((p) => new THREE.Vector2(p[4], p[5])) }, uLn: { value: LANES.map((l) => new THREE.Vector4(l[0], l[1], l[2], l[3])) }, uLw: { value: new THREE.Vector2(LANES[0][4], LANES[1][4]) }, uPath: { value: PATH.map((p) => new THREE.Vector2(...p)) } });
  const mN = pass(normalFS, { uSrc: { value: hT.texture }, uN: { value: N }, uDom: { value: DOM } });
  const mC = pass(ceilFS, { uSrc: { value: hT.texture }, uN: { value: CN }, uDom: { value: DOM }, uSun: U.uSun });
  const mZ = pass(noiseFS, { uN: { value: 512 } }), mR = pass(copyFS, { uSrc: { value: hT.texture }, uN: { value: CPU } });
  draw(mH, hT); draw(mN, nT); draw(mZ, zT);
  const read = rt(CPU, THREE.RGBAFormat, THREE.FloatType); draw(mR, read);
  const buf = new Float32Array(CPU * CPU * 4); renderer.readRenderTargetPixels(read, 0, 0, CPU, CPU, buf); read.dispose(); mR.dispose(); mZ.dispose(); mN.dispose(); mH.dispose();
  const map = new Float32Array(CPU * CPU); for (let i = 0; i < map.length; i++) map[i] = buf[i * 4];
  const height = (x, z) => { const u = Math.min(CPU - 1.01, Math.max(0, ((x - DOM.x) / DOM.z + .5) * CPU - .5)), v = Math.min(CPU - 1.01, Math.max(0, ((z - DOM.y) / DOM.z + .5) * CPU - .5)); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * CPU + i; return (map[k] * (1 - a) + map[k + 1] * a) * (1 - b) + (map[k + CPU] * (1 - a) + map[k + CPU + 1] * a) * b; };
  U.uHgt.value = hT.texture; U.uNrm.value = nT.texture; U.uCeil.value = cT.texture; U.uNoise.value = zT.texture; U.uDom.value.copy(DOM);

  // A fan of ground in front of the camera, fine near and coarse far.
  const A = mobile ? 300 : 560, R = mobile ? 240 : 380, r0 = .4, r1 = 3600, pos = new Float32Array(A * R * 3), idx = new Uint32Array((A - 1) * (R - 1) * 6);
  for (let j = 0, k = 0; j < R; j++) for (let i = 0; i < A; i++, k += 3) { pos[k] = (i / (A - 1)) * 2 - 1; pos[k + 1] = r0 * Math.pow(r1 / r0, j / (R - 1)); }
  for (let j = 0, k = 0; j < R - 1; j++) for (let i = 0; i < A - 1; i++) { const a = j * A + i; idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + A; idx[k++] = a + 1; idx[k++] = a + A + 1; idx[k++] = a + A; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const uFan = { value: new THREE.Vector4(0, 0, 0, .9) }; // x, z, heading, half angle
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uFan }, side: THREE.DoubleSide,
    vertexShader: COMMON + /* glsl */`uniform vec4 uFan; varying vec3 vP;
      void main(){ float a=uFan.z+position.x*uFan.w; vec2 p=uFan.xy+vec2(sin(a),-cos(a))*position.y; vP=vec3(p.x,hgt(p),p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: COMMON + /* glsl */`varying vec3 vP;
      void main(){ vec3 V=cameraPosition-vP; float L=length(V); V/=L; vec4 nm=textureLod(uNrm,dom(vP.xz),0.); vec3 N=normalize(nm.xyz);
        vec4 a=nz(vP.xz/26.), b=nz(vP.xz/83.+.41); 
        float near=1.-smoothstep(120.,900.,L);
        float snow=uGrass.w;
        vec2 bump=(a.zw*1.6*(1.-smoothstep(40.,320.,L))+b.zw*2.6*(1.-smoothstep(150.,1300.,L)));
        vec3 Nb=normalize(N+vec3(-bump.x,0.,-bump.y)*mix(.55,.62,snow));
        vec3 wn=windAt(vP.xz), hd=handAt(vP.xz); float g=max(max(gustAt(vP.xz)*(1.-.5*uGust.y),wn.x),hd.x*1.1); float pr=uGust.y<.001?0.:smoothstep(.35,.7,maskAt(vP)*wn.y); float comb=pr>.01?combAt(vP.xz):0.; float flat1=max(wn.x*.8,hd.x);
        vec3 alb=grassCol(vP.xz,b.g*.6+a.g*.4);
        float tuft=mix(mix(.62,.86,smoothstep(50.,160.,L)),1.10,smoothstep(.25,.75,a.g*.5+b.g*.5)); alb*=mix(tuft,1.,smoothstep(300.,1400.,L)*.7)*(1.-nm.w*.35);
        float vis=min(ceilVis(vec3(vP.x,hgt(vP.xz)+.3,vP.z)),objVis(vP,gl_FragCoord.xy))*cloudVis(vP.xz,vP.y);
        float under=mix(.26,1.,smoothstep(4.,80.,L));                                            // the floor between near blades is dark
        vec3 c;
        if(snow>.5){ vec3 s=mix(vec3(.80,.84,.90),vec3(.90,.91,.93),b.g); float nl=max(dot(Nb,uSun),0.); vec3 col=s*(uSunCol*vis*(nl*.70+.02)+mix(uBounce,uAmb,N.y*.5+.5)*1.25*(1.-nm.w*.3));
          float straw=smoothstep(.50,.80,a.g*.45+b.g*.35+nz(vP.xz/210.).r*.35)*.75; vec3 st=grassLight(alb*under,Nb,V,vis,.6,g*.4);
          straw*=(1.-.72*uGust.y)*(1.-.96*drift(vP.xz)); c=mix(col,st,straw);
          if(pr>.01){ vec3 bare=grassLight(mix(uPress,uGA,.45)*(.5+.8*comb),N,V,vis,.4,0.)*stand(vP); c=mix(c,bare,pr); } c*=1.-.10*wn.z; c+=vec3(.9)*wn.x*(uSunCol*vis*.06+uAmb*.05); }  // in winter the gust blows the snow off the grass
        else { c=grassLight(alb*under,Nb,V,vis,.55*near+.25,g*.75*(1.-.35*uGust.y))*(1.-.38*uGust.y*(1.-.85*flat1))*(1.-.26*wn.z)*(1.+.22*flat1); 
          if(pr>.01){ vec3 press=grassLight(mix(uPress,uGB,.45)*(.46+.84*comb),N,V,vis,.4,0.)*stand(vP); c=mix(c,press,pr); } }
        if(hd.x>.01&&snow<.5) c=mix(c,grassLight(mix(uPress,uGC,.45)*(.42+.6*a.g),N,V,vis,.4,.1)*mix(under,1.,.6),hd.x*.75);
        vec3 wr=wearAt(vP.xz); vec3 soil=mix(mix(uGC,vec3(.40,.34,.27),.62)*(.62+.6*a.g),vec3(.66,.68,.72),snow*.75); if(wr.r>.01) c=mix(c,soil*(uSunCol*vis*max(dot(N,uSun),0.)+mix(uBounce,uAmb,.8)),wr.r*smoothstep(.15,.45,wr.r+(a.g-.5)*.5)); c*=1.-.62*wr.g;
        c+=mix(alb,vec3(.8),snow*.8)*lampAt(vP,Nb,0.)*mix(under,1.,.5); gl_FragColor=vec4(clamp(air(c,vP),0.,60.),1.); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  let last = "";
  return { mesh, height,
    sun(force) { const s = U.uSun.value, k = s.x.toFixed(4) + s.y.toFixed(4); if (!force && k === last) return; last = k; draw(mC, cT); },
    aim(cam2, heading, half) { uFan.value.set(cam2.position.x, cam2.position.z, heading, half); },
    dispose() { for (const t of [hT, nT, cT, zT]) t.dispose(); geo.dispose(); mat.dispose(); mC.dispose(); quad.geometry.dispose(); } };
}
