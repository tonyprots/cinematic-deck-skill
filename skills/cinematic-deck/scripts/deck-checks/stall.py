"""Why one place pauses: a Chromium trace around it. DECK=/abs/index.html [COLD=1] [RUNS=2] python -I stall.py <scene id> <clicks>
Prints the pauses of each pass (a pause only in the first is preparation: shaders, textures, buffers) and the longest events
of the page and of the video process. Look for the program linking, texture uploads, garbage collection, or a full queue."""
import collections, json, os, sys, time
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

ID, N = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1
CATS = ['toplevel', 'gpu', 'gpu.angle', 'disabled-by-default-gpu.service', 'devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'blink.user_timing', 'cc']
with sync_playwright() as p:
    b = launch(p); pg, log = open_deck(b)
    pg.evaluate("""() => { window.__g = []; let l = performance.now(); window.__t0 = l;
      const f = n => { if (n - l > 90) { const i = __deck.info(); __g.push(i.id + ':' + (i.beat + 1) + ' ' + Math.round(n - l) + ' ms, ' + Math.round(n - __t0) + ' ms after the click'); } l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); }""")
    k = pg.evaluate('id => __deck.test.list().findIndex(e => e.id === id)', ID)
    if k < 0: sys.exit(f'no scene {ID}')
    for run in range(1, 1 + int(os.environ.get('RUNS', 2))):
        if run == 1: b.start_tracing(page=pg, categories=CATS)
        pg.evaluate('__g.length = 0; __t0 = performance.now()'); pg.evaluate('k => __deck.jump(k, 0)', k); time.sleep(3.5)
        print(f'pass {run}, entry:', pg.evaluate('__g') or 'smooth')
        for i in range(N):
            pg.evaluate('__g.length = 0; __t0 = performance.now()'); pg.keyboard.press('ArrowRight'); time.sleep(4.5)
            print(f'pass {run}, click {i + 1}:', pg.evaluate('__g') or 'smooth')
        if run == 1:
            ev = json.loads(b.stop_tracing())['traceEvents']
            nm = {e['pid']: e['args']['name'] for e in ev if e.get('name') == 'process_name'}
            for e in sorted((e for e in ev if e.get('dur', 0) > 50000), key=lambda e: -e['dur'])[:12]: print('  ', nm.get(e['pid']), e['name'], round(e['dur'] / 1000), 'ms', str(e.get('args'))[:120])
            c, q = collections.Counter(), collections.Counter()
            for e in ev:
                if e.get('dur', 0) > 1000: x = (nm.get(e['pid']), e['name']); c[x] += e['dur'] / 1000; q[x] += 1
            for x, v in c.most_common(10): print('   total', *x, round(v), 'ms in', q[x])
    tail(log); b.close()
