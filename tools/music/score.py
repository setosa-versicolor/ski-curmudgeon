import importlib, hashlib, glob, os, json, sys
G=sys.argv[1]; out={}
for t in 'grump hoot outlaw funk night'.split():
    g=importlib.import_module(t); L=list(getattr(g,'LIGHTS',[])); F=[x for x in g.FORM if x not in L]; parts={s:[k for k in g.STEMS if os.path.exists(f'{G}/music/{t}/{s}-{k}.mp3')] for s in dict.fromkeys(g.FORM)}
    h=hashlib.sha256(b''.join(open(f,'rb').read() for f in sorted(glob.glob(f'{G}/music/{t}/*.mp3')))).hexdigest()[:8]
    out[t]=dict(v=h,bpm=g.T.bpm,bar=g.T.beats,beats=24 if t=='night' else 32,form=F,key=dict(grump=587.33,hoot=783.99/2,outlaw=440.0,funk=659.25,night=587.33)[t],quiet=dict(grump='D',hoot='Y',outlaw='H',funk='B',night='N1')[t],parts=parts)
    if L: out[t]['lights']=L
h=hashlib.sha256(b''.join(open(f,'rb').read() for f in sorted(glob.glob(f'{G}/music/sting/*.mp3')))).hexdigest()[:8]
import band
js="// What's in music/, written by tools/music/score.py: each tune's speed, the order its sections come in, and which\n// parts of the band play in each. (PRE: the silence before the first beat in every file.)\nexport const PRE = %s, STING = '%s';\nexport const TUNES = {\n%s\n};\n"%(band.PRE,h,'\n'.join('  %s: %s,'%(k,json.dumps(v)) for k,v in out.items()))
open(f'{G}/src/score.js','w').write(js)
