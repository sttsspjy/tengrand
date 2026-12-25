# second pass on the seven dishes: clean heads without old sky, trees carried on behind them, collars and arms as a layer in front, last light instead of noon. Run after skills.py.
from lib import *; from heads import heads, ends; import sys
src=sys.argv[1]; I=load('04-skills-seven-dishes.jpg'); y0=1600
L=np.asarray(Image.open(f'{src}/skills-land.webp').convert('RGBA'),np.float32)/255; H,W=L.shape[:2]
Y=lambda l,d=0:[(x,y-y0) for x,y in l]
hs=[poly((H,W),Y(p)) for p,_ in heads]; allh=np.max(hs,0)
# ---- collars and arms in front ----
T=[(-42,104),(-41,60),(-42,28),(-40,19),(-35,12),(-27,6.5),(-19,4),(-16,3),(-15,-1),(4,-4),(25,-6),(29,-3),(30,7),(38,6),(47,10),(56,19),(64,34),(76,58),(98,95),(98,104)]
def patch(px,py,s=1): 
    return np.asarray(Image.fromarray((I[int(py)-60:int(py)+80,int(px)-70:int(px)+110]*255).astype(np.uint8)).convert('L'),np.float32)/255
off=[]; full=np.zeros((I.shape[0],W),np.float32)
ref=patch(*heads[4][1]); fr=np.zeros((I.shape[0],W),np.float32); lum=blur(I,.6)@np.array([.3,.55,.15],np.float32)
def zn(a): a=np.clip(a,.3,.9); return a-a.mean()
R0=zn(ref[48:130,20:150])
for i,(p,pv) in enumerate(heads):
    best=(-9,0,0); q=patch(*pv)
    for dy in range(-18,10):
        for dx in range(-10,11):
            c=q[48+dy:130+dy,20+dx:150+dx]
            if c.shape!=R0.shape: continue
            v=(zn(c)*R0).sum()/np.sqrt((zn(c)**2).sum()*(R0**2).sum())
            if v>best[0]: best=(v,dx,dy)
    ox=int(pv[0])+best[1]+(heads[4][1][0]-int(heads[4][1][0])); oy=int(pv[1])+best[2]; print(i,best)
    t=poly(I.shape[:2],[(x+ox,y+oy) for x,y in T]); reg=dil(t,3); a=np.maximum(ero(t,2),sm(.34,.60,lum)*reg)
    off.append((ox,oy)); full=np.maximum(full,t); a*=1-sm(oy+70,oy+90,np.arange(I.shape[0]))[:,None]; fr=np.maximum(fr,a)
fy,fh=1715,190
# ---- what lies behind the heads: every row carries on from its visible neighbours ----
L[:62,2290:2440,3]=0
full=full[y0:]; full=np.concatenate([full,np.zeros((H-full.shape[0],W),np.float32)],0); bad=(dil(allh,11)>.5)|(dil(full,5)>.5); yy,xx=np.mgrid[0:H,0:W]
for (p,pv) in heads: bad|=(np.abs(xx-pv[0])<34)&(yy+y0>pv[1]-40)&(yy+y0<pv[1]-2)
bad[300:]=False
out=L.copy(); xs=np.arange(W)
def tri(i,n): i=np.abs(i)%(2*n); return np.where(i<n,i,2*n-1-i)
for y in range(300):
    b=bad[y]; 
    if not b.any(): continue
    d=np.diff(np.concatenate([[0],b.astype(int),[0]])); st,en=np.where(d==1)[0],np.where(d==-1)[0]
    for a,e in zip(st,en):
        n=e-a; i=np.arange(n); vis=[]
        l0=max([x for x in en if x<=a],default=0); r1=min([x for x in st if x>=e],default=W)
        nl,nr=a-l0,r1-e; t=np.clip((i-n/2)/(n*.2)+.5,0,1)[:,None]
        A=L[y,a-1-tri(i,nl)] if nl>6 else None; B=L[y,e+tri(n-1-i,nr)] if nr>6 else None
        if A is None: A=B
        if B is None: B=A
        if A is not None: out[y,a:e]=A*(1-t)+B*t
mf=blur(dil(full,2),1)[...,None]; I2=np.concatenate([I[y0:],np.repeat(I[-1:],H-(I.shape[0]-y0),0)],0); L2=out
low=poly((H,W),*[Y([(ox-60,oy+40),(ox+112,oy+40),(ox+112,oy+112),(ox-60,oy+112)]) for ox,oy in off],soft=5)[...,None]; mf=np.maximum(mf,low*(1-dil(allh,8)[...,None]))
L2[...,:3]=L2[...,:3]*(1-mf)+I2*mf; L2[...,3]=np.maximum(L2[...,3],mf[...,0])
# the neck under the hub, so that the head never floats when it turns
for ox,oy in off:
    k=poly((H,W),Y([(ox-15,oy-24),(ox+13,oy-26),(ox+19,oy+3),(ox-13,oy+5)]),soft=.8)[...,None]; sh=np.clip(1-(xx-ox+14)/46,.45,1)[...,None]*np.array([.93,.90,.85]); L2[...,:3]=L2[...,:3]*(1-k)+sh*k; L2[...,3]=np.maximum(L2[...,3],k[...,0])
# ---- heads ----
cw,ch=360,260; at=np.zeros((ch*2,cw*4,4),np.float32); info=[]
def cell(i):
    p,pv=heads[i]; x=int(min(q[0] for q in p))-12; y=int(min(q[1] for q in p))-12; return x,y,pv
m=[ero(poly(I.shape[:2],p),2) for p,_ in heads]
for i in range(7):
    x,y,pv=cell(i); j=4 if i==0 else i
    if i==0: # the first dish stands half behind the second: its hidden half comes from the fifth
        (l0,r0),(l4,r4)=ends[0],ends[4]; z=complex(r4[0]-l4[0],r4[1]-l4[1])/complex(r0[0]-l0[0],r0[1]-l0[1])
        co=(z.real,-z.imag,l4[0]+z.real*(x-l0[0])-z.imag*(y-l0[1]),z.imag,z.real,l4[1]+z.imag*(x-l0[0])+z.real*(y-l0[1]))
        f=lambda a:np.stack([np.asarray(Image.fromarray(a[...,c]).transform((cw,ch),Image.AFFINE,co,Image.BICUBIC)) for c in range(a.shape[2])],-1)
        c=f(I); a=f(m[4][...,None])[...,0]
    else: c=I[y:y+ch,x:x+cw]; a=m[i][y:y+ch,x:x+cw]
    a=blur(a.clip(0,1),.7); F=fill(c,(a>.9).astype(np.float32)); k=sm(.75,1,a)[...,None]; c=c*k+F*(1-k)
    r,q=i//4*ch,i%4*cw; at[r:r+ch,q:q+cw,:3]=c; at[r:r+ch,q:q+cw,3]=a; info.append([x,y,round(pv[0]),round(pv[1])])
print(info)
# ---- last light ----
def dusk(c,lit):
    l=(c@np.array([.3,.55,.15],np.float32))[...,None]; g=l+(c-l)*(.35 if lit else .5)
    if lit: t=sm(.18,.75,l); tint=np.array([.50,.52,.66])*(1-t)+np.array([.86,.60,.52])*t; return g*tint
    return g*np.array([.70,.60,.66])*(1-.25*sm(.45,.9,l))
wh=lambda c:sm(.42,.66,blur(c,.8)@np.array([.3,.55,.15],np.float32))*(1-sm(.30,.55,(c.max(-1)-c.min(-1))/np.maximum(c.max(-1),.05)))
w=blur(wh(L2[...,:3]),.8)[...,None]; near=np.zeros((H,W),np.float32)
for (p,pv) in heads: near=np.maximum(near,poly((H,W),Y([(pv[0]-70,pv[1]-34),(pv[0]+110,pv[1]-34),(pv[0]+120,pv[1]+150),(pv[0]-80,pv[1]+150)])))
w=w*blur(near,6)[...,None]; C=dusk(L2[...,:3],False)*(1-w)+dusk(L2[...,:3],True)*w
save(rgba(C,L2[...,3]),'skills-land',78)
save(rgba(dusk(at[...,:3],True),at[...,3]),'skills-heads',86)
c=I[fy:fy+fh]; a=fr[fy:fy+fh]; w=blur(wh(c),.8)[...,None]; c=dusk(c,False)*(1-w)+dusk(c,True)*w; F=fill(c,(a>.95).astype(np.float32)); k=sm(.6,1,a)[...,None]; save(rgba(c*k+F*(1-k),a),'skills-mounts',84); print('mounts',0,fy,W,fh)
