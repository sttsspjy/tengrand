from heads import *; from PIL import Image,ImageDraw
im=Image.open('D:/codestuff/tengrand-samples/assets/img/photo/04-skills-seven-dishes.jpg').convert('RGB'); 
o=[]
for i in range(7):
    p,pv=heads[i]; x0,y0=ORG[i]
    c=im.crop((x0,y0,x0+380,y0+280)).resize((760,560)); d=ImageDraw.Draw(c); pts=[((x-x0)*2,(y-y0)*2) for x,y in p]; d.line(pts+pts[:1],fill=(0,255,0)); x,y=(pv[0]-x0)*2,(pv[1]-y0)*2; d.ellipse((x-4,y-4,x+4,y+4),fill=(255,0,0)); o.append(c)
s=Image.new('RGB',(1520,2240)); [s.paste(c,((i%2)*760,(i//2)*560)) for i,c in enumerate(o)]; s.save('g.png')
