# How long each instrument takes to speak, and whether it's in tune: so slow ones can play early, and sour ones be put right.
import importlib, json, numpy as np, librosa, warnings; warnings.filterwarnings('ignore')
from band import *
from concurrent.futures import ThreadPoolExecutor
T=Tune('x',120); seen={}
for t in 'grump hoot outlaw funk night'.split():
    g=importlib.import_module(t)
    for p in g.PARTS:
        if p.drum: continue
        ps=[n.p for s in g.S.values() for n in s.get(p.name,[])]
        if ps: seen.setdefault((p.bank,p.prog),[p,[]])[1].extend(ps)
def one(kv):
    (b,pr),(p,ps)=kv; q=Part('t',pr,bank=b,expr=p.expr,loose=0,vary=0,late=0); mids=sorted({int(np.percentile(ps,x)) for x in (15,40,65,90)}); L=[];C=[]
    for m in mids:
        y=play(T,q,[N(0,2,m,90)],int(1.4*SR),1).mean(1); e=np.sqrt(np.convolve(y**2,np.ones(220)/220,'same')); pk=e[:int(.35*SR)].max(); L.append((np.argmax(e>pk*.45)/SR-PRE)*1000)
        f=440*2**((m-69)/12); s=y[int((PRE+.12)*SR):int((PRE+.7)*SR)]; n=1<<18; X=np.abs(np.fft.rfft(s*np.hanning(len(s)),n)); fr=np.fft.rfftfreq(n,1/SR); best=[]
        for h in (1,2,3):
            w=(fr>f*h*2**(-.7/12))&(fr<f*h*2**(.7/12)); i=np.argmax(X*w); best.append((X[i],1200*np.log2(fr[i]/(f*h))))
        C.append(max(best)[1])
    return b,pr,p.name,[round(x) for x in L],[round(x) for x in C]
if __name__=='__main__':
    with ThreadPoolExecutor(4) as ex: R=list(ex.map(one,seen.items()))
    for r in R: print(*r)
    json.dump({f'{b}:{p}':float(np.median(l)) for b,p,n,l,c in R},open('cache/attack.json','w'))
