# Endings, for every tune in its own key: a win, a shrug, and what the band thinks of him falling over.
from hoot import *
import grump
T = Tune('sting', 176, swing=.6)
PARTS = [p for p in grump.PARTS]
grump_g = json.load(open(f'{CACHE}/grump-gain.json'))
PARTS = PARTS + [Part('timp', 47, room=.2, hall=.2, hp=36, loose=.004), Part('fl2', 56, bank=17, expr=True, pan=-.1, room=.2, hall=.12, hp=170, comp=(-18,2.5), loose=.007), Part('glk', 9, pan=.3, room=.2, hall=.3, hp=500, loose=.004)]
STEMS = dict(all=[p.name for p in PARTS])
KEYS = dict(grump=0, hoot=5, outlaw=-5, funk=2, night=0)
def win(tr):
    hi = 'A4:.5.^ r:.5 G#4:.5. A4:.5.> r:.5 F#4:.5. A4:.5. D5:.5.> | r:.5 E5:.5. F#5:.5. G5:.5. A5:2.4^v r:.1 | A5:.5.^ r:1 A5:.5. D6:1.2^f r:.8'
    a = 'F#4:.5.^ r:.5 F4:.5. F#4:.5.> r:.5 D4:.5. F#4:.5. A4:.5.> | r:.5 C#5:.5. D5:.5. D5:.5. F#5:2.4^v r:.1 | E5:.5.^ r:1 E5:.5. F#5:1.2^f r:.8'
    b = 'D4:.5.^ r:.5 C#4:.5. D4:.5.> r:.5 A3:.5. D4:.5. F#4:.5.> | r:.5 A4:.5. A4:.5. B4:.5. D5:2.4^v r:.1 | C#5:.5.^ r:1 C#5:.5. A4:1.2^f r:.8'
    lo = 'D3:.5.^ r:.5 C#3:.5. D3:.5.> r:.5 A2:.5. B2:.5. D3:.5.> | r:.5 A2:.5. D3:.5. E3:.5. D3:2.4^ r:.1 | A2:.5.^ r:1 A2:.5. D3:1.2^ r:.8'
    up = 0 if tr <= 2 else -12
    return dict(tpt=mel(hi, v=100, tr=tr + up), fl2=mel(a, v=94, tr=tr + up), alto=mel(b, v=92, tr=tr + up), tbn=mel(b, v=94, tr=tr - 12) + mel(lo, v=96, tr=tr), bari=mel(lo, v=98, tr=tr), tuba=mel(lo, v=92, tr=tr - 12 if tr >= -3 else tr), bass=mel(lo, v=100, tr=tr - 12 if tr >= -2 else tr), clar=mel('r:4 | r:2 A5:.25~ B5:.25~ A5:.25~ B5:.25~ A5:.25~ B5:.25~ A5:.25~ B5:.25 r:0.5 | r:4', v=88, tr=tr + up),
      glk=mel('r:4 | r:2 D6:.5 F#6:.5 A6:.5 D7:.5 | r:2 A6:.5 D7:1', v=78, tr=min(tr, 0) if tr > 2 else tr), timp=mel('D3:1^ r:3 | r:2 D3:.25 D3:.25 D3:.25 D3:.25 D3:.25 D3:.25 D3:.25 D3:.25 | A2:.5^ r:1 A2:.5 D3:2^', v=100, tr=tr if tr <= 2 else tr - 12),
      kit=D('36: X--X----|----X---|X--XX---\n38: X-xX-xxX|-xxxxxxx|X--xX---') + [N(0, 2, 49, 104), N(6, 3, 57, 112), N(6, 2, 36, 118), N(8, 1, 49, 104), N(10, 3, 49, 120), N(10, 3, 57, 112)])
def meh(tr):
    return dict(bari=mel('A3:.5.> r:.5 G#3:.5. A3:.5. r:.5 F3:.5. D3:1-f | r:1 r:.5 A2:.5. D3:.5.> r:1.5', v=92, tr=tr), tuba=mel('A2:.5.> r:.5 G#2:.5. A2:.5. r:.5 F2:.5. D2:1-f | r:1 r:.5 A1:.5. D2:.5.> r:1.5', v=88, tr=tr), bass=mel('D2:1 r:1 A1:1 r:1 | r:1.5 A1:.5. D2:.5.> r:1.5', v=94, tr=tr if tr >= -3 else tr + 12), mute=mel('r:4 | r:.5 F4:.5 A4:1.2>vf r:1.8', v=92, tr=tr), brush=D('38: x-x-x-x-|---xX---\n36: X---X---|---xX---'), pizz=mel('r:4 | r:1.5 A3:.5. D3+D4:.5.> r:1.5', v=80, tr=tr))
def fall(tr):   # (wah, wah, wah, waaah)
    return dict(mute=mel('r:.5 F4:1.2>vs E4:1.2>vs Eb4:1.2>vs D4:3>vf', v=98, tr=tr), tbn=mel('r:.5 A3:1.2>s G#3:1.2>s G3:1.2>s F3:3>f', v=88, tr=tr), tuba=mel('r:7.4 D2:.6^.', v=104, tr=tr), kit=[N(0, 2, 55, 110), N(0, 1, 36, 110), N(0, .5, 43, 100)] + D('36: X\n38: X', at=7.5), xylo=mel('D6:.25 C6:.25 A5:.25 F#5:.25 D5:.25', v=84))
S, BEATS = {}, {}
for k, t in KEYS.items(): S['win_' + k] = win(t); S['meh_' + k] = meh(t); S['fall_' + k] = fall(t); BEATS.update({'win_' + k: 12, 'meh_' + k: 8, 'fall_' + k: 9})
S['hit'] = dict(kit=[N(0, 3, 49, 118), N(0, 3, 57, 100), N(0, 1, 36, 124), N(0, .5, 41, 96)]); BEATS['hit'] = 3
FORM = list(S)
LEVEL = dict(bass=-26, bari=-23.5, tuba=-26, tpt=-22, fl2=-25, alto=-26, tbn=-24, clar=-27, glk=-31, timp=-25, kit=-21, mute=-22.5, brush=-28, pizz=-29, xylo=-28, gtr=-30, snap=-30, fag=-30, fid=-28)
for p in PARTS: p.gain = 0
gains('sting', PARTS)
