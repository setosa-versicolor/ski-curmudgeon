# The band: notes in, a mixed recording out. Parts are written as text (see mel()), played with a
# player's looseness through sampled instruments (FluidSynth, dry), then mixed here: a room, a hall,
# EQ, a little tape, and one gain ride for the whole mix, shared by the stems so they still add up.
import numpy as np, mido, subprocess, os, re, hashlib, soundfile as sf
from concurrent.futures import ThreadPoolExecutor
from scipy.signal import fftconvolve, butter, sosfilt, sosfiltfilt
from pedalboard import Pedalboard, HighpassFilter, LowpassFilter, PeakFilter, LowShelfFilter, HighShelfFilter, Compressor

SR = 44100
D = os.path.dirname(os.path.abspath(__file__))
MS = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
FL = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
PRE = 0.18     # (silence before the first beat, so an eager player isn't cut off)

def P(n):
    if isinstance(n, (int, np.integer)): return int(n)
    m = re.fullmatch(r'([A-G])([#b]*)(-?\d)', n); return PC[m[1]] + m[2].count('#') - m[2].count('b') + 12 * (int(m[3]) + 1)

class N:   # one note: beat, length (beats), pitch, velocity, how it's played
    __slots__ = 'b d p v f'.split()
    def __init__(s, b, d, p, v=80, f=''): s.b, s.d, s.p, s.v, s.f = b, d, p, v, f
    def __repr__(s): return f'{s.b:.2f}:{s.p}/{s.d}'

def mel(txt, at=0, v=84, tr=0):
    """'A3:.5. r:.5 G#3+C4:1>' pitch(es):beats, then how: . short  - full  > accent  ^ hard  ~ slurred on
    s scooped up into  f falls off  v vibrato  g grace note  t shake  p soft. | is only for reading."""
    out, b = [], at
    for w in txt.replace('|', ' ').split():
        m = re.fullmatch(r'([^:]+):([\d.]*\d|\.\d+)(\D*)', w)
        if not m: raise ValueError(w)
        d, f = float(m[2]), m[3]
        if m[1] != 'r':
            vel = v + (14 if '>' in f else 0) + (24 if '^' in f else 0) - (10 if 'p' in f else 0)
            for q in m[1].split('+'): out.append(N(b, d, P(q) + tr, vel, f))
        b += d
    return out
def bars(txt): return sum(float(re.fullmatch(r'[^:]+:([\d.]*\d|\.\d+)\D*', w)[1]) for w in txt.replace('|', ' ').split()) / 4
def shift(ns, b=0, tr=0, v=0): return [N(n.b + b, n.d, n.p + tr, n.v + v, n.f) for n in ns]
def rep(ns, every, times): return [m for i in range(times) for m in shift(ns, i * every)]

import json
ATT = json.load(open(D + '/cache/attack.json')) if os.path.exists(D + '/cache/attack.json') else {}
def early(p):   # (a slow speaker starts early, as a player would, so it's heard on the beat)
    return 0 if p.drum else np.clip((ATT.get(f'{p.bank}:{p.prog}', 0) - 12) * 0.8, 0, 95) / 1000
class Part:
    def __init__(s, name, prog, bank=0, sfont=MS, gain=0, pan=0, room=0.2, hall=0.08, hp=0, lp=0, eq=(), comp=None, drive=0, late=0, loose=0.006, expr=False, takes=1, spread=0.5, legato=False, width=1.0, swing=True, drum=False, vary=7, mono=False, short=0.5, trem=0):
        s.__dict__.update({k: v for k, v in locals().items() if k != 's'})

class Tune:
    def __init__(s, name, bpm, swing=0.5, beats=4): s.name, s.bpm, s.swing, s.beats, s.spb = name, bpm, swing, beats, 60 / bpm
    def t(s, b, sw=True):
        # Swung: the off-beat eighth falls late. (Anything between is stretched to match.)
        if sw and s.swing != 0.5:
            i = np.floor(b + 1e-9); u = b - i; b = i + (u / 0.5 * s.swing if u < 0.5 else s.swing + (u - 0.5) / 0.5 * (1 - s.swing))
        return PRE + b * s.spb

def midi(tune, part, notes, path, seed):
    rnd = np.random.default_rng(seed); ev = []; T = lambda b: tune.t(b, part.swing)
    drift = np.cumsum(rnd.normal(0, 0.0012, 4096)); drift -= np.linspace(0, drift[-1], 4096)
    notes = sorted(notes, key=lambda n: (n.b, n.p)); last = {}
    starts = sorted({round(n.b, 4) for n in notes}); jit = {b: part.late - early(part) + rnd.normal(0, part.loose) + drift[int(b * 4) % 4096] * 0.5 for b in starts}
    ch = 9 if part.drum else 0
    for i, n in enumerate(notes):
        t0 = max(0.001, T(n.b) + jit[round(n.b, 4)] + (rnd.normal(0, 0.002)))
        full = T(n.b + n.d) - T(n.b); f = n.f
        d = full * (part.short if '.' in f else 1.0 if '-' in f else 0.86)
        if '.' in f: d = min(d, 0.16) if not part.drum else d
        if '~' in f: d = full + 0.035
        v = int(np.clip(n.v + rnd.normal(0, part.vary * 0.6), 8, 127))
        if part.drum: d = max(0.05, d)
        same = last.get(n.p)
        if same and same[1] > t0 - 0.004: ev[same[0]] = (max(t0 - 0.006, ev[same[0]][0] * 0 + same[2] + 0.01), *ev[same[0]][1:])
        ev.append((t0, 1, 'on', n.p, v)); ev.append((t0 + d, 0, 'off', n.p, 0)); last[n.p] = (len(ev) - 1, t0 + d, t0)
        if part.expr:
            # Blown or bowed: the loudness moves inside the note. Hit and back off, then swell if it's held.
            peak = np.clip(30 + v * 0.74, 12, 127)
            if '.' in f or d < 0.18: ev += [(t0 - 0.004, 0.5, 'cc', 2, peak)]
            else:
                hold = peak * (0.72 if '>' in f or '^' in f else 0.84); k = np.linspace(0, 1, max(4, int(d / 0.02)))
                for u in k:
                    a = u * d; e = peak + (hold - peak) * min(1, a / 0.13); e += (peak * 0.16) * max(0, (u - 0.35) / 0.65) * min(1, d / 0.5) if 'p' not in f else 0
                    e *= 1 - 0.55 * max(0, (u - 0.86) / 0.14) if '~' not in f else 1
                    ev.append((t0 + a - (0.004 if u == 0 else 0), 0.5, 'cc', 2, float(np.clip(e, 5, 127))))
        bend = []
        if 's' in f: bend += [(t0 + x * 0.085, -1.3 * (1 - x) ** 1.6) for x in np.linspace(0, 1, 9)]
        if 'f' in f: bend += [(t0 + d * 0.55 + x * d * 0.45, -4.5 * x ** 1.7) for x in np.linspace(0, 1, 14)] + [(t0 + d + 0.12, 0)]
        if 'v' in f and d > 0.28: bend += [(t0 + a, 0.17 * min(1, (a - 0.2) / 0.25) * np.sin(2 * np.pi * 5.6 * (a - 0.2) + rnd.random())) for a in np.arange(0.2, d, 0.012)] + [(t0 + d + 0.02, 0)]
        if 'g' in f: ev += [(t0 - 0.055, 1, 'on', n.p - 1, max(20, v - 22)), (t0 + 0.004, 0, 'off', n.p - 1, 0)]
        ev += [(max(0, t), 0.6, 'pb', x, 0) for t, x in bend]
    ev.sort(key=lambda e: (e[0], e[1]))
    M = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); M.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=500000))
    tick = 1920; tr.append(mido.Message('control_change', channel=ch, control=0, value=min(127, part.bank if not part.drum else 0))); tr.append(mido.Message('program_change', channel=ch, program=part.prog))
    for c, x in ((101, 0), (100, 0), (6, 12), (38, 0), (91, 0), (93, 0), (7, 110), (11, 127)): tr.append(mido.Message('control_change', channel=ch, control=c, value=x))
    now = 0
    for t, _, k, a, b in ev:
        tt = int(round(t * tick)); dt = max(0, tt - now); now = max(now, tt)
        if k == 'on': tr.append(mido.Message('note_on', channel=ch, note=a, velocity=b, time=dt))
        elif k == 'off': tr.append(mido.Message('note_off', channel=ch, note=a, velocity=0, time=dt))
        elif k == 'cc': tr.append(mido.Message('control_change', channel=ch, control=a, value=int(b), time=dt))
        else: tr.append(mido.Message('pitchwheel', channel=ch, pitch=int(np.clip(a / 12 * 8192, -8192, 8191)), time=dt))
    M.save(path); return ev[-1][0] if ev else 0

CACHE = D + '/cache'; os.makedirs(CACHE, exist_ok=True)
def play(tune, part, notes, length, seed):
    """One take, dry: (samples, 2)."""
    if not notes: return np.zeros((length, 2), np.float32)
    h = hashlib.sha1(repr((PRE, float(early(part)), tune.bpm, tune.swing, seed, length, sorted((k, str(v)) for k, v in part.__dict__.items() if k in ('prog', 'bank', 'sfont', 'late', 'loose', 'expr', 'swing', 'drum', 'vary', 'short')), [(n.b, n.d, n.p, n.v, n.f) for n in notes])).encode()).hexdigest()[:20]
    w = f'{CACHE}/{h}.wav'
    if not os.path.exists(w):
        midi(tune, part, notes, f'{CACHE}/{h}.mid', seed)
        cfg = f'{CACHE}/{h}.cfg'; open(cfg, 'w').write('set synth.midi-bank-select gs\n' if part.drum else 'set synth.midi-bank-select mma\n' if False else '')
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.5', '-r', str(SR), '-O', 'float', '-T', 'wav', '-F', w, part.sfont, f'{CACHE}/{h}.mid'], check=True, capture_output=True)
    y, _ = sf.read(w, dtype='float32', always_2d=True)
    y = np.pad(y, ((0, max(0, length - len(y))), (0, 0)))[:length]
    return y

# ---------- the rooms ----------
def ir(seconds, seed, bright=6500, pre=0.012, early=(), warm=1.0):
    n = int(seconds * 1.4 * SR); r = np.random.default_rng(seed); t = np.arange(n) / SR; out = np.zeros((n, 2), np.float32)
    for c in range(2):
        x = r.normal(0, 1, n); y = np.zeros(n)
        for lo, hi, k in ((60, 250, 1.15 * warm), (250, 1000, 1.0), (1000, 3500, 0.8), (3500, bright, 0.5)):   # (the highs die first)
            y += sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x) * np.exp(-6.9 * t / (seconds * k)) * (1 if lo > 200 else 0.6)
        y *= np.minimum(1, t / 0.02) ** 0.7; y = np.roll(y, int(pre * SR)); y[:int(pre * SR)] = 0
        for d, g in early: y[int((d + 0.0013 * c * (1 if d * 1000 % 2 < 1 else -1)) * SR)] += g * np.abs(y).max() * 6
        out[:, c] = y
    return out / np.sqrt((out ** 2).sum(0).mean())
ROOM = ir(0.55, 3, 7500, 0.006, ((0.007, 1), (0.011, -.8), (0.017, .7), (0.023, .5), (0.031, -.4)))
HALL = ir(1.9, 5, 6000, 0.028, ((0.019, .5), (0.029, -.4), (0.043, .3)))
VAST = ir(4.2, 8, 5200, 0.045)

def fx(y, p):
    b = []
    if p.hp: b += [HighpassFilter(p.hp), HighpassFilter(p.hp)]
    if p.lp: b += [LowpassFilter(p.lp)]
    for kind, f, g, *q in p.eq: b.append(PeakFilter(f, g, q[0] if q else 0.9) if kind == 'pk' else LowShelfFilter(f, g) if kind == 'lo' else HighShelfFilter(f, g))
    if p.comp: b.append(Compressor(p.comp[0], p.comp[1], p.comp[2] if len(p.comp) > 2 else 8, p.comp[3] if len(p.comp) > 3 else 120))
    y = Pedalboard(b)(y.T, SR).T if b else y
    if p.trem:   # (an old amp's tremolo)
        y = y * (1 - p.trem * (0.5 + 0.5 * np.sin(2 * np.pi * 6.2 * np.arange(len(y)) / SR)))[:, None]
    if p.drive:   # (a bit of tape: rounder peaks, a little more body)
        k = 1 + p.drive * 4; pk = np.percentile(np.abs(y), 99.9) + 1e-6; y = np.tanh(y / pk * k * 0.6) / np.tanh(k * 0.6) * pk
    return y.astype(np.float32)
def place(y, pan, width):
    m, s = y.mean(1), (y[:, 0] - y[:, 1]) / 2 * width; a = (pan + 1) * np.pi / 4
    # A little later in the far ear as well as quieter: sits in the room better than level alone.
    d = int(abs(pan) * 0.00035 * SR); l, r = m * np.cos(a) * 1.414 + s, m * np.sin(a) * 1.414 - s
    if d: (l, r) = (np.pad(l, (d, 0))[:len(l)], r) if pan > 0 else (l, np.pad(r, (d, 0))[:len(r)])
    return np.stack([l, r], 1).astype(np.float32)

def mix(tune, parts, score, beats, tail=2.6, stems=None, only=None, vast=0.0):
    """score: {part name: notes}. stems: {stem: [part names]}. Gives {stem: audio}, unmastered."""
    length = int((PRE + beats * tune.spb + tail) * SR); jobs = {}
    with ThreadPoolExecutor(4) as ex:
        for p in parts:
            ns = score.get(p.name) or []
            if ns and (not only or p.name in only): jobs[p.name] = [ex.submit(play, tune, p, ns, length, 11 + 101 * k + int(hashlib.sha1(p.name.encode()).hexdigest()[:4], 16)) for k in range(p.takes)]
        got = {k: [f.result() for f in v] for k, v in jobs.items()}
    out = {}
    for stem, names in stems.items():
        dry = np.zeros((length, 2), np.float32); room = dry.copy(); hall = dry.copy()
        for p in parts:
            if p.name not in names or p.name not in got: continue
            for k, y in enumerate(got[p.name]):
                g = 10 ** (p.gain / 20) / np.sqrt(p.takes); q = place(fx(y, p), float(np.clip(p.pan + (0 if p.takes == 1 else p.spread * (2 * k / (p.takes - 1) - 1)), -1, 1)), p.width) * g
                dry += q; room += q * p.room; hall += q * p.hall
        w = lambda x, h: np.stack([fftconvolve(x[:, c], h[:, c])[:length] for c in range(2)], 1)
        o = dry + w(room, ROOM) + w(hall, HALL if not vast else HALL * (1 - vast) + np.pad(VAST, ((0, 0), (0, 0)))[:len(HALL)] * 0)
        if vast: o += w(hall, VAST) * vast
        out[stem] = o
    return out

def tone(v, tilt): return Pedalboard([HighpassFilter(32)] + [PeakFilter(f, g, 0.7) if kind == 'pk' else LowShelfFilter(f, g) if kind == 'lo' else HighShelfFilter(f, g) for kind, f, g in tilt])(v.T, SR).T
def master(stems, lufs=-16.0, ceiling=-1.2, tilt=(), glue=(-20, 1.6), parts=False):
    """The same EQ on every stem, and one gain ride worked out from the whole mix and shared by all."""
    import pyloudnorm as pyln
    S = {k: tone(v, tilt) for k, v in stems.items()}
    full = sum(S.values()); g = 10 ** ((lufs - pyln.Meter(SR).integrated_loudness(full)) / 20)
    env = np.abs(full * g).max(1); n = len(env)
    # glue: slow and gentle; then a look-ahead limiter.
    a = np.exp(-1 / (0.09 * SR / 64)); e = env[: n // 64 * 64].reshape(-1, 64); rms = np.sqrt((e ** 2).mean(1)); y = 0.0; sm = np.empty(len(rms))
    for i, x in enumerate(rms): y = x + (y - x) * a if x < y else x + (y - x) * 0.75; sm[i] = y
    over = np.maximum(0, 20 * np.log10(sm + 1e-6) - glue[0]); cg = np.interp(np.arange(n), np.arange(len(sm)) * 64 + 32, 10 ** (-over * (1 - 1 / glue[1]) / 20))
    mk = 10 ** ((over.mean() * (1 - 1 / glue[1])) / 20); x = env * cg * mk; c = 10 ** (ceiling / 20)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    lim = np.minimum(1, c / np.maximum(x, 1e-6)); L = int(0.004 * SR); lim = uniform_filter1d(minimum_filter1d(lim, 2 * L + 1), 2 * L + 1)
    ride = (g * cg * mk * lim)[:, None]
    if parts: return ride[:, 0]
    return {k: (v * ride).astype(np.float32) for k, v in S.items()}
