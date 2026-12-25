// Shared shader code. Units are metres; the view looks south (-z), east is -x, west is +x.
// The height-fog integral follows Inigo Quilez's article (MIT snippet); the hash follows Dave Hoskins (MIT). Everything else is original.
export const HASH = /* glsl */`
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }`;

export const COMMON = /* glsl */`
precision highp float; precision highp sampler2D;
uniform sampler2D uHgt, uNrm, uCeil, uNoise, uShadow, uTxt;
uniform vec3 uDom;                       // centre x, centre z, size
uniform vec3 uSun, uSunCol, uAmb, uBounce;
uniform vec3 uHor, uMid, uZen, uGlow;
uniform vec2 uHaze; uniform vec4 uMist;  // mist: density, falloff, base height, patchiness
uniform vec4 uCover;                     // cloud shadow: strength, threshold, softness, drift
uniform vec4 uSpot,uShade;                      // pool of light: x, z, radius, strength
uniform mat4 uShadowM; uniform float uShadowS; uniform vec4 uShadowP; // on, texel, range, bias
uniform vec4 uWind;                      // phase, gustiness, dir x, dir z
uniform vec2 uLay; uniform float uLayS;                       // which way the pressed grass lies
uniform sampler2D uWear; uniform vec4 uWearR;  // worn ground: r bare, g shade at a foot, b long grass; centre x, z, size, on
uniform vec3 uLampP[2], uLampN[2], uLampC; // the two lit windows
uniform vec4 uRing, uTrail[10]; uniform float uHand,uHandK;   // ring of a press; where the hand has been: x, z, radius, how flat
uniform mat4 uTxtM; uniform vec4 uGust, uLine, uWave;  // metres the gust has come, on, the second gust, blade height; slope: centre and direction; the slow wave: metres, strength
uniform vec3 uGA, uGB, uGC, uPl, uPress; uniform vec4 uGrass; // height, density, dryness, snow
vec2 dom(vec2 p){ return (p-uDom.xy)/uDom.z+.5; }
float hgt(vec2 p){ return textureLod(uHgt,dom(p),0.).r; }
vec4 nz(vec2 p){ return texture(uNoise,p); }
vec4 nzl(vec2 p){ return textureLod(uNoise,p,0.); }

vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uMid,uHor,exp(-h*9.)); c=mix(uZen,c,exp(-h*2.1));
  float az=dot(normalize(vec3(d.x,1e-4,d.z)),normalize(vec3(uSun.x,1e-4,uSun.z)));
  float side=pow(max(az*.5+.5,0.),5.);
  float m=max(dot(d,uSun),0.);
  c+=uGlow*(side*exp(-h*6.5)*.30+pow(m,14.)*.26*exp(-h*1.6)+pow(m,180.)*.5);
  return c;
}
float optical(vec3 r,float L,float y0,vec2 k){ float a=r.y/L*k.y; return k.x*exp(-max(y0,-40.)*k.y)*(abs(a)>1e-5?(1.-exp(-L*a))/a:L); }
// Hills dissolve into the exact sky behind them; low ground fills with mist.
vec3 air(vec3 col,vec3 wp){
  vec3 r=wp-cameraPosition; float L=length(r); vec3 d=r/L;
  vec3 far=skyBase(normalize(vec3(d.x,max(d.y,.012),d.z)));
  float od=optical(r,L,cameraPosition.y,uHaze);
  vec3 T=exp(-od*vec3(.80,1.,1.34)); col=col*T+far*(1.-T);
  if(uMist.x>0.){ float m=optical(r,L,cameraPosition.y-uMist.z,uMist.xy);
    vec2 q=wp.xz+vec2(uWind.x*2.2,uWind.x*.7);
    float n=nzl(vec2(q.x/330.,q.y/118.)).r*.64+nzl(vec2(q.x/88.+.2,q.y/39.)).r*.36;   // banks lying across the low ground, with open grass between them
    m*=mix(1.,smoothstep(.41,.60,n)*1.75+.05,uMist.w);
    float lit=smoothstep(-6.,10.,wp.y-textureLod(uCeil,dom(wp.xz),0.).r);
    float s=pow(max(dot(d,uSun),0.),3.);
    vec3 soft=skyBase(normalize(vec3(d.x,.16,d.z))); vec3 mc=mix(far,soft,.62)*mix(.86,1.02,lit)+uSunCol*lit*(.02+.07*s);
    float t=1.-exp(-m); col=mix(col,mc,t); }
  return col;
}
// The gap in the cloud. Long along the view, so the pool reads from where we stand.
uniform float uSpotG;
float spotAt(vec2 p){ if(uSpot.w<.001) return 0.; vec2 o=p-uSpot.xy, ax=cameraPosition.xz-uSpot.xy; float al=length(ax); ax/=al; float lo=dot(o,ax), ac=o.x*ax.y-o.y*ax.x;
  float n=(nzl(p/47.+.13).r-.5)*.50+(nzl(p/13.+.6).r-.5)*.30; float q=length(vec2(ac/(uSpot.z*mix(1.,.38,clamp(lo/al,0.,1.))),lo/(lo>0.?66.:52.)));
  return uSpot.w*(1.-smoothstep(.70,1.16,q+n*smoothstep(.45,1.,q))); }
float cloudVis(vec2 p,float y){
  vec2 q=p-uSun.xz/max(uSun.y,.12)*min(y,400.);
  float n=nzl((q+vec2(uCover.w,uCover.w*.35))/2100.).r*.72+nzl((q+vec2(uCover.w,uCover.w*.35))/640.).r*.28;
  float v=1.-uCover.x*smoothstep(uCover.y,uCover.y+uCover.z,n+.5*uSpot.w*(1.-smoothstep(150.,330.,length(p-vec2(-43.,-951.)))));   // solid over the stones, broken again on the hills behind
  // one cloud shadow placed by hand on the slope with the line: it keeps to the falling ridge and leaves the range behind in the sun
  if(uShade.w>.002){ vec2 o=p-uShade.xy; float e=o.x*cos(uShade.z)+o.y*sin(uShade.z)+(nzl(p/210.).r-.5)*58.+(nzl(p/47.+.3).r-.5)*13.; v*=1.-.80*uShade.w*smoothstep(-3.5,3.5,e)*(1.-smoothstep(150.,175.,length(p-vec2(172.,-470.)))); }
  float sp=spotAt(p); if(sp<=0.) return v; vec2 ax=cameraPosition.xz-uSpot.xy; float al=length(ax), lo=dot(p-uSpot.xy,ax/al)/al;
  return mix(v,mix(uSpotG,1.,smoothstep(.45,.85,lo)),sp);   // the bank turns from the sun to the right; the gap makes up for it where the titles stand
}
// Grass is short on the rise that carries the name.
float mown(vec2 p){ vec2 a=vec2(-84.6,-206.),b=vec2(-15.4,-166.); a.y=-166.;b.y=-206.; vec2 q=p-a,r=b-a; return 1.-smoothstep(9.,15.,length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.))); }
vec3 wearAt(vec2 p){ if(uWearR.w<.5) return vec3(0.); vec2 q=(p-uWearR.xy)/uWearR.z+.5; if(any(greaterThan(abs(q-.5),vec2(.495)))) return vec3(0.); return textureLod(uWear,q,0.).rgb; }
// Light that leaves a window: strong in front of the pane, a faint glow on the wall round it.
vec3 lampAt(vec3 p,vec3 N,float halo){ if(uLampC.x<.002) return vec3(0.); float s=0.; for(int i=0;i<2;i++){ vec3 l=uLampP[i]-p; float d2=dot(l,l); vec3 k=l/sqrt(d2+1e-4); s+=max(dot(-k,uLampN[i]),0.)*(max(dot(N,k),0.)*.75+.25)/(d2*.55+.9)+halo/(d2+.5); } return uLampC*s; }
float ceilVis(vec3 p){ float c=textureLod(uCeil,dom(p.xz),0.).r; return smoothstep(-.6,1.6,p.y-c); }
vec3 shp(vec3 p){ vec4 q=uShadowM*vec4(p,1.); return q.xyz*.5+.5; }
float objVis1(vec3 p){ if(uShadowP.x<.5) return 1.; vec3 q=shp(p); if(any(greaterThan(abs(q.xy-.5),vec2(.49)))) return 1.;
  return step(q.z-uShadowP.w,textureLod(uShadow,q.xy,0.).r); }
float objVis(vec3 p,vec2 fc){ if(uShadowP.x<.5) return 1.; vec3 q=shp(p); if(any(greaterThan(abs(q.xy-.5),vec2(.49)))) return 1.;
  float a=6.2831*fract(52.9829189*fract(dot(fc,vec2(.06711056,.00583715)))); mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  float bd=0.,bn=0.; for(int i=0;i<6;i++){ float r=sqrt((float(i)+.5)/6.),t=float(i)*2.39996; vec2 o=R*vec2(cos(t),sin(t))*r; float z=textureLod(uShadow,q.xy+o*uShadowP.y*9.,0.).r; if(z<q.z-uShadowP.w){ bd+=z; bn++; } }
  if(bn<.5) return 1.; float gap=(q.z-bd/bn)*uShadowP.z; float w=clamp(gap*.009*uShadowS,1.8,24.);
  float s=0.; for(int i=0;i<16;i++){ float r=sqrt((float(i)+.5)/16.),t=float(i)*2.39996; vec2 o=R*vec2(cos(t),sin(t))*r; s+=step(q.z-uShadowP.w,textureLod(uShadow,q.xy+o*uShadowP.y*w,0.).r); }
  return s/16.; }

// Winter: wind has filled the slope below the stones with clean snow, which is also where the titles stand.
float drift(vec2 p){ return uGrass.w*(1.-smoothstep(.72,1.15,length((p-vec2(-24.,-896.))/vec2(96.,84.))+(nzl(p/37.).r-.5)*.35)); }
// --- grass shared by blades and ground, so one turns into the other unseen ---
float gustAt(vec2 p){ vec2 d=uWind.zw; vec2 q=p-d*uWind.x*7.; vec2 s=vec2(dot(q,d),dot(q,vec2(-d.y,d.x)));
  // long bands that run with the wind, broken by the fronts that travel along them
  float a=nzl(vec2(s.x/520.+s.y/900.,s.y/118.)).r, b=nzl(s/vec2(96.,70.)+.37).r, w=nzl(s/vec2(150.,420.)).r;
  float g=smoothstep(.42,.70,a*.55+b*.20+w*.25)*uWind.y;
  float k=length(p-uRing.xy)-uRing.z; g=max(g,uRing.w*exp(-k*k*.06));
  return g; }
// Where the hand has just been the grass lies flat and gets up again. x: how flat, yz: which way.
vec3 handAt(vec2 p){ vec3 r=vec3(0.); if(uHand<.01) return r; for(int i=0;i<10;i++){ vec4 t=uTrail[i]; vec2 o=p-t.xy, ax=normalize(cameraPosition.xz-t.xy+1e-3); float k=t.w*(1.-smoothstep(.45,1.,length(vec2(dot(o,vec2(-ax.y,ax.x)),dot(o,ax)*uHandK))/t.z+(nzl(p/(t.z*5.)).r-.5)*.9+(nzl(p/(t.z*1.6)+.3).r-.5)*.35)); r.yz+=o/t.z*k; r.x=max(r.x,k); } return r; }
// The gust: a front torn into fingers, sharp where it arrives, slow to let go, with weaker waves behind it. a is metres behind the front.
float crest(float a,float l){ return smoothstep(-3.,4.,a)*exp(-max(a-6.,0.)/l); }
float behind(vec2 p){ vec2 o=p-uLine.xy; float s=dot(o,uLine.zw), c=dot(o,vec2(-uLine.w,uLine.z)); return s+c*.42+(nzl(vec2(c/330.+.13,s/900.+.4)).r-.5)*62.+(nzl(vec2(c/71.+.5,s/260.)).r-.5)*30.+(nzl(p/19.).r-.5)*7.; }
// x: how far the blades are bent, y: the line has been written, z: shade just ahead of the front
vec3 windAt(vec2 p){ if(uGust.y<.001) return vec3(0.); float s=behind(p), a=uGust.x-s, b=uGust.z-s, w=mod(uWave.x-s,150.);
  vec2 d=uLine.zw; float streak=nzl(vec2(dot(p,d)/380.-uWind.x*.05,dot(p,vec2(-d.y,d.x))/40.)).g; 
  float g=max(crest(a,20.),max(.62*crest(a-52.,13.),.42*crest(a-88.,11.))); g=max(g,max(crest(b,20.),.55*crest(b-52.,13.)));
  g=max(g,uWave.y*smoothstep(0.,20.,w)*exp(-max(w-20.,0.)/15.)); float dark=exp(-pow((a+7.)/7.,2.))+exp(-pow((b+7.)/7.,2.))+.5*exp(-pow((a-45.)/7.,2.));
  return vec3(g*(.50+.85*streak),smoothstep(3.,15.,a)*(1.-smoothstep(2.,14.,b)),min(dark,1.))*uGust.y; }
// How strongly the line is pressed at p.
float maskAt(vec3 p){ vec4 c=uTxtM*vec4(p,1.); vec2 q=c.xy/c.w*.5+.5; return c.w<0.?0.:textureLod(uTxt,q,0.).r*step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5); }
// A stroke in laid grass: long combed streaks along the lie, a slow change of sheen across the words.
float combAt(vec2 p){ vec2 d=uLay, q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x))); return nzl(vec2(q.x/150.,q.y/13.)).g*.55+nzl(vec2(q.x/75.,q.y/5.2)+.4).g*.45; }
// The grass still standing on the sun's side keeps the near edge of every stroke in soft shade.
vec3 stand(vec3 p){ vec2 h=normalize(uSun.xz); float a=0.; for(int i=1;i<4;i++) a+=maskAt(p+vec3(h.x,.12,h.y)*float(i)*uLayS); return mix(min(uGA/uPress*3.2,vec3(.5)),vec3(1.),smoothstep(.15,1.,a/3.)); }
vec3 grassCol(vec2 p,float r){ vec2 e=vec2(p.x*.93+p.y*.37,p.y*.93-p.x*.37); float a=nzl(e/vec2(620.,150.)).r, b=nzl(e/vec2(150.,34.)+.3).r;
  float k=clamp((a-.5)*1.35+(b-.5)*.55+.48+(r-.5)*.5,0.,1.);
  vec3 c=mix(uGA,uGB,smoothstep(0.,.62,k)); return mix(c,uGC,smoothstep(.45,1.,k)*uGrass.z); }
// Upright, translucent stuff: low sun lights it even when the ground itself is in glancing light.
vec3 grassLight(vec3 alb,vec3 N,vec3 V,float vis,float t,float sheen){
  float nl=dot(N,uSun); float f=max(nl*.86+.14,0.)*smoothstep(-.10,.12,nl);
  float back=pow(max(dot(-V,uSun),0.),5.);
  vec3 s=uSunCol*vis*(f*.80+(.10+1.05*back)*t*smoothstep(-.16,.1,nl));
  vec3 a=mix(uBounce,uAmb,N.y*.5+.5);
  vec3 c=alb*(s+a); c+=uPl*sheen*(uSunCol*vis*(.16+.35*back)*smoothstep(-.12,.2,nl)+uAmb*.35);
  return c; }
`;

export const FULL_VS = /* glsl */`void main(){ gl_Position=vec4(vec2((gl_VertexID&1)*4-1,(gl_VertexID>>1)*4-1),1.,1.); }`;
