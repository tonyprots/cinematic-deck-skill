// Playback speed for a three.js show: what to draw, how large, how often, and what to prepare before the first click.
// No imports. Four independent parts; take only the ones the show needs:
//   createQuality - buffer size: width ceiling first, quality level second, one remembered level per scene;
//   createSeams   - transitions: skips a scene that is fully covered, draws the less visible one smaller;
//   createPace    - drawing rate: full in motion, half at rest, a trickle on still scenes, zero when nobody is there;
//   warmShow      - builds every shader before the show, in the same buffers the show uses.
// Read references/playback-speed.md for the reasons, the wiring and the measurements.

// ---------- size ----------

// Canvas pixels per CSS pixel. Text is drawn on the canvas, so the canvas follows the screen up to `max`.
export function canvasRatio(cssWidth, { max = 2880, density = 2 } = {}) {
  return Math.min(globalThis.devicePixelRatio || 1, density, max / cssWidth);
}

// Size of the 3D picture. The ceiling comes first: with the level first, 3840 * 0.62 is still above a 1920 ceiling,
// so on a 4K screen every level gives the same picture and lowering the quality changes nothing.
export function fitSize(canvasW, canvasH, level = 1, maxW = 1920) {
  const k = Math.min(1, maxW / canvasW) * level;
  return [Math.max(64, Math.round(canvasW * k)), Math.max(36, Math.round(canvasH * k))];
}

// Interval between display ticks, ms. Run it before the show, while nothing is drawn. A 4K projector on an old cable
// ticks at 30 Hz: without this number its normal 33 ms look like a slow video card and the quality falls for nothing.
export function displayPeriod(ticks = 24) {
  return new Promise(done => {
    const d = []; let last = 0;
    const f = n => { if (last) d.push(n - last); last = n; if (d.length < ticks) requestAnimationFrame(f); else done(d.sort((a, b) => a - b)[ticks >> 1]); };
    requestAnimationFrame(f);
  });
}

// make(w, h) returns the show's own set of buffers (any object); drop(set) disposes it.
// Sets are kept, not rebuilt: creating them costs 80-120 ms, and it would happen at both ends of a transition.
export function createQuality({ make, drop, levels = [1, 0.86, 0.74, 0.62], maxW = 1920, lite = 0.6, roomyW = 2000, keep = 3, store = 'show-quality', frame = 1000 / 60 }) {
  let cw = 0, ch = 0, q = 0, small = null, ema = frame, slow = 0, fast = 0, memory = {}, key = '';
  const sets = new Map(), floor = {}, tried = {};
  const save = () => { if (store) try { localStorage.setItem(key, JSON.stringify(memory)); } catch { /* private mode */ } };
  // an unknown scene starts from the sharpest level any known scene holds: that is what this machine can do
  const known = id => { if (id in memory) return memory[id]; const v = Object.values(memory); return v.length ? Math.min(...v) : 0; };
  function use(n) {
    q = n; ema = frame; slow = fast = 0;
    let s = sets.get(n);
    if (s) sets.delete(n);
    else {
      const room = Math.min(cw, maxW) <= roomyW ? levels.length : keep; // on a larger 3D picture a full collection takes too much memory
      while (sets.size >= room) { const [k, old] = sets.entries().next().value; sets.delete(k); drop(old); }
      s = make(...fitSize(cw, ch, levels[n], maxW));
    }
    sets.set(n, s); // the newest is last, the oldest is dropped first
  }
  const api = {
    // call with the canvas size in pixels at the start and on every resize
    resize(w, h) {
      if (w === cw && h === ch) return;
      cw = w; ch = h; for (const s of sets.values()) drop(s); sets.clear(); if (small) drop(small);
      small = lite ? make(...fitSize(w, h, lite, maxW)) : null;
      key = `${store}:${w}x${h}`; memory = {};
      if (store) try { memory = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* private mode */ }
      for (const k in memory) if (!(memory[k] >= 0 && memory[k] < levels.length)) delete memory[k];
      for (const o of [floor, tried]) for (const k in o) delete o[k];
      use(Math.min(q, levels.length - 1));
    },
    get set() { return sets.get(q); },
    get lite() { return small; },
    get level() { return levels[q]; },
    get frame() { return frame; }, set frame(ms) { frame = ema = Math.max(1000 / 60, ms); },
    // on entering a scene; on a transition pass both, the heavier one decides
    enter(...ids) { const n = Math.max(...ids.map(known)); if (n !== q) use(n); },
    // ms since the last drawn frame; rest: the beat has finished. True when the level has changed. Do not call it during a transition or at a reduced rate.
    adapt(ms, id, rest) {
      if (ms > 250) return false;
      ema = ema * 0.9 + ms * 0.1;
      if (ema > frame * 1.26) { slow += ms; fast = 0; } else if (ema < frame * 1.08) { fast += ms; slow = 0; } else slow = fast = 0;
      if (slow > 900 && q < levels.length - 1) {
        if (tried[id] === q) floor[id] = q + 1; // the sharper level did not hold: do not try it again in this run
        tried[id] = null; memory[id] = q + 1; save(); use(q + 1); return true;
      } else if (fast > 3000 && q > (floor[id] ?? 0) && rest) { // sharper only at rest: a new set of buffers is a visible pause
        tried[id] = q - 1; memory[id] = q - 1; save(); use(q - 1); return true;
      }
      return false;
    },
    calm() { ema = frame; slow = fast = 0; }, // after a stretch at a reduced rate
    // the pace must stay full while a decision is pending
    pending(id) { return (slow > 0 && q < levels.length - 1) || q > (floor[id] ?? 0); },
    // use every set once during the warm-up: memory is allocated at the first draw
    each(draw) { const q0 = q; if (small) draw(small); if (Math.min(cw, maxW) <= roomyW) for (let i = 0; i < levels.length; i++) if (i !== q0) { use(i); draw(sets.get(i)); } use(q0); draw(sets.get(q0)); },
  };
  return api;
}

// ---------- transitions ----------

// Which scenes are in the frame: see(p, aspect) => [outgoing, incoming]. Two ready answers; write your own from the
// numbers of the transition shader, and leave a margin for its blur.
// The outgoing scene is hidden from `outEnd`, the incoming one is hidden until `inStart` (dives, dissolves through a mask).
export const seeWindow = (outEnd, inStart) => p => [p < outEnd, p > inStart];
// Both pictures slide by one frame plus `gap` (a wall, a floor slab) along an axis; ease is the easing of the slide.
export function seePush({ axis = 'x', gap = 0, ease = p => p, blur = 0.03 } = {}) {
  return (p, aspect) => { const L = axis === 'x' ? aspect : 1, s = ease(p) * (L + gap); return [s - blur < L, s + blur > gap]; };
}

// render(entry, target) draws one scene with its effects into target.
// targets() returns the current { a, b, lite }: two full-size targets and a smaller one.
export function createSeams({ render, targets }) {
  const holds = new WeakMap(), latest = new WeakMap(); // target -> scene in it; scene -> target with its newest picture
  let count = 0;
  const put = (e, t) => { render(e, t); holds.set(t, e); latest.set(e, t); count++; return t; };
  return {
    get count() { return count; },            // scenes drawn so far, for checks
    still(e) { return put(e, targets().a); }, // an ordinary frame outside a transition
    // hold: the first incoming frame repeats the last outgoing one, so the outgoing scene is not drawn at all.
    // portal(picture): the outgoing scene shows the incoming one inside itself, so that one is drawn first.
    draw({ a, b, p, aspect, see = null, hold = false, portal = null }) {
      const t = targets(), lead = p < 0.5, [inA, inB] = see ? see(p, aspect) : [true, true];
      const picture = e => { const x = latest.get(e); return x && holds.get(x) === e && [t.a, t.b, t.lite].includes(x) ? x : null; };
      const one = (e, slot, sharp, seen) => (!seen && picture(e)) || put(e, sharp || !t.lite ? slot : t.lite);
      if (portal) { const B = one(b, t.b, !lead, inB); portal(B.texture); return { A: put(a, t.a), B }; }
      if (hold && picture(a) === t.a) return { A: t.a, B: one(b, t.b, true, inB) };
      return { A: one(a, t.a, lead, inA), B: one(b, t.b, !lead, inB) };
    },
  };
}

// ---------- pace ----------

// tick(now, state) returns ms since the last drawn frame, or 0 when this display tick should be skipped.
// state: moving - a transition, an unfinished beat, a camera easing after the pointer, background preparation;
//        still  - only grain or a slow drift is left on screen;
//        hidden - the screen is blacked out and the fade is over;
//        busy   - quality.pending(): the size is still being chosen; auto - autoplay, never sleeps.
export function createPace({ full = 60, rest = 30, still = 10, settle = 1200, busy = 4500, sleep = 300000 } = {}) {
  let last = 0, calm = 0, awake = performance.now(), rate = full, before = full, drawn = 0;
  const choose = (now, s) => {
    if (s.moving) { calm = 0; return full; }
    if (s.hidden || (!s.auto && now - awake > sleep)) return 0;
    if (calm < (s.busy ? busy : settle)) return full;
    return s.still ? still : rest;
  };
  return {
    wake() { awake = performance.now(); }, // on any input. Not on blur: the notes window may hold the focus
    hold() { calm = 0; }, // after a change of quality: give the new size time to prove itself
    tick(now, state = {}) {
      const r = choose(now, state), ms = now - last;
      if (!r || ms < 1000 / r - 4) return 0;
      before = rate; rate = r; last = now; drawn++; calm += Math.min(ms, 100);
      return ms;
    },
    get rate() { return rate; },
    get steady() { return rate === full && before === full; }, // only then the interval says something about the video card
    get drawn() { return drawn; },
  };
}

// ---------- warm-up ----------

// A driver builds a shader pipeline for the exact colour format, depth and sample count of the target, so the warm-up
// draws into the show's own buffers. Only a corner of 64x36 px is painted: everything is built, almost nothing is filled.
//
// scenes: [{ id,
//   poses,    // function*: puts the scene into every state it passes through and yields after each. Step beats by
//             // 0.25 s: a lamp or a sign that switches on in the middle of a beat changes the set of shaders
//   passes,   // [{ scene, camera, target }] - the world into the multisampled target, the text layer onto null (screen)
//   effects,  // string key of the post-processing used; draw() runs once per distinct key
//   draw,     // one complete frame with all effects
//   done }]   // optional: free what a distant scene does not need
// seams: functions that draw each transition once. progress(0..1). Returns a log for scripts/deck-checks/load.py.
export async function warmShow({ renderer, scenes, seams = [], progress = () => {}, timeout = 240000 }) {
  const t0 = performance.now(), log = { stages: {}, scenes: {} }, info = renderer.info;
  const stage = n => { log.stages[n] = Math.round(performance.now() - t0); };
  const clock = (id, k, f) => { const t = performance.now(), v = f(), o = (log.scenes[id] ||= {}); o[k] = (o[k] || 0) + performance.now() - t; return v; };
  const breathe = () => new Promise(r => setTimeout(r, 0));
  const lamps = sc => { let s = ''; sc.traverseVisible(o => { if (o.isLight) s += o.id + (o.castShadow ? 's,' : ','); }); return s; };
  const walk = (e, k, f) => { const it = e.poses(); while (!clock(e.id, k, () => it.next()).done) f(); };

  // 1. Hand every program over without drawing: drivers build them in parallel, one by one takes minutes on a cold cache.
  for (let i = 0; i < scenes.length; i++) {
    const e = scenes[i], seen = new Set();
    walk(e, 'pose', () => e.passes.forEach((p, n) => {
      const s = n + '|' + lamps(p.scene); if (seen.has(s)) return; seen.add(s);
      renderer.setRenderTarget(p.target); clock(e.id, 'compile', () => renderer.compile(p.scene, p.camera));
    }));
    progress(0.15 * (i + 1) / scenes.length); await breathe();
  }
  stage('handed over');
  for (;;) {
    const ps = info.programs, n = ps.filter(p => p.isReady()).length;
    progress(0.15 + 0.5 * n / Math.max(1, ps.length));
    if (n === ps.length || performance.now() - t0 > timeout) break;
    await new Promise(r => setTimeout(r, 30));
  }
  stage('programs ready'); log.programs = info.programs.length;

  // 2. Draw each object once in every combination of lamps and material state. Repeating what is already prepared
  // only redraws shadows: with a full redraw per pose the queue of the video card was most of the loading time.
  const matKey = o => [].concat(o.material).map(m => [m.id, m.version, m.transparent, m.side, m.blending, m.depthWrite, m.visible].join('.')).join();
  function onlyNew(e, seen) {
    e.passes.forEach((p, n) => {
      const li = lamps(p.scene), old = []; let fresh = 0;
      p.scene.traverseVisible(o => {
        if (!o.material) return;
        const k = [n, li, o.id, o.castShadow, o.receiveShadow, matKey(o)].join('|');
        if (seen.has(k)) old.push([o, o.layers.mask]); else { seen.add(k); fresh++; }
      });
      if (!fresh) return;
      for (const [o] of old) o.layers.set(31); // a layer no camera looks at
      const t = p.target, v = t && t.viewport.clone();
      if (t) t.viewport.set(0, 0, 64, 36); // on the target itself: a shadow pass restores the viewport from it
      renderer.setRenderTarget(t);
      const full = t ? null : renderer.getViewport({ copy: x => x.clone() });
      if (!t) renderer.setViewport(0, 0, 64, 36);
      renderer.render(p.scene, p.camera);
      if (t) t.viewport.copy(v); else renderer.setViewport(full);
      for (const [o, m] of old) o.layers.mask = m;
    });
  }
  const fx = new Set();
  for (let i = 0; i < scenes.length; i++) {
    const e = scenes[i], seen = new Set(), culled = [];
    // objects that enter the frame later are prepared now
    for (const p of e.passes) p.scene.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    walk(e, 'pose', () => clock(e.id, 'draw', () => onlyNew(e, seen)));
    for (const o of culled) o.frustumCulled = true;
    if (e.draw && !fx.has(e.effects)) { fx.add(e.effects); clock(e.id, 'effects', e.draw); }
    if (e.done) e.done();
    progress(0.65 + 0.33 * (i + 1) / scenes.length); await breathe();
  }
  stage('drawn');
  for (const f of seams) f();
  // 3. Wait until the video card has worked through its queue, or the first frames of the show will wait for it.
  const gl = renderer.getContext(); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  stage('queue empty'); log.programsAfter = info.programs.length; progress(1);
  return log;
}
