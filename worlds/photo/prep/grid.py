# grid.py file x y w h scale out : crop with coordinate ticks
import sys
from PIL import Image, ImageDraw
f,x,y,w,h,s,o=sys.argv[1],*map(float,sys.argv[2:7]),sys.argv[7]
im=Image.open('D:/codestuff/tengrand-samples/assets/img/photo/'+f).convert('RGB').crop((int(x),int(y),int(x+w),int(y+h))).resize((int(w*s),int(h*s)))
d=ImageDraw.Draw(im); st=50 if w*s/ (w/50)>=40 else 100
import math
gx=math.ceil(x/st)*st
while gx<x+w: d.line([((gx-x)*s,0),((gx-x)*s,im.height)],fill=(255,255,0) if gx%500==0 else (120,120,60)); d.text(((gx-x)*s+2,2),str(gx),fill=(255,255,255)); gx+=st
gy=math.ceil(y/st)*st
while gy<y+h: d.line([(0,(gy-y)*s),(im.width,(gy-y)*s)],fill=(255,255,0) if gy%500==0 else (120,120,60)); d.text((2,(gy-y)*s+2),str(gy),fill=(255,255,255)); gy+=st
im.save(o)
