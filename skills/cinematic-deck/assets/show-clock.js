// Scene time for live playback, transitions and single-frame capture. All times are seconds.
const overlap = 0.6;
export const dur = beat => beat.dur ?? 1;

export class Clock {
  constructor(scene) { this.scene = scene; this.beats = scene.beats; this.reset(); }
  reset() {
    this.t = this.beat = this.mx = this.my = 0;
    this.past = 100;
    this.bs = this.beats.map((_, i) => (i ? 1e9 : 0));
    this.reading = null;
  }
  at(i) { return this.t - this.bs[i]; }
  p(i, seconds = dur(this.beats[i]), delay = 0) { return Math.min(1, Math.max(0, (this.at(i) - delay) / seconds)); }
  follows(b) { return b + 1 < this.beats.length && !this.beats[b + 1].click; }
  flows(b) { return !!this.scene.flow && b === this.beats.length - 1; }

  // Time from beat b to the next start. A direct seek assumes a short wait for a click.
  interval(b) {
    const seconds = dur(this.beats[b]), next = this.beats[b + 1];
    if (this.follows(b)) return Math.max(0, seconds * (next.full ? 1 : overlap) + (next.gap || 0));
    return this.flows(b) ? Math.max(0, seconds + (this.scene.gap || 0)) : seconds + .5;
  }
  begin(b, start = this.t) { this.beat = b; this.bs[b] = start; this.reading = null; }
  put(b, at, starts) {
    this.bs.fill(1e9);
    this.begin(0, starts?.[0] ?? 0);
    for (let i = 1; i <= b; i++) this.begin(i, starts?.[i] ?? this.bs[i - 1] + this.interval(i - 1));
    this.t = this.bs[b] + at;
  }
  complete(b, reduced = false) {
    this.put(b, dur(this.beats[b]) + 100);
    this.reading = 0; // the jump to a finished pose never counts as time spent reading it
    this.reduced = reduced;
  }

  // A transition can span several starts. Record their authored times even when a frame is late.
  advance(dt, entering = false) {
    if (this.reading !== null) {
      if (!entering) this.reading += dt;
      if (!this.reduced) this.t += dt;
      return false;
    }
    this.t += dt;
    const before = this.beat;
    while (this.follows(this.beat)) {
      const start = this.bs[this.beat] + this.interval(this.beat);
      if (start > this.t + 1e-9) break;
      this.begin(this.beat + 1, start);
    }
    return this.beat !== before;
  }

  // null means wait for a click. A manual jump/back must stay put, even at the end of a flow scene.
  remaining(auto, hold, hasNextScene) {
    const b = this.beat, flow = hasNextScene && this.flows(b);
    if (this.reading === null && (this.follows(b) || flow)) return this.interval(b) - this.at(b);
    if (!auto && !(flow && this.reading !== null && this.reduced)) return null;
    return (this.beats[b].hold ?? hold) - (this.reading ?? this.at(b) - dur(this.beats[b]));
  }
}
