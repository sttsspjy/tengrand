# Unrolls the painted vessels (Cleveland Museum of Art, CC0) into textures for lathe forms, and packs them with a few flat crops.
# The painter draws every ring as an arch; B is how far that arch rises (px) at the front. x = c + r sin(a), y = ys - B cos(a).
import json, math, numpy as np
from PIL import Image, ImageFilter
SRC = 'D:/codestuff/tengrand-samples/assets/img/screen/bookcase-niche-%s.jpg'
OUT = 'D:/codestuff/tengrand-samples/worlds/screen/'
# knots, foot to rim: r (px), y (px, where the form really is), ys (row of the painting at the outline), rs, c (painting), B
def K(rows): return np.array(rows, float)
FORMS = {
 'tea': ('teapot', 660, K([[80,985,983,82,309,0],[86,979,979,85,309,0],[107,950,950,107,310,3],[117,935,935,117,308,5],[137,900,900,137,306,9],[154.5,850,850,154.5,304,14],[165,800,800,165,303.5,22],[170,750,750,170,304,32],[169,705,705,169,303.5,42],[159,660,663,157,304.5,50],[143,622,625,146,303.5,43],[122,592,597,120,301,33],[98,567,572,90,300,22],[74,549,552,70,301,12],[62,543,545,60,302,8]])),
 'lid': ('teapot', 300, K([[61,543,539,50,302,3],[62,537,536,50,302,3],[58,529,531,46,302,3],[44,522,526,40,302,1],[24,517,523,24,302,0],[8,515,521,14,302,0]])),
 'cup': ('teapot', 520, K([[52,988,980,50,735,0],[54,984,977,52,735,4],[55,965,966,55,734,14],[58,948,950,57,733,20],[64,941,938,61,733,14],[84,924,924,80,732,12],[99,900,900,99,733,10],[106,870,870,106,732.5,10],[110,825,825,110,731,14],[112,775,775,112,730,20],[113,728,732,112,729.5,30],[117,699,706,113,727,42],[128,672,692,120,725,48],[140,656,676,134,726,50],[146,648,667,141,726,50.5]])),
 'pot': ('brushes', 460, K([[96,739,733,97,247,-30],[100.5,732,728,100,247,-32],[101,712,712,101,248,-30],[104.5,690,690,104,247,-26],[101,672,672,101,247.5,-28],[100.5,640,640,99.5,248,-31],[101.5,600,600,99.5,249,-32],[104,574,574,103,247,-32],[101.5,555,555,103,247,-34],[101.5,520,520,102.5,250,-36],[103.5,490,487,103.5,251.5,-33],[104.5,470,470,103,250,-29],[104,462,464,101,250,-28]])),
 'vase': ('peacock-feathers', 700, K([[143,988,986,141,668,0],[145,983,983,139,668,0],[134,972,972,132,668,0],[117.5,948,948,117,670.5,0],[106,925,925,105,671,0],[97,898,898,96,673.5,-3],[93,870,870,92,673,-6],[92,830,830,91.5,675.5,-11],[92.5,790,785,88,677,-14],[96,777,777,86,681,-16],[114,752,752,112,681,-8],[125.5,727,727,125,681.5,-3],[129,702,702,128,682,0],[121,674,674,120,682,4],[107,657,657,106,682,8],[95,644,646,86,682,9],[94,630,630,89,680,6],[96,615,615,95,679,4],[100.5,597,597,99,677.5,3],[108,580,582,105,677,18],[118,565,573,114,679,26],[133,550,563,125,680,35],[155,535,558,150,680,50],[174,525,554,170,680,62],[182,518,551,179.5,680,68]])),
}
def curve(k, n=10):  # centripetal-ish Catmull-Rom through the knots
    out=[]
    P=np.vstack([2*k[0]-k[1],k,2*k[-1]-k[-2]])
    for i in range(1,len(P)-2):
        p0,p1,p2,p3=P[i-1],P[i],P[i+1],P[i+2]
        d=lambda a,b:max(1e-3,np.hypot(*(b[:2]-a[:2]))**.5)
        t0=0;t1=d(p0,p1);t2=t1+d(p1,p2);t3=t2+d(p2,p3)
        for j in range(n if i<len(P)-3 else n+1):
            t=t1+(t2-t1)*j/n
            A1=(t1-t)/(t1-t0)*p0+(t-t0)/(t1-t0)*p1;A2=(t2-t)/(t2-t1)*p1+(t-t1)/(t2-t1)*p2;A3=(t3-t)/(t3-t2)*p2+(t-t2)/(t3-t2)*p3
            B1=(t2-t)/(t2-t0)*A1+(t-t0)/(t2-t0)*A2;B2=(t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3
            q=(t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2
            l=j/n; q[2:]=p1[2:]*(1-l)+p2[2:]*l
            out.append(q)
    return np.array(out)
def load(n): return np.asarray(Image.open(SRC%n).convert('RGB'),float)
def bil(im,x,y):
    x=np.clip(x,0,im.shape[1]-1.01);y=np.clip(y,0,im.shape[0]-1.01);i=x.astype(int);j=y.astype(int);u=(x-i)[...,None];v=(y-j)[...,None]
    return (im[j,i]*(1-u)+im[j,i+1]*u)*(1-v)+(im[j+1,i]*(1-u)+im[j+1,i+1]*u)*v
def gold(rgb):  # 0..1: gold paint, brighter and yellower than what surrounds it
    im=Image.fromarray(np.clip(rgb,0,255).astype('uint8')); loc=np.asarray(im.filter(ImageFilter.GaussianBlur(16)),float)
    y=(rgb[...,0]+rgb[...,1])/2; ly=(loc[...,0]+loc[...,1])/2; yel=y-rgb[...,2]
    m=np.clip((y-ly-22)/34,0,1)*np.clip((yel-34)/30,0,1)
    return np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7)),float)/255
cells={};tiles={}
for name,(src,w,k) in FORMS.items():
    im=load(src); c=curve(k); seg=np.r_[0,np.cumsum(np.hypot(np.diff(c[:,0]),np.diff(c[:,1])))]; v=seg/seg[-1]; h=max(24,int(round(seg[-1]*1.12)))
    row=(1-(np.arange(h)+.5)/h)  # top row = rim
    f=lambda j:np.interp(row,v,c[:,j])[:,None]
    a=(np.arange(w)+.5)/w*math.pi-math.pi/2
    lim=math.radians(80 if name=='pot' else 71); a=np.where(np.abs(a)>lim,np.sign(a)*(2*lim-np.abs(a)),a)                   # near the outline the paint is unknown: fold it back
    s=np.sin(a)[None]; co=np.cos(a)[None]**(1.35 if name=='tea' else 1)
    t=bil(im,f(4)+f(3)*s,f(2)-f(5)*co)
    tiles[name]=t; cells[name]={'prof':[[round(q[0],2),round(q[1],2),round(float(vv),4)] for q,vv in zip(c,v)]}
# ---- repairs on the unrolled paint
def blur(a,r):  # gaussian, any number of channels, float
    n=int(r*3)+1; k=np.exp(-.5*(np.arange(-n,n+1)/r)**2); k/=k.sum()
    for ax in (0,1):
        p=[(0,0)]*a.ndim; p[ax]=(n,n); q=np.pad(a,p,mode='reflect' if n<a.shape[ax] else 'edge'); a=sum(k[i]*np.take(q,range(i,i+a.shape[ax]),axis=ax) for i in range(2*n+1))
    return a
def fill(t,m,r=9,grain=None):  # paint over m with what is around it, then give it the grain of the untouched paint
    w=1-np.clip(m,0,1); out=np.zeros_like(t); have=np.zeros(m.shape)
    for q in (r,r*2.5,r*7):
        ww=blur(w,q); f=blur(t*w[...,None],q)/np.maximum(ww,1e-4)[...,None]; a=np.clip(ww*4,0,1)*(1-have); out+=f*a[...,None]; have+=a
    out/=np.maximum(have,1e-4)[...,None]
    g=np.clip(t-blur(t,4),-9,9); g*=w[...,None]; g=np.where(m[...,None]>.3,np.roll(np.roll(g,47,1),31,0)*.8,g)
    return np.where(m[...,None]>0,(out+g)*m[...,None]+t*(1-m[...,None]),t)
def soft(m,r): return np.clip(blur(m.astype(float),r)*2.2,0,1)
def pen(w,h,strokes,ss=6):  # strokes: lists of (x,y,thickness) in tile pixels, sx sy keep circles round
    from PIL import ImageDraw
    im=Image.new('L',(w*ss,h*ss)); d=ImageDraw.Draw(im)
    for q in strokes:
        for x,y,r in q: d.ellipse([(x-r[0])*ss,(y-r[1])*ss,(x+r[0])*ss,(y+r[1])*ss],fill=255)
    return np.asarray(im.resize((w,h),Image.LANCZOS),float)/255
gmask={}
# teapot: the painter's dark shading beside every gold line would read as a bevel on a real pot
t=tiles['tea']; g=gold(t); lum=t.mean(2); near=np.clip(soft(g>.25,7)+soft((lum-blur(lum,24)<-5)&(blur((g>.25).astype(float),9)>.02),4),0,1); base=fill(t,near,10); lineg=np.clip(blur(g,.8)*1.25,0,1)[...,None]; tone=np.array([214,182,104.])
top=np.clip((118-np.arange(t.shape[0]))/14,0,1)[:,None,None]; kept=t+np.clip(base-t,0,40)*.45; base=base*(1-top)+kept*top  # the scrolls round the neck stay as he drew them
tiles['tea']=base*(1-lineg)+(t*.45+tone*.55)*lineg; gmask['tea']=lineg[...,0]
# vase: red and blue patches out, gold drawing kept
t=tiles['vase']; g=gold(t); r_,g_,b_=blur(t,1.6).transpose(2,0,1); belly=np.zeros(r_.shape); belly[172:352]=1
bad=((r_-g_>13)&(r_-b_>9)&(belly<.5))|((b_-r_>-3)&(belly<.5)); bad[:8]=False; bad[172:200]&=(b_-r_>4)[172:200]; bad=soft(bad,5)*(1-np.clip(g*1.6,0,1)); tiles['vase']=fill(t,bad,16)*(1-g[...,None])+t*g[...,None]; gmask['vase']=g
# cup: the gold is worn down to dots in the scan. They go, and the round scroll of the vase next door is drawn again in whole strokes, facing us
t=tiles['cup']; h,w=t.shape[:2]; g=gold(t); lum=t.mean(2); dots=soft((g>.12)|((lum-blur(lum,9))<-7),4); dots=np.maximum(dots,soft((g>.03)&(np.arange(h)[:,None]>30),3)); dots[:14]=0; dots[-60:]=0; t=fill(t,dots,14)
ax,ay=w/(math.pi*111),1.12; cx,cy=w*.5,h*.45; S=.42  # traced on the vase, three times enlarged; S makes it about 95 px across
def stroke(P,t0=1.0):
    P=[P[0]]+P+[P[-1]]; out=[]
    for i in range(1,len(P)-2):
        for j in range(60):
            f=j/60; q=[.5*(2*P[i][k]+(P[i+1][k]-P[i-1][k])*f+(2*P[i-1][k]-5*P[i][k]+4*P[i+1][k]-P[i+2][k])*f*f+(3*P[i][k]-P[i-1][k]-3*P[i+1][k]+P[i+2][k])*f**3) for k in (0,1)]
            u=(i-1+f)/(len(P)-3); th=(.75+1.0*math.sin(math.pi*min(1,.1+u*.95))**.6)*t0; out.append((cx+(q[0]-580)*S*ax,cy+(q[1]-1310)*S*ay,(th*ax,th*ay)))
    return out
m=pen(w,h,[stroke([(463,1312),(472,1262),(505,1226),(555,1210),(596,1226),(610,1258),(590,1280),(565,1270),(566,1254)]),stroke([(628,1222),(672,1246),(694,1296),(684,1346),(646,1378),(608,1366),(602,1336),(624,1322),(640,1336)]),stroke([(618,1398),(566,1404),(508,1378),(480,1332),(492,1296),(526,1290),(546,1312),(534,1334),(518,1330)]),
  [(cx+13*S*ax*math.cos(k/60*math.tau),cy+15*S*ay*math.sin(k/60*math.tau),(1.3*ax,1.3*ay)) for k in range(60)]])
m=np.maximum(m,pen(w,h,[[(x/2,33+.5*math.sin(x/(2*w)*math.tau*2),(1.3,1.35+.2*math.sin(x/(2*w)*math.tau*5))) for x in range(0,2*w)]])); m*=.8+.2*np.clip(blur(np.random.default_rng(4).random((h,w)),1.6)*5-2,0,1)
gold2=np.array([205,172,88.])*(.9+.2*blur(np.random.default_rng(5).random((h,w)),3)[...,None]); tiles['cup']=t*(1-m[...,None])+gold2*m[...,None]; gmask['cup']=m
for name,src,b in [('chime','red-coral-stand',(40,140,520,1310)),('rods','brushes',(140,125,390,500)),('coral','peacock-feathers',(548,300,738,490))]:
    tiles[name]=load(src)[b[1]:b[3],b[0]:b[2]]; cells[name]={'box':b}
W=2048;P=8;x=y=0;rowh=0;place={}
for n in sorted(tiles,key=lambda n:-tiles[n].shape[0]):
    h,w=tiles[n].shape[:2]
    if x+w+2*P>W: x=0;y+=rowh;rowh=0
    place[n]=(x+P,y+P);x+=w+2*P;rowh=max(rowh,h+2*P)
H=int(math.ceil((y+rowh)/16)*16)
A=np.zeros((H,W,4));A[...,3]=128
for n,t in tiles.items():
    X,Y=place[n];h,w=t.shape[:2];g=gmask[n] if n in gmask else gold(t) if n not in('rods','coral') else np.zeros((h,w))
    q=np.dstack([t,128+127*g]); q=np.pad(q,((P,P),(P,P),(0,0)),mode='edge'); A[Y-P:Y+h+P,X-P:X+w+P]=q; cells[n]['at']=[X,Y,w,h]
Image.fromarray(np.clip(A,0,255).astype('uint8'),'RGBA').save(OUT+'tex/forms.webp',quality=90,alpha_quality=80,method=6,exact=True)
Image.fromarray(np.clip(A[...,:3]*1.5,0,255).astype('uint8')).save('C:/Users/Jaeyoung/AppData/Local/Temp/claude/s/815808600664/scratchpad/screenw/forms.jpg'); Image.fromarray(np.clip(A[...,3],0,255).astype('uint8')).save('C:/Users/Jaeyoung/AppData/Local/Temp/claude/s/815808600664/scratchpad/screenw/formsa.jpg')
open(OUT+'forms.js','w').write('// Written by make/unwrap.py: outlines (radius, y, position along the outline) and places in tex/forms.webp, in painting pixels.\nexport default '+json.dumps({'size':[W,H],**cells},separators=(',',':'))+';\n')
print(W,H,{n:cells[n]['at'] for n in cells})
