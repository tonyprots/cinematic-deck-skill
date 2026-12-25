// Sound tied to the picture: a cue table and a player that follows the clock of the scene, not the clock of the click.
//   const sound = createSound({ files: { door, lamp }, cues: { hall: [[['door', 0.4]], at('lamp', [1.2, 1.5, 1.8])] } });
//   await sound.prepare();                         behind the loading screen; makes no audio context, so the console stays clean
//   sound.unlock();                                first line of every click and key handler: browsers allow sound only from a gesture
//   sound.frame(sceneId, beat, secondsIntoBeat);   every live frame; during a transition - the incoming scene. Never in tests or capture
// files: name -> bytes of an mp3 or wav (esbuild loader 'binary'). cues: scene -> a list per beat -> [name, second, { gain, rate }].
// Rule: only what physically happens on the screen sounds. Text, numbers, cards and transitions stay silent. See references/sound.md.

const RATE = 48000, VARY = [1, 0.96, 1.04, 0.98, 1.02];
// The same sound several times: a slightly different speed each time, otherwise the ear hears one sample repeated. Several recordings are
// better still: at(['sheet1', 'sheet2', 'sheet3'], times) takes them in turn.
export const at = (name, times, o = {}) => times.map((t, i) => [[name].flat()[i % [name].flat().length], t, { ...o, rate: (o.rate || 1) * VARY[i % VARY.length] }]);
export const every = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1e-6) + 1 }, (_, i) => from + i * step);
 // both ends
// Seconds at which a motion f(t) passes each level: a foot reaches the floor, a door leaves its frame. The cue then moves with the motion.
export const crossings = (f, levels, dur, n = 2000) => levels.flatMap(l => { for (let i = 1, a = f(0) - l; i <= n; i++) { const t = i / n * dur, b = f(t) - l; if (a * b < 0 || (b === 0 && a !== 0)) return [t - dur / n * Math.abs(b) / (Math.abs(a) + Math.abs(b))]; a = b; } return []; });

// ahead - how early a cue goes to the audio clock (its start is then exact); late - a cue missed by more than this is dropped, not played late
export function createSound({ files, cues, ahead = 0.15, late = 0.25, fade = 0.12 }) {
  const buf = {}, none = []; let ctx = null, out = null, muted = false, live = [], key = '', done = -1, before = 0;
  const of = (id, beat) => (cues[id] && cues[id][beat]) || none;
  const wire = (c, to, [name, , o = {}], when) => {
    const src = c.createBufferSource(), g = c.createGain(); src.buffer = buf[name]; src.playbackRate.value = o.rate || 1; g.gain.value = o.gain ?? 1; src.connect(g).connect(to); src.start(when); return { src, g, when };
  };
  function start(cue, delay) {
    if (muted || !buf[cue[0]]) return;
    try { const v = wire(ctx, out, cue, ctx.currentTime + delay); live.push(v); v.src.onended = () => { live = live.filter(q => q !== v); }; } catch (e) { /* sound must never stop the show */ }
  }
  // A click ahead of time: what has not begun is cancelled, what sounds fades out.
  function hush() {
    if (!ctx) return; const now = ctx.currentTime;
    for (const v of live) try { if (v.when > now) v.src.stop(); else { v.g.gain.setTargetAtTime(0, now, fade); v.src.stop(now + fade * 6); } } catch (e) { /* already over */ }
    live = [];
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  return {
    hush, get muted() { return muted; }, get running() { return !!ctx && ctx.state === 'running'; },
    async prepare() {
      const O = window.OfflineAudioContext; if (!O) return; const c = new O(1, 1, RATE);
      // The first audio context wakes the sound service of the browser: about 200 ms of a frozen picture on the first click. Asking for the
      // list of devices wakes it here, needs no permission and, unlike an early context, leaves no warning in the console.
      try { await Promise.race([navigator.mediaDevices.enumerateDevices(), new Promise(r => setTimeout(r, 2000))]); } catch (e) { /* no such API: the first click pays */ }
      await Promise.all(Object.entries(files).map(async ([n, b]) => { try { buf[n] = await c.decodeAudioData(b.slice().buffer); buf[n].label = n; } catch (e) { console.error('sound: cannot decode', n); } }));
    },
    unlock() {
      const A = window.AudioContext; if (!A) return;
      if (!ctx) { ctx = new A({ latencyHint: 'interactive', sampleRate: RATE }); out = ctx.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ctx.destination); }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    },
    // chained: this beat started by itself, the sounds of the previous one may finish
    frame(id, beat, t, { chained = false } = {}) {
      const k = id + ':' + beat; if (k !== key || t < before - 0.001) { if (key && !(chained && k !== key)) hush(); key = k; done = -1; } before = t;
      if (!ctx || ctx.state !== 'running') return; // the first click is still opening the sound: its cues wait
      for (const c of of(id, beat)) if (c[1] > done && c[1] <= t + ahead && c[1] >= t - late) start(c, Math.max(0, c[1] - t));
      done = Math.max(done, t + ahead);
    },
    mute(v) { muted = v ?? !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05); return muted; },
    // ---------- for the checks: mix.py, sound.py ----------
    list: scenes => scenes.flatMap(s => s.beats.flatMap((b, i) => of(s.id, i).map(([name, t, o = {}]) => ({ id: s.id, beat: i, dur: b.dur, name, at: t, gain: o.gain ?? 1, rate: o.rate || 1, len: buf[name] ? buf[name].duration / (o.rate || 1) : 0 })))),
    problems(scenes) {
      const L = [], used = new Set();
      for (const [id, B] of Object.entries(cues)) {
        const s = scenes.find(q => q.id === id); if (!s) { L.push(`${id}: no such scene`); continue; } if (B.length > s.beats.length) L.push(`${id}: ${B.length} lists for ${s.beats.length} beats`);
        B.forEach((c, i) => c.forEach(([n, t]) => { used.add(n); if (!files[n]) L.push(`${id}:${i} no sound "${n}"`); if (s.beats[i] && (t < 0 || t > s.beats[i].dur)) L.push(`${id}:${i} ${n} at ${t} s, the beat lasts ${s.beats[i].dur} s`); }));
      }
      for (const n of Object.keys(files)) if (!used.has(n)) L.push(`"${n}" is in the build and never sounds`); return L;
    },
    async mix(id, beat) { // the whole beat rendered through the same nodes as in the show: mono samples
      const L = of(id, beat).filter(c => buf[c[0]]); if (!L.length) return null;
      const end = Math.max(...L.map(c => c[1] + buf[c[0]].duration / (c[2]?.rate || 1))) + 0.5, c = new OfflineAudioContext(1, Math.ceil(end * RATE), RATE); L.forEach(q => wire(c, c.destination, q, q[1]));
      return { rate: RATE, data: (await c.startRendering()).getChannelData(0) };
    },
  };
}
