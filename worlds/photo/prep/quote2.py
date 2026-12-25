# second pass on the second photograph: the far dishes get their reflector faces back, the open sky between their legs is really open,
# and what shows below the big head when it tilts is its own steel in shadow. Run after quote.py and ridge.py.
from lib import *; import sys
I=load('02-quote-dish-pink-light.jpg'); src=sys.argv[1]; ss=4
def layer(n): return np.asarray(Image.open(f'{src}/{n}.webp').convert('RGBA'),np.float32)/255
def shp(b,*ps):
    x0,y0,w,h=b; im=Image.new('L',(w*ss,h*ss),0); d=ImageDraw.Draw(im)
    for p in ps: d.polygon([((x-x0+.5)*ss,(y-y0+.5)*ss) for x,y in p],fill=255)
    return np.asarray(im.resize((w,h),Image.BOX),np.float32)/255
# far dishes
L=layer('quote-land'); y0=1500; xa,xb=1780,2260; yb=1776; b=(xa,y0,xb-xa,yb-y0); C=I[y0:yb,xa:xb]; J=blur(C,.5)
yy,xx=np.mgrid[y0:yb,xa:xb]
bowl1=spline([(1831,1535),(1852,1541),(1870,1548),(1890,1555),(1920,1569),(1945,1583),(1965,1598),(1985,1614),(2010,1634),(2028,1650),(2038,1663),(2041,1671)],6)+[(2030,1676),(2010,1665),(1985,1651),(1944,1623),(1917,1607),(1877,1578),(1850,1557),(1833,1537)]
bowl2=spline([(2036,1669),(2060,1677),(2080,1690),(2100,1706),(2114,1718),(2125,1730)],6)+[(2120,1731),(2100,1718),(2075,1703),(2050,1687),(2033,1675)]
bw=np.maximum(shp(b,bowl1),shp(b,bowl2))
ridge=np.interp(np.arange(xa,xb),[1780,1820,1840,1856,1870,1935,1975,2005,2040,2080,2100,2140,2200,2260],[1676,1677,1682,1689.5,1690,1689,1685,1685,1677,1681,1686,1697,1699,1698])
land=np.clip(yy-ridge+.5,0,1); steel=sm(.24,.42,J[...,0]); solid=L[:yb-y0,xa:xb,3]
# lattice: keep the old, good matte, only where the picture is really lit steel or its shadow side
lat=shp(b,[(1829,1533),(1835,1533),(1877,1577),(1944,1621),(2030,1674),(2122,1730),(2100,1734),(2060,1722),(2012,1712),(2012,1686),(1985,1688),(1930,1682),(1912,1700),(1916,1776),(1836,1776),(1850,1705),(1857,1664),(1866,1640),(1846,1600),(1833,1570)])
a=np.maximum.reduce([land,bw,steel,solid*lat])
sky=np.array([.1,.27,.38]); lift=np.array([1.13,1.12,1.10])
F=C.copy(); inn=np.where((steel>.95)|(land>.95)|(bw>.95)|(lat*solid>.95),1.,0.).astype(np.float32); FL=fill(C,inn); k=sm(.6,.98,a)[...,None]; F=F*k+FL*(1-k)
only=(bw*(1-steel))[...,None]; F=F*(1-only)+F*lift*only
f=np.minimum(np.minimum((xx-xa)/24,(xb-1-xx)/24),1).clip(0,1)[...,None]
L[:yb-y0,xa:xb,:3]=L[:yb-y0,xa:xb,:3]*(1-f)+F*f; L[:yb-y0,xa:xb,3]=L[:yb-y0,xa:xb,3]*(1-f[...,0])+a*f[...,0]
# the smear where a tripod stood: grass from the right
x1,x2,ya=2118,2214,1752-y0; n=x2-x1; g=L[ya:yb-y0,2222:2222+n,:3].copy(); w=np.minimum(np.minimum(np.arange(n),n-1-np.arange(n))/10,1)[None,:,None]*np.clip(np.arange(yb-y0-ya)/5,0,1)[:,None,None]
L[ya:yb-y0,x1:x2,:3]=L[ya:yb-y0,x1:x2,:3]*(1-w)+g*w
# the far left was joined from two ranges and showed the cut: one range now, the hills right of it turned round
m=476; T=L[:,m:2*m][:,::-1].copy(); L[:,:m]=T
save(rgba(L[...,:3],L[...,3]),'quote-land',84)
# the mount
M=layer('quote-mount'); mx,my=296,960; h,w=M.shape[:2]; b=(mx,my,w,h); pv=np.array([575,1125.])
lip=[(588,1072),(612,1092),(660,1135),(700,1157),(770,1190),(838,1213)]
turn=[-.24,-.24,-.24,-.22,-.18,-.02]
rot=lambda p,t:tuple(pv+np.array([[np.cos(t),-np.sin(t)],[np.sin(t),np.cos(t)]])@(np.array(p)-pv))
old=shp(b,[(470,940),(1000,940),(905,1210),(862,1224),(835,1213),(770,1191),(700,1158),(660,1136),(612,1093),(560,1052),(505,1012)])
band=shp(b,[rot(p,.012) for p in lip]+[rot(p,t) for p,t in zip(lip[::-1],turn[::-1])])
yy,xx=np.mgrid[my:my+h,mx:mx+w]; P=I[my:min(my+h,1776),mx:mx+w]; P=np.concatenate([P,np.zeros((h-P.shape[0],w,3),np.float32)],0)
depth=np.clip((np.hypot(xx-pv[0],yy-pv[1]))/300,0,1)
sh=P*np.array([.34,.33,.38])
# the old smear goes; the strut and the shaft that were cut with it come from the photograph
A=M[...,3]*(1-old); al=np.maximum(A,band*(xx>585)); col=np.where(((old>.02)|(M[...,3]<.9))[...,None]&(band>.01)[...,None],sh,M[...,:3])
left=shp(b,[(520,1008),(536,1032),(560,1052),(600,1085),(588,1072),(560,1035),(530,1005)]); 
save(rgba(col,al),'quote-mount',84)
