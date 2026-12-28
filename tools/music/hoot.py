# The Hootenanny: the Hoos' polka, in G. Halfway through each round Chuck's own tune barges in, in the minor, on the low brass.
from grump import *
T = Tune('hoot', 134)
PARTS = [
 Part('oom', 58, bank=17, expr=True, room=.15, hall=.04, hp=36, eq=[('pk',300,-2,1)], comp=(-22,3), loose=.004, short=.62),
 Part('bass', 32, room=.1, hall=0, hp=38, eq=[('pk',90,2,.8),('pk',900,2,.8)], comp=(-24,3), drive=.2, loose=.004),
 Part('pah', 25, pan=-.45, room=.2, hall=.04, hp=180, eq=[('pk',2600,3,.8)], loose=.004, short=.3),
 Part('sq', 21, bank=8, pan=.38, room=.22, hall=.06, hp=170, eq=[('pk',600,-2,1)], loose=.005, short=.42),
 Part('march', 40, drum=True, room=.2, hall=.04, hp=60, eq=[('hi',8000,2)], loose=.004),
 Part('bells', 0, drum=True, pan=.15, room=.3, hall=.14, hp=250, loose=.005),
 Part('clap', 0, drum=True, room=.35, hall=.1, hp=300, loose=.011, takes=4, spread=.7),
 Part('cl1', 71, bank=17, expr=True, pan=-.12, room=.2, hall=.1, hp=180, eq=[('pk',2300,2,.9)], comp=(-20,2), loose=.005),
 Part('cl2', 71, bank=17, expr=True, sfont=FL, pan=.16, room=.2, hall=.1, hp=180, loose=.007) if False else Part('cl2', 71, bank=17, expr=True, pan=.2, room=.22, hall=.1, hp=180, loose=.008, late=.004),
 Part('acc', 21, bank=18, expr=True, pan=.3, room=.2, hall=.08, hp=200, eq=[('pk',2500,2,.8)], comp=(-20,2), loose=.005),
 Part('pic', 72, bank=17, expr=True, pan=.35, room=.25, hall=.18, hp=400, loose=.005),
 Part('yo', 78, bank=17, expr=True, pan=-.1, room=.25, hall=.3, hp=300, loose=.006),
 Part('fl1', 56, bank=17, expr=True, pan=-.22, room=.2, hall=.12, hp=170, eq=[('pk',2800,1.5,.8)], comp=(-18,2.5), drive=.1, loose=.005, takes=2, spread=.08),
 Part('fl2', 56, bank=17, expr=True, pan=.1, room=.22, hall=.12, hp=170, comp=(-18,2.5), loose=.007, late=.003),
 Part('tbn', 57, bank=17, expr=True, pan=-.4, room=.2, hall=.1, hp=70, eq=[('pk',1200,1.5,.8)], comp=(-18,2.5), drive=.2, loose=.006, takes=2, spread=.12),
 Part('bari', 67, bank=17, expr=True, pan=.12, room=.18, hall=.06, hp=60, eq=[('pk',1500,2,.8)], comp=(-20,2.5), drive=.25, loose=.006),
 Part('kit', 0, drum=True, room=.2, hall=.05, hp=35, eq=[('pk',380,-3,1),('hi',7000,2)], comp=(-20,2.5,12,90), drive=.12, loose=.004),
]
STEMS = dict(bed=['oom','bass','pah','sq','march','bells','clap'], tune=['cl1','cl2','acc','yo','bari'], band=['fl1','fl2','tbn','kit','pic'])
CT.update(G=[7,11,2], E7=[4,8,11,2], Am=[9,0,4], D7=[2,6,9,0], C=[0,4,7], A7=[9,1,4,7], G7=[7,11,2,5], Em=[4,7,11], F7=[5,9,0,3], B7=[11,3,6,9], C7=[0,4,7,10], F=[5,9,0], Fm=[5,8,0], Dm=[2,5,9])
V = dict(G='G3 B3 D4 G4', E7='G#3 B3 D4 E4', Am='A3 C4 E4 A4', D7='F#3 C4 D4 A4', C='G3 C4 E4 G4', A7='G3 C#4 E4 A4', G7='F3 B3 D4 G4', Em='G3 B3 E4 G4', F7='A3 Eb4 F4 A4', B7='A3 B3 D#4 F#4', C7='G3 Bb3 C4 E4', F='A3 C4 F4 A4', Fm='Ab3 C4 F4 Ab4', Dm='A3 D4 F4 A4')
RR = dict(G='G2 D2', E7='E2 B1', Am='A2 E2', D7='D2 A1', C='C2 G1', A7='A2 E2', G7='G1 D2', Em='E2 B1', F7='F2 C2', B7='B1 F#2', C7='C2 G1', F='F2 C2', Fm='F2 C2', Dm='D2 A1')
def prog(txt):
    """Chords by the bar: a bar is split evenly between what's in it."""
    out, b = [], 0
    for bar in txt.split():
        c = bar.split('/'); d = 4 / len(c)
        for x in c: out.append((b, d, x)); b += d
    return out
def oom(cp, v=96):
    out = []
    for i, (b, d, c) in enumerate(cp):
        lo, hi = map(P, RR[c].split())
        for q in range(int(d)): out.append(N(b + q, .5, (lo, hi)[(q if d > 1 else 0) % 2], v - 6 * (q % 2), '.'))
    # A run up into the next line at the ends.
    return out
def pah(cp, v=70):
    return [N(b + q + .5 + k * .008, .5, P(p), v - k * 2, '.') for b, d, c in cp for q in range(int(d)) for k, p in enumerate(V[c].split())]
def line2(line, cp):
    """The second player: a chord tone below, a third or a fourth, all the way along."""
    out = []; at = lambda b: [c for bb, d, c in cp if bb <= b + 1e-6][-1]
    SC = [0,2,4,5,7,9,11]
    for n in line:
        pcs = CT[at(n.b)]; k = n.p - 3
        if n.p % 12 in pcs:
            while k % 12 not in pcs: k -= 1
        else: k = n.p - 3 if (n.p - 3) % 12 in KEY else n.p - 4
        out.append(N(n.b, n.d, k, n.v - 10, n.f))
    return out
KEY = {7,9,11,0,2,4,6}
def st(n=8): return rep(D16('38: X.gmx.gmX.gmx.mm\n36: x...x...x...x...\n42: ..x...x...x...x.'), 4, n)
def D16(txt, at=0):
    out = []
    for ln in txt.strip().splitlines():
        k, pat = ln.split(':'); pat = pat.strip()
        for i, ch in enumerate(pat):
            if ch in '-. ': continue
            out.append(N(at + i * .25, .2, int(k), dict(o=64, x=84, X=104, W=120, g=32, m=48)[ch]))
    return out
def polka(n=8, crash=(0,), fill=(7,), roll=True):
    out = []
    for i in range(n):
        g = '36: X...X...X...X...\n38: ..X...X...X..gXg\n42: ..x...x...x...x.\n51: x.x.x.x.x.x.x.x.' if i % 2 == 0 else '36: X...X...X...X...\n38: ..Xg..X.g.X..mXx\n42: ..x...x...x...x.\n51: x.x.x.x.x.x.x.x.'
        if i in fill: g = '36: X...X...X...X...\n38: ..X...X.mmxxXXXW\n42: ..x...x.........\n48: ..........x.....\n51: x.x.x.x.........'
        out += shift(D16(g), i * 4)
        if i in crash: out += [N(i * 4, 2, 49, 104), N(i * 4, 1, 36, 114)]
    return out
c1 = prog('G G/E7 Am D7 G C A7/D7 G')
a1 = mel('''D5:.5.> B4:.25 C5:.25 D5:.5. G5:.5. B5:.5.> A5:.25 G5:.25 D5:1- | D5:.5.> B4:.25 C5:.25 D5:.5. G5:.5. G#5:.25> B5:.25 A5:.25 G#5:.25 E5:1- |
 E5:.5.> C5:.25 D5:.25 E5:.5. A5:.5. C6:.5.> B5:.25 A5:.25 E5:1- | F#5:.25> G5:.25 F#5:.25 E5:.25 D5:.5. C5:.5. A4:.25 B4:.25 C5:.25 E5:.25 D5:1- |
 D5:.5.> B4:.25 C5:.25 D5:.5. G5:.5. B5:.5.> A5:.25 G5:.25 D5:1- | E5:.25> F5:.25 E5:.25 D#5:.25 E5:.5. G5:.5. C6:.75> B5:.25 A5:.5. G5:.5. |
 C#5:.25> D5:.25 E5:.25 G5:.25 A5:.5. G5:.5. F#5:.25> A5:.25 C6:.25 A5:.25 F#5:.5. D5:.5. | G5:.5.> D5:.25 D5:.25 E5:.5. F#5:.5. G5:.5.^ r:.5 G5:.5.^ r:.5 |''', v=88)
base = lambda c, v=70: dict(oom=oom(c), bass=[N(n.b, .7, n.p, n.v - 8) for n in oom(c)], pah=pah(c, v), march=st())
cow = lambda n=8: rep(D16('56: x...o...x...o...'), 4, n)
S = {}
S['A1'] = dict(base(c1), cl1=a1, cl2=line2(a1, c1), acc=a1, sq=[], bells=rep(D16('54: ..o...o...o...o.'), 4, 8),
  tbn=mel('r:12 | r:2 D3:.5.> E3:.5.> F#3:1> | r:12 | G3:.5.^ r:1.5 G3:.5.^ r:.5 D3:.5.^ r:.5', v=88), fl1=mel('r:12 | r:2 F#4:.5.> G4:.5.> A4:1> | r:12 | B4:.5.^ r:1.5 B4:.5.^ r:.5 B4:.5.^ r:.5', v=84), kit=polka())
stab = mel('r:2.5 G4:.5.> r:.5 G4:.5.> | r:2.5 G#4:.5.> r:.5 G#4:.5.> | r:2.5 A4:.5.> r:.5 A4:.5.> | A4:2-> F#4:.5. A4:.5. D5:1> | r:2.5 G4:.5.> r:.5 G4:.5.> | r:1 G4:1- E4:1- G4:1- | A4:2-> A4:2-> | G4:.5.^ r:1.5 D5:.5.^ r:.5 G4:.5.^ r:.5', v=84)
trill = mel('''r:2 G6:.25 F#6:.25 G6:.25 A6:.25 B6:1v | r:2 E6:.25 F#6:.25 G#6:.25 A6:.25 B6:1v | r:2 A6:.25 G#6:.25 A6:.25 B6:.25 C7:1v | D6:.25 F#6:.25 A6:.25 F#6:.25 D6:.25 F#6:.25 A6:.25 F#6:.25 C7:.5. B6:.25 A6:.25 F#6:1 |
 r:2 G6:.25 F#6:.25 G6:.25 A6:.25 B6:1v | C6:.25 E6:.25 G6:.25 E6:.25 C6:.25 E6:.25 G6:.25 E6:.25 A6:.5. G6:.5. E6:.5. G6:.5. | A6:.25 G6:.25 E6:.25 C#6:.25 E6:.5. A6:.5. A6:.25 F#6:.25 D6:.25 F#6:.25 C7:.5. A6:.5. | B6:.5.> r:1.5 G6:.5.> r:.5 G6:.5.> r:.5''', v=82)
S['A2'] = dict(base(c1, 74), cl1=a1, cl2=line2(a1, c1), acc=a1, bells=rep(D16('54: ..o...o...o...o.'), 4, 8) + cow(), pic=trill, fl1=stab, fl2=[N(b.b, b.d, b.p, b.v - 6, b.f) for b in line2(stab, c1)],
  tbn=mel('r:2.5 D3:.5.> r:.5 D3:.5.> | r:2.5 E3:.5.> r:.5 E3:.5.> | r:2.5 E3:.5.> r:.5 E3:.5.> | F#3:2-> D3:.5. F#3:.5. A3:1> | r:2.5 D3:.5.> r:.5 D3:.5.> | E3:1- D3:1- C3:1- E3:1- | C#3:2-> C3:2-> | B2:.5.^ r:.5 D3:.5. F#3:.5. G3:.5.^ r:.5 G2:.5.^ r:.5', v=88), kit=polka(crash=(0,4), fill=(3,7)))
c2 = prog('Em F7 Em E7 Am Em F7/B7 Em'); hk = mel(HOOK, v=100, tr=2)
scam = mel('''E6:.25~ D#6:.25~ E6:.25~ B5:.25 G5:.25~ B5:.25~ E6:.5. r:2 | r:2 C6:.25~ B5:.25~ A5:.25~ F5:.25 A5:.5. r:.5 | E6:.25~ D#6:.25~ E6:.25~ B5:.25 G5:.25~ B5:.25~ E6:.5. r:2 | r:.5 B5:.25~ D6:.25 E6:.25~ D6:.25~ B5:.25~ G#5:.25 E5:.25~ G#5:.25~ B5:.25~ D6:.25 E6:.5.> r:.5 |
 C6:.25~ B5:.25~ C6:.25~ A5:.25 E5:.25~ A5:.25~ C6:.5. r:2 | r:2 B5:.25~ A#5:.25~ B5:.25~ G5:.25 E5:.5. r:.5 | A5:.25~ C6:.25~ Eb6:.25~ C6:.25 A5:.25~ F5:.25~ Eb5:.25~ F5:.25 F#5:.25~ A5:.25~ B5:.25~ D#6:.25 F#6:.5.> r:.5 | E6:.5.^ r:1 B5:.5. E6:.5.^ r:1.5''', v=80)
S['K'] = dict(base(c2, 72), bari=hk, cl1=scam, acc=[N(b, d * .92, P(x), 62) for b, d, c in c2 for x in V[c].split()[1:]], tbn=shift(hk, tr=0, v=2),
  fl1=mel('r:12 | r:2.5 G#4:.5.> B4:.5.> D5:.5.> | r:12 | r:2 E5:1sf> r:1', v=90), fl2=mel('r:12 | r:2.5 E4:.5.> G#4:.5.> B4:.5.> | r:12 | r:2 B4:1sf> r:1', v=84), bells=[], kit=polka(crash=(0,4), fill=(3,7)))
c3 = prog('C C/A7 Dm G7 C/C7 F/F/F/Fm C/A7/D7/G7 C')
tr = mel('''G4:1-> E5:1.5v D5:.5 C5:1- | D5:.5 C5:.5 B4:.5 C5:.5 A4:2v> | A4:1-> F5:1.5v E5:.5 D5:1- | E5:.5 D5:.5 C#5:.5 D5:.5 B4:2v> |
 G4:1-> G5:1.5v F5:.5 E5:1- | F5:.5 E5:.5 D#5:.5 E5:.5 A5:1v> Ab5:1v> | G5:.5. E5:.5. C#5:.5. E5:.5. D5:.5. F#5:.5. B4:.5. D5:.5. | C5:.5.^ r:.5 G4:.5. G4:.5. C5:.5.^ r:1.5''', v=88)
KEY_C = {0,2,4,5,7,9,11}
def second(l, cp):
    global KEY; k, KEY = KEY, KEY_C; o = line2(l, cp); KEY = k; return o
obb = mel('''C6:.25 G5:.25 E5:.25 G5:.25 C6:.25 G5:.25 E5:.25 G5:.25 C6:.25 D6:.25 E6:.25 D6:.25 C6:.5. G5:.5. | B5:.25 C6:.25 D6:.25 C6:.25 B5:.25 C6:.25 G5:.25 C6:.25 A5:.25 C#6:.25 E6:.25 C#6:.25 G6:.5. E6:.5. |
 D6:.25 A5:.25 F5:.25 A5:.25 D6:.25 A5:.25 F5:.25 A5:.25 D6:.25 E6:.25 F6:.25 E6:.25 D6:.5. A5:.5. | B5:.25 G5:.25 F5:.25 G5:.25 B5:.25 D6:.25 F6:.25 D6:.25 G6:.25 F6:.25 E6:.25 D6:.25 B5:.5. G5:.5. |
 C6:.25 G5:.25 E5:.25 G5:.25 C6:.25 E6:.25 G6:.25 E6:.25 Bb5:.25 C6:.25 E6:.25 C6:.25 G6:.5. E6:.5. | A5:.25 C6:.25 F6:.25 C6:.25 A6:.25 F6:.25 C6:.25 F6:.25 A6:.25 F6:.25 C6:.25 F6:.25 Ab6:.5. F6:.5. |
 G6:.25 E6:.25 C6:.25 E6:.25 G6:.25 E6:.25 C#6:.25 E6:.25 F#6:.25 D6:.25 C6:.25 D6:.25 F6:.25 D6:.25 B5:.25 D6:.25 | C6:.5.^ r:.5 G6:.5. G6:.5. C6:.5.^ r:1.5''', v=80)
S['T1'] = dict(base(c3, 64), acc=tr, cl1=second(tr, c3), cl2=[], march=rep(D16('38: g.g.m.g.g.g.m.gg\n42: ..o...o...o...o.'), 4, 8), bells=rep(D16('56: o.......o.......'), 4, 8), yo=mel('r:28 | r:2 G5:.25 E6:1.5v', v=80),
  fl1=mel('G4:4 | G4:2 G4:2 | A4:4 | G4:4 | G4:2 G4:2 | A4:3 Ab4:1 | G4:1 G4:1 F#4:1 F4:1 | E4:.5.^ r:.5 E4:.5. E4:.5. E4:.5.^ r:1.5', v=64), fl2=mel('E4:4 | E4:2 E4:2 | F4:4 | D4:4 | E4:2 E4:2 | F4:3 F4:1 | E4:1 C#4:1 D4:1 D4:1 | C4:.5.^ r:.5 C4:.5. C4:.5. C4:.5.^ r:1.5', v=60),
  tbn=mel('C3:2- G3:1- E3:1- | C3:2- C#3:2- | D3:2- A3:1- F3:1- | G3:2- F3:1- D3:1- | C3:2- Bb2:2- | A2:3- Ab2:1- | G2:1- A2:1- D3:1- G2:1- | C3:.5.^ r:.5 G2:.5. G2:.5. C3:.5.^ r:1.5', v=78), kit=polka(crash=(0,), fill=(7,)))
S['T2'] = dict(base(c3, 74), acc=tr, cl1=obb, cl2=second(tr, c3), bells=cow() + rep(D16('54: x.o.x.o.x.o.x.o.'), 4, 8), clap=rep(D16('39: ..x...x...x...x.'), 4, 8), fl1=tr, fl2=second(tr, c3), pic=[N(n.b, n.d, n.p + 12 if n.p < 84 else n.p, n.v, n.f) for n in obb],
  tbn=mel('C3:2-> G3:1-> E3:1-> | C3:2-> C#3:2-> | D3:2-> A3:1-> F3:1-> | G3:2-> F3:1-> D3:1-> | C3:2-> Bb2:2-> | A2:3-> Ab2:1-> | G2:1-> A2:1-> D3:1-> G2:1-> | C3:.5.^ r:.5 G2:.5. G2:.5. C3:.5.^ r:1.5', v=94), kit=polka(crash=(0,2,4,6), fill=(3,7)))
# The yodel: stamping, clapping, a squeezebox drone, and somebody calling across the valley.
c4 = prog('G G D7 G G C D7 G')
yo = mel('''G4:.5 D5:.5 B5:1.5v G5:.5 D5:1- | B4:.25 D5:.25 G5:.5 E6:1sv D6:1- r:1 | A4:.5 D5:.5 C6:1.5v A5:.5 F#5:1- | A4:.25 D5:.25 F#5:.5 B5:1sv G5:1- r:1 |
 G4:.5 D5:.5 B5:1.5v G5:.5 D5:1- | C5:.25 E5:.25 G5:.5 E6:1sv C6:1- G5:1- | F#5:.25 A5:.25 D6:.5 C6:.5. A5:.5. F#5:.25 A5:.25 D6:.5 C6:.5. A5:.5. | B5:.5. G5:.5. D6:1sv G6:1svf r:1''', v=88)
S['Y'] = dict(oom=[N(n.b, n.d, n.p, n.v - 6, n.f) for n in oom(c4) if n.b % 2 == 0], bass=[N(n.b, 1.6, n.p, 76) for n in oom(c4) if n.b % 2 == 0], sq=[N(b, 3.8, P(x), 58) for b, d, c in c4 for x in V[c].split()[:3]], clap=rep(D16('39: ....X.....x.X...'), 4, 8), march=rep(D16('36: X.....x.X.......\n54: ....o.......o...'), 4, 8), bells=rep(D16('56: x.....o.x...o...'), 4, 8), yo=yo,
  acc=mel('r:4 | r:3 B4:.25 A4:.25 G4:.5. | r:4 | r:3 D5:.25 C5:.25 B4:.5. | r:4 | r:4 | r:4 | r:4', v=84), cl1=mel('r:3 D5:.25 E5:.25 D5:.5. | r:4 | r:3 D5:.25 E5:.25 D5:.5. | r:4 | r:3 D5:.25 E5:.25 D5:.5. | r:4 | r:4 | r:4', v=80),
  tbn=mel('G2:.5.> r:1.5 G2:.5.> r:1.5 | G2:.5.> r:3.5 | D3:.5.> r:1.5 D3:.5.> r:1.5 | G2:.5.> r:3.5 | G2:.5.> r:1.5 G2:.5.> r:1.5 | C3:.5.> r:3.5 | D3:.5.> D3:.5. r:1 D3:.5.> D3:.5. r:1 | G2:.5.^ r:1 D3:.25 D3:.25 G3:.5.^ r:1.5', v=92), kit=rep(D16('36: X.....x.X.......\n38: ....X.......X...\n51: x.x.x.x.x.x.x.x.'), 4, 7) + shift(D16('38: mmmmxxxxXXXXWWWW\n36: X...X...X...X...'), 28))
FORM = 'A1 A2 K A2 T1 T2 Y K'.split()
LEVEL = dict(oom=-25.5, bass=-29, pah=-29, sq=-29, march=-29, bells=-31, clap=-29, cl1=-24, cl2=-27, acc=-23.5, pic=-29, yo=-23, fl1=-23.5, fl2=-27, tbn=-24.5, bari=-24, kit=-22)
def gains(name, parts):
    f = f'{CACHE}/{name}-gain.json'
    if os.path.exists(f):
        G = json.load(open(f))
        for p in parts: p.gain = G.get(p.name, 0)
gains('hoot', PARTS)
