# The trick parks: Chuck's tune over a fat half-time groove. Clavinet, a talking bass, a tight horn section.
from hoot import *
T = Tune('funk', 204, swing=.56)
PARTS = [
 Part('bass', 33, room=.05, hall=0, hp=36, eq=[('pk',85,2.5,.8),('pk',250,-2.5,1),('pk',1100,4,.8)], comp=(-24,4,5,90), drive=.45, loose=.003, short=.55),
 Part('clav', 7, pan=.34, room=.1, hall=.02, hp=150, eq=[('pk',1500,3,.8)], comp=(-22,3), drive=.25, loose=.004, short=.45),
 Part('wah', 28, bank=8, pan=-.42, room=.12, hall=.03, hp=220, eq=[('pk',2000,3,.8)], loose=.004, short=.35),
 Part('hats', 8, drum=True, room=.12, hall=.02, hp=250, loose=.003, pan=.1),
 Part('clap', 0, drum=True, room=.3, hall=.08, hp=300, loose=.009, takes=3, spread=.5),
 Part('cow', 0, drum=True, room=.2, hall=.05, hp=300, pan=-.25, loose=.004),
 Part('ep', 4, pan=-.15, room=.12, hall=.08, hp=130, loose=.006, trem=.25),
 Part('bari', 67, bank=17, expr=True, room=.15, hall=.05, hp=60, eq=[('pk',1500,3,.8)], comp=(-20,3), drive=.35, loose=.005),
 Part('mute', 59, bank=17, expr=True, pan=.3, room=.18, hall=.14, hp=250, eq=[('pk',1700,2,.8)], loose=.006),
 Part('org', 17, bank=17, expr=True, pan=-.2, room=.15, hall=.1, hp=180, drive=.3, loose=.005),
 Part('tpt', 56, bank=17, expr=True, pan=.15, room=.15, hall=.08, hp=180, eq=[('pk',3000,2,.8)], comp=(-18,3), drive=.15, loose=.004, takes=2, spread=.15),
 Part('ten', 66, bank=17, expr=True, pan=-.2, room=.15, hall=.08, hp=120, comp=(-18,3), drive=.2, loose=.005),
 Part('tbn', 57, bank=17, expr=True, pan=-.4, room=.15, hall=.08, hp=70, comp=(-18,3), drive=.2, loose=.005),
 Part('kit', 8, drum=True, room=.14, hall=.02, hp=33, eq=[('pk',60,2,.8),('pk',380,-3.5,1),('hi',7000,2.5)], comp=(-20,3,14,80), drive=.25, loose=.003),
]
STEMS = dict(bed=['bass','clav','hats','clap','cow','ep'], tune=['wah','bari','mute','org'], band=['tpt','ten','tbn','kit'])
CT.update(Em7=[4,7,11,2], A9=[9,1,4,7,11], C9=[0,4,7,10,2], B7=[11,3,6,9], F7=[5,9,0,3], Am7=[9,0,4,7])
G = lambda a, *b: [m for i, x in enumerate((a, *b)) for m in shift(x, i * 8)]     # (a groove is eight of these beats long)
g1 = mel('E2:.5.^ r:.5 E2:.5. r:.5 G2:.5. A2:.5. r:.5 A#2:.5. | B2:.5.> r:.5 D3:.5. B2:.5. A2:.5. G2:.5. E2:.5. r:.5', v=98)
g2 = mel('A2:.5.^ r:.5 A2:.5. r:.5 C#3:.5. E3:.5. r:.5 F#3:.5. | G3:.5.> r:.5 E3:.5. C#3:.5. A2:.5. G2:.5. A2:.5. r:.5', v=98)
g3 = mel('C3:.5.^ r:.5 C3:.5. r:.5 E3:.5. G3:.5. r:.5 Bb3:.5. | B2:.5.> r:.5 B2:.5. D#3:.5. F#3:.5. A3:.5. B2:.5. D#3:.5.', v=98)
def comp(ch, pat, v=80): return [N(i * .5 + k * .008, .5, P(p), v + (12 if c == 'X' else 0), '.') for i, c in enumerate(pat.replace(' ', '')) if c in 'xX' for k, p in enumerate(ch.split())]
EM, A9, C9, B7 = 'G3 D4 E4 G4', 'G3 B3 C#4 E4', 'Bb3 D4 E4 G4', 'A3 D4 D#4 F#4'
cv = 'x-xx--x- X--x-xx-'
clv = G(comp(EM, cv), comp(A9, cv), comp(EM, cv), comp(C9, cv[:8]) + shift(comp(B7, '---xX-xx'), 4))
hat = rep(D('42: xoxoxoxoxoxoxoXo'), 8, 4)
def kit(fill=True, crash=(0,)):
    a = D('36: X--o--X-------x-\n38: --------X--g-g--'); b = D('36: X--o--X---x---x-\n38: --------X--g-gg-'); out = G(a, b, a, b if not fill else D('36: X--o--X-----X-X-\n38: --------X-xxX-XX\n48: ----------X-----\n45: -----------X----'))
    return out + [N(x * 8, 3, 49, 100) for x in crash]
S = {}
F_ = prog('Em7 F7 Em7 E7 Am7 Em7 F7/B7 Em7'); hook = mel(HOOK, v=102, tr=2)
hb = lambda v=96: [n for b, d, c in F_ for n in ([N(b, .5, P(dict(Em7='E2', F7='F2', E7='E2', Am7='A2', B7='B2')[c]), v + 8, '.'), N(b + 1, .5, P(dict(Em7='E2', F7='F2', E7='E2', Am7='A2', B7='B2')[c]), v - 8, '.')] + ([N(b + 2.5, .5, P(dict(Em7='B2', F7='C3', E7='B2', Am7='E3')[c]), v - 4, '.'), N(b + 3, .5, P(dict(Em7='D3', F7='Eb3', E7='D3', Am7='G3')[c]), v, '.')] if d == 4 else []))]
HV = dict(Em7=EM, F7='A3 Eb4 F4 A4', E7='G#3 D4 E4 G#4', Am7='G3 C4 E4 G4', B7=B7)
hc = [m for b, d, c in F_ for m in shift(comp(HV[c], '-xx-x-xX'[:int(d * 2)]), b)]
S['V'] = dict(bass=G(g1, g2, g1, g3), clav=clv, hats=hat, wah=G(*[mel('r:2 B4:.5. r:.5 D5:.5. E5:.5. | r:3 G4:.5. A4:.5.', v=88)] * 2, *[mel('r:2 B4:.5. r:.5 D5:.5. E5:.5. | r:3 G4:.5. A4:.5.', v=88)] * 2), mute=mel('r:12 | r:1 B4:.5. D5:.5. E5:1.5>f r:.5 | r:12 | r:4', v=88), bari=mel('r:28 | D#3:.5.> F#3:.5.> A3:.5.> r:.5 B3:1>f', v=92),
  ep=[N(b, 7, P(p), 62) for b, c in ((0, EM), (8, A9), (16, EM)) for p in c.split()], kit=kit(), tpt=mel('r:7 B4:.5.> D5:.5.> | E5:1>f r:7 | r:7 | r:4 r:.5 G4:.5.> A4:.5.> r:.5', v=92), ten=mel('r:7 G4:.5.> B4:.5.> | C#5:1>f r:7 | r:7 | r:4 r:.5 D4:.5.> D#4:.5.> r:.5', v=88), tbn=mel('r:7 E3:.5.> G3:.5.> | A3:1>f r:7 | r:7 | r:4 r:.5 Bb3:.5.> B3:.5.> r:.5', v=88))
S['H'] = dict(bass=hb(), clav=hc, hats=hat, cow=rep(D('56: x---x---'), 4, 8), bari=hook, mute=mel('r:13.5 G#4:.5. D5:1s>v B4:.5. G#4:.5f | r:12 | r:2.5 B4:.5. E5:1>sf', v=94), wah=[], kit=kit(crash=(0, 2)),
  tpt=mel('r:12 | r:4 | r:12 | E5:.5.^ r:1 B4:.5. E5:.5.^ r:1.5', v=94), ten=mel('r:28 | G4:.5.^ r:1 E4:.5. G4:.5.^ r:1.5', v=90), tbn=shift(hook, tr=0, v=-8))
hs = mel(HOOK, v=100, tr=14); vv = block(hs, F_ if False else ['Em7','F7','Em7','E7','Am7','Em7','F7/B7','Em7'], 2)
S['X'] = dict(bass=hb(100), clav=hc, hats=hat, clap=rep(D('39: --------X-------'), 8, 4), cow=rep(D('56: x---x---'), 4, 8), bari=hook, wah=G(*[mel('r:1 B4:.5. B4:.5. r:1 D5:.5. B4:.5. | r:1 B4:.5. B4:.5. r:2', v=84)] * 4), org=[N(b, d * .9, P(p) + 12, 62) for b, d, c in F_ for p in HV[c].split()[1:]], tpt=hs, ten=vv[0], tbn=vv[1], kit=kit(crash=(0, 1, 2)))
br = '''r:1 G5:1sv F#5:.5~ E5:.5 D5:.5 B4:.5 | r:1 D5:.5. E5:.5. r:2 | r:1 A5:1sv G5:.5~ E5:.5 C#5:.5 A4:.5 | r:1 C#5:.5. E5:.5. r:2 | r:1 B5:1sv A5:.5~ G5:.5 E5:.5 D5:.5 | E5:.5. G5:.5. r:.5 G5:.5. A5:.5 A#5:.5 B5:1v | Bb5:1.5>v G5:.5 E5:1- D5:1- | D#5:.5 F#5:.5 A5:.5 C6:.5 B5:1.5>f r:.5'''
S['O'] = dict(bass=G(g1, g2, g1, g3), clav=clv, hats=hat, org=mel(br, v=94), wah=G(*[mel('r:2 B4:.5. r:.5 D5:.5. E5:.5. | r:4', v=84)] * 4), kit=kit(crash=(0,)), tpt=mel('r:5 B4:.5.> D5:.5.> r:2 | r:5 C#5:.5.> E5:.5.> r:2 | r:5 B4:.5.> D5:.5.> r:2 | E5:2> r:2 | F#5:.5.> r:1 F#5:.5.> F#5:.5.> r:1.5', v=90),
  ten=mel('r:5 G4:.5.> B4:.5.> r:2 | r:5 A4:.5.> C#5:.5.> r:2 | r:5 G4:.5.> B4:.5.> r:2 | Bb4:2> r:2 | A4:.5.> r:1 A4:.5.> A4:.5.> r:1.5', v=86), tbn=mel('r:5 E3:.5.> G3:.5.> r:2 | r:5 G3:.5.> A3:.5.> r:2 | r:5 E3:.5.> G3:.5.> r:2 | C3:2> r:2 | B2:.5.> r:1 B2:.5.> B2:.5.> r:1.5', v=88))
S['B'] = dict(bass=G(g1, g1, g1, mel('E2:.5.^ r:3.5 | r:2 B2:.5. D3:.5. D#3:.5. r:.5', v=98)), clap=rep(D('39: --------X-------'), 8, 4), cow=rep(D('56: --o---o---o-o---'), 8, 4), hats=rep(D('42: --x---x---x---x-'), 8, 4), mute=mel('r:4 | r:1 B4:.5. A#4:.5. B4:.5. G4:.5. E4:1f | r:4 | r:1 E5:1svf r:2 | r:4 | r:1 B4:.5. A#4:.5. B4:.5. G4:.5. E4:1f | r:8', v=88), bari=mel('r:28 | r:2 B2:.5. D3:.5. D#3:.5.> r:.5', v=90), kit=G(*[D('36: X--o--X-------x-\n37: --------x-------')] * 3, D('36: X---------X-X-X-\n38: ------------XXXX\n48: --------XX------\n45: ----------XX----')), tpt=[], tbn=mel('r:28 | r:2 B2:.5. D3:.5. D#3:.5.> r:.5', v=88))
FORM = 'V H O X V B H X'.split()
LEVEL = dict(bass=-23, clav=-27.5, wah=-29, hats=-32, clap=-28, cow=-33, ep=-31, bari=-23.5, mute=-24.5, org=-25, tpt=-24, ten=-28, tbn=-26.5, kit=-20.5)
gains('funk', PARTS)
