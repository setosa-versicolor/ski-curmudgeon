# Sets each part's gain so that, at its loudest, it plays as loud as its `level` says.
import sys, importlib, json, os, numpy as np, pyloudnorm as pyln, warnings; warnings.filterwarnings('ignore')
from band import *
from concurrent.futures import ProcessPoolExecutor
name=sys.argv[1]; g=importlib.import_module(name)
def one(a):
    s,p=a; p.gain=0; y=mix(g.T,[p],g.S[s],getattr(g,'BEATS',{}).get(s,32),stems={'x':[p.name]},vast=getattr(g,'VASTK',0))['x']; w=int(1.5*SR); m=pyln.Meter(SR)
    return s,p.name,max(m.integrated_loudness(y[i:i+w]) for i in range(0,len(y)-w,w//2))
if __name__=='__main__':
    J=[(s,p) for s in g.S for p in g.PARTS if g.S[s].get(p.name)]
    with ProcessPoolExecutor(4) as ex: R=list(ex.map(one,J,chunksize=2))
    print([r for r in R if not np.isfinite(r[2])]); R=[r for r in R if np.isfinite(r[2])]
    G={}; L=lambda n:[(s,x) for s,q,x in R if q==n]
    for p in g.PARTS:
        if L(p.name): G[p.name]=round(g.LEVEL[p.name]-max(x for s,x in L(p.name)),1)
    json.dump(G,open(f'cache/{name}-gain.json','w')); secs=list(g.S)
    print(' '*6,' '.join(s.rjust(4) for s in secs),' gain')
    for p in g.PARTS:
        d=dict(L(p.name)); print(p.name.ljust(6),' '.join((f'{d[s]+G[p.name]:.0f}' if s in d else '.').rjust(4) for s in secs),G.get(p.name))
