"""Jolts and frozen moments of the running show: every frame in the order and at the second the audience sees it.

DECK=/abs/index.html [HOLD=1] [FPS=30] python -I jolts.py [first id] [last id]
The other checks look at settled scenes; a planet still turning when the presenter clicks jumps in the next scene, and only this one sees it.
JOLT: one step far above the steps around it (a scene with enter: 'cut' may do that on its first frame; a lamp going on or a flash is one by design: look, then accept).
STOP: the picture stands still for a quarter of a second or more in the middle of a movement (waiting for a click is not counted).
HOLD: how long the presenter waits before a click; run it with 1 and with 3."""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import DRAW_FRAME, frames, launch, open_deck, plan, tail
from playwright.sync_api import sync_playwright

FPS, HOLD, bad = float(os.environ.get('FPS', 30)), float(os.environ.get('HOLD', 1)), 0
if FPS <= 0 or HOLD < 0: sys.exit('use a positive FPS and a non-negative HOLD')
JS = """async (Q) => { const T = __deck.test, s = document.getElementById('stage'), W = 240, H = 135, c = (window.__jc ||= Object.assign(document.createElement('canvas'), { width: W, height: H })), g = c.getContext('2d', { willReadFrequently: true });
  const steps = [], draw = """ + DRAW_FRAME + """;
  for (const q of Q) { await draw(T, q); g.drawImage(s, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); let m = 0;
    for (let i = 0; i < L.length; i++) L[i] = (d[4 * i] * 3 + d[4 * i + 1] * 6 + d[4 * i + 2]) / 10; const p = window.__jp; if (p) for (let i = 0; i < L.length; i++) m += Math.abs(L[i] - p[i]); window.__jp = L; steps.push(m / L.length); } return steps; }"""
med = lambda v: sorted(v)[len(v) // 2] if v else 0
with sync_playwright() as p:
    b = launch(p); pg, log = open_deck(b, test=True, dpr=1, size=(960, 540)); S = pg.evaluate('__deck.test.list()'); ids = [e['id'] for e in S]; a = sys.argv[1:]
    S = S[ids.index(a[0]) if a else 0:ids.index(a[1]) + 1 if len(a) > 1 else None]; how = {e['id']: e['enterWith'] for e in S}; by = {e['id']: e for e in S}; waits = lambda q: 'p' not in q and not by[q['id']]['next'][q['b']] and q['t'] >= by[q['id']]['durs'][q['b']]
    Q = list(frames(plan(S, HOLD, 1), FPS))
    if len(Q) < 2: sys.exit('not enough frames to check, verify the scene range and FPS')
    D = []
    for i in range(0, len(Q), 30): D += pg.evaluate(JS, Q[i:i + 30])
    name = lambda i: f"{i / FPS:5.1f} s  {'>' if 'p' in Q[i] else ''}{Q[i]['id']}" + (f" {Q[i]['p']:.2f}" if 'p' in Q[i] else f":{Q[i]['b']} {Q[i]['t']:.2f}")
    for i in range(1, len(D)):
        if how[Q[i]['id']] == 'cut' and Q[i]['id'] != Q[i - 1]['id']: continue
        near = D[max(1, i - 4):i] + D[i + 1:i + 5]
        if D[i] > 1.5 and D[i] > 3.5 * max(med(near), sorted(near)[-2] * 0.6 if len(near) > 1 else 0, 0.2): bad += 1; print(f'JOLT  {name(i)}  step {D[i]:.1f}, around {med(near):.1f}', flush=True)
    i = 1
    while i < len(D):
        j = i
        while j < len(D) and D[j] < 0.04: j += 1
        if j - i >= FPS / 4 and not any(waits(q) for q in Q[i:j]) and i > 3 and j < len(D) - 1 and max(D[i - 3:i]) > 0.15: bad += 1; print(f'STOP  {name(i)}  for {(j - i) / FPS:.1f} s, the step before {max(D[i - 3:i]):.2f}', flush=True)
        i = max(j, i + 1)
    print(f'{len(Q)} frames, {len(Q) / FPS:.0f} s of the show, flags {bad}'); tail(log); b.close()
if log['errors'] or log['requests']: sys.exit(1)
sys.exit(3 if bad and os.environ.get('REVIEW') == '1' else 1 if bad else 0)
