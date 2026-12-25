"""Loading time by stage and the slowest scenes. DECK=/abs/index.html [COLD=1] python -I load.py
Reads __deck.warmLog, the object returned by warmShow() from assets/smooth-show.js."""
import os, sys, time
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = launch(p); t = time.time(); pg, log = open_deck(b)
    print(f"ready in {time.time() - t:.1f} s{' (cold shader cache)' if os.environ.get('COLD') else ''}, system load {os.getloadavg()[0]:.1f}")
    w = pg.evaluate('__deck.warmLog || null')
    if w:
        print('stages, s from the start of the warm-up:', {k: round(v / 1000, 1) for k, v in w['stages'].items()}, '| programs', w['programs'], '->', w['programsAfter'])
        for i, s in sorted(w['scenes'].items(), key=lambda x: -sum(x[1].values()))[:14]: print(f'  {i:14}', {k: round(v) for k, v in s.items()}, 'ms')
    else: print('no __deck.warmLog: nothing is prepared before the show')
    tail(log); b.close()
