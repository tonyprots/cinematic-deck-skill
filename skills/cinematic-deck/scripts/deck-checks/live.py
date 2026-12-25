"""Smoothness of the live show: clicks through it like a presenter, counts only frames in motion.

DECK=/abs/index.html [DPR=2] [COLD=1] [CONTROL=1] python -I live.py [first scene] [last scene] [pause after a beat, s]
One line per scene and per transition (>scene): intervals between display ticks, ms, and shader programs built during the show.
Then every pause over 90 ms: where, how long after the click, how long. CONTROL=1 runs an empty page alongside:
a pause that both have comes from the computer, not from the deck.
A long show in parts, each about a minute: live.py 0 14, then live.py 15 29, and so on."""
import os, sys, time
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

A = int(sys.argv[1]) if len(sys.argv) > 1 else 0
B = int(sys.argv[2]) if len(sys.argv) > 2 else 10**6
HOLD = float(sys.argv[3]) if len(sys.argv) > 3 else 1
WATCH = """() => { const D = __deck, R = D.test && D.test.renderer; window.__r = {}; window.__gaps = []; window.__click = performance.now();
  let l = 0, n0 = R ? R.info.programs.length : 0;
  const f = n => { const i = D.info(), k = (i.moving ? '>' : '') + i.id, o = __r[k] ||= { f: [], p: 0 }, d = n - l;
    if (l && !i.rest) o.f.push(d);
    if (l && d > 90) __gaps.push([k + ':' + (i.beat + 1), Math.round(n - __click), Math.round(d), (performance.timeOrigin + n) / 1000]);
    l = n; if (R && R.info.programs.length > n0) { o.p += R.info.programs.length - n0; n0 = R.info.programs.length; }
    requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
EMPTY = """() => { const g = c.getContext('webgl'); window.__g = []; let l = performance.now();
  const f = n => { g.clearColor(Math.random(), 0, 0, 1); g.clear(16384); if (n - l > 60) __g.push([(performance.timeOrigin + l) / 1000, (performance.timeOrigin + n) / 1000]); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
at = lambda f, q: f[min(len(f) - 1, int(len(f) * q))]

with sync_playwright() as p:
    ctl = None
    if os.environ.get('CONTROL'):
        cb = launch(p); ctl = cb.new_page(); ctl.set_content('<canvas id=c width=400 height=300></canvas>')
    b = launch(p); t = time.time(); pg, log = open_deck(b, at=A)
    load = [os.getloadavg()[0]]; print(f'ready in {time.time() - t:.1f} s, system load {load[0]:.1f}')
    if ctl: ctl.evaluate(EMPTY)
    last = min(B, len(pg.evaluate('__deck.test.list()')) - 1)
    if not 0 <= A <= last:
        print('nothing to measure: check the scene range')
        sys.exit(2)
    pg.evaluate(WATCH); t = time.time()
    while time.time() - t < 900:
        i = pg.evaluate('__deck.info()')
        if i['rest']:
            time.sleep(HOLD); i = pg.evaluate('__deck.info()')
            if not i['rest']: continue  # the beat chained on by itself
            if i['index'] >= last and i['beat'] == i['beats'] - 1: break
            pg.evaluate('__click = performance.now()'); pg.keyboard.press('ArrowRight')
        time.sleep(.1)
    else:
        sys.exit('measurement timed out before the last stop')
    al = []
    records = pg.evaluate('__r')
    for k, o in records.items():
        f = sorted(o['f']); al += f
        if f: print(f"{k:14} ticks {len(f):4}  mean {sum(f) / len(f):5.1f}  95% {at(f, .95):4.0f}  worst {f[-1]:5.0f}  >50 ms {sum(x > 50 for x in f):3}  programs built {o['p']}")
    al.sort()
    if not al:
        print('no moving frames measured')
        sys.exit(2)
    print(f"{'ALL':14} ticks {len(al):4}  mean {sum(al) / len(al):5.1f}  95% {at(al, .95):4.0f}  99% {at(al, .99):4.0f}  worst {al[-1]:5.0f}  >50 ms {sum(x > 50 for x in al)}  >100 ms {sum(x > 100 for x in al)}")
    sysg = ctl.evaluate('__g') if ctl else []
    for w, after, d, end in pg.evaluate('__gaps'):
        both = any(s < end and e > end - d / 1000 for s, e in sysg)
        print(f'  pause {d} ms in {w}, {after} ms after the click' + (' (the empty page paused too)' if both else ''))
    print('canvas', pg.evaluate('(() => { const c = document.getElementById("stage"); return c.width + "x" + c.height; })()'), 'quality', pg.evaluate('__deck.quality'),
          'heap MB', pg.evaluate('Math.round((performance.memory || {}).usedJSHeapSize / 1e6)'), 'favicon', pg.evaluate("!!document.querySelector('link[rel~=icon]')"))
    load.append(os.getloadavg()[0]); n = os.cpu_count() or 8
    if max(load) > 2 * n: print(f'NOTE: system load {load[0]:.0f} -> {load[1]:.0f} on {n} cores. Good numbers still count; bad ones and a quality below 1 do not: repeat on a quiet computer.')
    tail(log); b.close()
    if ctl: cb.close()
    if log['errors'] or log['requests'] or any(o['p'] for o in records.values()):
        sys.exit(1)
    if os.environ.get('STRICT') == '1' and al[-1] > 50:
        sys.exit(3 if max(load) > 2 * n else 1)
