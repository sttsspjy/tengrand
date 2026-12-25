# The evening gets darker in even steps: measures the nine stills of a palette and corrects the exposures in pictures.js.  python worlds/photo/prep/evening.py blue [rounds]
import re,subprocess,sys; from PIL import Image; import numpy as np
F='worlds/photo/pictures.js'; pal=sys.argv[1]; T=[None,.30,.28,.26,.24,.222,.20,.165,.14]; SUB=[0,.15,.6,.5,.9,1,.75,.3,.3]
def stills():
    subprocess.run(['node','worlds/photo/prep/shot.mjs','photo','--strip=0.2,1.55,2.7,3.3,4.15,4.41,4.65,4.88,5.7','--out=ev-'+pal,'--palette='+pal],capture_output=True)
    import glob; return [float((np.asarray(Image.open(f).convert('RGB').resize((160,90)),float)/255@[.2126,.7152,.0722]).mean()) for f in sorted(glob.glob(f'shots/photo/ev-{pal}_0*.jpg'))]
for n in range(int(sys.argv[2]) if len(sys.argv)>2 else 1):
    L=stills(); print(pal,[round(l,3) for l in L])
    s=open(F,encoding='utf8').read(); a=s.index(f'  {pal}: {{'); b=s.index('\n    ],',a); blk=s[a:b]; rows=blk.split('\n'); k=[i for i,r in enumerate(rows) if r.strip().startswith('{ sky:')]; assert len(k)==9
    f=L[0]/.36
    for j,i in enumerate(k):
        if T[j] is None: continue
        q=T[j]*f/L[j]; r=rows[i]
        r=re.sub(r'sky: \[([\d.]+)',lambda m:f'sky: [{float(m[1])*q:.3f}',r); r=re.sub(r'sub: \[([\d.]+)',lambda m:f'sub: [{float(m[1])*q**SUB[j]:.3f}',r); rows[i]=r
    open(F,'w',encoding='utf8',newline='\n').write(s[:a]+'\n'.join(rows)+s[b:])
print(pal,[round(l,3) for l in stills()])
