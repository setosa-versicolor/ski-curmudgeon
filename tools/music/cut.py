# Cuts the five recordings into the pieces the game plays (music/<tune>/NN-rest.mp3 and NN-drums.mp3, and each one's own
# last bars as its ending), and writes src/score.js. From: a folder with <tune>.wav and <tune>-drums.wav (split.py), and
# bars.json: { tune: [the time of every bar line, s] }.      python3 cut.py <folder> <the game's folder> [tune...]
import sys, os, json, glob, hashlib, subprocess, numpy as np, soundfile as sf
SRC, G, ONLY = sys.argv[1], sys.argv[2], sys.argv[3:]
PRE, LEAD, FADE, GAIN = .18, .02, .006, .8   # silence before each piece; how far before the beat it's cut; half the join, s
# By bar number. starts: where a go can set off. quiet: the bars for waiting about. loops: [from, up to], for good; the
# game goes round the first it hasn't passed the end of. lights: where the northern lights come in. win: the last bars.
# whole: left in one layer (there's next to no drumming in it to take out).
# fly: for courses that are all jumps: in the air it opens out, not in (the length of a beat, s, for its echo). stabs: how
# many grabs in a row the horns have a shout for (horns.py). own: has a landing, and a fall, of its own (hush.py, horns.py).
MAP = dict(
  grump=dict(starts=[0, 80, 40], quiet=[64, 76], loops=[[59, 139]], win=149, key=587.33),
  hoot=dict(starts=[0, 52, 92], quiet=[72, 80], loops=[[8, 104]], win=104, key=391.995),
  outlaw=dict(starts=[0, 12, 38], quiet=[0, 6], loops=[[6, 49]], win=49, key=440.0),
  funk=dict(starts=[0, 32, 60], quiet=[52, 60], loops=[[20, 76]], win=82, key=349.23, own=['hit'], fly=.58, stabs=6),
  night=dict(starts=[0, 16, 4], quiet=[4, 12], loops=[[4, 44], [52, 66]], lights=52, win=67, key=391.995, whole=True, own=['hit', 'fall']))
bars = json.load(open(f'{SRC}/bars.json')); STAMP = lambda pat: hashlib.sha256(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(pat)))).hexdigest()[:8]
def save(x, sr, path):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '4', '-map_metadata', '-1', path], stdin=subprocess.PIPE); p.communicate((x * GAIN).astype('<f4').tobytes()); assert p.returncode == 0
out = {}
for n, M in MAP.items():
    D = bars[n]; marks = sorted({0, M['win'], len(D) - 1, *M['starts'], *M['quiet'], *[b for l in M['loops'] for b in l], *([M['lights']] if 'lights' in M else [])}); cuts = []
    for a, z in zip(marks[:-1], marks[1:]): k = max(1, round((z - a) / 4)); cuts += [a + round((z - a) * i / k) for i in range(k)]
    cuts = [c for c in cuts if c <= M['win']]; at = {b: i for i, b in enumerate(cuts)}; T = [max(0, D[b] - LEAD) for b in cuts]
    if not ONLY or n in ONLY:
        y, sr = sf.read(f'{SRC}/{n}.wav', dtype='float32'); dr, _ = sf.read(f'{SRC}/{n}-drums.wav', dtype='float32'); os.makedirs(f'{G}/music/{n}', exist_ok=True); [os.remove(f) for f in glob.glob(f'{G}/music/{n}/*.mp3')]
        def piece(x, a, z):
            i, j = int(round((a - PRE) * sr)), int(round((z + .05) * sr)); t = np.arange(i, j) / sr; g = np.clip((t - a + FADE) / (2 * FADE), 0, 1) * np.clip((z + FADE - t) / (2 * FADE), 0, 1)
            w = np.zeros((j - i, 2), 'f4'); u, v = max(i, 0), min(j, len(x)); w[u - i:v - i] = x[u:v]; return w * g[:, None].astype('f4')
        for i, (a, z) in enumerate(zip(T[:-1], T[1:])): 
            save(piece(y if M.get('whole') else y - dr, a, z), sr, f'{G}/music/{n}/{i:02d}-rest.mp3')
            if not M.get('whole'): save(piece(dr, a, z), sr, f'{G}/music/{n}/{i:02d}-drums.mp3')
        save(piece(y, T[-1], len(y) / sr - .1), sr, f'{G}/music/sting/win_{n}-all.mp3')
    P = [dict(d=round(T[i + 1] - T[i], 5), bars=[round(D[b] - LEAD - T[i], 4) for b in range(cuts[i] + 1, cuts[i + 1])]) for i in range(len(T) - 1)]
    end = lambda b: at[b] - 1
    out[n] = dict(v=STAMP(f'{G}/music/{n}/*.mp3'), key=M['key'], parts=['rest'] if M.get('whole') else ['rest', 'drums'], starts=[at[b] for b in M['starts']], quiet=[at[M['quiet'][0]], end(M['quiet'][1])], loops=[[at[a], end(z)] for a, z in M['loops']], end=round(sf.info(f'{SRC}/{n}.wav').duration - T[-1] - 1.5, 2), pieces=P)
    if 'fly' in M: out[n].update(fly=True, beat=M['fly'], stabs=M['stabs'])
    if 'own' in M: out[n]['own'] = M['own']
    if 'lights' in M: out[n]['lights'] = at[M['lights']]
    print(n, len(P), 'pieces', {k: v for k, v in out[n].items() if k != 'pieces'}, 'longest %.1f s' % max(p['d'] for p in P))
js = "// What's in music/, written by tools/music/cut.py: how long each piece of each recording is (d, s) and where its other bars\n// begin; which pieces a go can start on, which are for waiting about, where it goes round again. (PRE: the silence before each.)\nexport const PRE = %s, STING = '%s';\nexport const TUNES = {\n%s\n};\n" % (PRE, STAMP(f'{G}/music/sting/*.mp3'), '\n'.join(f'  {k}: {json.dumps(v)},' for k, v in out.items()))
open(f'{G}/src/score.js', 'w').write(js)
