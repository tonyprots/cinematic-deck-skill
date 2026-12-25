// The engine of a show: scenes made of beats, transitions, navigation, warm-up, quality, a test API. It joins show-look.js, show-seams.js,
// show-text.js and smooth-show.js. Ready project: scripts/new-show.sh. Reference: references/engine.md.
//
//   const show = createShow({ canvas, scenes, notes, colors, look }); await show.start({ progress });
//
// scene: { id, title, enter: 'right', beats: [{ dur, click, full, gap }], look: {...}, night, still, flow, build(ctx) }
//   build(ctx) -> { scene, camera, update(s, dt) }, optional: look (may change every frame), dive: [x, y], doorway, screen (seam 'screen'), light (its beams are seen with look.air), settle (picture.js)
//   ctx: { renderer, W, H, ...everything createText() returns }
// update() is a pure function of the clock s: any moment can be drawn at once, forwards or backwards. No timers, no random(), no "previous frame".
//   s.past seconds the scene before stood on its last beat when it was left: motion that goes on across a seam starts from there, not from "settled"
//   s.at(i) seconds since beat i began (very negative before that), s.p(i, dur, delay) its progress 0..1, s.t seconds in the scene, s.mx s.my the pointer -1..1
// Beats follow each other by themselves, each starts at 60 % of the one before: a slide builds up on one click.
//   click: true  - this beat waits for the presenter        full: true - it starts when the one before has finished        gap - seconds later
//   scene.flow: true - after the last beat the next scene begins by itself
import * as THREE from 'three';
import { canvasRatio, displayPeriod, createQuality, createSeams, createPace, warmShow } from './smooth-show.js';
import { LOOK, mixLook, createLook } from './show-look.js';
import { makeSeams, ease } from './show-seams.js';
import { createText } from './show-text.js';
import { installSoftShadow, softSun, castFront } from './soft-shadow.js';

export const W = 1920, H = 1080;
const OVERLAP = 0.6, REACH = 0.17; // REACH: how far past the 16:9 frame the set is shown on other screens, a share of the frame on each side
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

class Clock {
  constructor(d) { this.beats = d.beats; this.reset(); }
  reset() { this.t = 0; this.beat = 0; this.past = 100; this.bs = this.beats.map((_, i) => (i ? 1e9 : 0)); this.mx = this.my = 0; }
  at(i) { return this.t - this.bs[i]; }
  p(i, dur = this.beats[i].dur, delay = 0) { return clamp((this.at(i) - delay) / dur); }
  // the clock as it is in a live show `at` seconds after beat b began: every earlier beat at the second it really starts (starts: the seconds, when the presenter waited)
  put(b, at, starts) { this.beat = b; let q = 0; this.bs = this.beats.map((_, i) => { if (i > b) return 1e9; if (i) q += this.beats[i].click ? dur(this.beats[i - 1]) + 0.5 : startsAt(this.beats, i - 1); return q; }); if (starts) for (let i = 0; i <= b; i++) this.bs[i] = starts[i]; this.t = this.bs[b] + at; }
  complete(b) { this.put(b, dur(this.beats[b]) + 100); }
}
const dur = b => b.dur ?? 1, startsAt = (beats, b) => { const n = beats[b + 1]; return dur(beats[b]) * (n.full ? 1 : OVERLAP) + (n.gap || 0); }; // of beat b + 1, seconds after beat b

export function createShow({ canvas, scenes, notes = {}, colors, tones, fonts, look: common = {}, sound = null, maxW = 1920, maxCanvas = 2880, shadows = THREE.VSMShadowMap, store = 'show-quality', hold = 3 }) {
  const Q = new URLSearchParams(location.search), headless = Q.has('headless'), listeners = {}, emit = n => (listeners[n] || []).forEach(f => f());
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; const soft = shadows === 'soft'; renderer.shadowMap.type = soft ? THREE.BasicShadowMap : shadows; if (soft) installSoftShadow(THREE); // sharp at the foot, softer with distance: soft-shadow.js
  const look = createLook(renderer), SEAMS = makeSeams(colors), used = new Set(scenes.slice(1).map(d => d.enter || 'fade')); used.add('fade'); // fade serves reduced motion
  for (const d of scenes) if (d.enter && !SEAMS[d.enter]) throw new Error(`${d.id}: no transition "${d.enter}"`);
  if (new Set(scenes.map(d => d.id)).size < scenes.length) throw new Error('two scenes have the same id');
  for (const n of used) SEAMS[n].pass = SEAMS[n].make(look);
  const S = scenes.map((d, i) => ({ d, i, s: new Clock(d), inst: null, overlay: new THREE.Scene(), fade: { value: 1 }, shadowAt: null, parked: false }));
  const ortho = new THREE.OrthographicCamera(0, W, 0, -H, -1, 1), view = { full: { x: 0, y: 0, w: W, h: H }, density: 1, pad: [0, 0] };
  let cur = 0, trans = null, running = false, auto = false, black = 0, dim = 0, frameNo = 0, time = 0, warmLog = null, chained = false, reduced = !headless && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 }, thumbs = [];

  // ---------- scenes ----------
  function build(e) {
    if (e.inst) return e.inst;
    const T = createText({ overlay: e.overlay, fade: e.fade, density: () => view.density, tones, fonts, night: e.d.night }); e.items = T.items; e.inst = e.d.build({ renderer, W, H, ...T });
    for (const k of ['scene', 'camera', 'update']) if (!e.inst[k]) throw new Error(`${e.d.id}: build() returned no ${k}`);
    if (soft) { e.inst.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) softSun(o, o.userData.angle ?? 0.05); }); castFront(e.inst.scene); }
    return e.inst;
  }
  const pose = (e, dt = 0) => { build(e); e.s.mx = ptr.x; e.s.my = ptr.y; e.inst.update(e.s, dt); };
  const lookOf = e => ({ ...LOOK, ...common, ...e.d.look, ...e.inst.look });
  const long = (e, b) => dur(e.d.beats[b]);
  const follows = (e, b) => b < e.d.beats.length - 1 && !e.d.beats[b + 1].click;                          // beat b + 1 starts by itself
  // seconds until something starts by itself, or null. The window of two seconds: after "back" the chain stays where it was put.
  function due(e) { const b = e.s.beat, a = e.s.at(b), at = follows(e, b) ? startsAt(e.d.beats, b) : e.d.flow && b === e.d.beats.length - 1 && e.i < S.length - 1 ? long(e, b) + (e.d.gap || 0) : null; return at === null || a > at + 2 ? null : at - a; }
  const rest = e => e.s.at(e.s.beat) > long(e, e.s.beat) + 0.5 && due(e) === null;
  const first = (e, b) => { while (b > 0 && !e.d.beats[b].click) b--; return b; }, last = (e, b) => { while (follows(e, b)) b++; return b; };

  // ---------- picture ----------
  const quality = createQuality({ make: look.make, drop: look.drop, maxW, store: headless ? null : store });
  function drawInto(e, target) {
    const { scene, camera } = e.inst, sm = renderer.shadowMap, [px, py] = view.pad;
    // Shadow maps every second frame in motion, the leaving scene every fourth: the lamp stands still and the shadow is soft.
    if (running) { const old = e.shadowAt === null ? 1e9 : frameNo - e.shadowAt; sm.autoUpdate = false; sm.needsUpdate = old >= (trans && e === S[cur] ? 4 : pace.rate < 60 ? 1 : 2); if (sm.needsUpdate) e.shadowAt = frameNo; }
    if (px || py) camera.setViewOffset(W, H, -W * px, -H * py, W * (1 + 2 * px), H * (1 + 2 * py));
    look.draw(scene, camera, lookOf(e), target, { light: e.inst.light, t: e.s.t }); sm.autoUpdate = true; if (px || py) camera.clearViewOffset(); e.parked = false;
  }
  const seams = createSeams({ targets: () => ({ a: quality.set.a, b: quality.set.b, lite: quality.lite.a }), render: drawInto });
  const pace = createPace({ sleep: +(Q.get('sleep') || 300) * 1000 });
  const present = (t, L, part = view.full) => look.show(t, L, part, { black: dim, time: headless ? 0 : time });
  function words(e, a, part = view.full) {
    e.fade.value = a * (1 - dim); if (e.fade.value < 0.002) return; for (const it of e.items) it.raster();
    renderer.setRenderTarget(null); renderer.setViewport(part.x, part.y, part.w, part.h); renderer.autoClear = false; renderer.render(e.overlay, ortho); renderer.autoClear = true;
  }
  const keep = c => { const p = c.position.clone(), q = c.quaternion.clone(), f = c.fov; return () => { c.position.copy(p); c.quaternion.copy(q); if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }; };
  function draw() {
    if (!trans) { const e = S[cur]; present(seams.still(e), lookOf(e)); words(e, 1); return; }
    const A = S[trans.from], B = S[trans.to], T = trans.T, p = trans.p, back = [keep(A.inst.camera), keep(B.inst.camera)], way = T.portal && A.inst.doorway;
    if (T.cam) T.cam(p, A.inst.camera, B.inst.camera);
    if (way) way.open?.(ease(clamp(p / 0.35)));
    const r = seams.draw({ a: A, b: B, p, aspect: view.full.w / view.full.h, see: T.see, hold: T.hold, portal: way ? picture => way.fly(p, A.inst.camera, picture) : null });
    if (way) way.off(); back.forEach(f => f());
    const u = T.pass.u; u.tA.value = r.A.texture; u.tB.value = r.B.texture; u.p.value = p;
    if (T.set) T.set(u, p, B.inst.camera, B.inst.screen);
    if (u.uZ) { const [x, y] = A.inst.dive || [W / 2, H / 2], [px, py] = view.pad; u.uZ.value.set((x / W + px) / (1 + 2 * px), (1 - y / H + py) / (1 + 2 * py)); }
    T.pass.render(quality.set.out); present(quality.set.out, mixLook(lookOf(A), lookOf(B), p));
    // the old words leave before the new ones come; around a match both stand on the same picture
    if (T.hold) { words(A, 1 - step(0.5, 1, p)); words(B, step(0, 0.5, p)); } else { words(A, 1 - step(0, T.cam || way ? 0.25 : 0.42, p)); words(B, step(T.cam || way ? 0.72 : 0.5, 1, p)); }
  }
  // On a screen that is not 16:9 the picture is continued past the frame instead of black bars. Text stays inside the frame.
  function resize() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, sw = Math.min(cw, ch * W / H), sh = sw * H / W, r = canvasRatio(sw, { max: maxCanvas }), px = clamp((cw / sw - 1) / 2, 0, REACH), py = clamp((ch / sh - 1) / 2, 0, REACH);
    const w = Math.round(cw * r), h = Math.round(ch * r), fw = Math.min(w, Math.round(sw * r * (1 + 2 * px))), fh = Math.min(h, Math.round(sh * r * (1 + 2 * py)));
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    view.full = { x: (w - fw) >> 1, y: (h - fh) >> 1, w: fw, h: fh }; view.pad = [px, py]; view.density = fw / (1 + 2 * px) / W;
    Object.assign(ortho, { left: -W * px, right: W * (1 + px), top: H * py, bottom: -H * (1 + py) }); ortho.updateProjectionMatrix(); quality.resize(fw, fh); if (running) quality.enter(...(trans ? [S[trans.from], S[trans.to]] : [S[cur]]).map(e => e.d.id));
  }

  // ---------- far scenes give their shadow maps and text back to the video card; the next one is prepared while the presenter talks ----------
  let queue = null;
  function park(e) {
    if (!e.inst || e.parked) return; e.parked = true; e.shadowAt = null; for (const it of e.items) it.mesh.material.uniforms.map.value.dispose();
    e.inst.scene.traverse(o => { const s = o.isLight && o.shadow; if (!s) return; for (const k of ['map', 'mapPass']) if (s[k]) { s[k].dispose(); s[k] = null; } });
  }
  function neighbours() { if (S.length > 8) S.forEach((e, k) => { if (Math.abs(k - cur) > 2) park(e); }); const n = S[cur + 1]; queue = n && n.parked ? { e: n, items: [...n.items] } : null; }
  function prepare() {
    if (!queue) return; const t = performance.now(), { e, items } = queue; while (items.length && performance.now() - t < 4) { const it = items.pop(); it.raster(); renderer.initTexture(it.mesh.material.uniforms.map.value); }
    if (items.length) return; queue = null; e.s.reset(); pose(e); const tg = quality.set.world, v = tg.viewport.clone(); tg.viewport.set(0, 0, 64, 36); renderer.setRenderTarget(tg); renderer.render(e.inst.scene, e.inst.camera); tg.viewport.copy(v); e.parked = false;
  }

  // ---------- navigation ----------
  const begin = (e, b) => { e.s.beat = b; e.s.bs[b] = e.s.t; if (reduced) e.s.complete(last(e, b)); };
  function finish() { cur = trans.to; trans = null; if (running) quality.enter(S[cur].d.id); neighbours(); emit('move'); }
  function go(k, self = false) {
    if (k < 0 || k >= S.length) return; if (trans) finish(); chained = self; const B = S[k], T = SEAMS[reduced ? 'fade' : B.d.enter || 'fade']; { const A = S[cur]; B.s.reset(); B.s.past = k === cur + 1 && A.s.beat === A.d.beats.length - 1 ? Math.min(100, A.s.at(A.s.beat)) : 100; } if (reduced) B.s.complete(last(B, 0)); pose(B); B.shadowAt = null;
    if (running) quality.enter(S[cur].d.id, B.d.id); trans = { from: cur, to: k, T, t: 0, p: 0 }; if (!T.dur) return finish(); emit('move');
  }
  function next(self = false) { if (trans) return finish(); const e = S[cur], b = e.s.beat; chained = self === true; if (b < e.d.beats.length - 1) { begin(e, b + 1); emit('move'); } else go(cur + 1, chained); }
  function jump(k, b = 0, complete = false) {
    k = clamp(k, 0, S.length - 1); trans = null; cur = k; chained = false; const e = S[k]; build(e); e.s.reset(); if (complete || b) e.s.complete(Math.min(b, e.d.beats.length - 1)); else if (reduced) e.s.complete(last(e, 0));
    pose(e); e.shadowAt = null; if (running) quality.enter(e.d.id); neighbours(); emit('move');
  }
  // one step back is what one click has built; from the first group - the finished scene before
  function back() { if (trans) { cur = trans.from; trans = null; return emit('move'); } const e = S[cur], b = first(e, e.s.beat); if (b > 0) { e.s.complete(b - 1); e.shadowAt = null; emit('move'); } else if (cur) jump(cur - 1, S[cur - 1].d.beats.length - 1, true); }

  // ---------- frame ----------
  function advance(dt) {
    const k = 1 - Math.exp(-dt * 3); ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k; dim += (black - dim) * (1 - Math.exp(-dt * 8)); if (Math.abs(black - dim) < 0.004) dim = black; time += dt;
    const e = S[cur];
    if (trans) { const B = S[trans.to]; trans.t += dt; trans.p = clamp(trans.t / trans.T.dur); if (!trans.T.hold) { e.s.t += dt; B.s.t += dt; } pose(e, dt); pose(B, dt); if (trans.p >= 1) finish(); return; } // around a match both clocks stand still: the frames stay equal
    e.s.t += dt; const d = due(e); if (d !== null && d <= 0) next(true); else if (auto && d === null && e.s.at(e.s.beat) > long(e, e.s.beat) + (e.d.beats[e.s.beat].hold ?? hold)) { if (cur === S.length - 1 && e.s.beat === e.d.beats.length - 1) { auto = false; emit('auto'); } else next(true); }
    pose(S[cur], dt); if (queue && rest(S[cur])) prepare();
  }
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    const e = S[cur], id = e.d.id, still = e.d.still && e.s.beat === e.d.beats.length - 1, leaning = Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) > 0.004;
    const ms = pace.tick(now, { moving: !!trans || !!queue || !rest(e) || leaning || dim !== black, still, hidden: dim === 1, busy: quality.pending(id), auto }); if (!ms) return; frameNo++;
    if (!trans && pace.steady) { if (quality.adapt(ms, id, rest(e))) pace.hold(); } else quality.calm();
    advance(Math.min(ms / 1000, 0.05)); if (sound) { const L = S[trans ? trans.to : cur]; sound.frame(L.d.id, L.s.beat, L.s.at(L.s.beat), { chained }); } draw();
  }

  // ---------- warm-up ----------
  const states = e => function* () { for (let b = 0; b < e.d.beats.length; b++) for (let t = 0; t <= long(e, b) + 0.3; t += 0.25) { e.s.put(b, t); pose(e); yield; } e.s.reset(); pose(e); };
  function thumb(e) { // the finished slide with its words, drawn small into a corner of the screen
    const part = { x: view.full.x, y: view.full.y, w: 384, h: Math.round(384 * view.full.h / view.full.w) }, c = document.createElement('canvas'); c.width = part.w; c.height = part.h;
    e.s.complete(e.d.beats.length - 1); pose(e); drawInto(e, quality.lite.a); present(quality.lite.a, lookOf(e), part); words(e, 1, part); c.getContext('2d').drawImage(canvas, part.x, canvas.height - part.y - part.h, part.w, part.h, 0, 0, part.w, part.h); thumbs[e.i] = c.toDataURL('image/jpeg', 0.82); e.s.reset(); pose(e);
  }
  const warm = (progress, small = true) => warmShow({ renderer, progress, scenes: S.map(e => { build(e); return { id: e.d.id, poses: states(e), effects: look.key(lookOf(e)), passes: [{ scene: e.inst.scene, camera: e.inst.camera, target: quality.set.world }, { scene: e.overlay, camera: ortho, target: null }],
    draw: () => quality.each(s => { for (const t of [s.a, s.b]) drawInto(e, t); present(s.a, lookOf(e)); }), done() { if (small) thumb(e); if (S.length > 8 && e.i > 2) park(e); } }; }),
    seams: [...used].map(n => () => { const { pass } = SEAMS[n]; pass.u.tA.value = pass.u.tB.value = quality.set.a.texture; pass.render(quality.set.out); }) });

  const find = id => { const k = typeof id === 'number' ? id : S.findIndex(e => e.d.id === id); if (!S[k]) throw new Error('no scene ' + id); return k; };
  // address: #id, #id-2 or a scene number
  const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)), m = h.match(/^(.*)-(\d+)$/), k = S.findIndex(e => e.d.id === h); if (k >= 0) return [k, 0]; if (/^\d+$/.test(h)) return [+h, 0]; const j = m ? S.findIndex(e => e.d.id === m[1]) : -1; return j >= 0 ? [j, +m[2]] : [0, 0]; };
  let again = null;
  const show = {
    S, thumbs, notes, next, back, jump, go, headless, sound, on(n, f) { (listeners[n] ||= []).push(f); },
    get cur() { return cur; }, get trans() { return trans; }, get quality() { return quality.level; }, get drawn() { return pace.drawn; }, get warmLog() { return warmLog; },
    get auto() { return auto; }, set auto(v) { auto = v; emit('auto'); }, get reduced() { return reduced; }, set reduced(v) { reduced = v; }, blackout() { black = black ? 0 : 1; },
    info() { const e = S[trans ? trans.to : cur], b = e.s.beat, N = notes[e.d.id] || []; return { index: e.i, id: e.d.id, title: e.d.title, beat: b, beats: e.d.beats.length, moving: !!trans, rest: !trans && rest(e), t: e.s.at(b), notes: N.slice(first(e, b), last(e, b) + 1).filter(Boolean).join('\n\n') }; },
    async start({ progress = () => {} } = {}) {
      resize(); if (!headless) quality.frame = await displayPeriod();
      for (const e of S) { build(e); if (e.i % 3 === 2) await new Promise(r => setTimeout(r, 0)); }
      const at = fromHash(); if (headless) { jump(...at); draw(); return; }
      warmLog = await warm(progress); for (const e of S) if (e.inst.settle) { e.s.complete(e.d.beats.length - 1); pose(e); await e.inst.settle(); thumb(e); if (S.length > 8 && e.i > 2) park(e); }  // a video needs time to find its last frame
      addEventListener('resize', () => { pace.wake(); resize(); });
      for (const n of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'focus']) addEventListener(n, pace.wake, { passive: true });
      addEventListener('pointermove', v => { ptr.tx = v.clientX / innerWidth * 2 - 1; ptr.ty = v.clientY / innerHeight * 2 - 1; }); jump(...at, at[1] > 0); running = true; requestAnimationFrame(frame);
    },
    test: {
      renderer, look, scene: id => build(S[find(id)]).scene, warm: () => warm(() => {}, false), get scenesDrawn() { return seams.count; }, get size() { return [quality.set.w, quality.set.h]; },
      // after seek() or trans(): waits for the videos of the scene and draws again; false when there is nothing to wait for
      async settle() { const w = S.filter(e => e.inst?.settle); if (!w.length) return false; await Promise.all(w.map(e => e.inst.settle())); again?.(); return true; },
      list: () => S.map(e => ({ id: e.d.id, title: e.d.title, beats: e.d.beats.length, durs: e.d.beats.map((_, b) => long(e, b)), starts: e.d.beats.map((_, b) => (follows(e, b) ? startsAt(e.d.beats, b) : long(e, b) + (e.d.flow ? e.d.gap || 0 : 0.5))), next: e.d.beats.map((_, b) => follows(e, b) || (!!e.d.flow && b === e.d.beats.length - 1)), click: e.d.beats.map(b => !!b.click), enterWith: e.i ? e.d.enter || 'fade' : null, tdur: e.i ? SEAMS[e.d.enter || 'fade'].dur : 0 })),
      seek(id, b = 0, tb = 30, { early, past = 100, starts } = {}) { again = () => { pose(S[cur]); draw(); }; running = false; trans = null; cur = find(id); const e = S[cur]; e.s.put(b, tb, starts); e.s.past = past; if (early != null && b) { e.s.bs[b] = e.s.bs[b - 1] + early; e.s.t = e.s.bs[b] + tb; } pose(e); draw(); return { id, b }; },
      trans(id, p, { left, starts } = {}) { // left: the scene before was left so many seconds into its last beat; starts: when its beats began
         again = () => { again = null; show.test.trans(id, p, { left, starts }); }; running = false; const k = find(id); if (!k) return null; const A = S[k - 1], B = S[k], T = SEAMS[B.d.enter || 'fade']; const n = A.d.beats.length - 1; if (left == null) A.s.complete(n); else A.s.put(n, left + (T.hold ? 0 : p * T.dur), starts); pose(A); B.s.reset(); B.s.past = left ?? 100; B.s.t = T.hold ? 0 : p * T.dur; pose(B); trans = null; cur = k - 1; seams.still(A); trans = T.dur ? { from: k - 1, to: k, T, t: p * T.dur, p } : null; if (!T.dur) cur = k; draw(); trans = null; return { id, p }; },
      boxes: () => S[cur].items.filter(t => t.a > 0.05).map(t => ({ text: t.words, x: Math.round(t.x + (t.dx || 0)), y: Math.round(t.y + (t.dy || 0)), w: Math.round(t.w), h: Math.round(t.h) })),
      notes: () => notes, cues: () => sound && sound.list(scenes), cueProblems: () => (sound ? sound.problems(scenes) : []),
      perf(id, n = 30) { this.seek(id, S[find(id)].d.beats.length - 1, 30); const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; for (let i = 0; i < 5; i++) draw(); sync(); const t = performance.now(); for (let i = 0; i < n; i++) { draw(); sync(); } return (performance.now() - t) / n; },
    },
  };
  return show;
}
