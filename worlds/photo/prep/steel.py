# opens the holes in the platform: sky seen through the steel becomes transparent
from PIL import Image; import numpy as np, os
p='../img/platform.webp'; k='platform_src.webp'
if not os.path.exists(k): open(k,'wb').write(open(p,'rb').read())
a=np.asarray(Image.open(k).convert('RGBA')).astype(float); L=a[...,:3].mean(-1)
t=np.clip((L-82)/(150-82),0,1); t=t*t*(3-2*t); al=a[...,3]*(1-t)
steel=np.array([44,56,72.]); m=np.clip((L-70)/40,0,1)[...,None]; c=a[...,:3]*(1-m)+steel*m
Image.fromarray(np.dstack([c,al]).round().astype('uint8')).save(p,quality=92,method=6)
