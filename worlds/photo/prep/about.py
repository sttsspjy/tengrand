from lib import *
I=load('03-about-house-on-hill.jpg'); y0=1560; H0=I.shape[0]; C=I[y0:]; S=C.shape[:2]; H,W=S
P=lambda l:[(x,y-y0) for x,y in l]
L1=P([(1205,2133),(1300,2065),(1400,2030),(1500,1975),(1600,1935),(1700,1905),(1715,1890),(1800,1880),(1890,1865),(1905,1868),(1965,1880),(1965,2133)])
L2=P([(1965,1893),(2130,1896),(2400,1914),(2400,1900),(2440,1870),(2500,1850),(2600,1800),(2660,1785),(2750,1730),(2900,1685),(3050,1655),(3200,1610),(3200,2133),(1965,2133)])
house=P([(1989,1785),(2003,1781),(2078,1788),(2105,1789),(2106,1759),(2121,1758),(2123,1776),(2146,1777),(2162,1767),(2195,1768),(2237,1820),(2239,1905),(1968,1905),(1968,1846),(1982,1832)])
land=poly(S,L1,L2)
solid=poly(S,house,P([(2060,1880),(2130,1899),(2240,1905),(2400,1918),(2400,2133),(1900,2133),(1900,1905),(1965,1897),(2000,1880)]),soft=.6)
maybe=poly(S,L1,L2,P([(1960,1895),(1958,1840),(1980,1780),(1995,1770),(2075,1775),(2078,1755),(2100,1755),(2102,1735),(2130,1732),(2130,1768),(2160,1758),(2200,1758),(2250,1812),(2250,1885),(2420,1895),(2420,1930),(1960,1930)]))
a,F,B=matte2(C,maybe,solid,land=np.where(solid>.3,0,land),landlum=(.30,.47),t=(.05,.12),pre=.7,skyblur=8,hole=0)
bg=np.array([.3,.1,.1]); rgb(over(F,a,bg)[:,1200:3200]).resize((1600,458)).save('t1.png'); rgb(over(F,a,bg)[140:380,1900:2460]).resize((1600,686)).save('t2.png')
full=I.copy(); full[y0:]=B; full=blur(full,34); B2=blur(full,70); g=sm(1900,2050,np.arange(H0))[:,None,None]; full=full*(1-g)+B2*g; save(rgb(full),'sky-about',90,1280)
yt=0; x0=1180
F2,a2=tile(F[:,x0:],a[:,x0:],260,60,dark=.8); a2[H:]=np.maximum(a2[H:],0); 
# below the left foot of the slope: keep sloping down
yy,xx=np.mgrid[0:F2.shape[0],0:F2.shape[1]]; line=(H-(xx-(1235-x0))*.62); ext=sm(-3,3,yy-line)
a2[H:]=ext[H:]
print('hill',x0,y0,F2.shape); save(rgba(F2,a2),'about-hill',80)
# windows: r mask, g order, b spill
s=4; ox,oy=1940,1720; w,h=320,220; from PIL import ImageDraw
wins=[(2147.5,1823,2163.5,1844,1,3),(2199,1827,2215,1848,1,5),(2171,1863.5,2194,1896,1,1),(2140,1861.5,2164,1896,1,4),(2079,1838,2092,1859,0,0),(1967,1847,1982,1868,0,2),(2022,1808,2031,1826,0,6)]
r=np.zeros((h*s,w*s),np.float32); go=r.copy()
for x1,y1,x2,y2,arch,o in wins:
    im=Image.new('L',(w*s,h*s),0); d=ImageDraw.Draw(im); q=[(x1-ox)*s,(y1-oy)*s,(x2-ox)*s,(y2-oy)*s]
    if arch: rr=(q[2]-q[0])/2; d.pieslice([q[0],q[1],q[2],q[1]+2*rr],180,360,fill=255); d.rectangle([q[0],q[1]+rr,q[2],q[3]],fill=255)
    else: d.rectangle(q,fill=255)
    m=np.asarray(im,np.float32)/255; r=np.maximum(r,m); go=np.maximum(go,dil(m[::4,::4],3).repeat(4,0).repeat(4,1)*(o+1)/8)
sp=blur(r,38)*2.2
out=np.stack([blur(r,1.6),go,np.clip(sp,0,1)],-1)[::2,::2]; Image.fromarray((out.clip(0,1)*255).astype(np.uint8)).save(OUT+'about-windows.png',optimize=True); print('win',ox,oy,w,h,out.shape)
