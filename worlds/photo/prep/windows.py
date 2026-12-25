# lit windows, pane by pane. Maps: red = glass, green = order of lighting, blue = light in the room (inside a pane) or its spill (outside). Run after about.py and radome.py.
from lib import *; import sys
src=sys.argv[1]
def mask(b,s,polys):
    x0,y0,w,h=b; im=Image.new('L',(w*s,h*s),0); d=ImageDraw.Draw(im)
    for p in polys: d.polygon([((x-x0)*s,(y-y0)*s) for x,y in p],fill=255)
    return np.asarray(im,np.float32)/255
def put(name,b,s,out,items,spill,down):
    """items: (cover, order, light) at s x"""
    H,W=items[0][0].shape; R=np.zeros((H,W),np.float32); G=R+0; Bl=R+0; FU=R+0; near=np.zeros((H,W),np.float32)
    for it in items:
        c,o,l=it[:3]; full=it[3] if len(it)>3 else c
        R=np.maximum(R,c); Bl=np.where(full>.02,l,Bl); FU=np.maximum(FU,full); w=blur(c,14*s); G=np.where(w>near,o,G); near=np.maximum(near,w)
    em=R*Bl; sp=blur(np.roll(em,int(down*s),0),spill*s)
    k=s//out; B=np.where(FU>.5,Bl,np.clip(sp*1.3,0,1)); 
    A=np.stack([blur(R,.35*s),G,B],-1); h,w=H//k,W//k; A=A.reshape(h,k,w,k,3).mean((1,3))
    Image.fromarray((A.clip(0,1)*255+.5).astype(np.uint8)).save(OUT+name+'.png',optimize=True); print(name,A.shape)
# ---- dome ----
I=load('05-project-radome.jpg'); b=(1080,1180,1160,190); s=2
Lf=[((1156,1274),(1123,1321)),((1190.9,1269),(1173,1318)),((1243.8,1264),(1226,1313)),((1296.8,1259),(1280.6,1308)),((1351,1253),(1334,1303.5)),((1404,1248),(1388.8,1299)),((1460,1242),(1443.8,1293)),((1515.9,1236),(1499.7,1287)),((1571.8,1231),(1555.6,1282)),((1627.6,1225.5),(1612.4,1277)),((1671,1222),(1672,1273))]
Rt=[((1672.5,1223),(1675.5,1274)),((1710.6,1226),(1730,1280)),((1759.7,1233),(1781,1287)),((1814,1241),(1833,1293)),((1860.6,1248),(1880,1299)),((1910.6,1255),(1931.8,1307)),((1957.6,1261),(1977,1311)),((2005,1267),(2025.8,1317)),((2051.5,1274),(2071.8,1323)),((2098.5,1280),(2117.3,1327)),((2143,1286),(2164,1333)),((2180,1291),(2196,1338))]
rnd=np.random.RandomState(5); items=[]; n=0
yy,xx=np.mgrid[0:b[3]*s,0:b[2]*s].astype(np.float32); px,py=xx/s+b[0],yy/s+b[1]
C=np.asarray(Image.fromarray((I[b[1]:b[1]+b[3],b[0]:b[0]+b[2]]*255).astype(np.uint8)).resize((b[2]*s,b[3]*s),Image.BICUBIC),np.float32)/255; lum=blur(C,1.2).mean(-1)
glass=sm(.03,.10,blur(C,.8)[...,2]-blur(C,.8)[...,0])
for side in (Lf,Rt):
    for i in range(len(side)-1):
        (t0,b0),(t1,b1)=side[i],side[i+1]; m=3.6 if side is Lf else 3.8
        q=[(t0[0]+m,t0[1]),(t1[0]-m,t1[1]),(b1[0]-m,b1[1]),(b0[0]+m,b0[1])]; c=mask(b,s,[q])
        top=np.interp(px,[t0[0],t1[0]],[t0[1],t1[1]]); bot=np.interp(px,[b0[0],b1[0]],[b0[1],b1[1]]); v=np.clip((py-top)/(bot-top),0,1)
        ref=lum[c>.5].mean(); det=np.clip(lum/ref,.6,1.35)
        room=[1,.86,1.05,.92,.7,1,.9,1.06,.84,.98,1,.8,1.04,.94,.62,.9,1,.86,.96,.74,.88][n]
        ceil=.30+.25*sm(.16,.24,v); l=(ceil+.42*sm(.15,1,v))*(.55+.45*det)*room*.86
        items.append((c,(n+1)/22,np.clip(l,0,1))); n+=1
put('radome-windows',b,s,1,items,9,9); print('box',b)
# ---- house ----
b=(1950,1770,300,150); s=8
def arch(x0,y0,x1,y1,spring=None):
    r=(x1-x0)/2; sy=spring or y0+r; cx=(x0+x1)/2; return [(cx+r*np.cos(t),sy-(sy-y0)*np.sin(t)) for t in np.linspace(np.pi,0,24)]+[(x1,y1),(x0,y1)]
def bar(x0,y0,x1,y1,w=1.0): v=np.array([x1-x0,y1-y0],float); n=np.array([-v[1],v[0]])/np.hypot(*v)*w/2; return [(x0+n[0],y0+n[1]),(x1+n[0],y1+n[1]),(x1-n[0],y1-n[1]),(x0-n[0],y0-n[1])]
def door(x0,y0,x1,y1):
    cx=(x0+x1)/2; sp=y0+(x1-x0)/2+1.5; o=[bar(x0,sp,x1,sp,1.2),bar(x0+6.6,sp,x0+6.6,y1,1),bar(x1-6.6,sp,x1-6.6,y1,1),bar(cx,sp,cx,y1,.8)]
    for t in (.25,.5,.75): o.append(bar(cx,sp,cx+13*np.cos(np.pi*t),sp-13*np.sin(np.pi*t),.8))
    return o
def sash(x0,y0,x1,y1): cx=(x0+x1)/2; return [bar(cx,y0,cx,y1,1),bar(x0,y0+8.6,x1,y0+8.6,1),bar(x0,y0+15,x1,y0+15,.7)]
W=[ # outline, bars, order, strength, lamp height
 (arch(2171.5,1864.5,2194,1896),door(2171.5,1864.5,2194,1896),1,1,.45),(arch(2147.8,1823.5,2163.2,1843.5),sash(2147.8,1823.5,2163.2,1843.5),3,.62,.3),
 ([(1970.5,1848),(1975,1847),(1975,1867),(1970.5,1868)],[],2,.6,.4),([(1977,1847),(1983,1847),(1983,1866),(1977,1867)],[],2,.8,.4),([(1985.5,1847),(1991,1847.5),(1991,1867),(1985.5,1866)],[],2,.5,.4),
 (arch(2140.5,1862.5,2163.5,1895),door(2140.5,1862.5,2163.5,1895),4,.7,.45),(arch(2199.2,1827.5,2214.6,1847),sash(2199.2,1827.5,2214.6,1847),5,.86,.3),
 ([(2079,1839),(2092,1839),(2092,1858),(2079,1858)],[bar(2085.6,1839,2085.6,1858,1.6),bar(2079,1845,2092,1845,1.2)],0,.72,.35),([(2023.6,1809),(2030.2,1809),(2030.2,1824),(2023.6,1824)],[bar(2023,1816,2031,1816,.8)],6,.6,.4),
 (arch(2201.5,1867,2224.5,1897),door(2201.5,1867,2224.5,1897),6,.34,.5)]
yy,xx=np.mgrid[0:b[3]*s,0:b[2]*s].astype(np.float32); px,py=xx/s+b[0],yy/s+b[1]; items=[]; allg=0
for o,bars,n,st,lh in W:
    c=mask(b,s,[o]); c0=c; allg=np.maximum(allg,c)
    if bars: c=c*(1-mask(b,s,bars)*.86)
    xs=[p[0] for p in o]; ys=[p[1] for p in o]; cx,cy=(min(xs)+max(xs))/2,min(ys)+(max(ys)-min(ys))*lh; h=max(ys)-min(ys)
    d=np.hypot((px-cx)/(.62*(max(xs)-min(xs))),(py-cy)/(.8*h)); l=st*(.52+.48*np.exp(-d*d*1.5))*(1-.22*sm(.55,1,(py-min(ys))/h))
    items.append((c,(n+1)/8,np.clip(l,0,1),c0))
put('about-windows',b,s,2,items,6,2); print('box',b)
# every window is dark glass before its light comes on; the two attic windows stay dark
im=Image.open(f'{src}/about-hill.webp').convert('RGBA'); A=np.asarray(im,np.float32)/255; ox,oy=1180,1560
att=[arch(2148.4,1785.3,2163.6,1806),arch(2195.6,1788.6,2211,1809)]; abar=sash(2148.4,1785.3,2163.6,1806)+sash(2195.6,1788.6,2211,1809)
g=np.maximum(allg,mask(b,s,att)); br=mask(b,s,abar+[q for w in W for q in w[1]])*g
dn=lambda m:m.reshape(b[3],s,b[2],s).mean((1,3)); g,br=dn(g),dn(br); r=(slice(b[1]-oy,b[1]-oy+b[3]),slice(b[0]-ox,b[0]-ox+b[2])); C=A[r][...,:3]
sky=np.linspace(.34,.2,b[3])[:,None,None]*np.array([.80,.95,1.1]); C2=C*(1-g[...,None]*.96)+sky*g[...,None]*.96; C2=C2*(1-br[...,None]*.7)+np.array([.62,.58,.5])*br[...,None]*.7
A=A.copy(); A[r[0],r[1],:3]=C2; save(rgba(A[...,:3],A[...,3]),'about-hill',84)
