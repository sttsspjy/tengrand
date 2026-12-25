from PIL import Image; import os
d='D:/codestuff/tengrand-samples/worlds/quotes-a/'
Image.open('color.png').convert('RGB').save(d+'iris-color.webp',quality=82,method=6)
Image.open('height.png').convert('L').save(d+'iris-height.webp',quality=78,method=6)
for f in ('iris-color.webp','iris-height.webp'): print(f,os.path.getsize(d+f)//1024,'KB')
