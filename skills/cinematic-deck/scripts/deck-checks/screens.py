"""The live show on different screens: one window changes its size on the go, as when a projector is plugged in.

DECK=/abs/index.html [SHOTS=folder] python -I screens.py [scene id ...]   default: the first, the middle and the last scene
A line per size: canvas pixels, where the picture lies, quality. Flags: a picture not in the middle, text past the frame, text drawn
at another density than the screen, console errors. Frames go to $SHOTS/screens; look at the edges of the wide and the tall ones."""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pathlib import Path
from _deck import DECK, launch, open_deck, tail
from playwright.sync_api import sync_playwright

SIZES = {1: [(1280, 720), (1366, 768), (1024, 768), (1920, 1200), (2560, 1440), (3440, 1440), (390, 844)], 2: [(1440, 900), (1512, 982), (1920, 1080)]}
OUT = Path(os.environ.get('SHOTS', DECK.parent / 'shots')) / 'screens'; OUT.mkdir(parents=True, exist_ok=True)
READ = """async ([k, b, first]) => { __deck.jump(k, b, true); const f = n => new Promise(r => requestAnimationFrame(() => n ? f(n - 1).then(r) : r())); await f(first ? 25 : 12);
  const c = document.getElementById('stage'), q = c.getBoundingClientRect(), T = __deck.test, S = __deck.S && __deck.S[k];
  return { px: [c.width, c.height], css: [q.width, q.height], mid: [q.x + q.width / 2 - innerWidth / 2, q.y + q.height / 2 - innerHeight / 2], q: __deck.quality, out: T.boxes().filter(b => b.x < 0 || b.y < 0 || b.x + b.w > 1920 || b.y + b.h > 1080).map(b => b.text) }; }"""
bad = 0
with sync_playwright() as p:
    b = launch(p)
    for d, sizes in SIZES.items():
        pg, log = open_deck(b, dpr=d, size=sizes[0]); L = pg.evaluate('__deck.test.list()'); ids = [e['id'] for e in L]
        max_canvas = pg.evaluate('__deck.test.maxCanvas ?? 2880')
        for w, h in sizes:
            pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(350)
            for n, s in enumerate(sys.argv[1:] or [ids[i] for i in sorted({0, len(ids) // 2, len(ids) - 1})]):
                k = ids.index(s); r = pg.evaluate(READ, [k, L[k]['beats'] - 1, n == 0]); flags = []
                if max(map(abs, r['mid'])) > 1: flags.append(f"not centred: {r['mid']}")
                if r['out']: flags.append(f"text past the frame: {r['out'][:3]}")
                want = min(d, max_canvas / min(r['css'][0], r['css'][1] * 16 / 9)); have = r['px'][0] / r['css'][0]
                if abs(have - want) > .02: flags.append(f'{have:.2f} px per css pixel, expected {want:.2f}')
                bad += len(flags); pg.screenshot(path=str(OUT / f'{w}x{h}@{d}-{s}.jpg'), quality=80, type='jpeg')
                print(f"{w}x{h}@{d}  {s:12} canvas {r['px'][0]}x{r['px'][1]}  quality {r['q']}  {'FLAG ' + '; '.join(flags) if flags else 'ok'}", flush=True)
        bad += len(log['errors']) + len(log['requests']); tail(log); pg.close()
    b.close()
print('flags:', bad, ' frames:', OUT); sys.exit(1 if bad else 0)
