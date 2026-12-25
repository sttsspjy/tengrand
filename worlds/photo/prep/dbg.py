from lib import *
exec(open('hero.py').read().split('a,F,B=matte')[0])
known=1-dil(maybe,3); B=fill(C,known); J=blur(C,1.6); d=np.sqrt(((J-B)**2).sum(-1))
o=np.concatenate([B[60:,1000:2000],np.repeat(np.clip(d[60:,1000:2000,None]*4,0,1),3,-1)],0); rgb(o).save('t1.png')
