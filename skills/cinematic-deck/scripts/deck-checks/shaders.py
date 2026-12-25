"""What the warm-up missed. Warms the show, then steps through every beat (0.25 s) and transition and reports the
frames that still built a shader program or took longer than LONG ms. DECK=/abs/index.html [LONG=120] python -I shaders.py
Needs __deck.test.warm(). Fix: the pose in question must be among the poses of warmShow()."""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

STEP = """([e, first, LONG]) => { const T = __deck.test, R = T.renderer, gl = R.getContext(), px = new Uint8Array(4), out = []; let n = R.info.programs.length, steps = 0;
  const chk = (w, f) => { const t = performance.now(); f(); R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const m = R.info.programs.length, d = performance.now() - t; steps++; if (m > n || d > LONG) out.push(w + ': ' + (m > n ? '+' + (m - n) + ' programs, ' : '') + Math.round(d) + ' ms'); n = m; };
  if (!first && e.enterWith !== 'cut') for (const q of [.05, .25, .5, .75, .95]) chk('transition ' + q, () => T.trans(e.id, q));
  for (let b = 0; b < e.beats; b++) for (let t = 0; t <= (e.durs[b] || 1) + .3; t += .25) chk('beat ' + b + ' at ' + t + ' s', () => T.seek(e.id, b, t));
  return [steps, out]; }"""
with sync_playwright() as p:
    b = launch(p); pg, log = open_deck(b, test=True, dpr=1, size=(960, 540))
    if not os.environ.get('NOWARM'): pg.evaluate('async () => { await __deck.test.warm(); }')
    n0 = pg.evaluate('__deck.test.renderer.info.programs.length'); L = pg.evaluate('__deck.test.list()'); steps = bad = 0
    for k, e in enumerate(L):
        n, r = pg.evaluate(STEP, [e, k == 0, float(os.environ.get('LONG', 120))]); steps += n; bad += len(r)
        for x in r[:12]: print(f"{e['id']:14} {x}")
    print(f"scenes {len(L)}, frames checked {steps}, flagged {bad}, programs {n0} -> {pg.evaluate('__deck.test.renderer.info.programs.length')}")
    tail(log); b.close()
if not steps:
    print('nothing was checked: no frames')
    sys.exit(2)
sys.exit(1 if bad or log['errors'] else 0)
