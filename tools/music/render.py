import sys, importlib, numpy as np, soundfile as sf, time
from band import *
name = sys.argv[1]; g = importlib.import_module(name); secs = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else list(dict.fromkeys(g.FORM)); tag = sys.argv[3] if len(sys.argv) > 3 else ''
T = g.T; t0 = time.time(); R = {}
for s in secs:
    R[s] = mix(T, g.PARTS, g.S[s], getattr(g, 'BEATS', {}).get(s, 32), stems=g.STEMS, vast=getattr(g, 'VASTK', 0))
# Laid end to end (each one's ring running over the next), mastered as one, then cut up again.
names = list(g.STEMS); L = lambda s: int(round(getattr(g, 'BEATS', {}).get(s, 32) * T.spb * SR)); at, pos = [], 0
for s in secs: at.append(pos); pos += L(s)
tot = pos + int(3 * SR); full = {k: np.zeros((tot, 2), np.float32) for k in names}
for s, a in zip(secs, at):
    for k in names: y = R[s][k]; full[k][a:a + len(y)] += y
M = master(full, lufs=getattr(g, 'LUFS', -15), tilt=getattr(g, 'TILT', ()), glue=getattr(g, 'GLUE', (-20, 1.6)))
np.savez(f'out/{name}{tag}.npz', secs=secs, at=at, **M)
sf.write(f'out/{name}{tag}-full.wav', sum(M.values()), SR); acc = 0
for i, k in enumerate(names):
    acc = acc + M[k]
    if i < len(names) - 1: sf.write(f'out/{name}{tag}-{i}.wav', acc, SR)
if '-x' in sys.argv:   # each section of each stem, with its ring, as an MP3 for the game
    import subprocess, os, json
    ride = master(full, lufs=getattr(g, 'LUFS', -15), tilt=getattr(g, 'TILT', ()), glue=getattr(g, 'GLUE', (-20, 1.6)), parts=True); out = sys.argv[-1]; os.makedirs(out, exist_ok=True); size = 0; PK = {}
    for s, a in zip(secs, at):
        for k in names:
            y = tone(R[s][k], getattr(g, 'TILT', ())) * ride[a:a + len(R[s][k])][:, None]; e = np.abs(y).max(1); e = np.where(e > 10 ** (-62 / 20))[0]
            if not len(e): continue
            n = min(len(y), e[-1] + 2000); y = y[:n]; f = min(n, int(.25 * SR)); y[-f:] *= np.linspace(1, 0, f)[:, None]
            fn = f'{s}-{k}'; sf.write(f'cache/x.{name}.wav', y * .84, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'cache/x.{name}.wav', '-c:a', 'libmp3lame', '-q:a', '5', '-map_metadata', '-1', f'{out}/{fn}.mp3'], check=True); size += os.path.getsize(f'{out}/{fn}.mp3')
    print(name, 'exported', size // 1000, 'kB')
import pyloudnorm as pyln
f = sum(M.values()); X = np.abs(np.fft.rfft(f.mean(1) * np.hanning(len(f)))) ** 2; fr = np.fft.rfftfreq(len(f), 1 / SR)
bands = [(30, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
print(name, f'{time.time()-t0:.0f}s len {pos/SR:.1f}s LUFS', ' '.join(f'{k}:{pyln.Meter(SR).integrated_loudness(v):.1f}' for k, v in M.items()), f'full:{pyln.Meter(SR).integrated_loudness(f):.1f} peak {20*np.log10(np.abs(f).max()):.1f}')
print('  dB/oct band:', ' '.join(f'{hi}:{10*np.log10(X[(fr>=lo)&(fr<hi)].sum()/X.sum()):.0f}' for lo, hi in bands))
if '-v' in sys.argv:   # each part's loudness in each section
    pass
