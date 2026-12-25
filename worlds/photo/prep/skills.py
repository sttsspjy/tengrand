from lib import *; from heads import heads
I=load('04-skills-seven-dishes.jpg'); H0,W=I.shape[:2]; y0=1540; C=I[y0:].copy(); S=C.shape[:2]; H=S[0]
P=lambda l:[(x,y-y0) for x,y in l]
hs=[dil(poly(S,P(p),soft=0),1) for p,_ in heads]; hs=[blur(h,.8) for h in hs]
allh=np.max(hs,0)
hole=dil(allh,4)
top=P([(0,1690),(120,1700),(300,1735),(560,1735),(700,1720),(770,1745),(900,1742),(905,1700),(1090,1690),(1180,1640),(1260,1615),(1330,1615),(1560,1640),(1620,1650),(1720,1680),(1760,1720),(1790,1760),(1900,1750),(2030,1760),(2100,1700),(2330,1740),(2440,1720),(2520,1735),(2560,1800),(2700,1790),(2860,1780),(2960,1790),(3060,1740),(3140,1750),(3200,1740),(3200,2133),(0,2133)])
maybe=np.maximum(poly(S,top),hole)
mounts=np.zeros(S,np.float32)
solid=poly(S,P([(0,1862),(3200,1872),(3200,2133),(0,2133)]),soft=6)
gulls=poly(S,P([(2310,1590),(2425,1590),(2425,1620),(2310,1620)]))
a,F,B=matte2(C,np.maximum(maybe,gulls),np.maximum(solid,hole),t=(.045,.12),pre=1.0,skyblur=2.5,hole=0)
full=I.copy(); full[y0:]=B; full=blur(full,2.2); B2=blur(full,60); g=sm(1600,1760,np.arange(H0))[:,None,None]; full=full*(1-g)+B2*g
save(rgb(full),'sky-skills',84,2000)
# ground without heads
keep=1-(hole>.02); L0=dil(((C*np.array([.3,.5,.2])).sum(-1)>.45).astype(np.float32),4); FG=fill(C,(1-L0)*np.where(keep>0,np.clip(a*1.2,0,1),0)*(maybe>.5))
# mounts sit right under the heads: keep their pixels
ga=a*keep
r=np.repeat(ga[...,None],3,-1); ga2=hfill(r,keep.astype(np.float32),s=3)[...,0]
ga=np.where(keep>0,a,ga2*sm(1690,1760,np.arange(H)+y0)[:,None]); ga=np.maximum(ga,solid)
yy,xx=np.mgrid[0:H,0:W]; Fg=np.where((keep>0)[...,None],F,FG)
WH=fill(C,((C*np.array([.3,.5,.2])).sum(-1)>.6).astype(np.float32)*(allh<.02))
for (p,pv) in heads: # the white collar carries on under the head
    px,py=pv[0],pv[1]-y0; inside=poly(S,P(p)); r=np.hypot((xx-px)/40,(yy-py)/34)<1; ring=r&(keep<=0)
    Fg=np.where((ring&(inside<.5))[...,None],C,Fg); ga=np.where(ring&(inside<.5),1,ga)
    neck=(np.abs(xx-px)<30)&(yy>py-24)&(yy<py+10)&(inside>=.5); Fg=np.where(neck[...,None],WH*.8,Fg); ga=np.where(neck,1,ga)
FF,AA=tile(Fg,ga,120,60); yt=60
save(rgba(FF[yt:],AA[yt:]),'skills-land',76); print('land',0,y0+yt,W,FF.shape[0]-yt)
# atlas
cw,ch=360,260; at=Image.new('RGBA',(cw*4,ch*2)); info=[]
for i,(p,pv) in enumerate(heads):
    x=int(min(q[0] for q in p))-12; y=int(min(q[1] for q in p))-12
    c=rgba(C,hs[i]).crop((x,y-y0,x+cw,y-y0+ch)); at.paste(c,((i%4)*cw,(i//4)*ch)); info.append([x,y,round(pv[0]),round(pv[1])])
save(at,'skills-heads',84); print(info)
bg=np.array([.2,.35,.45]); o=over(FF,AA,bg); rgb(o[:480,0:1600]).save('t1.png'); rgb(o[:480,1600:3200]).save('t2.png')
rgb(full[1400:,:]).resize((1600,366)).save('t3.png')
