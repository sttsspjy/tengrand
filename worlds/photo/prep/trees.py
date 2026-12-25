# third pass on the row: the tree line behind the heads, drawn once and clean. Run on the output of skills2.py:  PHOTO_OUT=<out> python prep/trees.py <out>
from lib import *; import sys
d=sys.argv[1]; op=lambda n:np.asarray(Image.open(f'{d}/{n}.webp').convert('RGBA'),np.float32)/255
L=op('skills-land').copy(); M=op('skills-mounts'); H,W=L.shape[:2]; my=115; x=np.arange(W); rng=np.random.default_rng(7)
# the real low trees at the far left, turned back and forth, stand behind the first three dishes
n=290; tri=np.abs((x+n)%(2*n)-n).clip(2,n-1).astype(int); low=(x>292)&(x<1175); band=slice(110,288)
A=L[band][:,tri]; w=np.clip((288-np.arange(110,288))/22,0,1)[:,None,None]; e=np.minimum(np.clip((x-292)/6,0,1),np.clip((1175-x)/50,0,1))[None,:,None]
w=w*e; keep=L[band]
# the mounts and their feet stay as photographed
z=Image.new('L',(W,H),0); g=ImageDraw.Draw(z)
for q in ([(436,288),(440,182),(462,152),(500,152),(524,182),(560,222),(584,288)],[(630,288),(650,240),(650,150),(680,112),(716,112),(738,138),(768,170),(796,244),(770,288)],[(1000,290),(1003,206),(1028,176),(1058,176),(1078,204),(1100,230),(1134,290)]): g.polygon(q,fill=255)
z=np.asarray(z.filter(ImageFilter.GaussianBlur(1.2)),np.float32)/255; w=w*(1-z[band][...,None]); al=keep[...,3:]*(1-w)+A[...,3:]*w; rgb=(keep[...,:3]*keep[...,3:]*(1-w)+A[...,:3]*A[...,3:]*w)/np.maximum(al,1e-3); L[band]=np.concatenate([rgb,al],-1); L[:110,900:1165,3]=0
# everywhere else a leafy line: nothing stands above it, nothing is open below it
P=[(1110,166),(1140,172),(1165,168),(1186,146),(1200,116),(1222,92),(1250,80),(1284,77),(1312,88),(1334,112),(1350,140),(1372,152),(1400,150),(1425,128),(1450,104),(1490,88),(1540,76),(1600,70)]
Q=[(1792,214),(1808,184),(1832,168),(1870,164),(1915,171),(1960,184),(2040,200),(2075,196),(2110,187),(2160,181),(2205,187),(2260,199),(2320,203),(2385,196),(2412,180),(2440,170),(2475,178),(2505,200),(2532,236)]
R=[(2740,240),(2780,236),(2850,233),(2930,234),(2985,222),(3010,200),(3032,190),(3052,196),(3062,226),(3080,238)]
leaf=np.zeros(W)
for s,a in ((23,7),(11,5),(5,3),(2,1.6)): c=rng.random(W//s+3); leaf+=a*(np.abs(np.interp(x/s,np.arange(len(c)),c)-.5)*2)
yy=np.arange(H)[:,None]
for p in (P,Q,R):
    a,b=p[0][0],p[-1][0]; X=x[a:b]; line=np.interp(X,*zip(*p))+leaf[a:b]-5; ends=np.minimum(np.clip((X-a)/40,0,1),np.clip((b-X)/14,0,1))[None,:]
    want=np.clip((yy-line)/2.2+.5,0,1); want=np.where(yy<290,want,1); S=L[:,a:b]; hole=(1-S[...,3])[...,None]*want[...,None]
    # leaves for the open places come from the crown that was photographed whole
    B=L[np.clip(yy[:,0]-0,150,287)][:,1600+np.abs((X-a+80)%160-80)][...,:3]; col=S[...,:3]*(1-hole)+B*hole; L[:,a:b,:3]=S[...,:3]*(1-ends[...,None])+col*ends[...,None]; L[:,a:b,3]=np.minimum(S[...,3]*(1-ends)+want*ends,np.clip((yy-line+6)/4,0,1))
# grass grows up over the straight cut foot of the third mount
blades=np.interp(x,np.arange(0,W,3),rng.random(len(np.arange(0,W,3))))*17+np.interp(x,np.arange(0,W,11),rng.random(len(np.arange(0,W,11))))*9
g=np.clip((yy-(290-blades))/3,0,1)*((x>985)&(x<1150)); M=M.copy(); M[...,3]*=1-g[my:my+M.shape[0]]
L[230:310,985:1150]=L[230:310,985:1150]*(1-g[230:310,985:1150,None])+L[230:310,800:965]*g[230:310,985:1150,None]
save(rgba(M[...,:3],M[...,3]),'skills-mounts',84)
h=M.shape[0]; m=M[...,3:]; T=L[my:my+h]; al=np.maximum(T[...,3:],m); T[...,:3]=T[...,:3]*(1-m)+M[...,:3]*m; T[...,3:]=al
save(rgba(L[...,:3],L[...,3]),'skills-land',80)
