# Last Light's own landing and fall: nothing brassy up there in the dark. In G, to go with its recording.
from hoot import *
T = Tune('hush', 104)
PARTS = [
 Part('box', 10, pan=.22, room=.15, hall=.4, hp=250, loose=.004, eq=[('hi',6000,-3)]),
 Part('cel', 8, pan=.3, room=.1, hall=.45, hp=300, loose=.006, eq=[('hi',6000,-3)]),
 Part('harp', 46, pan=-.25, room=.15, hall=.38, hp=60, loose=.006),
 Part('low', 49, bank=41, expr=True, room=.1, hall=.4, hp=45, loose=.02, takes=2, spread=.3, lp=3000),
 Part('timp', 47, room=.15, hall=.35, hp=34, lp=900, loose=.004)]
STEMS = dict(all=[p.name for p in PARTS])
# Down in the snow: a deep soft drum, a low harp ringing on, and a little frost off the top.
def hit(): return dict(timp=[N(0, 3, P('G2'), 78)], harp=[N(0, 3, P('G1'), 88), N(.03, 3, P('G2'), 82), N(.07, 3, P('D3'), 72), N(.12, 3, P('G3'), 62)], low=[N(0, 1.6, P('G1'), 54), N(0, 1.6, P('D2'), 46)],
    cel=[N(.3 + i * .13, 1.6, P(n), 54 - 5 * i) for i, n in enumerate(['G5', 'D6', 'G6', 'D7'])])
# Off his skis: a music box running down, slower and slower, that never gets to its last note. Then the plunk.
def fall():
    out, t = [], .1
    for i, n in enumerate(['D6', 'Bb5', 'A5', 'G5', 'D5', 'Eb5', 'D5', 'C#5']): out.append(N(t, 1.6, P(n), 86 - 4 * i)); t += .3 * 1.24 ** i
    return dict(box=out, harp=[N(.1, 2, P('G2'), 60), N(t + .1, 3, P('D2'), 84), N(t + .14, 3, P('G2'), 74)], low=[N(.1, t - .1, P('G2'), 44), N(.1, t - .1, P('Bb2'), 38)], timp=[N(t + .1, 2, P('G2'), 56)])
S = dict(hit_night=hit(), fall_night=fall()); BEATS = dict(hit_night=5, fall_night=9)
FORM = list(S)
LUFS = -17.5
LEVEL = dict(box=-20, cel=-30, harp=-21, low=-27, timp=-23)
for p in PARTS: p.gain = 0
gains('hush', PARTS)
