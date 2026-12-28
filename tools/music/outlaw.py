# Back country: Chuck as an outlaw, riding down out of the hills. Whistling, a twanging guitar, a gallop, trumpets over the ridge.
from hoot import *
T = Tune('outlaw', 118)
VASTK = 0.25
PARTS = [
 Part('bass', 32, room=.12, hall=.02, hp=36, eq=[('pk',90,2,.8),('pk',900,2,.8)], comp=(-24,3), drive=.2, loose=.004),
 Part('strum', 25, pan=-.4, room=.2, hall=.06, hp=170, eq=[('pk',2800,3,.8)], loose=.005, short=.5),
 Part('nyl', 24, pan=.42, room=.22, hall=.1, hp=150, eq=[('pk',2500,2,.8)], loose=.006, short=.5),
 Part('gal', 48, drum=True, room=.3, hall=.12, hp=45, loose=.004),
 Part('shak', 0, drum=True, pan=.25, room=.3, hall=.08, hp=400, loose=.005),
 Part('bell', 14, room=.3, hall=.5, hp=120, pan=-.15, loose=.005),
 Part('wh', 78, bank=17, expr=True, room=.2, hall=.42, hp=350, pan=.05, loose=.008),
 Part('twang', 27, room=.25, hall=.3, hp=80, pan=-.22, eq=[('pk',1800,3,.8),('pk',400,-2,1)], trem=.45, drive=.35, comp=(-22,2.5), loose=.006),
 Part('harm', 22, bank=17, expr=True, room=.2, hall=.35, hp=250, pan=.25, loose=.01, lp=6500),
 Part('tpt', 56, bank=17, expr=True, room=.2, hall=.3, hp=180, pan=.18, comp=(-18,2.5), eq=[('pk',2800,1.5,.8)], loose=.006, takes=2, spread=.12),
 Part('tp2', 56, bank=17, expr=True, room=.2, hall=.3, hp=180, pan=-.15, comp=(-18,2.5), loose=.009, takes=1),
 Part('str', 48, bank=17, expr=True, room=.2, hall=.3, hp=130, loose=.012, takes=2, spread=.4, eq=[('pk',3000,1.5,.8)]),
 Part('choir', 52, bank=17, expr=True, room=.2, hall=.45, hp=140, loose=.015, takes=2, spread=.5),
 Part('tbn', 57, bank=17, expr=True, room=.2, hall=.2, hp=60, pan=-.35, comp=(-18,2.5), drive=.2, loose=.007, takes=2, spread=.15),
 Part('timp', 47, room=.2, hall=.2, hp=36, pan=.1, loose=.004),
 Part('kit', 16, drum=True, room=.28, hall=.1, hp=35, eq=[('pk',380,-2.5,1),('hi',7000,1.5)], comp=(-20,2.5,12,90), drive=.12, loose=.004),
]
STEMS = dict(bed=['bass','strum','nyl','gal','shak','bell'], tune=['wh','twang','harm','nyl2'], band=['tpt','tp2','str','choir','tbn','timp','kit'])
V.update(Bb='F3 Bb3 D4 F4', G='G3 B3 D4 G4', Dm='F3 A3 D4 F4', F='F3 A3 C4 F4', C='G3 C4 E4 G4', Am='E3 A3 C4 E4', E7='E3 G#3 D4 E4', Em='E3 G3 B3 E4'); CT.update(Bb=[10,2,5], Em=[4,7,11])
RR.update(Bb='Bb1 F2', G='G1 D2', Dm='D2 A1', F='F2 C2', C='C2 G2', Am='A1 E2', E7='E2 B1', Em='E2 B1')
def gallop(cp, v=74, thin=False):
    out = []
    for b, d, c in cp:
        ps = [P(x) for x in V[c].split()]
        for q in range(int(d)):
            for o, dv, up in ((0, 12, 0), (.5, -6, 1), (.75, 0, 0)):
                for k, p in enumerate((ps[::-1] if up else ps)[:4 if o == 0 else 3]): out.append(N(b + q + o + k * .01, .24, p, v + dv - 2 * k, '.'))
    return out
def ride_bass(cp, v=96):
    out = []
    for b, d, c in cp:
        lo, hi = map(P, RR[c].split())
        for q in range(int(d)): out += [N(b + q, .45, lo if q % 2 == 0 else hi, v - 6 * (q % 2)), N(b + q + .75, .22, lo if q % 2 == 0 else hi, v - 22)]
    return out
def hoof(n=8, v=0): return rep(D16('36: X..ox..oX..ox..o\n43: ..g...g...g...gm\n54: ....x.......x...'), 4, n)
def pads(cp, lo=0, v=62, tr=0): return [N(b, d * .98, P(x) + tr, v, '~' if False else '') for b, d, c in cp for x in V[c].split()[lo:]]
c1 = prog('Am F C G Dm Am Bb E7'); c2 = prog('Am F C G Dm Am Bb/E7 Am')
th = '''E5:.75> D#5:.25~ E5:1v C5:.5 A4:1.5v | C5:.5~ D5:.25~ C5:.25 A4:3v | G5:.75> F#5:.25~ G5:1v E5:.5 C5:1.5v | D5:.5~ E5:.25~ D5:.25 B4:3v |
 F5:.75> E5:.25~ F5:1v A5:.5 D5:1.5v | E5:.5~ C5:.25~ B4:.25 A4:3v | '''
w1 = mel(th + 'D5:.75> C#5:.25~ D5:.5 F5:.5 Bb5:1v A5:.5 F5:.5 | E5:2v G#5:1- B5:1-', v=88); w2 = mel(th + 'D5:.75> C#5:.25~ D5:.5 F5:.5 E5:.5~ D5:.25~ C5:.25 B4:1- | A4:2.5v r:1.5', v=92)
S = {}
bed = lambda c, v=70: dict(bass=ride_bass(c), strum=gallop(c, v), gal=hoof(), shak=rep(D16('70: o.goo.goo.goo.go'), 4, 8))
crash = lambda *b: [N(x * 4, 2, 49, 104) for x in b] + [N(x * 4, 2, 57, 96) for x in b]
drive = lambda: rep(D16('38: ....X..g....X.gg\n36: X..oX..oX..oX..o\n42: x.oxx.oxx.oxx.ox') + shift(D16('38: ....X..g....X.gx\n36: X..oX..oX..oX..o\n42: x.oxx.oxx.oxx.ox'), 4), 8, 4)
fillup = shift(D16('38: X.xxX.xxX.xxXXXW\n48: ......XX........\n45: ..........XX....\n43: .............XXX'), 28)
S['R1'] = dict(bed(c1), wh=shift(w1, v=14), twang=mel('r:4 | r:1.5 A3:.5 C4:.5 D4:.5 E4:1 | r:4 | r:1.5 G3:.5 B3:.5 D4:.5 G4:1 | r:4 | r:1.5 A3:.5 B3:.5 C4:.5 E4:1 | F4:4 | G#3:1 B3:1 D4:1 E4:1', v=92), bell=mel('A3:4 | r:12 | r:16', v=88),
  str=[N(n.b, n.d, n.p, 60) for n in pads(c1, 1)], timp=mel('A2:1> r:7 | C3:1> r:7 | D3:1> r:7 | r:4 | E2:.5 E2:.25 E2:.25 E2:.5 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:1>', v=90), kit=crash(0) + drive(), tbn=mel('r:28 | E2:2-> B2:1-> E3:1->', v=86))
hk = '''E3:.75> D#3:.25 E3:.5 C3:.5 A2:2 | r:.5 Bb2:.5 D3:.5 F3:.5 E3:1.5> D3:.5 | C3:.75> B2:.25 C3:.5 A2:.5 E2:2 | A2:2 C#3:1 E3:1 |
 F3:.75> E3:.25 F3:.5 D3:.5 A2:2 | r:.5 C3:.5 E3:.5 A3:.5 G#3:.5 A3:.5 E3:1 | D3:.5 F3:.5 Bb3:.5 F3:.5 E3:.5 G#3:.5 B3:.5 D4:.5 | C4:.5> r:1 A2:.5 A2:2> |'''
c3 = prog('Am Bb Am A7 Dm Am Bb/E7 Am'); V['A7'] = 'E3 G3 C#4 E4'; RR['A7'] = 'A1 E2'
S['R2'] = dict(bed(c3, 72), twang=mel(hk, v=104, tr=0), wh=mel('r:12 | r:2 C#6:.5 E6:1.5v | r:12 | r:2 E6:.5s A6:1.5v', v=78), harm=mel('r:8 | r:4 | r:1 G5:1v E5:2v | r:4 | r:8 | r:4', v=80), bell=mel('A3:4', v=88),
  choir=[N(n.b, n.d, n.p + 12, 66) for n in pads(c3, 1) if not (n.b == 4 and n.p == 65)], tbn=mel(hk, v=84), timp=mel('A2:1> r:3 | Bb2:1> r:3 | A2:1> r:3 | A2:1> r:3 | D3:1> r:3 | A2:1> r:3 | Bb2:1> r:1 E2:1> r:1 | A2:.5> r:1 A2:.5> A2:2>', v=92), kit=crash(0, 4) + drive())
hi = [n for n in w2]
S['R3'] = dict(bed(c2, 76), wh=[N(n.b, n.d, n.p + 12, n.v - 26, n.f) for n in w2], nyl=[N(n.b, n.d, n.p, n.v) for n in gallop(c2, 66)], twang=mel('A2:2 E3:2 | F2:2 C3:2 | C3:2 G3:2 | G2:2 D3:2 | D3:2 A3:2 | A2:2 E3:2 | Bb2:2 E3:2 | A2:.5> r:1 A2:.5 A2:2>', v=92), tpt=w2, tp2=line2(w2, c2), choir=[N(n.b, n.d, n.p + 12, 80) for n in pads(c2, 0)],
  str=[m for b, d, c in c2 for q in np.arange(0, d, .5) for m in [N(b + q, .25, P(V[c].split()[int(q * 2) % 4]) + 12, 84, '.'), N(b + q + .25, .25, P(V[c].split()[(int(q * 2) + 2) % 4]) + 12, 74, '.')]],
  tbn=[N(b, d * .95, P(RR[c].split()[0]) + 12, 92, '>') for b, d, c in c2], timp=[N(b, .8, P(RR[c].split()[0]) + 12, 100) for b, d, c in c2] + mel('r:28 | r:.5 E2:.25 E2:.25 A2:.5> r:.5 A2:2>', v=92), kit=crash(0, 2, 4, 6) + drive()[:-14] + fillup)
c5 = prog('Am Am F F Dm Dm E7 E7')
rf = '''A2:.5> A2:.25 A2:.25 C3:.5 A2:.5 D3:.5 C3:.5 A2:1 | A2:.5> A2:.25 A2:.25 C3:.5 A2:.5 Eb3:.5> D3:.5 C3:1 | F2:.5> F2:.25 F2:.25 A2:.5 F2:.5 C3:.5 A2:.5 F2:1 | F2:.5> F2:.25 F2:.25 A2:.5 F2:.5 D3:.5> C3:.5 A2:1 |
 D3:.5> D3:.25 D3:.25 F3:.5 D3:.5 G3:.5 F3:.5 D3:1 | D3:.5> D3:.25 D3:.25 F3:.5 D3:.5 Ab3:.5> G3:.5 F3:1 | E3:.5> E3:.25 E3:.25 G#3:.5 E3:.5 B3:.5 G#3:.5 E3:1 | E3:.5> r:.5 E3:.5> r:.5 E3:.5> G#3:.5> B3:.5> D4:.5> |'''
S['G'] = dict(bed(c5, 80), twang=mel(rf, v=100), nyl=mel('r:8 | r:4 | r:2 A4:.25 C5:.25 F5:.25 C5:.25 A5:1 | r:8 | r:4 | B4:.25 C5:.25 B4:.25 A4:.25 G#4:.25 A4:.25 G#4:.25 F4:.25 E4:.5 G#4:.5 B4:.5 D5:.5', v=90), harm=mel('r:2 E5:.5 G5:1.5v | r:4 | r:2 C5:.5 F5:1.5v | r:4 | r:2 D5:.5 A5:1.5v | r:8 | r:4', v=84),
  tbn=mel(rf, v=90), tpt=mel('r:4 | r:2.5 E4:.25 A4:.25 C5:1v> | r:4 | r:2.5 F4:.25 A4:.25 C5:1v> | r:4 | r:2.5 A4:.25 D5:.25 F5:1v> | E5:4v> | E5:.5.> r:.5 E5:.5.> r:.5 E5:.5.> G#5:.5.> B5:1>', v=92), tp2=mel('r:24 | B4:4v> | B4:.5.> r:.5 B4:.5.> r:.5 B4:.5.> D5:.5.> E5:1>', v=84), choir=[N(n.b, n.d, n.p + 12, 70) for n in pads(prog('Am Am F F Dm Dm E7 E7'), 1)],
  timp=mel('A2:1> r:7 | F2:1> r:7 | D3:1> r:7 | E2:1> r:3 | E2:.5> r:.5 E2:.5> r:.5 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25', v=94), kit=crash(0, 2, 4, 6) + drive()[:-14] + fillup)
# The canyon: the hoofs a long way off, a bell, a mouth organ.
c6 = prog('Am Am F F Dm Dm E7 E7')
S['H'] = dict(bass=[N(b, 3.6, P(RR[c].split()[0]), 86) for b, d, c in c6], nyl=[N(b + i * .5, min(1.2, 4 - i * .5), P(V[c].split()[j]) + 12 * (j == 0 and i > 3), 74 - (i % 2) * 8) for b, d, c in c6 for i, j in enumerate((0, 1, 2, 3, 2, 1, 2, 3))], shak=rep(D16('70: g...o...g...o...'), 4, 8), gal=rep(D16('36: o.......m.......'), 4, 8), bell=mel('A3:8 | F3:8 | D3:8 | E3:8', v=84), harm=mel('E5:1.5sv D#5:.5 E5:2v | C5:1 A4:3vp | F5:1.5sv E5:.5 F5:2v | C5:1 A4:3vp | A5:1.5sv G#5:.5 A5:2v | F5:1 D5:3vp | E5:1.5sv F5:.5 E5:1 D5:1 | B4:4v', v=86),
  wh=mel('r:4 | r:2 E6:.5 C6:1.5vp | r:4 | r:2 F6:.5 C6:1.5vp | r:4 | r:2 F6:.5 D6:1.5vp | r:8', v=66), str=[N(n.b, n.d, n.p, 66) for n in pads(prog('Am Am F F Dm Dm E7 E7'), 0)], choir=[N(n.b, n.d, n.p + 12, 58) for n in pads(prog('Am Am F F Dm Dm E7 E7'), 1)], timp=mel('A2:1 r:7 | F2:1 r:7 | D3:1 r:7 | E2:1 r:3 | E2:.25p E2:.25p E2:.25p E2:.25p E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25 E2:.25> E2:.25> E2:.25> E2:.25>', v=84), kit=hoof()[:0] + rep(D16('51: x.o.x.o.x.o.x.o.\n36: X.......X..o....\n37: ....x.......x...'), 4, 7) + fillup)
FORM = 'R1 R2 R3 G H R1 R3'.split()
LEVEL = dict(bass=-26, strum=-28, nyl=-28, gal=-27, shak=-34, bell=-30, wh=-23.5, twang=-24.5, harm=-24.5, tpt=-23.5, tp2=-28, str=-27, choir=-27.5, tbn=-26, timp=-27, kit=-23)
gains('outlaw', PARTS)
