// What's in music/, written by tools/music/score.py: each tune's speed, the order its sections come in, and which
// parts of the band play in each. (PRE: the silence before the first beat in every file.)
export const PRE = 0.18, STING = 'c7cfe962';
export const TUNES = {
  grump: {"v": "b0899165", "bpm": 184, "bar": 4, "beats": 32, "form": ["A1", "A2", "B", "A3", "C1", "C2", "D"], "key": 587.33, "quiet": "D", "parts": {"A1": ["bed", "tune", "band"], "A2": ["bed", "tune", "band"], "B": ["bed", "tune", "band"], "A3": ["bed", "tune", "band"], "C1": ["bed", "tune", "band"], "C2": ["bed", "tune", "band"], "D": ["bed", "tune", "band"]}},
  hoot: {"v": "abb380ac", "bpm": 134, "bar": 4, "beats": 32, "form": ["A1", "A2", "K", "A2", "T1", "T2", "Y", "K"], "key": 391.995, "quiet": "Y", "parts": {"A1": ["bed", "tune", "band"], "A2": ["bed", "tune", "band"], "K": ["bed", "tune", "band"], "T1": ["bed", "tune", "band"], "T2": ["bed", "tune", "band"], "Y": ["bed", "tune", "band"]}},
  outlaw: {"v": "c0fd1d0d", "bpm": 118, "bar": 4, "beats": 32, "form": ["R1", "R2", "R3", "G", "H", "R1", "R3"], "key": 440.0, "quiet": "H", "parts": {"R1": ["bed", "tune", "band"], "R2": ["bed", "tune", "band"], "R3": ["bed", "tune", "band"], "G": ["bed", "tune", "band"], "H": ["bed", "tune", "band"]}},
  funk: {"v": "9e1ad4dd", "bpm": 204, "bar": 4, "beats": 32, "form": ["V", "H", "O", "X", "V", "B", "H", "X"], "key": 659.25, "quiet": "B", "parts": {"V": ["bed", "tune", "band"], "H": ["bed", "tune", "band"], "O": ["bed", "tune", "band"], "X": ["bed", "tune", "band"], "B": ["bed", "tune", "band"]}},
  night: {"v": "162b81e6", "bpm": 104, "bar": 3, "beats": 24, "form": ["N1", "N2", "N3", "N1", "N2", "N3"], "key": 587.33, "quiet": "N1", "parts": {"N1": ["bed", "tune", "band"], "N2": ["bed", "tune", "band"], "N3": ["bed", "tune", "band"], "L1": ["bed", "tune", "band"], "L2": ["bed", "tune", "band"]}, "lights": ["L1", "L2"]},
};
