// One dune, seen from its foot, lit from behind. R sun a hand above the crest, G sky light with occlusion, B sun almost down, A hill coverage.
#ifndef SUN
#define SUN vec3(-.80,.20,.56)
#endif
#ifndef SUN2
#define SUN2 vec3(-.80,.115,.56)
#endif
#ifndef CAM
#define CAM vec3(11.,5.,-8.)
#endif
#ifndef HOR
#define HOR .70
#endif
float sq(float x){return x*x;}
// where the knife edge of the dune runs, from the skyline down towards the viewer in one slow S
float spine(float z){ float k=clamp((74.-z)/66.,-.4,1.3); return -19. + 34.*k + 9.*sin(k*5.6+.25)*smoothstep(-.4,.25,k); }
float H(vec2 p, float det){
  float x=p.x, z=p.y;
  float w1=fbm(p*.030+3.,3)-.45, w2=fbm(p*.012+9.,2)-.4;
  float hill=1.-smoothstep(0.,110.,abs(x+20.))*.34;
  float base=7.2*exp(-sq((z-76.-w2*14.)/34.))*hill + w1*2.4;
  float s=(x-spine(z))*.80+(fbm(p*.07,2)-.4)*2.2;
  float amp=4.2*smoothstep(-6.,46.,z)*smoothstep(104.,70.,z)+.55;
  float u=max(-s,0.)/15., left=exp(-u*u*.55-u*.55), v=max(s,0.)/(amp*1.75+.2);
  float right=v<1.?(1.-v)*(1.-v*.12):0.; right=mix(right,right*right*(3.-2.*right),smoothstep(.5,0.,right));
  float h=base+amp*(s<0.?left:right);
  if(det>0.){
    float lee=smoothstep(0.,.6,s)*smoothstep(amp*1.75+.4,amp*1.75-1.,s), patchy=smoothstep(.36,.62,fbm(p*.055+21.,3))*(1.-lee);
    float ph=p.y*.55+p.x*.84+2.3*fbm(p*.16,3)+.45*fbm(p*.8+4.,2);
    float r=fract(ph*1.15); r=r<.68?smoothstep(0.,.68,r):1.-smoothstep(.68,1.,r);
    h+=det*(r*.046*patchy+(fbm(p*1.3,3)-.45)*.016+(fbm(p*6.,2)-.4)*.004);
  }
  return h;
}
vec3 N(vec2 p, float e){ float h=H(p,1.); return normalize(vec3(h-H(p+vec2(e,0),1.), e, h-H(p+vec2(0,e),1.))); }
void main(){
  vec2 j = vec2(hash(gl_FragCoord.xy+uI*vec2(17.,31.)), hash(gl_FragCoord.yx+uI*vec2(41.,13.)+99.));
  vec2 p = (gl_FragCoord.xy+j-.5)/uRes.y; p.x -= .5*uRes.x/uRes.y; p.y -= HOR;
  vec3 ro = CAM; ro.y += H(CAM.xz,0.); vec3 rd = normalize(vec3(p.x, p.y, 1.25));
  float t=1.5, pt=t; bool hit=false;
  for(int i=0;i<420;i++){ vec3 q=ro+rd*t; float d=q.y-H(q.xz,0.); if(d<.0005*t){hit=true;break;} pt=t; t+=max(d*.32,.004*t); if(t>170.) break; }
  if(!hit){ o=vec4(0.); return; }
  for(int i=0;i<7;i++){ float m=.5*(pt+t); vec3 q=ro+rd*m; if(q.y<H(q.xz,0.)) t=m; else pt=m; }
  vec3 P=ro+rd*t; float e=max(.02,t*.0011); vec3 n=N(P.xz,e), n0; { float k=.8,h=H(P.xz,0.); n0=normalize(vec3(h-H(P.xz+vec2(k,0),0.),k,h-H(P.xz+vec2(0,k),0.))); }
  P.y=H(P.xz,0.);
  // sun as a disc about six degrees wide: soft penumbra that opens with distance
  float a=2.*PI*fract(j.x*7.+uI*.618), r=sqrt(fract(j.y*5.+uI*.381)), key[2], s;
  for(int k=0;k<2;k++){
    vec3 S0=normalize(k==0?SUN:SUN2), U=normalize(cross(S0,vec3(0,1,0))), V=cross(U,S0), L=normalize(S0+(U*cos(a)+V*sin(a))*r*(k==0?.055:.040)); float vis=1.; s=.12;
    for(int i=0;i<110;i++){ vec3 q=P+vec3(0,.02,0)+L*s; float d=q.y-H(q.xz,0.); if(d<0.){vis=0.;break;} s+=max(d*.5,.10+s*.012); if(q.y>24.) break; }
    key[k]=sat(dot(n,L))*vis;
  }
  // sky light: one hemisphere sample per pass
  float a2=2.*PI*fract(j.y*3.+uI*.7548), c=sqrt(1.-fract(j.x*3.+uI*.5698)), sn=sqrt(1.-c*c); vec3 t1=normalize(cross(n,vec3(.3,.1,1.))), t2=cross(n,t1); vec3 D=normalize(t1*cos(a2)*sn+t2*sin(a2)*sn+n*c);
  float occ=D.y<0.?0.:1.; s=.10; if(occ>0.) for(int i=0;i<40;i++){ vec3 q=P+vec3(0,.02,0)+D*s; if(q.y<H(q.xz,0.)){occ=0.;break;} s+=.10+s*.16; if(s>40.) break; }
  // the sky is brightest low over the crest, where the light went
  float sky=occ*(.30+.95*pow(sat(dot(normalize(vec3(D.x,D.y*.6,D.z)),normalize(vec3(-.35,.08,1.)))),2.5));
  o=vec4(key[0]*1.6, sky*.8, key[1]*2.4, 1.);
}
