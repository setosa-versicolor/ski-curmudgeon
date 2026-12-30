// Rows are relative to takeoff. Select on press, so rotating through the
// next sector doesn't interrupt a hold. Angles wrap on every revolution.
export const moves = {
  Straight: ['Nose', 'Tail', 'Safety', 'Double Japan'],
  Sideways: ['Mute', 'Stale Tail', 'Spread Eagle', 'Cross Nose'],
  Reverse: ['Switch Nose', 'Switch Tail', 'Rocket', 'Double Tail'],
  Front: ['Double Nose', 'Bow', 'Pike', 'Octopus'],
  Back: ['Truck Driver', 'Venom', 'Daffy', 'Back Scratch'],
  Inverted: ['Claw', 'Scorpion', 'Starfish', 'Double Cross'],
  Cork: ['Corkscrew', 'Pretzel', 'Tornado', 'Twister'],
};
const degrees = angle => Math.acos(Math.cos(angle)) * 180 / Math.PI;
export function sector(spin, flip) {
  const s = degrees(spin), f = degrees(flip);
  if (f >= 130) return 'Inverted';
  if (f >= 38 && s >= 40) return 'Cork';
  if (f >= 38) return flip > 0 ? 'Front' : 'Back';
  return s >= 135 ? 'Reverse' : s >= 45 ? 'Sideways' : 'Straight';
}

// Bonus recipes use successive confirmed holds, never raw button events.
const recipes = [
  ['Tip to Tail', 'Nose', 'Tail'],
  ['Around the World', 'Straight', 'Sideways', 'Reverse'],
  ['Solar Eclipse', 'Front', 'Inverted'],
  ['Moonwalk', 'Back', 'Inverted'],
  ['Blender', 'Cork', 'Inverted'],
  ['Unwind', 'Reverse', 'Sideways', 'Straight'],
  ['Rebound', 'Inverted', 'Straight'],
  ['Full Orbit', 'Straight', 'Inverted', 'Straight'],
];
export class GrabChain {
  // steady: the buttons are always the same four grabs, whichever way up he is. (Everywhere but the halfpipe. How
  // he's turned when he takes hold still counts for the bonuses.)
  constructor(steady = false) {
    this.steady = steady;
    this.names = new Set();
    this.history = [];
    this.bonuses = new Map();
    this.duration = this.held = this.longest = 0;   // (longest: the longest any was held, s)
    this.active = null;
    this.slot = null;
  }
  // The four grabs to be had, turned as he is.
  offers(row) { return moves[this.steady ? 'Straight' : row]; }
  press(dt, slot, state) {
    const { spinAcc: spin, flipAcc: flip } = state;
    if (slot !== this.slot) {
      this.slot = slot;
      this.row = sector(spin, flip);
      this.startSpin = spin;
      this.startFlip = flip;
    }
    this.update(dt, slot == null ? null : this.offers(this.row)[slot]);
    if (this.active && this.held >= 0.15) {
      const yaw = Math.abs(spin - this.startSpin), pitch = Math.abs(flip - this.startFlip);
      if (yaw >= Math.PI) this.award('Wrap 180', 150);
      if (yaw >= 2 * Math.PI) this.award('Wrap 360', 400);
      if (pitch >= Math.PI) this.award('Overhead', 250);
      if (pitch >= 2 * Math.PI) this.award('Loop', 600);
      if (pitch >= Math.PI / 2 && yaw >= Math.PI / 2) this.award('Gyro', 350);
      if (this.held >= 1) this.award('Locked In', 200);
    }
    return this.active;
  }
  award(name, value) {
    if (!this.bonuses.has(name)) this.bonuses.set(name, value);
  }
  update(dt, name) {
    if (name !== this.active) { this.active = name; this.held = 0; }
    if (!name) return;
    const reaching = this.held < 0.15;
    this.held += dt;
    if (this.held < 0.15) return;
    this.duration += reaching ? this.held : dt; this.longest = Math.max(this.longest, this.held);
    if (!reaching) return;
    this.names.add(name);
    const row = this.row ?? 'Straight';
    this.history.push({ name, row });
    if (row !== 'Straight') this.award(row, row === 'Cork' || row === 'Inverted' ? 300 : 150);
    for (const [label, ...steps] of recipes) {
      if (steps.every((step, i) => {
        const h = this.history.at(i - steps.length);
        return h && (step === h.row || step === h.name);
      })) this.award(label, 250 * steps.length);
    }
  }
  // What to call it all.
  get told() {
    const line = [...this.names], n = line.length;
    if (n > 3) line.splice(2, n - 2, `×${n} moves`);
    return [...line, this.highlight].filter(Boolean);
  }
  get highlight() { return [...this.bonuses.keys()].at(-1); }
  get points() {
    const n = this.names.size;
    return 125 * n * (n + 1) + Math.round(200 * this.duration)
      + [...this.bonuses.values()].reduce((a, b) => a + b, 0);
  }
}
