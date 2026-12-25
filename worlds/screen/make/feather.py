# Paints one straight peacock feather, barb by barb; each barb takes its colour from where it crosses the eye, in the colours of Yi Taek-gyun's feathers.
import math, random, numpy as np
from PIL import Image, ImageDraw, ImageFilter
random.seed(7); rnd=random.random
W,H,S=512,1408,3
col=Image.new('RGB',(W*S,H*S),(120,92,44)); al=Image.new('L',(W*S,H*S),0); dc,da=ImageDraw.Draw(col),ImageDraw.Draw(al)
CX,CY=W/2,338; RX,RY=106,142     # the eye
def mix(a,b,t): t=max(0,min(1,t)); t=t*t*(3-2*t); return tuple(x+(y-x)*t for x,y in zip(a,b))
BLUE,NAVY,GREEN,TEAL,BRONZE,COPPER,GOLD,OLIVE=(62,84,160),(26,30,74),(26,92,44),(30,104,96),(112,62,34),(168,100,48),(226,184,96),(128,112,52)
def eye(x,y):
    u=(x-CX)/RX; v=(y-CY-10)/RY; r=math.hypot(u*(1+.16*max(0,v)),v)
    h=math.hypot((x-CX)/(RX*.34),(y-CY-24)/(RY*.30)); notch=math.hypot((x-CX)/(RX*.13),(y-CY+16)/(RY*.13))
    c=mix(COPPER,BRONZE,(r-.55)/.35) if r<.95 else mix(GOLD,OLIVE,(r-1.0)/.55)
    c=mix(c,GOLD,1-abs(r-.97)/.075) if .89<r<1.05 else c
    g=math.hypot((x-CX)/(RX*.60),(y-CY-22)/(RY*.52))
    c=mix(GREEN,c,(g-.86)/.2); c=mix(TEAL,c,(g-.66)/.22) if g<.9 else c
    c=mix(BLUE,c,(h-1.0)/.28) if h<1.3 else c
    if h<.95: c=mix(c,NAVY,1-h*1.15)
    if notch<1.2 and h<1.4: c=mix(TEAL,c,(notch-.7)/.5)
    return c,r
# ground of the eye, so no hole shows between barbs
for y in range(int((CY-RY*1.1)*S),int((CY+RY*1.16)*S),4):
    for x in range(int((CX-RX*1.1)*S),int((CX+RX*1.1)*S),4):
        c,r=eye(x/S,y/S)
        dc.rectangle([x,y,x+4,y+4],fill=tuple(int(v*.80) for v in c))
        if r<.96: da.rectangle([x,y,x+4,y+4],fill=250)
def quill(t): return CX+6*math.sin(t*3.1),H-6-(H-6-CY-20)*t
# barbs: from the quill, up and out; loose and few low down, close together round the eye
B=[]
for side in(-1,1):
    n=112
    for i in range(n):
        t=.30+.70*(i/(n-1))**.72; low=1-min(1,(t-.2)/.5)
        if low>0 and rnd()<low*.8: continue
        ang=math.radians(74-62*max(0,(t-.45)/.55)**1.25+(rnd()-.5)*7); L=(70+210*min(1,max(0,t-.25)/.55))*(1-.30*rnd()*low)
        if t>.9: L*=1-.12*(t-.9)/.1
        B.append((t,side,ang,L*(.93+.14*rnd()),.55+rnd()*.5,rnd()))
for k in range(26): B.append((1,1 if k%2 else -1,math.radians(k*.55),(292-k*.8)*(.95+.1*rnd()),.4,rnd()))
B.sort(key=lambda b:b[5])
for t,side,ang,L,cur,q in B:
    x,y=quill(t); n=46; w0=3.1 if t>.55 else 2.7; lum=.78+.5*q; p=(x,y); a=ang
    for j in range(n):
        f=j/n; a=ang+(-cur*.55*f if t<.72 else cur*.32*(f-.45)); d=L/n
        x2=p[0]+side*math.sin(a)*d; y2=p[1]-math.cos(a)*d
        c,r=eye(x2,y2); edge=max(0,(f-.55)/.45); c=mix(c,GOLD,edge*.75) if r>1.05 else c
        w=max(.55,w0*(1-.72*f)); o=int(255*(1-.35*max(0,(f-.8)/.2))*(.96 if t>.5 else .92))
        ln=[(p[0]*S,p[1]*S),(x2*S,y2*S)]; dc.line(ln,fill=tuple(int(min(255,v*lum)) for v in c),width=int(round(w*S+2))); da.line(ln,fill=o,width=int(round(w*S))); p=(x2,y2)
# the quill itself
for j in range(260):
    t=j/260; x,y=quill(t); x2,y2=quill((j+1)/260); w=5.4*(1-.66*t); c=mix((206,170,104),(140,96,50),t)
    if t<.93:
        dc.line([(x*S,y*S),(x2*S,y2*S)],fill=tuple(map(int,c)),width=int(w*S)); dc.line([((x-w*.2)*S,y*S),((x2-w*.2)*S,y2*S)],fill=tuple(int(min(255,v*1.22)) for v in c),width=max(1,int(w*S*.3))); da.line([(x*S,y*S),(x2*S,y2*S)],fill=255,width=int(w*S))
a=al.resize((W,H),Image.LANCZOS)
# spread the colour outward so soft edges never pick up a dark fringe
c=np.asarray(col.resize((W,H),Image.LANCZOS),float); m=(np.asarray(a,float)/255)[...,None]; blur=lambda z:sum(np.roll(np.roll(z,i,0),j,1) for i in range(-3,4) for j in range(-3,4))/49
num,den=blur(c*m),blur(m); fill=np.where(den>.004,num/np.maximum(den,.004),np.array([150,118,58.])); c=c*m+fill*(1-m)
out=np.dstack([np.clip(c*.86,0,255),np.maximum(np.asarray(a,float),1)]).astype('uint8')
Image.fromarray(out,'RGBA').save('D:/codestuff/tengrand-samples/worlds/screen/tex/feather.webp',quality=88,alpha_quality=90,method=6,exact=True)
bg=Image.new('RGB',(W,H),(38,58,130)); bg.paste(Image.fromarray(out[...,:3]),(0,0),Image.fromarray(out[...,3])); bg.save('C:/Users/Jaeyoung/AppData/Local/Temp/claude/s/815808600664/scratchpad/screenw/feather.png')
