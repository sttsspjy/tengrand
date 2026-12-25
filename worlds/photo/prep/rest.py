from lib import *
import sys, json
bg=np.array([.35,.12,.1]); which=sys.argv[1:]
if 'tower' in which:
    I=load('06-project-cooling-tower.jpg'); H,W=I.shape[:2]; S=(H,W); k=3200/1400
    q=lambda l:[(x*k,y*k) for x,y in l]
    rim=q([(343,549),(342,533),(347,522),(370,509),(430,489),(520,475),(620,467),(700,465),(800,467),(900,474),(1000,489),(1060,509),(1084,524),(1089,535),(1088,548),(1077,554)])
    sol=poly(S,spline(rim)+q([(1072,570),(1068,640),(1064,720),(1063,800),(1065,934),(366,934),(368,800),(367,720),(363,640),(359,575),(355,553)]),soft=.8); sol=ero(sol,3)
    rods=poly(S,q([(340,560),(340,520),(365,485),(480,455),(620,443),(840,445),(970,460),(1070,485),(1094,520),(1092,560)]))
    a,F,B=matte2(I,np.maximum(rods,dil(sol,5)),sol,t=(.06,.14),pre=.7,skyblur=6,hole=0)
    # birds out of the sky plate
    s=blur(B,14); d=np.sqrt(((B-s)**2).sum(-1)); m=dil((np.sqrt(((I-blur(I,14))**2).sum(-1))>.13).astype(np.float32),9)*(np.arange(H)<1010)[:,None]
    sky=fill(B,1-m); sky=blur(sky,5); save(rgb(sky),'sky-tower',88,1600)
    x0,y0,x1=770,1000,2500; Fm=fill(F,(a>.97).astype(np.float32)); 
    FF,AA=tile(F[y0:,x0:x1],a[y0:,x0:x1],300,200,dark=.75); FF[H-y0:]=np.where(AA[H-y0:,:,None]>.9,FF[H-y0:],FF[H-y0:]); save(rgba(FF,AA),'tower',80); print('tower',x0,y0,FF.shape)
    rgb(over(FF,AA,bg)).resize((865,783)).save('t1.png'); rgb(sky).resize((1000,667)).save('t2.png')
    # bird sprites
    names=[(610,424),(485,668),(368,482),(1683,682),(1940,737),(1343,672),(1371,646),(2222,635),(2783,460),(2881,506),(3090,575)]
    cs=[]; cell=48
    for x,y in names:
        x=int(x); y=int(y); c=I[max(0,y-60):y+60,max(0,x-60):x+60]; b=blur(c,16); d=np.clip((b-c).mean(-1),0,1)
        if d.max()<.12: continue
        yy,xx=np.unravel_index(d.argmax(),d.shape); cy,cx=max(0,y-60)+yy,max(0,x-60)+xx
        z=cell//2; cc=I[cy-z:cy+z,cx-z:cx+z]
        if cc.shape!=(cell,cell,3): continue
        bb=blur(I[cy-60:cy+60,cx-60:cx+60],18)[60-z:60+z,60-z:60+z]; al=np.clip((bb-cc).mean(-1)/.45,0,1); al=sm(.12,.75,al); cs.append(al); print('bird',cx,cy)
    A=np.concatenate(cs,1); Image.fromarray((A*255).astype(np.uint8)).save('birds.png')
    Image.fromarray((np.stack([A*0+20,A*0+22,A*0+30,A*255],-1)).astype(np.uint8),'RGBA').save(OUT+'birds.png',optimize=True); print('birds',A.shape,len(cs))
if 'silo' in which:
    I=load('08-project-concrete-silo.jpg'); H,W=I.shape[:2]; S=(H,W); k=3200/1400; q=lambda l:[(x*k,y*k) for x,y in l]
    ol=q([(529,934),(530,800),(532,600),(534,500),(536,455),(545,418),(562,388),(600,351),(650,320),(720,296),(800,283),(850,281),(920,287),(1000,310),(1060,344),(1100,384),(1122,428),(1131,470),(1136,600),(1140,800),(1143,934)])
    sol=ero(ero(poly(S,spline(ol,8)),20),20)
    maybe=dil(poly(S,spline(ol,8)),9)
    a,F,B=matte2(I,maybe,sol,t=(.13,.27),pre=.6,skyblur=9,hole=1)
    save(rgb(blur(B,40)),'sky-silo',90,1280)
    x0,y0,x1=1190,620,2640; FF,AA=tile(F[y0:,x0:x1],a[y0:,x0:x1],300,200,dark=.8); save(rgba(FF,AA),'silo',80); print('silo',x0,y0,FF.shape)
    rgb(over(FF,AA,bg)).resize((906,1133)).save('t1.png'); rgb(over(FF,AA,bg)[0:700,0:800]).save('t2.png')
if 'sea' in which:
    I=load('07-project-sea-platform.jpg'); H,W=I.shape[:2]; S=(H,W); hz=1249
    box=poly(S,[(2012,1078),(2220,1078),(2220,1262),(2080,1262),(2080,1200),(2012,1200)])
    a,F,B=matte2(I,box,np.zeros(S,np.float32),t=(.035,.09),pre=.5,skyblur=6,hole=0)
    x0,y0,x1,y1=2005,1070,2225,1266; save(rgba(F,a).crop((x0,y0,x1,y1)),'platform',90); print('platform',x0,y0,x1-x0,y1-y0)
    rgb(over(F,a,bg)[y0:y1,x0:x1]).resize((880,784)).save('t1.png')
    # sea without the platform, folded out to the right
    m=dil(box,6); C=I.copy(); C=np.where(m[...,None]>.5,hfill(I,1-m,s=2),I)
    sea=C[1236:]; sea=np.concatenate([sea,sea[:,::-1][:,1:1201]],1)
    al=sm(6,20,np.arange(sea.shape[0]))[:,None]*np.ones((1,sea.shape[1]),np.float32)
    FF,AA=tile(sea,al,200,120,dark=.4); im=rgba(FF,AA); print('sea',0,1236,im.size); save(im.resize((im.width//2,im.height//2),Image.LANCZOS),'sea',84)
    sky=C.copy(); g=sm(1225,1240,np.arange(H))[:,None,None]; sky=sky*(1-g)+sky[1215:1225].mean(0)[None]*g; save(rgb(blur(sky,7)),'sky-sea',90,1280)
    rgb(over(FF,AA,bg)).resize((1100,272)).save('t2.png')
if 'beach' in which:
    I=load('09-contact-lighthouse-shore.jpg'); H,W=I.shape[:2]; S=(H,W); lx,ly=1903,919
    dune=[(0,1277),(1000,1276),(1073,1265),(1100,1241),(1207,1213),(1273,1200),(1340,1184),(1433,1176),(1500,1170),(1607,1153),(1727,1142),(1833,1133),(1940,1130),(2033,1124),(2233,1121),(3000,1117)]
    reg=poly(S,[(x,y-16) for x,y in dune]+[(3000,1687),(0,1687)]); 
    t=[(1880,1132),(1880,968),(1882,940),(1878,932),(1883,905),(1887,890),(1921,890),(1922,902),(1934,914),(1940,928),(1934,940),(1933,960),(1937,970),(1941,1132)]
    sol=poly(S,t,soft=.8)
    # land is greener or redder than the sky: compare blue with red+green
    J=blur(I,.8); r=J[...,2]-(J[...,0]*.5+J[...,1]*.5); la=(1-sm(.03,.10,r))*reg
    base=poly(S,[(x,y+7) for x,y in dune]+[(3000,1687),(0,1687)],soft=1)
    LL=blur(I.max(-1),.7); lan=(np.arange(H)<966)[:,None]; sol=np.where(lan,sol*sm(.50,.85,LL),sol)
    a=np.maximum(np.maximum(la,base),sol)
    known=1-dil(np.maximum(reg,poly(S,t)),4)
    # static beams and halo are taken out of the sky, the shader draws them moving
    ang=np.arctan2(np.arange(H)[:,None]-ly,np.arange(W)[None]-lx)*180/np.pi; rad=np.hypot(np.arange(H)[:,None]-ly,np.arange(W)[None]-lx)
    from numpy import interp
    B=hfill(I,known,s=4); B=blur(B,2)
    NA,R=1440,760; an=np.arange(NA)/4*np.pi/180; rr=np.arange(R)
    X=lx+np.cos(an)[:,None]*rr; Y=ly+np.sin(an)[:,None]*rr
    def samp(M,Y,X):
        Y=np.clip(Y,0,M.shape[0]-1.001); X=np.clip(X,0,M.shape[1]-1.001); y=Y.astype(int); x=X.astype(int); fy=(Y-y)[...,None]; fx=(X-x)[...,None]
        return (M[y,x]*(1-fx)+M[y,x+1]*fx)*(1-fy)+(M[y+1,x]*(1-fx)+M[y+1,x+1]*fx)*fy
    P=samp(B,Y,X).astype(np.float32); deg=np.arange(NA)/4
    def wedge(P,d0,d1):
        i=[int(d*4)%NA for d in np.arange(d0,d1,.25)]; A=P[int((d0-3)*4)%NA:][:12].mean(0) if False else P[[int((d0-k)*4)%NA for k in (1,2,3)]].mean(0); C=P[[int((d1+k)*4)%NA for k in (1,2,3)]].mean(0)
        for n,j in enumerate(i): t=n/len(i); t=t*t*(3-2*t); P[j]=A*(1-t)+C*t
    P=np.stack([np.stack([interp(np.arange(R),np.arange(R),P[j,:,c]) for c in range(3)],-1) for j in range(NA)])
    wedge(P,170,192); wedge(P,336,366); 
    # calm the halo: inside r0 use the ring at r0, softened round the lamp
    r0=230; ring=P[:,r0-20:r0+20].mean(1); Rg=np.concatenate([ring]*3,0)[None]; rgs=blur(Rg.repeat(3,0),60)[1][NA:2*NA]; m=ring.mean(0)
    for r in range(r0): 
        w=(r/r0)**1.0; tgt=rgs*w+m*(1-w); k=1-sm(r0*.55,r0,np.float64(r)); P[:,r]=P[:,r]*(1-k)+tgt*k
    P=np.stack([blur(np.concatenate([P[-40:,:,c],P[:,:,c],P[:40,:,c]],0),4)[40:-40] for c in range(3)],-1)
    aa=(ang%360)*4; ra=np.minimum(rad,R-2); Pw=np.concatenate([P,P[:1]],0); Q=samp(Pw,aa,ra).astype(np.float32)
    k=(1-sm(430,745,rad))[...,None]; s2=B*(1-k)+Q*k; B2=blur(s2,70); g=sm(1090,1270,np.arange(H))[:,None,None]; s2=s2*(1-g)+B2*g; s2=blur(s2,3)
    save(rgb(s2),'sky-beach',88,2000)
    y0=870; FF,AA=tile(I[y0:],a[y0:],160,120,dark=.7); save(rgba(FF,AA),'beach',80); print('beach',0,y0,FF.shape,'lamp',lx,ly)
    rgb(s2).resize((1400,787)).save('t2.png'); rgb(over(FF,AA,bg)[:560,900:2500]).save('t1.png')
