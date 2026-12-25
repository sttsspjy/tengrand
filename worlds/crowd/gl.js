// Shaders for the square: one sun with a real shadow map, sky light that the crowd itself blocks, buildings and trees
// outside the frame that throw their shadows in, and lamps for the evening.
import * as THREE from "three";

export const LIGHT = /* glsl */`
uniform vec3 uSun, uSunCol, uSky, uBounce, uLampCol; uniform mat4 uShM; uniform vec4 uShI; uniform highp sampler2D uShadow; uniform sampler2D uDen; uniform vec4 uDenR;
uniform vec4 uRoof; uniform vec2 uRoofC; uniform float uExp, uLampOn, uWind; uniform vec4 uLamps[5]; uniform sampler2D uLampSh; uniform vec4 uLampR; uniform vec4 uTr[2], uTm[2]; uniform sampler2D tTree;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec2 disk(int i, float n, float ph){ float r=sqrt((float(i)+.5)/n), t=float(i)*2.3999632+ph; return r*vec2(cos(t),sin(t)); }
// uShI: 1/width, 1/height (per metre), depth range in metres, sun softness (metres of blur per metre)
float sunAt(vec3 P, float bias, float slope){
  vec3 s=(uShM*vec4(P,1.)).xyz; if(any(lessThan(s.xy,vec2(.001)))||any(greaterThan(s.xy,vec2(.999)))) return 1.;
  float ph=ign(gl_FragCoord.xy)*6.2831853, z=s.z*uShI.z-bias, sum=0., n=0.;
  for(int i=0;i<9;i++){ vec2 o=disk(i,9.,ph)*.17; float d=textureLod(uShadow,s.xy+o*uShI.xy,0.).r*uShI.z; if(d<z+o.y*slope){ sum+=d; n++; } }
  if(n<.5) return 1.;
  float r=clamp((z-sum/n)*uShI.w,.022,.20), v=0.;
  for(int i=0;i<14;i++){ vec2 o=disk(i,14.,ph)*r; v+=step(z+o.y*slope, textureLod(uShadow,s.xy+o*uShI.xy,0.).r*uShI.z); }
  return v/14.;
}
// the skyline of the building beside the square, as distances, so every side of the shadow is equally soft
float block(float a, float b, float a0, float a1, float h){ return max(b-h, abs(a-(a0+a1)*.5)-(a1-a0)*.5); }
float roof(vec3 P){ vec2 q=P.xz-uSun.xz/max(uSun.y,.05)*P.y-uRoofC, n=uRoof.xy; float a=q.x*-n.y+q.y*n.x, b=dot(q,n)-uRoof.z, d=b+6.;
  d=min(d,block(a,b,-90.,34.,0.)); d=min(d,block(a,b,-90.,9.,3.6)); d=min(d,block(a,b,-3.6,-1.9,5.5)); d=min(d,block(a,b,-26.,-24.4,5.2)); return smoothstep(-uRoof.w,uRoof.w,d); }
// plane trees beside the square: their side view, thrown onto the ground along the sun
float trees(vec3 P){ float s=1.; vec2 G=P.xz-uSun.xz/max(uSun.y,.05)*P.y; float ph=ign(gl_FragCoord.xy+5.)*6.283;
  for(int i=0;i<2;i++){ if(uTr[i].z<=0.) continue; vec2 d=G-uTr[i].xy; float a=dot(d,uTm[i].xy), h=dot(d,uTm[i].zw); if(a<uTr[i].w||a>1.||h<0.||h>14.) continue;
    a+=sin(uWind+h*.5+a*20.)*.00016*h; float w=.0102*h/max(uSun.y,.1), lod=log2(max(1.,w*22.)); vec2 r=w*.5*vec2(1./46.,1./14.); float v=0.;
    for(int j=0;j<4;j++) v+=textureLod(tTree,vec2(a,h/14.)+disk(j,4.,ph)*r,lod).r; s*=1.-uTr[i].z*v*.25*smoothstep(0.,.05,1.-a); } return s; }
float crowdAt(vec3 P){ vec2 q=(P.xz-uDenR.xy)/uDenR.zw+.5; return textureLod(uDen,q,0.).r; }
vec3 lamps(vec3 P, vec3 N, float wrap){
  vec3 E=vec3(0.); if(uLampOn<=0.) return E; vec4 m=vec4(0.); vec2 q=(P.xz-uLampR.xy)/uLampR.zw+.5; if(P.y<.02 && all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))) { vec2 o=vec2(.045,.018)/uLampR.zw; m=(textureLod(uLampSh,q+o,0.)+textureLod(uLampSh,q-o,0.)+textureLod(uLampSh,q+vec2(-o.y,o.x),0.)+textureLod(uLampSh,q-vec2(-o.y,o.x),0.))*.25; }
  for(int i=0;i<5;i++){ vec3 l=uLamps[i].xyz-P; float r=length(l.xz), d2=dot(l,l), d=sqrt(d2); l/=d; float cone=smoothstep(-.02,.10,l.y)*(1.-(i==0?smoothstep(6.,15.,r):smoothstep(4.,11.5,r))); float sh=i<4? 1.-m[i]*.96 : 1.;
    if(P.y<.4) sh*=mix(.6,1.,smoothstep(.08,.5,r));
    E+=uLamps[i].w*cone*max((dot(N,l)+wrap)/(1.+wrap),0.)*sh*58./(d2+9.); }
  return E*uLampCol*uLampOn; }
uniform vec3 uTintLo, uTintHi; uniform float uContrast, uSat;
vec3 grade(vec3 c){
  c=1.-exp(-c*uExp); c=mix(c*12.92, 1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055, step(.0031308,c));
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat); c+=uContrast*c*(1.-c)*(2.*c-1.); c*=mix(uTintLo,uTintHi,smoothstep(0.,1.,l));
  float g=ign(gl_FragCoord.xy+17.)+ign(gl_FragCoord.yx+51.)-1.; return c+g*.006;
}`;

export const POSE = /* glsl */`
attribute vec4 iA, iB, iC; attribute vec3 aPSA; uniform float uCards; uniform vec2 uClose;
vec2 rot(vec2 p, float a){ float c=cos(a), s=sin(a); return vec2(c*p.x-s*p.y, s*p.x+c*p.y); }
void bend(inout vec3 p, inout vec3 n, float y, float a){ p.y-=y; p.yz=rot(p.yz,a); p.y+=y; n.yz=rot(n.yz,a); }
void pose(out vec3 P, out vec3 N){
  vec3 p=position, n=normal; float hq=floor(iB.w), sit=(iB.w-hq)/.9, hy=hq/20.-1.5;
  float part=aPSA.x, ph=iB.x, wk=iB.y, up=max(iB.z,0.), pt=clamp(-iB.z-2.,0.,1.), fw=iB.z<-1.5?0.:max(-iB.z,0.), stride=.44*wk;
  float one=uClose.x*step(iC.w,.5);
  if(one>0.&&(part<.5||part>6.5)){ // the wind comes from the left of the picture
    vec2 wd=vec2(cos(iA.w)-.25*sin(iA.w), sin(iA.w)+.25*cos(iA.w)); float t=uClose.y, k=part>6.5? clamp((1.42-p.y)/.5,0.,1.) : max(.98-p.y,0.)/.48; k*=k*(part>6.5?2.6:1.);
    float g=.62+.38*sin(t*1.1)*sin(t*.43+1.); p.xz+=wd*one*k*(.085*g+.030*sin(t*3.1-p.y*7.+p.z*9.)); p.y+=one*k*(.03*g+.012*sin(t*3.1-p.y*7.+p.x*11.)); }
  if(part>6.5) part=0.;
  if(part>5.5){ // a sheet: held over the head, or lying on the knees of somebody reading
    float a=uCards*smoothstep(.45,.95,up), r=step(iC.y,-.3)*step(.5,sit); if(a>r){ p*=a*1.34; p.yz=rot(p.yz,.42); n.yz=rot(n.yz,.42); p+=vec3(0.,2.06,.1); } else { p*=r*.62; p.yz=rot(p.yz,-.3); p+=vec3(0.,1.24,.36); } }
  else if(part>.5 && part<2.5){ float sd=part<1.5?0.:3.14159, s=sin(ph+sd);
    float kn=max(0.,sin(ph+sd+1.25))*.95*wk*(1.-sit)+sit*2.25;
    float b=smoothstep(.56,.40,p.y); vec3 q=p, m=n; bend(q,m,.48,kn); p=mix(p,q,b); n=normalize(mix(n,m,b));
    p.x+=sit*(part<1.5?-.07:.07)*(1.-p.y);
    bend(p,n,.9,-s*stride-sit*1.62); }
  else if(part>2.5 && part<4.5){ float side=part<3.5?-1.:1., s=sin(ph+(side<0.?3.14159:0.)); float pg=side>0.?pt:0.;
    float el=(.18+.55*wk+.9*fw+sit*.5)*(1.-up*.7)*(1.-pg), b=smoothstep(1.2,1.06,p.y); vec3 q=p,m=n; bend(q,m,1.13,-el); p=mix(p,q,b); n=normalize(mix(n,m,b));
    bend(p,n,1.4,s*stride*.85*(1.-pg)-fw*.85-sit*.35-pg*1.5);
    float a=side*(.02+up*(2.55+.25*sin(iC.w*7.3))); p.x-=side*.205; p.y-=1.4; p.xy=rot(p.xy,a); p.x+=side*.205; p.y+=1.4+up*.05; n.xy=rot(n.xy,a); }
  else { if(part>4.5){ bend(p,n,1.5,-iC.y*.95+wk*.05); float c=cos(hy), s=sin(hy); p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z); n.xz=vec2(c*n.x+s*n.z,-s*n.x+c*n.z); }
    else if(p.y<.8&&one<.5){ float k=(.8-p.y)/.36; p.z+=sin(ph)*sign(p.x)*-.05*wk*k; p.y+=sit*k*.25; p.z+=sit*k*.22; } }
  if(one>0.) bend(p,n,1.12,-.10*one*smoothstep(1.02,1.40,p.y));
  p.y-=.76*sit; p.y+=(abs(cos(ph))*.045-.02)*wk; bend(p,n,.75,iC.z*mix(smoothstep(.55,1.1,p.y),1.,min(wk*3.,1.)));
  p*=iC.x; float c=cos(iA.w), s=sin(iA.w); p.xz=vec2(c*p.x+s*p.z, -s*p.x+c*p.z); n.xz=vec2(c*n.x+s*n.z, -s*n.x+c*n.z);
  P=p+iA.xyz; N=n;
}`;

export function materials(U) {
  const mk = (o) => new THREE.ShaderMaterial({ uniforms: U, ...o });
  const personFrag = LIGHT + /* glsl */`
    varying vec3 vP, vN, vC; varying vec4 vI; uniform float uSnow, uMirror;
    void main(){ if(uMirror>.5&&vI.z>.6&&vP.y<vI.z) discard; vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
      vec3 P=vP; float den=crowdAt(P), h=clamp(vI.y/1.6,0.,1.), ao=vI.x*mix(1./(1.+den*.62),1.,h*h*.85);
      float sun=0.; if(uSunCol.x+uSunCol.z>.002){ float k=dot(N,uSun); if(k>-.08) sun=sunAt(P+N*.02,.05,0.)*roof(P)*trees(P); }
      float ndl=max(dot(N,uSun)+.06,0.)/1.06; float upv=.5+.5*N.y;
      vec3 E=uSunCol*ndl*sun+mix(uBounce*(1.-h*.35),uSky,upv)*ao*1.05+lamps(P,N,.15)*mix(.55,1.,vI.x);
      // cloth catches a little light at its edges
      vec3 V=normalize(cameraPosition-P); float rim=pow(1.-max(dot(N,V),0.),3.); E+=uSky*rim*.35*ao+uSunCol*rim*.16*sun;
      vec3 c=vC*E; if(uMirror>.5) c*=.8; gl_FragColor=vec4(grade(c),1.); }`;
  const personVert = POSE + /* glsl */`
    uniform sampler2D uWear; uniform float uMirror; varying vec3 vP, vN, vC; varying vec4 vI;
    void main(){ vec3 P,N; pose(P,N); vec3 c=texelFetch(uWear, ivec2(int(aPSA.y+.5), int(iC.w+.5)),0).rgb; vC=c*c*.92+.004; vP=P; vN=N; vI=vec4(aPSA.z,P.y-iA.y,iA.y,0.);
      vec4 g=vec4(P,1.); if(uMirror>.5) g.y=-g.y; gl_Position=projectionMatrix*viewMatrix*g; }`;
  const body = mk({ vertexShader: personVert, fragmentShader: personFrag, side: THREE.FrontSide });
  const mirror = new THREE.ShaderMaterial({ uniforms: { ...U, uMirror: { value: 1 } }, vertexShader: personVert, fragmentShader: personFrag, side: THREE.BackSide });
  const depthFrag = `void main(){ gl_FragColor=vec4(1.); }`;
  const depth = mk({ vertexShader: POSE + `void main(){ vec3 P,N; pose(P,N); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`, fragmentShader: depthFrag, side: THREE.DoubleSide, colorWrite: false });
  const solidDepth = mk({ vertexShader: `void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }`, fragmentShader: depthFrag, side: THREE.DoubleSide, colorWrite: false });
  const lampShade = mk({ vertexShader: POSE + `uniform vec4 uLampR; uniform vec3 uLP; varying float vH; void main(){ vec3 P,N; pose(P,N); vH=P.y; float k=uLP.y/max(uLP.y-P.y,.1); vec2 g=uLP.xz+(P.xz-uLP.xz)*k; vec2 q=(g-uLampR.xy)/uLampR.zw*2.; gl_Position=vec4(q,0.,1.); }`,
    fragmentShader: `uniform vec4 uCh; varying float vH; void main(){ gl_FragColor=uCh*(1.-smoothstep(.2,2.2,vH)*.45); }`, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  lampShade.uniforms = { ...U, uLP: { value: new THREE.Vector3() }, uCh: { value: new THREE.Vector4() } };
  const density = mk({ vertexShader: `uniform vec4 uDenR; uniform float uDenPx; void main(){ vec2 q=(position.xz-uDenR.xy)/uDenR.zw*2.; gl_Position=vec4(q,0.,1.); gl_PointSize=uDenPx; }`,
    fragmentShader: `void main(){ vec2 d=gl_PointCoord*2.-1.; float r=dot(d,d); gl_FragColor=vec4((exp(-r*30.)*1.5+exp(-r*4.)*.42)*step(r,1.),0.,0.,1.); }`, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

  const NOISE = /* glsl */`
    uniform sampler2D tCon, tConH, tNoise; uniform vec3 uStone, uStoneB; uniform float uWet, uSnow, uBump;
    float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float con(vec2 p){ return texture2D(tNoise,p).r; } float soft(vec2 p){ return texture2D(tNoise,p).g; } float grit(vec2 p){ return (texture2D(tCon,p).g-.513)*5.+.5; }`;
  // ---- the ground
  const PLAZA = /* glsl */`
    uniform vec4 uStage, uRing, uTer, uLane, uStrip, uDrain, uQuiet[2], uFall; uniform vec3 uRes; uniform vec3 uCut; uniform vec2 uHome; uniform vec4 uWay[12]; uniform vec3 uWayW[12]; uniform vec4 uPud[8]; uniform float uPudR[8];
    // albedo; w = how much it mirrors; Nl = a rougher normal for the raking light of the lamps
    vec4 paving(vec2 g, out vec3 N, out vec3 Nl, out float damp){
      const mat2 M=mat2(.9703,-.2419,.2419,.9703); vec2 q=M*g, gx=dFdx(g), gy=dFdy(g); float px=max(length(vec2(gx.x,gy.x)),length(vec2(gx.y,gy.y)));
      float big=con(q/61.+.13), mid=con(q/17.3+.4), low=con(q/5.1), fine=grit(q/1.9);
      // f: place in the stone, sz: its size, cell: its name, W: joint width, tone: colour of this kind of stone
      vec2 f, sz, cell; float lk=0., W=.008, sett=0., rnd=.10; vec3 tone=vec3(1.); float mark=0.;
      vec4 S0=length(g-uRing.xy)<uRing.z+3.?uRing:uStage; float rs=length(g-S0.xy); vec2 t=g-uTer.xy, te=min(t,uTer.zw-g); float inT=min(te.x,te.y);
      bool ter=inT>0.;
      float cx=min(min(abs(g.x-uCut.x),abs(g.x-uCut.y)),abs(g.x-uCut.z)), kerb=1e3;
      if(rs<S0.z){ // a round floor: below the steps, and where the one in the middle stands
        float k=floor(rs/1.45), n=max(5.,floor(6.2832*(k+.5)*1.45/2.3)), a=(atan(g.y-S0.y,g.x-S0.x)/6.2832+.5)*n+h1(vec2(k,4.))*3.; sz=vec2(6.2832*rs/n,1.45); cell=vec2(mod(floor(a),n),k+500.); f=vec2(fract(a)*sz.x,rs-k*1.45); tone=vec3(1.05,1.075,1.125); kerb=S0.z-rs; }
      else if(ter){ vec2 b;
        if(g.x<uCut.x){ b=vec2(2.6,.92); tone=vec3(.945,.975,1.045); }                   // long boards of stone beside the drain
        else if(g.x<uCut.y){ b=vec2(2.4); t=g-uHome; tone=vec3(1.035,1.03,1.015); }      // big squares
        else if(g.x<uCut.z){ if(g.y<uLane.w){ if(g.x<uLane.x){ b=vec2(.30,.21); sett=1.; tone=vec3(.90,.895,.89); } else { b=vec2(3.2,uLane.z*.5); t.y=g.y-uLane.y+uLane.z*8.; } } else { b=vec2(2.1,1.05); tone=vec3(1.0,.995,.985); } }
        else { b=vec2(1.95,1.3); tone=vec3(.985,1.0,1.045); }                                                           // the size the plinths are cut to
        float row=floor(t.y/b.y); float sh=(b.x>2.3&&b.x<2.5)?0.:(sett>.5?h1(vec2(row,7.)):mod(row,2.)*.5+.13*h1(vec2(row,3.)))*b.x; f=vec2(mod(t.x+sh,b.x),t.y-row*b.y); sz=b; cell=vec2(floor((t.x+sh)/b.x),row+900.); kerb=min(inT,cx+.55); if(g.x>uCut.y&&g.x<uCut.z){ float dl=abs(g.y-uLane.w); if(g.y<uLane.w) dl=min(dl,abs(g.x-uLane.x)); if(dl<.17){ kerb=.17; lk=abs(g.y-uLane.w)<.17?1.:2.; } } }
      else { // courses of three depths, stone lengths different in every course, and one narrow dark course every 24 m
        float run=mod(q.y+7.2,24.), bay=floor((q.y+7.2)/24.), inB=step(run,.4), y3=mod(run-.4,2.95), k3=floor((run-.4)/2.95), c3=y3<1.2?0.:y3<1.95?1.:2.;
        float yy=run<.4?run:y3-(c3<.5?0.:c3<1.5?1.2:1.95), ch=run<.4?.4:(c3<.5?1.2:c3<1.5?.75:1.), row=bay*64.+(run<.4?60.:k3*3.+c3); if(run>.4+8.*2.95-.001) yy=run-.4-8.*2.95;
        sz=vec2(inB>.5?.8:1.35+1.25*h1(vec2(row,8.)),ch); float off=h1(vec2(row,3.))*sz.x; cell=vec2(floor((q.x+off)/sz.x),row); f=vec2(q.x+off-cell.x*sz.x,yy); tone=mix(vec3(1.),uStoneB/uStone,inB*.5);
        float sd=abs(q.y-uStrip.x)-uStrip.y; if(g.x>uStrip.z&&g.x<uStrip.w&&sd<.34){ kerb=-sd; if(sd<0.) kerb=1.; else kerb=.17; if(sd<0.){ sett=2.; } }
        float rk=rs-S0.z; if(rk<.3) kerb=.17; }
      // kerbs are one long pale stone, the strips beside them small dark setts
      if(kerb<.3){ float a=dot(g,lk>1.5?vec2(0.,1.):lk>.5?vec2(1.,0.):abs(kerb-.17)<.001?vec2(.9703,.2419):(te.y<te.x||cx<kerb)&&cx>.6?vec2(1.,0.):vec2(0.,1.)); if(rs<S0.z+.3) a=atan(g.y-S0.y,g.x-S0.x)*S0.z; sz=vec2(1.5,.3); f=vec2(mod(a,1.5),kerb); cell=vec2(floor(a/1.5),7.); tone=vec3(1.1); sett=0.; }
      else if(lk<.5&&(ter||rs<S0.z)&&kerb<(rs<S0.z?(S0.w>.5?.66:1.05):1.5)) sett=2.;
      if(sett>1.5){ vec2 s=q; if(ter) s=g; if(rs<S0.z) s=vec2(atan(g.y-S0.y,g.x-S0.x)*S0.z,rs); sz=vec2(.26,.19); float row=floor(s.y/sz.y), sh=h1(vec2(row,7.))*.26; cell=vec2(floor((s.x+sh)/sz.x),row+300.); f=vec2(mod(s.x+sh,sz.x),s.y-row*sz.y); tone=vec3(.60,.60,.62); sett=1.; }
      vec2 e=min(f,sz-f); float r=h1(cell), r2=h1(cell.yx+19.);
      float p1=max(px,.004); vec2 jc=clamp(1.-(e-W)/p1,0.,1.)*min(vec2(1.),2.*W/p1+.12); float joint=max(jc.x,jc.y);
      if(sett>.5){ rnd=.34*clamp(.12/px,.2,1.); joint*=clamp(.11/px,0.,1.); }
      vec3 a=uStone*tone; a*=1.+(r-.5)*rnd; a*=mix(vec3(1.025,1.,.965),vec3(.97,1.,1.035),r2);
      // a few stones were replaced and never quite matched
      if(sett<.5){ if(r>.991) a*=vec3(.85,.865,.89); else if(r<.010) a*=vec3(1.08,1.07,1.05); }
      // what years of use leave behind, ten to thirty metres across; quieter where the words are
      float loud=1.; vec2 sc=gl_FragCoord.xy/uRes.xy; sc.y=1.-sc.y; for(int i=0;i<2;i++){ vec2 qd=abs(sc-uQuiet[i].xy)/uQuiet[i].zw; loud*=1.-uRes.z*(1.-smoothstep(.75,1.45,length(qd*qd))); }
      if(sett<.5){ float hr=h1(vec2(floor(cell.x/(ter?5.:6.)),floor(cell.y/(ter?6.:4.))+77.)); a*=1.+loud*(hr>.915?-.115:hr<.075?.085:0.); }
      float wear=soft(q/97.+.6), trod=1.-smoothstep(.0,.05,abs(wear-.5)), old=smoothstep(.50,.66,con(q/71.+.27)); a*=1.+loud*(trod*.05-old*.11*(1.-uSnow*.7)); a*=mix(vec3(1.),vec3(.985,1.,1.02),old*loud);
      a*=1.-uFall.x*smoothstep(uFall.y,uFall.z,-g.y);
      a*=1.+(big-.5)*.16*(.4+.6*loud)+(low-.5)*.05+(fine-.5)*.17;
      // rain water has run along some of the joints and dried there
      float jr=h1(vec2(cell.y,41.)), wetj=smoothstep(.30,.0,e.y+(low-.5)*.22)*step(.70,jr)*smoothstep(.50,.66,con(vec2(g.x*.031+jr*7.,cell.y*.37)));
      float jv=h1(cell+3.), wetv=smoothstep(.12,.0,e.x)*step(.93,jv)*smoothstep(sz.y,0.,f.y); a*=1.-(wetj*.13+wetv*.10)*(1.-sett);
      // old gum
      vec2 gc=floor(q/1.35), gp=(gc+.2+.6*vec2(h1(gc),h1(gc+7.)))*1.35; float gr=.03+.05*h1(gc+3.); a*=1.-.3*step(.82,h1(gc+11.))*smoothstep(.40,.62,mid)*(1.-smoothstep(gr*.6,gr+px*.7,length(q-gp)));
      // a van turned here once
      vec2 tc=floor(q/58.), cc=(tc+.3+.4*vec2(h1(tc+3.),h1(tc+9.)))*58.; float R=10.+6.*h1(tc+5.), rr=length(q-cc), an=atan(q.y-cc.y,q.x-cc.x), arc=smoothstep(.62,.97,cos(an-6.28*h1(tc+15.)))*(.45+.8*fine); float tw=min(abs(rr-R),abs(rr-R-1.6)); a*=1.-.11*arc*loud*smoothstep(.13+px*.5,.05,tw)*(1.-uSnow);
      // the drain along the recording
      if(ter&&g.x<uCut.x&&g.x>uTer.x+1.6){ float dz=abs(g.y-uDrain.x); a*=1.+.07*smoothstep(.62,.55,dz)-.10*smoothstep(1.6,.4,dz)*smoothstep(.45,.62,con(vec2(g.x*.09,3.3))); float gr2=smoothstep(.16+px*.5,.16-px*.5,dz); float slot=mix(.55,step(.45,fract(g.x*12.)),clamp(.04/px,0.,1.)); vec3 iron=vec3(.10,.10,.105)*(.6+slot); a=mix(a,iron,gr2); joint*=1.-gr2; mark=gr2; }
      if(ter&&g.x>uLane.x&&g.x<uCut.z&&g.y<uLane.w){ float lz=abs(mod(g.y-uLane.y,uLane.z)-uLane.z*.0); lz=min(lz,uLane.z-lz); a*=1.-.10*smoothstep(.15+px*.5,.15-px*.5,lz)*smoothstep(uLane.x,uLane.x+3.,g.x); }
      // ways people have worn: which one is nearest
      float wk=1e3, wo=0., wl=9., ws=0., wd=0., ww=1., one=0.; vec2 wn=vec2(1.,0.), wt=vec2(0.,1.); vec2 gw=g+(vec2(con(g/43.),con(g/43.+.5))-.5)*3.2;
      for(int i=0;i<12;i++){ vec2 A=uWay[i].xy, B=uWay[i].zw-A; float L=length(B)+1e-4, u=clamp(dot(gw-A,B)/(L*L),0.,1.); vec2 n=vec2(-B.y,B.x)/L, d=gw-A-B*u; float s=dot(d,n)-uWayW[i].z*sin(u*3.14159), o=abs(dot(d,B)/L), k=(abs(s)+o)/uWayW[i].x; if(k<wk){ wk=k; wo=o; wl=min(u*L,L-u*L); ws=u*L; wd=s; ww=uWayW[i].x; one=uWayW[i].y; wn=n; wt=B/L; } }
      float way=(1.-one)*smoothstep(1.35,.45,wk+(low-.5)*.9); a*=1.+way*.075*(1.-uWet); joint*=1.-way*.35;
      a*=1.-joint*.44*(1.-mark); float mir=0.;
      float H=texture2D(tConH,q/1.9).r; vec2 gH=vec2(texture2D(tConH,(q+vec2(.02,0.))/1.9).r-H, texture2D(tConH,(q+vec2(0.,.02))/1.9).r-H);
      gH-=.10*vec2(jc.x*sign(f.x-sz.x*.5),jc.y*sign(f.y-sz.y*.5)); vec2 tilt=(vec2(r,r2)-.5);
      vec2 nn=(-gH*uBump+tilt*.022)*(1.-uWet*.5), nl=-gH*uBump*1.5+tilt*.10+vec2(low-.5,mid-.5)*.08; damp=0.;
      if(uWet>0.){ // water stands in a few low places, its edge follows the stones
        float pool=-9.; for(int i=0;i<8;i++){ vec4 p=uPud[i]; vec2 d=g-p.xy; float c=cos(uPudR[i]), s=sin(uPudR[i]); d=vec2(c*d.x+s*d.y,-s*d.x+c*d.y)/p.zw; float v=(1.-length(d))*min(p.w,2.4); pool=max(pool,v)+.35*exp(-abs(pool-v)*2.2); }
        pool+=(soft(q/23.)-.5)*2.6+(soft(q/8.+.3)-.5)*1.1; float pud=smoothstep(-.02,.05+px,pool); damp=smoothstep(-.62,-.02,pool+(low-.5)*.3); damp*=damp;
        // the rest is drying: slabs first, the joints and the low stones last
        float dry=smoothstep(.18,.56,soft(q/67.+vec2(.37,.71))*.95+(r-.5)*.16+(low-.5)*.12+smoothstep(.0,.42,min(e.x,e.y))*.10+(fine-.5)*.06); dry=mix(dry,.88,(1.-loud)*.7);
        a*=mix(vec3(.56,.60,.66),vec3(1.03,1.03,1.02),dry); a*=1.-.46*damp; a=mix(a,a*.20,pud); mir=(1.-dry)*.085*(1.-joint)+damp*.10+pud*.80; mir=min(mir,.84); nn*=1.-pud; nl*=1.-pud; damp=max(damp,.25+.4*(1.-dry)); }
      if(uSnow>0.){
        vec3 sn=vec3(.80,.832,.875)*(1.+(low-.5)*.035+(mid-.5)*.05+(big-.5)*.08);
        vec2 g1=vec2(con((q+vec2(.35,0.))/11.)-con((q-vec2(.35,0.))/11.),con((q+vec2(0.,.35))/11.)-con((q-vec2(0.,.35))/11.)), g2=vec2(con((q+vec2(.09,0.))/3.1)-con((q-vec2(.09,0.))/3.1),con((q+vec2(0.,.09))/3.1)-con((q-vec2(0.,.09))/3.1)); vec2 sN=-(g1*.27+g2*.15)*clamp(uSun.y*2.3,.5,1.);
        float bare=smoothstep(.70,.86,low*.5+fine*.35+.10*r); bare*=.35*(1.-smoothstep(.2,.6,way)); // here and there the stone shows through
        float far=clamp(1.3-px*9.,0.,1.);
        if(one<.5){ // trodden snow: many steps on top of each other, a low bank on either side
          float ends=smoothstep(.2,4.,wl+(fine-.5)*2.), in_=smoothstep(1.12,.86,wk+(fine-.5)*.16)*ends, bank=exp(-pow((wk-1.16)/.17,2.))*ends; vec2 st=vec2(ws/.44,wd/.27); float pr=0.; vec2 pn=vec2(0.);
          for(int k=0;k<2;k++){ vec2 s2=st+float(k)*vec2(.47,.53), c=floor(s2), d=fract(s2)-.5-(vec2(h1(c+float(k)*17.),h1(c+9.))-.5)*.45; float v=smoothstep(.36,.16,length(d*vec2(1.05,1.25)))*step(.18,h1(c+4.)); pr=max(pr,v); pn+=d*v; }
          sn=mix(sn,sn*vec3(.865,.89,.925)*(1.-pr*.10*far),in_); sN=mix(sN,sN*.4+(wt*pn.x+wn*pn.y)*.30*far,in_); sN+=wn*sign(wd)*bank*(wk<1.16?-1.:1.)*.19; sn*=1.+bank*.03; bare*=1.-in_; }
        else { // one person went this way: left, right, left
          float i0=floor(ws/.72), side=mod(i0,2.)*2.-1.; vec2 d=vec2(ws-(i0+.5)*.72,wd-side*.13); float l=length(d/vec2(.165,.068)), v=smoothstep(1.15,.75,l), rim=exp(-pow((l-1.25)/.24,2.)); float vis=clamp(.16/px,.35,1.); vis*=step(wo,.12); sn*=1.-v*.26*vis; sn*=1.+rim*.05; sN+=(wt*d.x/.165+wn*d.y/.068)*(v*.34-rim*.10)*vis; bare*=1.-max(v,rim); }
        for(int i=0;i<5;i++){ vec2 d=g-uLamps[i].xz; float l=length(d); if(l<1.4){ sN+=d/max(l,.05)*.55*smoothstep(1.3,.5,l)*smoothstep(.02,.3,l); bare=0.; } } // drifts round the poles
        nn=mix(sN,nn,bare); nl=mix(sN*1.5+tilt*.0,nl,bare); a=mix(sn,a*vec3(.62,.64,.68),bare); mir=0.; }
      N=normalize(vec3(nn.x,1.,nn.y)); Nl=normalize(vec3(nl.x,1.,nl.y)); return vec4(a,mir); }`;
  const ground = mk({ vertexShader: `varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: LIGHT + NOISE + PLAZA + /* glsl */`
      varying vec3 vP; void main(){ vec3 N, Nl; float damp; vec4 a=paving(vP.xz,N,Nl,damp);
        float den=crowdAt(vP), ao=1./(1.+den*.5); float sun=0.; if(uSunCol.x+uSunCol.z>.002) sun=sunAt(vP,.035,1./tan(asin(clamp(uSun.y,.05,.99))))*roof(vP)*trees(vP);
        vec3 E=uSunCol*max(dot(N,uSun),0.)*sun+uSky*ao*(.75+.25*N.y)+uBounce*.18*ao+lamps(vP,Nl,0.);
        vec3 V=normalize(cameraPosition-vP), H=normalize(V+uSun); E+=uSunCol*sun*uWet*pow(max(dot(N,H),0.),60.)*1.2;
        // on damp stone a lamp is a long upright streak
        vec3 gl=vec3(0.); if(uWet>.5&&uLampOn>0.){ for(int i=0;i<5;i++){ vec2 R=mix(cameraPosition.xz,uLamps[i].xz,cameraPosition.y/(cameraPosition.y+uLamps[i].y)), d=vP.xz-R, v=normalize(cameraPosition.xz-R); float al=dot(d,v), ac=d.x*v.y-d.y*v.x+Nl.x*.5; gl+=exp(-ac*ac/mix(.16,.035,step(.3,a.w))-al*al/22.)*uLampCol*.24*(.35+.65*damp); } gl*=uLampOn*mix(1.,3.4,step(.3,a.w)); }
        gl_FragColor=vec4(grade(a.rgb*E+gl),1.-a.w); }`, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const instVert = (extra = "", set = "") => `uniform float uMirror; attribute vec3 iCol; ${extra} varying vec3 vP,vN,vC,vL; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0],instanceMatrix[0]),dot(instanceMatrix[1],instanceMatrix[1]),dot(instanceMatrix[2],instanceMatrix[2])))); vC=iCol; vL=position; ${set} if(uMirror>.5) w.y=-w.y; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const SUNK = `float k=dot(N,uSun), sun=0.; if(uSunCol.x+uSunCol.z>.002&&k>0.) sun=sunAt(vP+N*.04,.05,N.y>.5?1./tan(asin(clamp(uSun.y,.05,.99))):0.)*roof(vP)*trees(vP);`;
  // ---- props and lamps
  const solid = mk({ vertexShader: instVert(), side: THREE.FrontSide,
    fragmentShader: LIGHT + NOISE + /* glsl */`
      varying vec3 vP,vN,vC,vL; void main(){ if(vP.y<-.02) discard; vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); if(!gl_FrontFacing) N=-N;
        if(vC.r>1.5){ // the glass below the shade
          float nv=max(dot(N,V),0.); vec3 off=vec3(.42,.44,.46)*(uSky*.8+uSunCol*max(dot(N,uSun),0.)*.5+uBounce*.4), on=mix(vec3(.9,.38,.10),vec3(2.5,1.45,.62),smoothstep(.10,.85,nv)); gl_FragColor=vec4(grade(mix(off,on,uLampOn)),1.); return; }
        float t=con(vL.zx*vec2(.9,.12)+vL.y*.3)*.6+con(vL.xz/7.+.1)*.4; vec3 a=vC*(1.+(t-.5)*.5); if(uSnow>.5&&N.y>.5&&vC.b>.02&&vC.r<vC.b*2.&&vC.r>.12) a=mix(a,vec3(.8,.83,.87),smoothstep(.36,.55,t)*.8);
        float den=crowdAt(vP), ao=N.y>.5?1./(1.+den*.3):mix(.42,1.,smoothstep(0.,1.6,vP.y)); ${SUNK}
        vec3 E=uSunCol*max(k,0.)*sun+mix(uBounce*1.1,uSky,.5+.5*N.y)*ao+lamps(vP,N,.1); gl_FragColor=vec4(grade(a*E),1.); }` });
  // ---- cut stone: the steps and the plinths. aUV is metres along the face, metres down from its top edge, and which face
  const stoneFrag = LIGHT + NOISE + /* glsl */`
      varying vec3 vP,vN,vC,vL,vU; void main(){ if(vP.y<-.02) discard; vec3 N=normalize(vN); vec2 u=vU.xy; bool top=N.y>.5; float px=max(length(fwidth(u)),.004);
        vec2 b=top?vec2(1.95,1.3):vec2(1.95,1.3); float v=top?u.y:u.y-.20, row=floor(v/b.y); if(!top&&u.y<.20){ row=-3.; v=u.y; b.y=.20; } else v-=row*b.y; if(vU.z>10.) { b=vec2(2.2,4.); v=u.y; row=floor(vU.z); }
        float sh=(mod(abs(row),2.)*.5+vU.z*.37)*b.x; vec2 f=vec2(mod(u.x+sh,b.x),v), cell=vec2(floor((u.x+sh)/b.x),row+vU.z*13.), e=vec2(min(f.x,b.x-f.x),min(f.y,b.y-f.y)); if(vU.z>10.) e.y=9.;
        float r=h1(cell), r2=h1(cell+5.); vec2 jc=clamp(1.-(e-.009)/px,0.,1.)*min(1.,.018/px+.15); float joint=max(jc.x,jc.y);
        float t=con(u/3.3+r*3.), t2=con(u/.9+.3), g=grit(u/1.3); vec3 a=vC*(1.+(r-.5)*.15)*mix(vec3(1.025,1.,.97),vec3(.975,1.,1.03),r2)*(1.+(t-.5)*.16+(g-.5)*.16); a*=1.-joint*.42;
        float edge=top?1.:u.y; // the arris is worn pale, and chipped
        if(!top){ a*=1.+.16*smoothstep(.06,.0,edge); a*=1.-.35*step(.62,t2+.10*g)*smoothstep(.10,.02,edge+(g-.5)*.05); a*=1.-.20*smoothstep(.52,.75,con(vec2(u.x*.9+vU.z,u.y*.07)))*smoothstep(2.6,.1,edge); }
        if(!top||vP.y<.05){ float d=smoothstep(.75,.05,vP.y+(t2-.5)*.6+(t-.5)*.4); a*=1.-.34*d; } if(uWet>.5) a*=top?vec3(.74,.81,.91)*(.95+.10*smoothstep(.1,.9,t)):vec3(.66,.69,.74); if(uSnow>.5){ float c=top?(vC.r>.4&&vL.y>-90.?mix(.72,.97,smoothstep(.30,.44,t*.6+t2*.4)):0.):0.; a=mix(a,vec3(.80,.83,.875),c); }
        float den=crowdAt(vP), ao=top?1./(1.+den*.42):mix(.40,1.,smoothstep(0.,1.7,vP.y)); N=normalize(N+(vec3(r,r2,h1(cell+8.))-.5)*.05); ${SUNK}
        vec3 E=uSunCol*max(k,0.)*sun+mix(uBounce*1.25,uSky,.5+.5*N.y)*ao+lamps(vP,N,.1); gl_FragColor=vec4(grade(a*E),1.); }`;
  const stone = mk({ vertexShader: instVert("attribute vec3 aUV; varying vec3 vU;", "vU=aUV;"), fragmentShader: stoneFrag, side: THREE.FrontSide });
  // the sky as standing water shows it: broken cloud, moving off
  const heaven = new THREE.ShaderMaterial({ uniforms: { ...U, uHi: { value: new THREE.Vector3() }, uLo: { value: new THREE.Vector3() } }, depthWrite: false, depthTest: false, vertexShader: `varying vec2 vS; void main(){ vec4 w=modelMatrix*vec4(position,1.); vS=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: NOISE + `uniform vec3 uHi, uLo, uRes; varying vec2 vS; void main(){ vec2 p=vS/85.; float c=soft(p)*.62+soft(p*2.7+.3)*.26+con(p*3.1)*.22, h=1.-gl_FragCoord.y/uRes.y; h=smoothstep(1.05,-.05,h); vec3 s=mix(uLo,uHi,h*.85+.05); gl_FragColor=vec4(mix(s,uHi,smoothstep(.44,.70,c)*(.35+.45*h)),1.); }` });
  const twin = (m) => new THREE.ShaderMaterial({ uniforms: { ...U, uMirror: { value: 1 } }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, side: THREE.BackSide });
  return { heaven, solidMirror: twin(solid), stoneMirror: twin(stone), body, mirror, depth, solidDepth, lampShade, density, ground, solid, stone };
}
