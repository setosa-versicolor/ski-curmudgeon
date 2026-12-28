# "Bah": Chuck's own tune. A sulky two-beat swing in D minor: bari sax and tuba mutter it, a muted trumpet answers back.
from band import *
T = Tune('grump', 184, swing=0.615)
PARTS = [
 Part('bass', 32, gain=1.5, room=.10, hall=.0, hp=38, eq=[('pk',95,2.5,.8),('pk',240,-3,1),('pk',900,2.5,.8)], comp=(-24,3), drive=.25, late=.002, loose=.004),
 Part('gtr', 25, gain=-8.5, pan=-.42, room=.22, hall=.03, hp=170, eq=[('pk',2600,3,.8),('hi',8000,-3)], loose=.004, takes=1, short=.34, late=.001),
 Part('brush', 40, drum=True, gain=-6, room=.2, hall=.04, hp=45, eq=[('hi',9000,2)], loose=.004, width=.9),
 Part('snap', 0, drum=True, gain=-7, room=.35, hall=.08, hp=200, loose=.007, takes=2, spread=.3),
 Part('pizz', 45, gain=-3, pan=.3, room=.25, hall=.16, hp=110, eq=[('hi',5000,1.5)], loose=.008, takes=2, spread=.35),
 Part('xylo', 13, gain=-15, pan=.35, room=.3, hall=.2, hp=300, loose=.005),
 Part('fag', 70, bank=17, expr=True, gain=-3.5, pan=-.2, room=.25, hall=.12, hp=60, loose=.006),
 Part('bari', 67, bank=17, expr=True, gain=-1.5, pan=-.1, room=.2, hall=.07, hp=60, eq=[('pk',180,-2,.9),('pk',1500,2.5,.8)], comp=(-20,2.5), drive=.3, loose=.006, late=.006),
 Part('tuba', 58, bank=17, expr=True, gain=-4.5, pan=.08, room=.2, hall=.07, hp=36, loose=.007, late=.004),
 Part('mute', 59, bank=17, expr=True, gain=-3.5, pan=.4, room=.22, hall=.14, hp=250, eq=[('pk',1700,2,.8)], comp=(-20,2), loose=.007, late=.01),
 Part('clar', 71, bank=17, expr=True, gain=-1.5, pan=.12, room=.22, hall=.13, hp=150, eq=[('pk',2300,2,.9),('hi',7000,1.5)], comp=(-20,2), loose=.007, late=.004),
 Part('fid', 110, bank=17, expr=True, gain=-7, pan=-.25, room=.25, hall=.15, hp=190, eq=[('pk',3200,-2,1.2)], comp=(-20,2), loose=.007, takes=2, spread=.18),
 Part('tpt', 56, bank=17, expr=True, gain=-5, pan=.2, room=.2, hall=.12, hp=180, eq=[('pk',3000,1.5,.8)], comp=(-18,2.5), drive=.15, loose=.005, takes=2, spread=.12),
 Part('alto', 65, bank=17, expr=True, gain=-7, pan=-.35, room=.2, hall=.1, hp=140, loose=.006),
 Part('tbn', 57, bank=17, expr=True, gain=-4.5, pan=-.45, room=.2, hall=.12, hp=70, eq=[('pk',1200,1.5,.8)], comp=(-18,2.5), drive=.2, loose=.006, late=.004, takes=2, spread=.15),
 Part('kit', 32, drum=True, gain=-1.5, room=.22, hall=.05, hp=35, eq=[('pk',380,-2.5,1),('hi',7000,2.5)], comp=(-20,2.5,12,90), drive=.12, loose=.004),
]
STEMS = dict(bed=['bass','gtr','brush','snap','pizz','xylo'], tune=['fag','bari','tuba','mute','clar','fid'], band=['tpt','alto','tbn','kit'])
CH = dict(Dm='F3 B3 D4 A4', Eb7='G3 Db4 Eb4 F4', D7='F#3 C4 D4 A4', Gm='G3 Bb3 D4 E4', A7='G3 C#4 E4 Bb4', Gm7='F3 Bb3 D4 G4', C9='E3 Bb3 D4 G4', F='E3 A3 C4 G4', Bb='F3 A3 D4 F4', Em7='E3 Bb3 D4 G4')
ROOT = dict(Dm=('D2','A1'), Eb7=('Eb2','G1'), D7=('D2','A1'), Gm=('G1','D2'), A7=('A1','E2'), Gm7=('G1','D2'), C9=('C2','G1'), F=('F1','C2'), Bb=('Bb1','F2'), Em7=('E2','Bb1'))
AA = 'Dm Eb7 Dm D7 Gm Dm Eb7/A7 Dm'.split(); BB = 'Gm7 C9 F Bb Em7 A7 Dm A7'.split()

def beats(cs):
    for i, c in enumerate(cs):
        for j, x in enumerate(c.split('/')): yield i * 4 + j * 2, (2 if '/' in c else 4), x
def pompe(cs, v=66, skip=()):
    out = []
    for b, d, c in beats(cs):
        for q in np.arange(0, d, 1.0):
            if int((b + q) // 4) in skip: continue
            up = q % 2 == 1; ps = [P(x) for x in CH[c].split()]
            for k, p in enumerate(ps if up else ps[:3]): out.append(N(b + q + k * .012, .5, p, v + (12 if up else -8) - k * 2, '.'))
    return out
def two(cs, v=92, skip=()):
    out = []; L = list(beats(cs))
    for i, (b, d, c) in enumerate(L):
        if int(b // 4) in skip: continue
        r, f = ROOT[c]; nx = ROOT[L[(i + 1) % len(L)][2]][0]
        if d == 2: out += [N(b, 1, P(r), v), N(b + 1, .9, P(f), v - 10)]; continue
        out += [N(b, 1.6, P(r), v), N(b + 2, 1.0 if i % 2 else 1.5, P(f), v - 8)]
        if i % 2: q = P(nx); out.append(N(b + 3, .9, q + (1 if (P(f) > q) else -1), v - 6))
        elif i % 4 == 2: out.append(N(b + 3.5, .4, P(f), v - 26))
    return out
WALK = dict(Dm='D2 F2 A2 B2', Eb7='Eb2 G2 Bb2 C#2', D7='D2 F#2 A2 F#2', Gm='G2 Bb2 A2 G2', A7='A2 G2 E2 C#2', Gm7='G2 F2 D2 Db2', C9='C2 E2 G2 E2', F='F2 A2 G2 F2', Bb='Bb2 A2 F2 D2', Em7='E2 G2 Bb2 G#2')
def walk(cs, v=94):
    out = []
    for b, d, c in beats(cs):
        w = WALK[c].split(); w = w if d == 4 else [ROOT[c][0], ROOT[c][1]]
        for k, p in enumerate(w): out.append(N(b + k, .95, P(p), v + (4 if k % 2 == 0 else 0)))
        if d == 4 and int(b) % 16 == 8: out.append(N(b + 3.5, .4, P(w[3]), v - 25))
    return out
def D(txt, bars=1, at=0):
    """Drum lines: 'x---o---' of eighths per bar (or sixteenth triplet-free grids): one per line, 'note: pattern'."""
    out = []
    for ln in txt.strip().splitlines():
        k, pat = ln.split(':'); pat = pat.replace('|', '').replace(' ', ''); step = 0.5
        for i, ch in enumerate(pat):
            if ch in '-.': continue
            v = dict(o=64, x=84, X=104, W=120, g=34, m=50)[ch]; out.append(N(at + i * step, .4, int(k), v))
    return out
def brush(n=8, soft=0):
    one = D('''38: m-X-m-X-
44: --x---x-
42: o-x-oxo-''')
    o2 = D('''38: m-X-mgXg
44: --x---x-
42: o-xoo-xo''')
    return [m for i in range(n) for m in shift(one if i % 2 == 0 else o2, i * 4, v=-soft)]
def ride(n=8, crash=(0,), fill=(7,), back=True, stops=()):
    out = []
    for i in range(n):
        if i in stops: continue
        g = '''51: x-xxx-xx
44: --x---x-
36: X---X--o
38: --X---Xg''' if i % 2 == 0 else '''51: x-xxx-xx
44: --x---x-
36: X--oX---
38: -gX--gX-'''
        if i in fill: g = '''51: x-x-----
36: X---X-X-
38: --Xo-xoX
48: ----X---
45: -----Xx-
43: -------X'''
        out += shift(D(g), i * 4)
        if i in crash: out += [N(i * 4, 2, 49, 100), N(i * 4, 1, 36, 112)]
    return out
CT = dict(Dm=[2,5,9,11], Eb7=[3,7,10,1], D7=[2,6,9,0], Gm=[7,10,2,4], A7=[9,1,4,7,10], Gm7=[7,10,2,5], C9=[0,4,7,10,2], F=[5,9,0,4,7], Bb=[10,2,5,9], Em7=[4,7,10,2])
def block(line, cs, voices=3):
    """A section voicing: each note with the next chord tones under it; a passing note slides in parallel with the one it leads to."""
    ch = list(beats(cs)); at = lambda b: [c for bb, d, c in ch if bb <= b + 1e-6][-1]; vs = [None] * len(line)
    for i in reversed(range(len(line))):
        n = line[i]; pcs = CT[at(n.b)]
        if n.p % 12 in pcs or i == len(line) - 1:
            q, k = [], n.p - 2
            while len(q) < voices:
                if k % 12 in pcs and (not q or q[-1] - k > 1): q.append(k)
                k -= 1
            vs[i] = q
        else: vs[i] = [k + n.p - line[i + 1].p for k in vs[i + 1]]
    return [[N(n.b, n.d, vs[i][k], n.v - 8, n.f) for i, n in enumerate(line)] for k in range(voices)]

HOOK = '''A3:.5.> r:.5 G#3:.5. A3:.5. r:.5 F3:.5. D3:1-> | r:.5 Eb3:.5. G3:.5. Bb3:.5. A3:1.5-> G3:.5. |
 F3:.5.> r:.5 E3:.5. F3:.5. r:.5 D3:.5. B2:1- | D3:.5.> r:3.5 |
 Bb3:.5.> r:.5 A3:.5. Bb3:.5. r:.5 G3:.5. E3:1-> | r:.5 F3:.5. A3:.5. D4:.5. C#4:.5. D4:.5. A3:1-> |
 G3:.5 Bb3:.5 Db4:.5> Bb3:.5 A3:.5 C#4:.5 E4:.5> G4:.5 | F4:.5.^ r:1 D3:.5. D3:.5.^ r:1.5 |'''
S = {}
low = mel(HOOK, v=92)
S['A1'] = dict(bass=two(AA), gtr=pompe(AA), brush=brush(), bari=low, tuba=shift([n for n in low if n.b < 28 or n.b >= 28], tr=-12, v=-6), fag=[N(n.b, n.d, n.p, n.v - 10, n.f) for n in low],
  mute=mel('r:13.5 F#4:.5. C5:1s>v A4:.5. F#4:.5f | r:12 | r:2.5 A4:.5. D5:1>sf', v=92),
  pizz=mel('r:16 | r:16', v=60) + mel('D5:.5. r:1 D5:.5. r:2 | r:4 | r:4 | r:4', at=0, v=0)[:0] + mel('r:1 D4+F4:.5. r:1.5 D4+F4:.5. r:.5 | r:1 Db4+G4:.5. r:1.5 Db4+G4:.5. r:.5 | r:1 D4+F4:.5. r:1.5 D4+F4:.5. r:.5 | r:1 C4+F#4:.5. r:2.5 | r:1 D4+E4:.5. r:1.5 D4+E4:.5. r:.5 | r:1 D4+F4:.5. r:1.5 D4+F4:.5. r:.5 | r:1 Db4+G4:.5. r:1.5 C#4+G4:.5. r:.5 | r:4', v=62),
  tbn=mel('r:12 | D3:.5.> r:1 C3:.5 C3:1.5>f r:.5 | r:12 | F3:.5.^ r:1 D3:.5. D3:.5.^ r:1.5', v=84), alto=mel('r:28 | A4:.5.^ r:1 F4:.5. F4:.5.^ r:1.5', v=88), tpt=mel('r:28 | D5:.5.^ r:1 A4:.5. A4:.5.^ r:1.5', v=88),
  kit=ride())
ln = mel('''A4:.5.> r:.5 G#4:.5. A4:.5. r:.5 F4:.5. D4:1-v | r:.5 Eb4:.5. G4:.5. Bb4:.5. A4:1.5>v G4:.5. | F4:.5.> r:.5 E4:.5. F4:.5. r:.5 D4:.5. B3:1-v |
 r:.5 D4:.5~ F#4:.5~ A4:.5~ C5:.5~ Eb5:.5~ D5:.5~ C5:.5 | Bb4:.5.> r:.5 A4:.5. Bb4:.5. r:.5 G4:.5. E4:1-v | r:.5 F4:.5. A4:.5. D5:.5. C#5:.5. D5:.5. F5:1>v |
 Eb5:.5~ Db5:.5~ Bb4:.5~ G4:.5 A4:.5~ Bb4:.5~ C#5:.5~ E5:.5 | D5:.5.^ r:1 A4:.5. D5:.5.> r:1.5 |''', v=90)
S['A2'] = dict(bass=two(AA, 94), gtr=pompe(AA, 70), brush=brush(), clar=ln,
  bari=mel('D3:3.5v r:.5 | Db3:3.5v r:.5 | D3:2 B2:1.5 r:.5 | C3:3.5>v r:.5 | Bb2:3.5v r:.5 | A2:3.5v r:.5 | G2:1.5 r:.5 A2:1.5 r:.5 | D3:.5.^ r:1 A2:.5. D3:.5.^ r:1.5', v=74),
  fid=mel('r:3 A4:.5. F4:.5. | r:4 | r:3 A4:.5. F4:.5. | r:4 | r:3 D5:.5. Bb4:.5. | r:4 | r:4 | r:2.5 D5:.5.> F5:.5.> A5:.5.^', v=78),
  tbn=mel('r:1.5 F3:.5. r:2 | r:1.5 G3:.5. r:1 G3:1>f | r:1.5 F3:.5. r:2 | r:4 | r:1.5 G3:.5. r:2 | r:1.5 F3:.5. r:2 | G3:1.5> r:.5 G3:1.5> r:.5 | F3:.5.^ r:1 D3:.5. D3:.5.^ r:1.5', v=80),
  alto=mel('r:1.5 B3:.5. r:2 | r:1.5 Db4:.5. r:1 Db4:1>f | r:1.5 B3:.5. r:2 | r:4 | r:1.5 D4:.5. r:2 | r:1.5 B3:.5. r:2 | Db4:1.5> r:.5 C#4:1.5> r:.5 | A3:.5.^ r:1 F3:.5. F3:.5.^ r:1.5', v=80),
  tpt=mel('r:1.5 D4:.5. r:2 | r:1.5 Eb4:.5. r:1 Eb4:1>f | r:1.5 D4:.5. r:2 | r:4 | r:1.5 E4:.5. r:2 | r:1.5 D4:.5. r:2 | Eb4:1.5> r:.5 E4:1.5> r:.5 | D4:.5.^ r:1 A3:.5. A3:.5.^ r:1.5', v=80), kit=ride(crash=(0,4)))
br = mel('''r:1 D5:1- Bb4:.5~ C5:.5~ D5:1v | E5:1.5>v D5:.5 C5:1- Bb4:1- | A4:1- C5:1- E5:2v> | r:.5 D5:.5~ C5:.5~ Bb4:.5~ A4:1- F4:1- |
 G4:1.5v> A4:.5 Bb4:1- D5:1- | C#5:1.5>v Bb4:.5 A4:1- G4:1- | A4:1- F4:.5 D4:.5 r:.5 A4:.5. G#4:.5. A4:.5. | r:.5 C#5:.5. E5:.5. G5:.5. Bb5:2>f |''', v=88)
S['B'] = dict(bass=walk(BB), gtr=pompe(BB, 68), brush=brush(), fid=br, clar=shift(br, tr=0, v=-4),
  bari=mel('r:2 G2:.5. A2:.5. Bb2:1> | r:4 | r:2 F2:.5. G2:.5. A2:1> | r:4 | r:2 E3:.5. D3:.5. Bb2:1> | r:4 | D3:.5.> r:1.5 r:2 | A2:4>', v=86),
  mute=mel('r:4 | r:2.5 G4:.5. Bb4:.5. D5:.5. | r:4 | r:2 D5:.5.> D5:.5. r:1 | r:4 | r:2.5 C#5:.5. E5:1>f | r:8', v=80),
  tbn=mel('F3:3.5 r:.5 | E3:3.5 r:.5 | E3:3.5 r:.5 | D3:3.5 r:.5 | D3:3.5 r:.5 | C#3:3.5 r:.5 | D3:.5.^ r:3.5 | A2:4>', v=66), alto=mel('Bb3:3.5 r:.5 | Bb3:3.5 r:.5 | A3:3.5 r:.5 | A3:3.5 r:.5 | Bb3:3.5 r:.5 | G3:3.5 r:.5 | F3:.5.^ r:3.5 | G4:4>', v=66),
  tpt=mel('r:24 | A4:.5.^ r:3.5 | C#5:2 E5:2>', v=80), kit=ride(crash=(0,), fill=(6,7)))
sh = mel('''A4:.5.^ r:.5 G#4:.5. A4:.5.> r:.5 F4:.5. D4:1-> | r:.5 Eb4:.5. G4:.5. Bb4:.5. A4:1.5>v G4:.5. | F4:.5.^ r:.5 E4:.5. F4:.5.> r:.5 D4:.5. A4:1sf> | D5:.5.^ r:3.5 |
 Bb4:.5.^ r:.5 A4:.5. Bb4:.5.> r:.5 G4:.5. E4:1-> | r:.5 F4:.5. A4:.5. D5:.5. C#5:.5. D5:.5. A4:1-> | G4:.5 Bb4:.5 Db5:.5> Bb4:.5 A4:.5 C#5:.5 E5:.5> G5:.5 | F5:.5.^ r:1 D5:.5. D5:.5.^ r:1.5 |''', v=98)
v3 = block(sh, AA)
S['A3'] = dict(bass=walk(AA, 98), gtr=pompe(AA, 74), brush=brush(), tpt=sh + v3[0], alto=v3[1], tbn=shift(sh, tr=-12, v=-4) + v3[2], bari=mel(HOOK, v=100), tuba=mel(HOOK, v=88, tr=-12),
  clar=mel('r:12 | r:.5 F#5:.5~ G5:.5~ A5:.5~ C6:1.5>v A5:.5 | r:12 | r:2.5 A5:.5.> D6:1>f', v=92), fid=mel('r:12 | r:.5 D5:.5~ Eb5:.5~ F#5:.5~ A5:1.5>v F#5:.5 | r:12 | r:2.5 F5:.5.> A5:1>f', v=88), kit=ride(crash=(0,4), fill=(3,7)))
so = mel('''r:.5 A4:.5~ B4:.5~ D5:.5~ F5:.5>~ D5:.5~ B4:.5~ A4:.5 | Bb4:.5~ G4:.5~ Eb4:.5~ G4:.5~ Bb4:.5~ Db5:.5~ Eb5:.5>. r:.5 | D5:.5~ C#5:.5~ D5:.5~ E5:.5~ F5:1>v E5:.5~ D5:.5 | C5:.5~ A4:.5~ F#4:.5~ A4:.5~ C5:.5~ Eb5:.5~ D5:.5. r:.5 |
 r:.5 Bb4:.5~ D5:.5~ E5:.5~ G5:1.5>vs E5:.5 | F5:.5~ E5:.5~ D5:.5~ A4:.5~ F4:.5~ A4:.5~ D5:.5. r:.5 | Db5:.5~ Bb4:.5~ G4:.5~ Eb4:.5 E4:.5~ G4:.5~ Bb4:.5~ C#5:.5 | D5:.5>. r:.5 A5:2sv> F5:.5. D5:.5f |''', v=90)
S['C1'] = dict(bass=walk(AA), gtr=pompe(AA, 74), brush=brush(), clar=so,
  bari=mel('D3:.5.> r:3 A2:.5. | Eb3:.5.> r:3.5 | D3:.5.> r:3 A2:.5. | D3:.5.> r:3.5 | G2:.5.> r:3 D3:.5. | D3:.5.> r:3.5 | Eb3:.5.> r:1.5 A2:.5.> r:1.5 | D3:.5.> r:3.5', v=84),
  tpt=mel('r:14 r:.5 D4+F#4:.5.> A4+C5:1>f | r:9 r:.5 A3+D4:.5.> r:1.5 | Eb4+G4:1.5> r:.5 E4+G4:1.5> r:.5 | r:4', v=80), tbn=mel('r:14 r:.5 C3:.5.> F#3:1>f | r:9 r:.5 F3:.5.> r:1.5 | G3:1.5> r:.5 G3:1.5> r:.5 | r:4', v=80), kit=ride(crash=(0,)))
s2 = mel('''A5:.5>~ F5:.5~ D5:.5~ B4:.5 A4:.5~ F4:.5~ D4:.5. r:.5 | r:.5 Eb4:.5~ G4:.5~ Bb4:.5~ Db5:1>v C5:.5~ Bb4:.5 | A4:.5~ G#4:.5~ A4:.5~ B4:.5~ D5:.5~ E5:.5~ F5:.5>. r:.5 | F#5:.5>~ Eb5:.5~ C5:.5~ A4:.5~ F#4:.5~ Eb4:.5~ D4:.5. r:.5 |''', v=90)
s3 = mel('''r:.5 G4:.5. Bb4:.5. D5:.5. E5:1>sv D5:1f | r:.5 F4:.5. A4:.5. D5:.5. F5:1>sv D5:1f | Eb5:1>sv Db5:.5. Bb4:.5. E5:1>sv C#5:.5. A4:.5. | D5:.5.^ r:1 A4:.5. D5:.5.^ r:1.5 |''', at=16, v=94)
S['C2'] = dict(bass=walk(AA, 96), gtr=pompe(AA, 74), brush=brush(), fid=s2 + mel('r:16 | r:4 | r:4 | r:2 G5:1>v E5:1 | D5:.5.^ r:1 A4:.5. D5:.5.^ r:1.5', v=78), mute=s3, clar=mel('r:12 | r:4 | Bb4:4 | A4:4 | G4:4 | F4:.5.^ r:3.5', v=66),
  bari=mel('D3:.5.> r:3 A2:.5. | Eb3:.5.> r:3.5 | D3:.5.> r:3 A2:.5. | D3:.5.> r:3.5 | G2:.5.> r:3 D3:.5. | D3:.5.> r:3.5 | Eb3:.5.> r:1.5 A2:.5.> r:1.5 | D3:.5.^ r:1 A2:.5. D3:.5.^ r:1.5', v=86),
  tpt=mel('r:1.5 A3+D4:.5.> r:2 | r:1.5 Bb3+Eb4:.5.> r:2 | r:1.5 B3+D4:.5.> r:2 | C4+F#4:.5.> C4+F#4:.5. r:3 | r:12 | D4+A4:.5.^ r:1 A3+F4:.5. D4+A4:.5.^ r:1.5', v=82), tbn=mel('r:1.5 F3:.5.> r:2 | r:1.5 G3:.5.> r:2 | r:1.5 F3:.5.> r:2 | A3:.5.> A3:.5. r:3 | G3:3.5 r:.5 | F3:3.5 r:.5 | G3:1.5 r:.5 G3:1.5 r:.5 | F3:.5.^ r:1 D3:.5. D3:.5.^ r:1.5', v=78), kit=ride(crash=(0,4), fill=(3,7)))
# Tiptoe: nearly nothing there. Pizzicato, finger snaps, and him muttering.
tip = mel('''A3:.5.> r:.5 G#3:.5. A3:.5. r:.5 F3:.5. D3:.5. r:.5 | r:.5 Eb3:.5. G3:.5. Bb3:.5. A3:.5. r:1 G3:.5. | F3:.5.> r:.5 E3:.5. F3:.5. r:.5 D3:.5. B2:.5. r:.5 | D3:.5. r:1.5 r:.5 D4:.5.p F#4:.5.p A4:.5.p |
 Bb3:.5.> r:.5 A3:.5. Bb3:.5. r:.5 G3:.5. E3:.5. r:.5 | r:.5 F3:.5. A3:.5. D4:.5. C#4:.5. D4:.5. A3:.5. r:.5 | G3:.5. Bb3:.5. Db4:.5. Bb3:.5. A3:.5. C#4:.5. E4:.5. G4:.5. | F4:.5.> r:1 D3:.5. D3:.5.> r:1.5 |''', v=80)
S['D'] = dict(bass=[N(n.b, .5, n.p, n.v - 6, n.f) for n in two(AA)], pizz=tip + shift(tip, tr=12, v=-12), xylo=shift(tip, tr=24, v=-14), snap=D('39: --o---o-') and rep(D('39: --m---m-'), 4, 8), brush=rep(D('42: m-o-m-o-'), 4, 8),
  fag=mel('r:12 | D2:1> r:3 | r:12 | r:4', v=96), mute=mel('r:12 | r:1 C5:1.5svp A4:.5.p r:1 | r:12 | r:2.5 A4:.5.p D5:1psf', v=80), clar=mel('r:4 | r:2 F4:1.5pv r:.5 | r:4 | r:4 | r:4 | r:3 E4:.5.p F4:.5.p | r:8', v=70),
  bari=mel('r:16 | r:8 | r:4 | D3:.5.> r:1 A2:.5. D3:.5.> r:1.5', v=84), kit=rep(D('''44: --x---x-
51: x-xxx-xx
36: o---o---
37: --x---x-'''), 4, 7) + shift(D('''38: --mxoxXX
36: X-----X-'''), 28), tbn=mel('r:28 | r:1.5 D3:.5. D3:.5.> r:1.5', v=80))
FORM = 'A1 A2 B A3 C1 C2 D'.split()

LEVEL = dict(bass=-25, gtr=-30.5, brush=-29, snap=-31, pizz=-27, xylo=-32, fag=-30, bari=-22.5, tuba=-28, mute=-23.5, clar=-22.5, fid=-25, tpt=-23, alto=-28.5, tbn=-26, kit=-22)
import json
GF = f'{os.path.dirname(os.path.abspath(__file__))}/cache/grump-gain.json'
if os.path.exists(GF):
    for p in PARTS: p.gain = json.load(open(GF)).get(p.name, 0)
