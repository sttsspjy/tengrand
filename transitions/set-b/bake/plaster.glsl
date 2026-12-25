// A hand-trowelled plaster wall under one raking lamp from the upper left. R lamp light with its own shadows, G occlusion and tone, B grain for the shine.
float sq2(float x){return x*x;}
const vec3 LAMP = vec3(-.76,.58,.30);
float stroke(vec2 p, float cell, float seed, inout float order, float base){
  vec2 c=floor(p/cell); float h=base;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 q=c+vec2(x,y); float r1=hash(q+seed*37.+200.), r2=hash(q.yx+seed*91.+500.), r3=hash(q+seed*13.+900.), r4=hash(q.yx+seed*57.+1300.);
    vec2 o=(q+vec2(r1,r2))*cell; float a=(r3-.5)*1.9+.35; vec2 d=p-o; float u=d.x*cos(a)+d.y*sin(a), v=-d.x*sin(a)+d.y*cos(a); v+=u*u*(r4-.5)*1.6/cell*.5;
    float w=cell*(.26+.18*r2), l=cell*(.62+.3*r1); float m=smoothstep(w,w*.72,abs(v))*smoothstep(l,l*.45,abs(u));
    float lip=exp(-sq2((abs(v)-w*.965)/(w*.035)))*smoothstep(l,l*.6,abs(u))*.00055*r4*r4*2.;
    float body=.0013*(r3-.5)+v/w*.0011*(r1-.4)+(vn(vec2(v*150./cell*.5+seed*9.,u*3.+r1*40.))-.5)*.00013*(.2+r2)+(vn(vec2(v*46./cell*.5,u*1.7+r2*30.))-.5)*.00022;
    if(r4>order*.0){ h=mix(h,body,m)+lip*step(.2,r1); } }
  return h;
}
float crackX(float y){ return .16+ (fbm(vec2(y*2.1,4.),4)-.47)*.42 + (vn(vec2(y*31.,2.))-.5)*.014 + (vn(vec2(y*90.,2.))-.5)*.005; }
float H(vec2 p){
  float o=0., h=(fbm(p*1.4+3.,3)-.45)*.050; float s=stroke(p,.62,1.,o,0.); s=stroke(p+.3,.47,2.,o,s); s=stroke(p*vec2(1.,1.)+.77,.36,3.,o,s); h+=s*1.25;
  h+=(fbm(p*70.,3)-.45)*.00045 + (fbm(p*7.,4)-.45)*.0034;
  for(int k=0;k<2;k++){ float g=k==0?17.:38.; vec2 q=p*g+float(k)*9., c=floor(q); float pr=hash(c+77.); vec2 o=vec2(hash(c+5.),hash(c+11.))*.6+.2; float rr=(.03+.07*hash(c+3.))*(1.+.5*vn(q*9.)); h-=step(.86,pr)*smoothstep(rr,rr*.4,length(q-c-o))*.0011; }
  float dx=abs(p.x-crackX(p.y)), w=.0006+.0009*vn(vec2(p.y*13.,7.)); float on=smoothstep(-.95,-.6,p.y)*smoothstep(1.05,.5,p.y); h-=on*.0050*smoothstep(w*1.6,w*.4,dx);
  h+=on*.0007*exp(-dx/.012);
  float by=p.y-.18, bx=p.x-crackX(.18); float dy=abs(by-bx*.55-(vn(vec2(p.x*26.,9.))-.5)*.03); h-=step(0.,bx)*smoothstep(.42,.05,bx)*.0045*smoothstep(.0017,.0005,dy);
  return h;
}
void main(){
  vec2 j=vec2(hash(gl_FragCoord.xy+uI*vec2(17.,31.)),hash(gl_FragCoord.yx+uI*vec2(41.,13.)+99.));
  vec2 p=((gl_FragCoord.xy+j-.5)*2.-uRes)/uRes.y*1.1; float e=.0011, h=H(p); vec3 n=normalize(vec3(h-H(p+vec2(e,0)),h-H(p+vec2(0,e)),e));
  vec3 S=normalize(LAMP), U=normalize(cross(S,vec3(0,0,1))), V=cross(U,S); float a=6.2832*fract(j.x*7.+uI*.618), r=sqrt(fract(j.y*5.+uI*.381)); vec3 L=normalize(S+(U*cos(a)+V*sin(a))*r*.10);
  float vis=1., s=.0012; for(int i=0;i<34;i++){ vec3 q=vec3(p,h+.0001)+L*s; if(q.z<H(q.xy)){vis=0.;break;} s*=1.17; }
  float occ=0.; for(int i=0;i<6;i++){ float b=6.2832*(float(i)+j.x)/6.; vec2 d=vec2(cos(b),sin(b)); float dd=.004+.02*j.y; occ+=max(0.,(H(p+d*dd)-h)/dd-.02); }
  o=vec4(sat(dot(n,L))*vis*1.35, sat((1.-occ*1.6)*(.80+.28*fbm(p*2.3+30.,4)))*.95, .5+.5*(n.x*S.x+n.y*S.y), 1.);
}
