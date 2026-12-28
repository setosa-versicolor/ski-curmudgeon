# Last Light: the same tune, slowed to a waltz by lantern light. A music box, a harp, a cello. Then the sky comes out, and it turns to the major.
from hoot import *
T = Tune('night', 104, beats=3)
VASTK = 0.55
B3 = 24
PARTS = [
 Part('box', 10, pan=.22, room=.15, hall=.38, hp=250, loose=.006, eq=[('hi',6000,-2)]),
 Part('harp', 46, pan=-.3, room=.15, hall=.35, hp=70, loose=.009),
 Part('bass', 45, bank=50, room=.2, hall=.2, hp=36, loose=.008, takes=2, spread=.15),
 Part('low', 49, bank=41, expr=True, room=.1, hall=.4, hp=55, loose=.02, takes=2, spread=.3, lp=5000),
 Part('sleigh', 0, drum=True, pan=.3, room=.2, hall=.4, hp=900, loose=.008),
 Part('cello', 42, bank=17, expr=True, pan=-.08, room=.2, hall=.35, hp=60, loose=.012, late=.01, eq=[('pk',2800,-2,1)], comp=(-22,2)),
 Part('clar', 71, bank=17, expr=True, pan=.2, room=.2, hall=.35, hp=140, loose=.012),
 Part('cel', 8, pan=.35, room=.1, hall=.45, hp=300, loose=.008),
 Part('vlns', 49, bank=21, expr=True, room=.15, hall=.45, hp=180, loose=.016, takes=3, spread=.5, eq=[('pk',3200,-1.5,.9)]),
 Part('hrn', 60, bank=17, expr=True, pan=-.25, room=.2, hall=.45, hp=80, loose=.014, takes=2, spread=.2),
 Part('choir', 52, bank=17, expr=True, room=.15, hall=.55, hp=150, loose=.02, takes=2, spread=.6),
 Part('timp', 47, pan=.12, room=.15, hall=.35, hp=36, loose=.006),
 Part('cym', 48, drum=True, room=.2, hall=.35, hp=200, loose=.006),
]
STEMS = dict(bed=['box','harp','bass','low','sleigh'], tune=['cello','clar','cel'], band=['vlns','hrn','choir','timp','cym'])
def pr3(txt): return [(i * 3 + j * 3 / len(b.split('/')), 3 / len(b.split('/')), c) for i, b in enumerate(txt.split()) for j, c in enumerate(b.split('/'))]
W = {'Dm':'A3 D4 F4 A4','Dm/C':'A3 D4 F4 A4','Bb':'F3 Bb3 D4 F4','Gm':'G3 Bb3 D4 G4','A7':'G3 C#4 E4 A4','Asus':'G3 D4 E4 A4','Eo':'G3 Bb3 D4 E4','F':'A3 C4 F4 A4','C':'G3 C4 E4 G4','D':'F#3 A3 D4 F#4','Bm':'F#3 B3 D4 F#4','G':'G3 B3 D4 G4','A':'E3 A3 C#4 E4','Em':'G3 B3 E4 G4','F#m':'F#3 A3 C#4 F#4','DF':'A3 D4 F#4 A4'}
LO = {'Dm':'D2','Dm/C':'C2','Bb':'Bb1','Gm':'G2','A7':'A1','Asus':'A1','Eo':'E2','F':'F2','C':'C2','D':'D2','Bm':'B1','G':'G1','A':'A1','Em':'E2','F#m':'F#2','DF':'F#2'}
sp = lambda c: [P(x) for x in W[c].split()]
def pr(names, n=3): return [(i * n, n, c) for i, c in enumerate(names)]
def harp(cp, v=66, up=False):
    out = []
    for i, (b, d, c) in enumerate(cp):
        a = sp(c); lo = P(LO[c]); seq = [lo, lo + 12 if lo + 12 < a[0] else a[0], a[1], a[2], a[3], a[2]] if not up else [a[0], a[1], a[2], a[3], a[1] + 12, a[2] + 12]
        for k in range(int(d * 2)): out.append(N(b + k * .5, min(1.4, d - k * .5), seq[k % 6], v + (12 if k == 0 else 0) - 3 * (k % 2)))
    return out
def boxp(cp, v=58):
    out = []
    for b, d, c in cp: a = sp(c); out += [N(b + 1, .9, a[2] + 12, v), N(b + 1, .9, a[1] + 12, v - 6), N(b + 2, .9, a[3] + 12, v - 4), N(b + 2, .9, a[1] + 12, v - 8)]
    return out
lowp = lambda cp, v=58: [N(b, d * .99, p, v) for b, d, c in cp for p in (P(LO[c]) + 12, sp(c)[1])]
pz = lambda cp, v=78: [N(b, 1, P(LO[c]), v) for b, d, c in cp]
hold = lambda cp, tr=0, v=60, lo=0: [N(b, d * .99, p + tr, v) for b, d, c in cp for p in sp(c)[lo:]]
sl = lambda v=0: [N(i * 3 + k, .5, 54, 34 + (14 if k == 0 else 0) + v) for i in range(8) for k in (0, 1, 1.5, 2)]
S = {}; BEATS = {}
n1 = pr(['Dm','Dm/C','Bb','A7','Gm','Dm','Eo','A7']); n2 = pr(['Dm','Dm/C','Bb','F','Gm','Dm','A7','Dm'])
m1 = '''A3:1.5>~ G#3:.5~ A3:1- | F3:1~ D3:2v | F3:1.5~ E3:.5~ F3:1- | E3:1~ C#3:2v | Bb3:1.5>~ A3:.5~ Bb3:1- | A3:.5~ F3:.5~ D3:2v | G3:.5~ Bb3:.5~ E4:1.5v D4:.5 | C#4:3v'''
m2 = '''A3:1.5>~ G#3:.5~ A3:1- | D4:1~ F4:2v | F4:1.5~ E4:.5~ D4:1- | C4:1~ A3:2v | Bb3:1.5>~ A3:.5~ Bb3:.5~ D4:.5 | A3:1- F4:2v | E4:1~ C#4:.5~ A3:.5~ G3:.5~ E3:.5 | D3:2.8v r:.2'''
S['N1'] = dict(harp=harp(n1), box=boxp(n1), bass=pz(n1), low=lowp(n1), sleigh=sl(), cello=mel(m1, v=86), cel=mel('r:3 | r:1 D6:.5 A5:.5 F5:1 | r:3 | r:1 E6:.5 C#6:.5 A5:1 | r:3 | r:1 F6:.5 D6:.5 A5:1 | r:3 | r:1 G5:.5 Bb5:.5 C#6:.5 E6:.5', v=66), vlns=hold(n1, 12, 52, 1), timp=mel('D2:1 r:20 | r:.5 A2:.25p A2:.25p A2:.25p A2:.25p A2:.25 A2:.25 A2:.25 A2:.25 r:.5', v=70), hrn=mel('r:9 | A3:3 | r:9 | A3:3', v=56))
S['N2'] = dict(harp=harp(n2), box=boxp(n2), bass=pz(n2), low=lowp(n2), sleigh=sl(), clar=mel(m2, v=88, tr=12), cello=mel('D3:3 | C3:3 | Bb2:3 | F3:3 | G3:3 | F3:3 | E3:3 | D3:2.8', v=62), cel=mel('r:3 | r:2 A5:.5 F6:.5 | r:3 | r:1.5 C6:.5 F6:.5 A6:.5 | r:3 | r:3 | r:3 | r:.5 A5:.5 D6:.5 F6:.5 A6:1', v=64), vlns=hold(n2, 12, 56, 1), hrn=mel('r:3 | r:3 | D4:1.5 C4:.5 Bb3:1 | A3:3 | r:3 | r:3 | C#4:2 E4:1 | D4:2.8', v=64), choir=[N(n.b, n.d, n.p + 12, 48) for n in hold(n2[4:], 0, 48, 1)], timp=mel('D2:1 r:17 | A2:1 r:2 | D2:1 r:2', v=74), cym=[])
n3 = pr(['Bb','C','Am_','Dm','Gm','C','Eo','A7']); W['Am_'] = 'A3 C4 E4 A4'; LO['Am_'] = 'A1'
m3 = '''D4:1.5v F4:.5~ Bb4:1- | A4:.5~ G4:.5~ E4:2v | C4:1.5v E4:.5~ A4:1- | G4:.5~ F4:.5~ D4:2v | Bb3:1~ D4:1~ G4:1- | F4:.5~ E4:.5~ C4:2v | D4:.5~ E4:.5~ G4:.5~ Bb4:1.5v | A4:1.5v~ G4:.5~ E4:.5~ C#4:.5'''
S['N3'] = dict(harp=harp(n3, 70), box=boxp(n3), bass=pz(n3), low=lowp(n3), sleigh=sl(4), cello=mel(m3, v=92), clar=mel('F4:3 | E4:3 | E4:3 | D4:3 | D4:3 | C4:3 | Bb3:3 | C#4:3', v=54), vlns=hold(n3, 12, 64, 0), hrn=mel('F3:3 | G3:3 | A3:3 | A3:3 | G3:3 | G3:3 | Bb3:3 | A3:1.5 G3:1.5', v=66), choir=hold(n3, 12, 54, 1), timp=mel('r:12 | G2:1 r:2 | C3:1 r:2 | E2:1 r:2 | A2:.25p A2:.25p A2:.25p A2:.25p A2:.25p A2:.25p A2:.25 A2:.25 A2:.25 A2:.25 A2:.25> A2:.25>', v=84))
# The lights: the same tune in D major, the whole sky of it.
n4 = pr(['D','DF','G','A','Bm','F#m','G','A']); n5 = pr(['D','DF','G','Gm','DF','Bm','Em','A7'])
m4 = '''A4:1.5>~ G#4:.5~ A4:1- | F#4:1~ D5:2v | B4:1.5>~ A#4:.5~ B4:1- | A4:1~ E5:2v | D5:1.5>~ C#5:.5~ D5:1- | C#5:.5~ A4:.5~ F#5:2v | G5:1.5v F#5:.5~ D5:1- | E5:3v'''
m5 = '''A4:1.5>~ G#4:.5~ A4:1- | D5:1~ A5:2v | B5:1.5>~ A5:.5~ G5:1- | Bb5:1.5>v A5:.5~ G5:1- | F#5:1.5v E5:.5~ D5:1- | B4:.5~ C#5:.5~ F#5:2v | E5:1~ G5:1~ B5:1- | A5:1.5v~ G5:.5~ E5:1-'''
def sky(cp, m, v=90):
    M = mel(m, v=v)
    return dict(harp=harp(cp, 78, up=True), box=[N(b + k, .9, sp(c)[[1, 2, 3][k]] + 24, 56) for b, d, c in cp for k in range(3)], bass=pz(cp, 92), low=lowp(cp, 74), sleigh=sl(16), cello=shift(M, tr=-12, v=-2), clar=[], cel=[N(b + 1.5 + k * .25, .5, sp(c)[k % 4] + 24, 60) for b, d, c in cp for k in range(6) if b % 6 == 3],
      vlns=M + [N(b, d * .99, p + 12, 66) for b, d, c in cp for p in sp(c)[:2]], hrn=[N(b, d * .99, p, 78) for b, d, c in cp for p in (sp(c)[1], sp(c)[2])], choir=hold(cp, 12, 72, 0), timp=[N(b, 1, P(LO[c]) + (12 if P(LO[c]) < 36 else 0), 92) for b, d, c in cp] + [N(b + 2.5, .5, P(LO[c]) + (12 if P(LO[c]) < 36 else 0), 66) for b, d, c in cp], cym=[N(0, 3, 49, 84), N(12, 3, 49, 70)])
S['L1'] = sky(n4, m4); S['L2'] = sky(n5, m5, 94)
BEATS = {k: B3 for k in S}
FORM = 'N1 N2 N3 N1 N2 N3'.split(); LIGHTS = 'L1 L2'.split()
TILT = (('pk', 380, -3.5), ('hi', 4500, 4), ('lo', 110, 2)); LUFS = -17; GLUE = (-24, 1.4)
LEVEL = dict(box=-30, harp=-26.5, bass=-29, low=-31, sleigh=-38, cello=-23.5, clar=-24, cel=-30, vlns=-26, hrn=-28.5, choir=-29, timp=-27, cym=-31)
gains('night', PARTS)
if __name__ != 'x': FORM = FORM + LIGHTS
