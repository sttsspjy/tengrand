# second pass on the first photograph: clean matte of the dish (red channel above the cloud bank, hand-drawn steel below it),
# and the ground as its own layer without the dish. Run after hero.py.
from lib import *
I=load('01-opening-dish-huge-sky.jpg'); X0,Y0,X1,Y1=1180,1580,1660,2020; C=I[Y0:Y1,X0:X1]; H,W=C.shape[:2]; S=(H,W); ss=4
yy,xx=np.mgrid[Y0:Y1,X0:X1].astype(np.float32)
def shape(*ps):
    im=Image.new('L',(W*ss,H*ss),0); d=ImageDraw.Draw(im)
    for p in ps: d.polygon([((x-X0)*ss,(y-Y0)*ss) for x,y in p],fill=255)
    return np.asarray(im.resize((W,H),Image.BOX),np.float32)/255
def line(x0,y0,x1,y1,w):
    v=np.array([x1-x0,y1-y0],float); n=np.array([-v[1],v[0]])/np.hypot(*v)*w/2
    return [(x0+n[0],y0+n[1]),(x1+n[0],y1+n[1]),(x1-n[0],y1-n[1]),(x0-n[0],y0-n[1])]
# sky colour behind the dish: smooth rows between clean columns
clean=((xx<1222)|(xx>1628)).astype(np.float32); 
J=blur(C,.75); B=blur(hfill(blur(C,3),clean,s=3),9); 
r=J[...,0]; Br=B[...,0]
dark=.20
m=(Br-r)/np.maximum(Br-dark,.2); up=sm(.10,.70,m)
region=shape([(1218,1722),(1236,1699),(1296,1676),(1376,1662),(1402,1626),(1402,1592),(1446,1592),(1446,1626),(1478,1664),(1556,1678),(1610,1700),(1622,1724),(1606,1748),(1560,1796),(1526,1812),(1520,1850),(1476,1866),(1468,1897),(1300,1897),(1292,1800),(1262,1790),(1232,1744)])
up=up*region*(yy<1898)
bowl=shape(spline([(1240,1714),(1262,1696),(1300,1684),(1355,1676),(1420,1673),(1485,1676),(1540,1685),(1580,1699),(1598,1716),(1590,1732),(1562,1761),(1520,1788),(1478,1813),(1455,1822),(1368,1822),(1330,1798),(1285,1765),(1250,1730)],8))
rim=shape(spline([(1241,1714),(1262,1697),(1300,1685),(1355,1677),(1420,1674),(1485,1677),(1540,1686),(1579,1699),(1597,1715)],8)+spline([(1592,1727),(1560,1744),(1500,1757),(1420,1763),(1340,1757),(1280,1744),(1244,1727)],8))
hub=shape([(1346,1775),(1500,1775),(1478,1812),(1455,1822),(1368,1822)])
up=np.maximum(up,np.maximum(rim,hub))
low=[ [(1370,1896),(1461,1896),(1460,1902),(1452,1904),(1374,1904)],
 [(1388,1900),(1440,1900),(1444,1912),(1446,1925),(1449,1940),(1458,1962),(1464,1971),(1392,1971),(1391,1955),(1388,1935),(1384,1928),(1386,1912)],
 line(1367,1891,1311,1964,5.2),line(1371,1899,1318,1966,5.2),line(1386,1926,1339,1968,6.4),line(1366,1886,1360,1893,2),
 [(1296.5,1966),(1336,1967.5),(1336,1969.5),(1296.5,1969)],[(1324,1970),(1464,1969.5),(1464,1975.3),(1324,1974.8)],
 [(1297,1968),(1299,1968),(1299,1977),(1297,1977)],[(1304,1968),(1306.5,1968),(1306.5,1977),(1304,1977)],
 [(1328,1975),(1338,1975),(1342,1983),(1342,2009),(1325,2009),(1325,1983)],[(1444,1975),(1465,1975),(1471,1982),(1471,2012),(1441,2012),(1441,1984)],
 [(1386,1975),(1396,1975),(1414,2002),(1411,2006),(1405,2000)] ]
holes=[[(1437.5,1925),(1440.5,1925),(1444,1935),(1441.5,1935)],[(1439.5,1957),(1444.5,1968),(1438,1968)]]
lo=shape(*low)*(1-shape(*holes))
fine=[line(1297,1951.5,1346,1951.5,1),line(1297,1959,1346,1959,1),line(1297,1951,1297,1967,1.2),line(1309,1951,1309,1967,1),line(1342,1951,1342,1966,1),line(1346,1954.5,1386,1954.5,1),line(1350,1962.5,1386,1962.5,1),line(1356.5,1955,1356.5,1970,1),line(1369,1955,1369,1970,1.4),line(1376,1955,1376,1970,1),
 line(1340,1892,1334,1900,1),line(1334,1900,1331,1932,1),line(1362,1890,1318,1946,.8)]
lo=np.maximum(lo,shape(*fine)*.55)
a=np.where(yy<1897,up,np.where(yy>1900,lo,np.maximum(up,lo)))
# colour: only what is surely steel, grown outwards over the old edge
sure=ero((a>.93).astype(np.float32),1)*np.where((yy>1896)&(yy<1966),1,1)
F=fill(C,sure); k=sm(.90,1,blur(a,.6))[...,None]*(sure[...,None]*.6+.4); F=C*k+F*(1-k)
F=np.minimum(F,np.maximum(blur(F,6),.12)*2.0+.05)
lum=F.mean(-1); F=F*(np.minimum(1,.34/np.maximum(lum,.01))[...,None]*.7+.3)
split=shape([(1200,1560),(1660,1560),(1660,1760),(1600,1759),(1530,1808),(1478,1822.5),(1360,1822.5),(1290,1796),(1200,1750)])
bx=(1200,1580,1640,1850); hd=a*split
save(rgba(F,hd).crop((bx[0]-X0,bx[1]-Y0,bx[2]-X0,bx[3]-Y0)),'hero-head',88,None,95)
# the last pixels of the feet melt into the grass
ba=a*(1-split*(yy<1814))*(1-sm(2004,2012,yy)); b2=(1290,1770,1530,2020); 
save(rgba(F,ba).crop((b2[0]-X0,b2[1]-Y0,b2[2]-X0,b2[3]-Y0)),'hero-base',88,None,95); print('hero-base',b2[0],b2[1],b2[2]-b2[0],b2[3]-b2[1])
# ground without the dish
import sys; old=Image.open(sys.argv[1]+'/hero-land.webp').convert('RGBA'); L=np.asarray(old,np.float32)/255; ly=1780
xa,xb=1292,1482; col=L[...,:3].copy(); al=L[...,3].copy()
ridge=np.interp(np.arange(xa,xb),[1290,1312,1326,1400,1463,1482],[1977,1975.5,1977,1968,1963,1962])-ly
Yl=np.arange(L.shape[0])[:,None]; al[:,xa:xb]=np.clip(Yl-ridge+.5,0,1)
n=xb-xa; t=sm(0,1,np.linspace(0,1,n))[None,:,None]; left=col[:,xa-n-90:xa-90][:,::-1]; right=col[:,xb:xb+n][:,::-1]
lf=blur(np.asarray(I[1780:2044],np.float32),1.2)
def strip(x0,off): # neighbouring ground, shifted so its ridge meets the line
    return col[:,x0:x0+n]
mix=strip(1690,0).copy()
for i in range(n): mix[:,i]=np.roll(mix[:,i],int(round(5*(1-i/n))),0); 
# mountain tone from the right neighbour, rows kept
col[:,xa:xb]=mix[:, ::-1]
e=6
for i in range(e): w=(i+1)/(e+1); col[:,xa+i]=col[:,xa+i]*w+col[:,xa-1]*(1-w); col[:,xb-1-i]=col[:,xb-1-i]*w+col[:,xb]*(1-w)
# the coloured fringe on the ridge goes: edge pixels take the colour below them
inn=ero((al>.98).astype(np.float32),2); inn[264:]=1; FL=fill(col,inn); col=np.where(inn[...,None]>.5,col,FL)
al=np.where(np.arange(L.shape[0])[:,None]<230,sm(.35,1,al),al)
save(rgba(col,al),'hero-land',84,None)
