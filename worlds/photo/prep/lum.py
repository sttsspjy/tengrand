# average brightness of the nine stills: python lum.py ../../../shots/photo/<name>
import sys,glob; from PIL import Image; import numpy as np
for f in sorted(glob.glob(sys.argv[1]+'_0*.jpg')):
    a=np.asarray(Image.open(f).convert('RGB').resize((160,90)),float)/255; l=a@[.2126,.7152,.0722]; print(f[-9:-4],round(l.mean(),3),'upper',round(l[:60].mean(),3),'subject p95',round(float(np.percentile(l,97)),3))
