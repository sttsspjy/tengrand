# takes the strip of old sky off the mountain ridge behind the near dish
from PIL import Image, ImageFilter; import numpy as np, os
p='../img/quote-land.webp'; k='quote-land_src.webp'
if not os.path.exists(k): open(k,'wb').write(open(p,'rb').read())
im=Image.open(k).convert('RGBA'); a=np.asarray(im).astype(float); b=np.asarray(im.convert('RGB').filter(ImageFilter.GaussianBlur(1.6))).astype(float)
r,g=b[...,0],b[...,1]; H,W=r.shape
sky=np.clip((g-r-20)/9,0,1)*np.clip((g-50)/9,0,1)
run=np.minimum.accumulate(np.where(a[...,3]<250,1,np.where(sky>.35,1,0)),axis=0)  # only sky joined to the open sky
# length of the strip per column, evened out so the ridge stays a line
n=(run*(a[...,3]>=128)).sum(0); from numpy.lib.stride_tricks import sliding_window_view as sw
n=np.median(sw(np.pad(n,4,'edge'),9),axis=1); n=np.convolve(np.pad(np.clip(n+2,0,40),3,'edge'),np.ones(7)/7,'valid')
top=np.argmax(a[...,3]>=128,axis=0); y=np.arange(H)[:,None]; cut=np.clip((y-(top+n))/3+.5,0,1)
far=(np.arange(W)>1780)&(np.arange(W)<2260)  # the small dishes keep their own outline
al=np.where(far[None],a[...,3]*(1-sky*(y<250)),a[...,3]*cut); print('strip',n.mean(),n.max(), top[1700:2400:40])
Image.fromarray(np.dstack([a[...,:3],al]).round().astype('uint8')).save(p,quality=82,method=6)
