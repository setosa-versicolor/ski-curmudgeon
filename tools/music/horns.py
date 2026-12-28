# The trick parks: a shout from the horns for each grab he strings together, up the scale (F minor, five notes: right over
# anything the recording's doing), and a landing with some weight to it.
from hoot import *
T = Tune('horns', 103.45)
PARTS = [
 Part('tpt', 56, bank=17, expr=True, pan=.15, room=.15, hall=.1, hp=180, eq=[('pk',3000,2,.8)], comp=(-18,3), drive=.15, loose=.003, takes=2, spread=.15),
 Part('ten', 66, bank=17, expr=True, pan=-.2, room=.15, hall=.1, hp=120, comp=(-18,3), drive=.2, loose=.003),
 Part('tbn', 57, bank=17, expr=True, pan=-.4, room=.15, hall=.1, hp=70, comp=(-18,3), drive=.2, loose=.003),
 Part('bari', 67, bank=17, expr=True, room=.15, hall=.05, hp=50, eq=[('pk',1500,3,.8)], comp=(-20,3), drive=.35, loose=.003),
 Part('bass', 33, room=.05, hall=0, hp=34, eq=[('pk',85,2.5,.8),('pk',1100,4,.8)], comp=(-24,4,5,90), drive=.45, loose=.002),
 Part('clap', 0, drum=True, room=.3, hall=.08, hp=300, loose=.006, takes=3, spread=.5),
 Part('kit', 8, drum=True, room=.2, hall=.04, hp=33, eq=[('pk',60,2,.8),('pk',380,-3.5,1)], comp=(-20,3,14,80), drive=.25, loose=.002)]
STEMS = dict(all=[p.name for p in PARTS])
UP = ['F4', 'Ab4', 'Bb4', 'C5', 'Eb5', 'F5']
def stab(i):   # (the last two hang on, and fall off)
    how, d = ('>f', .7) if i >= 4 else ('^', .22); f = lambda tr, v: mel(f'{UP[i]}:{d}{how}', v=v, tr=tr)
    return dict(tpt=f(0, 102), ten=f(-12, 96), tbn=f(-12, 96), bari=f(-24, 92))
hit = dict(kit=[N(0, 1, 36, 124), N(0, 1, 38, 104), N(.02, 1, 41, 92)], clap=[N(0, .5, 39, 104)], bass=mel('F1:1.4>f', v=112), bari=mel('F2:.3^', v=104),
    tbn=mel('F3+C4:.28^', v=100), ten=mel('Ab3:.28^', v=98), tpt=mel('Eb4+F4:.28^', v=100))
S = {f'stab{i}_funk': stab(i) for i in range(6)}; BEATS = {k: 2 for k in S}; S['hit_funk'] = hit; BEATS['hit_funk'] = 3
FORM = list(S); LUFS = -15
LEVEL = dict(tpt=-20, ten=-23, tbn=-22, bari=-23, bass=-19, clap=-25, kit=-18)
for p in PARTS: p.gain = 0
gains('horns', PARTS)
