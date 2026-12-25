# Matting helpers: numpy + Pillow only.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC='D:/codestuff/tengrand-samples/assets/img/photo/'
import os
OUT=os.environ.get('PHOTO_OUT','D:/codestuff/tengrand-samples/worlds/photo/img/')
def load(n): return np.asarray(Image.open(SRC+n).convert('RGB'),np.float32)/255
def poly(shape,*pts,soft=0,ss=1):
    im=Image.new('L',(shape[1],shape[0]),0); d=ImageDraw.Draw(im)
    for p in pts: d.polygon([tuple(q) for q in p],fill=255)
    if soft: im=im.filter(ImageFilter.GaussianBlur(soft))
    return np.asarray(im,np.float32)/255
def blur(a,s):
    if a.ndim==3: return np.stack([blur(a[...,i],s) for i in range(a.shape[2])],-1)
    return np.asarray(Image.fromarray(a.astype(np.float32),'F').filter(ImageFilter.GaussianBlur(s)) if False else _g(a,s),np.float32)
def _g(a,s):
    # three box blurs, edge clamped
    r=max(1,int(round((np.sqrt(4*s*s+1)-1)/2)))
    for _ in range(3):
        for ax in (0,1):
            p=np.pad(a,[(r+1,r) if i==ax else (0,0) for i in range(2)],mode='edge').astype(np.float64)
            c=np.cumsum(p,ax); n=2*r+1
            a=((np.take(c,range(n,c.shape[ax]),ax)-np.take(c,range(0,c.shape[ax]-n),ax))/n)
    return a.astype(np.float32)
def down(a):
    h,w=a.shape[:2]
    if h%2: a=np.concatenate([a,a[-1:]],0)
    if w%2: a=np.concatenate([a,a[:,-1:]],1)
    return (a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])/4
def up(a,h,w):
    im=[np.asarray(Image.fromarray(a[...,i]).resize((w,h),Image.BILINEAR)) for i in range(a.shape[2])]
    return np.stack(im,-1)
def fill(I,w):
    """push-pull fill of I where weight w is 0"""
    w=np.clip(w,0,1)[...,None]
    pyr=[(I*w,w)]
    while min(pyr[-1][0].shape[:2])>2: a,b=pyr[-1]; pyr.append((down(a),down(b)))
    A,Bw=pyr[-1]; mean=A.sum((0,1))/np.maximum(Bw.sum(),1e-6); c=np.where(Bw>.02,A/np.maximum(Bw,1e-6),mean)
    for a,b in reversed(pyr[:-1]):
        u=up(c,*a.shape[:2]); k=np.clip(b*4,0,1) if a is not pyr[0][0] else b
        c=u*(1-k)+k*(a/np.maximum(b,1e-6))
    return c.astype(np.float32)
def flood(free,seed):
    """grow seed inside free (bool), fast sweeps"""
    m=seed&free
    im=None
    # label by iterative directional fill
    while True:
        n=m.sum()
        for flip in (0,1):
            for ax in (0,1):
                a=m if not flip else np.flip(m,ax); f=free if not flip else np.flip(free,ax)
                if ax==1: a=a.T; f=f.T
                a=a.copy()
                idx=np.arange(a.shape[0])[:,None]
                lastm=np.maximum.accumulate(np.where(a,idx,-1),0); lastb=np.maximum.accumulate(np.where(~f,idx,-1),0)
                a=f&(lastm>lastb)
                if ax==1: a=a.T
                m=a if not flip else np.flip(a,ax)
        if m.sum()==n: return m
def dil(m,r): return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2*r+1)),np.float32)/255
def ero(m,r): return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MinFilter(2*r+1)),np.float32)/255
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def matte(I,maybe,solid=None,t=(.035,.09),pre=1.0,edge=5,skyblur=5,grow=6,weights=(1,1,1)):
    """maybe: region that may hold foreground. returns alpha, foreground colour, sky plate"""
    known=1-dil(maybe,3)
    B=fill(I,known); 
    J=blur(I,pre) if pre else I
    d=np.sqrt((((J-B)**2)*np.array(weights)).sum(-1))
    core=(d>t[1])&(maybe>.5)
    if solid is not None: core|=solid>.5
    # refine sky with everything clearly free
    near=dil(core.astype(np.float32),grow)
    known2=np.where(maybe>.5,(near<.5)&(d<t[0]*1.3),True).astype(np.float32)
    B=fill(I,known2); B=blur(B,skyblur) if skyblur else B
    d=np.sqrt((((J-B)**2)*np.array(weights)).sum(-1))
    free=(d<t[1]*.6)|(maybe<.5)
    if solid is not None: free&=solid<.5
    sky=flood(free,(maybe<.5))
    ins=1-sky.astype(np.float32)
    inner=ero(ins,edge)
    if solid is not None: inner=np.maximum(inner,ero(solid,1))
    # foreground colour: only pixels far from sky colour or deep inside
    dn=np.sqrt(((I-B)**2).sum(-1))
    conf=np.maximum(inner, sm(t[1]*1.2,t[1]*3,dn)*(maybe>.5))
    F=fill(I,conf)
    v=F-B; a=((I-B)*v).sum(-1)/np.maximum((v*v).sum(-1),1e-4)
    gate=sm(t[0],t[1],d)
    a=np.clip(a,0,1)*gate
    a=np.where(inner>.5,1,a)*(maybe>.5)
    if solid is not None: a=np.maximum(a,solid)
    Fo=np.where(a[...,None]>.98,I,np.clip((I-(1-a[...,None])*B)/np.maximum(a[...,None],.15),0,1))
    lowa=sm(.15,.4,a)[...,None]; Fo=Fo*lowa+F*(1-lowa)
    return a,Fo,B
def rgba(F,a): return Image.fromarray((np.concatenate([F,a[...,None]],-1).clip(0,1)*255+.5).astype(np.uint8),'RGBA')
def rgb(F): return Image.fromarray((F.clip(0,1)*255+.5).astype(np.uint8))
def save(im,name,q=82,w=None,aq=92):
    if w: im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
    im.save(OUT+name+'.webp',quality=q,alpha_quality=aq,method=6); 
    import os; print(name,im.size,os.path.getsize(OUT+name+'.webp')//1024,'KB')
def over(F,a,col): return F*a[...,None]+np.array(col,np.float32)*(1-a[...,None])

def hfill(I,w,s=4):
    H,W=I.shape[:2]; bw=blur(w,s); M=blur(I*w[...,None],s)/np.maximum(bw,1e-3)[...,None]
    out=I.copy(); xs=np.arange(W); prev=None
    for y in range(H):
        k=w[y]>.5
        if k.all(): prev=out[y]; continue
        idx=xs[k]
        row=out[y].copy()
        hold=prev if prev is not None else M[y]
        if len(idx)>W*.01:
            inner=(~k)&(xs>idx[0])&(xs<idx[-1])
            for c in range(3):
                row[inner,c]=np.interp(xs[inner],idx,M[y,idx,c])
            outer=(~k)&~((xs>idx[0])&(xs<idx[-1]))
            row[outer]=hold[outer]
        else: row=np.where(k[:,None],row,hold)
        # smooth joins
        out[y]=row; prev=row if prev is None else np.where(k[:,None],prev*.9+M[y]*.1,row)
    return out
def matte2(I,maybe,solid,land=None,t=(.05,.13),pre=1.2,skyblur=6,iters=9,conft=None,hole=1,smoothB=5,hint=None,landlum=None):
    """Grow the sky estimate inwards from known sky, then difference matte.
    maybe: may hold foreground; solid: surely foreground; land: columns filled below first hit"""
    q=4
    def small(a): 
        im=Image.fromarray(a.astype(np.float32)) if a.ndim==2 else None
        if a.ndim==2: return np.asarray(im.resize((a.shape[1]//q,a.shape[0]//q),Image.BOX))
        return np.stack([small(a[...,i]) for i in range(3)],-1)
    Is=small(I); ms=small(maybe)>.02; ss=small(solid)>.02
    known=(~ms)
    if hint is not None: known|=(small(hint)>.9)&~ss
    for k in range(iters):
        B=blur(hfill(Is,known.astype(np.float32)),2)
        d=np.sqrt(((Is-B)**2).sum(-1))
        ring=dil(known.astype(np.float32),5 if k<iters-2 else 40)>.5
        new=known|(ring&(d<t[0]*.9)&~ss)
        new&=~((d>t[1])&ms) 
        known=(ero(new.astype(np.float32),1)>.5)|(~ms)
        if hint is not None: known|=(small(hint)>.9)&~ss
        kf=np.asarray(Image.fromarray(known.astype(np.float32)).resize((I.shape[1],I.shape[0]),Image.BILINEAR))
    kf=ero((kf>.99).astype(np.float32),2)
    B=hfill(I,kf)
    B=blur(B,skyblur)
    J=blur(I,pre) if pre else I
    d=np.sqrt(((J-B)**2).sum(-1))
    sol=solid.copy()
    if land is not None:
        c=((d>t[1])&(land>.5)).astype(np.float32)
        if landlum:
            L=(J*np.array([.3,.5,.2])).sum(-1); la=(1-sm(landlum[0],landlum[1],L))*(land>.5); c=(la>.5).astype(np.float32)
        run=c.copy()
        for _ in range(6): run=run*np.pad(run[1:],((0,1),(0,0)))
        hit=np.maximum.accumulate(run,0)
        below=np.pad(hit[:-5],((5,0),(0,0)))
        sol=np.maximum(sol,below*(land>.5))
    fg=(d>t[0]*1.2)&(maybe>.5)|(sol>.5)
    if land is not None and landlum: fg=np.where(land>.5,la>.3,fg)|(sol>.5)
    if hole: 
        sky=dil(ero(1-fg.astype(np.float32),hole),hole); fg=sky<.5
    inner=np.maximum(ero(fg.astype(np.float32),3),ero((sol>.5).astype(np.float32),1))
    ct=conft or t[1]*2.2
    conf=np.maximum(inner,sm(ct*.6,ct,np.sqrt(((I-B)**2).sum(-1)))*(maybe>.5))
    F=fill(I,conf*dil(fg.astype(np.float32),2))
    v=F-B; a=((J*.5+I*.5-B)*v).sum(-1)/np.maximum((v*v).sum(-1),2e-3)
    a=np.clip(a,0,1)*sm(t[0],t[1],d)
    if land is not None and landlum: a=np.where(land>.5,la,a)
    a=np.maximum(a,sol)*(maybe>.5)
    a=np.where((inner>.5)&((land<.5) if land is not None and landlum else True),np.maximum(a,sm(t[0]*.8,t[1]*.8,d)),a)
    A=a[...,None]
    Fo=np.where(A>.98,I,np.clip((I-(1-A)*B)/np.maximum(A,.2),0,1)); k=sm(.2,.5,a)[...,None]
    Fo=Fo*k+F*(1-k)
    return a,Fo,B
def spline(p,n=12):
    p=np.array(p,float); q=np.concatenate([[2*p[0]-p[1]],p,[2*p[-1]-p[-2]]]); o=[]
    for i in range(1,len(q)-2):
        for t in np.linspace(0,1,n,endpoint=False):
            o.append(.5*((2*q[i])+(-q[i-1]+q[i+1])*t+(2*q[i-1]-5*q[i]+4*q[i+1]-q[i+2])*t*t+(-q[i-1]+3*q[i]-3*q[i+1]+q[i+2])*t**3))
    o.append(p[-1]); return [tuple(x) for x in o]
def extend(F,a,n,dark=.55,start=30):
    """mirror the ground below the picture edge"""
    h=F.shape[0]; F2=np.concatenate([F,F[::-1][1:n+1]],0); a2=np.concatenate([a,a[::-1][1:n+1]],0)
    m=F2.shape[0]; return F2*(1-dark*sm(h-start,m,np.arange(m))[:,None,None]),a2
def tile(F,a,n,band,dark=.7,solid=None,clean=None):
    """continue the ground below the edge by folding its last rows back and forth"""
    h=F.shape[0]; idx=[]; i=h-1; d=-1
    for _ in range(n):
        i+=d
        if i<=h-1-band or i>=h-1: d=-d
        idx.append(min(h-1,i))
    ex=F[idx]; w=F.shape[1]
    if clean:
        c=ex[:,clean[0]:clean[1]]; c=np.concatenate([c,c[:,::-1]],1); ex=np.concatenate([c]*(w//c.shape[1]+1),1)[:,:w]
    # shift each fold sideways so the repeat does not line up
    ex=np.stack([np.roll(r,37*(k//band)*(1 if solid is None else 0),0) for k,r in enumerate(ex)])
    ea=a[idx] if solid is None else np.repeat(solid[None],n,0)
    m=h+n; F2=np.concatenate([F,ex],0); a2=np.concatenate([a,ea],0)
    return F2*(1-dark*sm(h-20,m,np.arange(m))[:,None,None]),a2
