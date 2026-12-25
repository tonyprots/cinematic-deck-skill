"""Gaps between text blocks at every stop: prints pairs closer than 8 px and overlaps."""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright
ONLY = set(os.environ.get('ONLY', '').split(',')) - {''}
with sync_playwright() as p:
    b = launch(p)
    pg, log = open_deck(b, test=True, dpr=float(os.getenv('DPR', '1')))
    lst = pg.evaluate('__deck.test.list()')
    unknown = ONLY - {e['id'] for e in lst}
    if unknown:
        print('unknown scenes:', ', '.join(sorted(unknown)))
        sys.exit(2)
    stops = blocks = bad = 0
    for e in lst:
        if ONLY and e['id'] not in ONLY: continue
        for beat in range(e['beats']):
            bx = pg.evaluate("([id, beat]) => { __deck.test.seek(id, beat, 30); return __deck.test.boxes(); }", [e['id'], beat])
            stops += 1
            blocks += len(bx)
            for i in range(len(bx)):
                for j in range(i + 1, len(bx)):
                    a, c = bx[i], bx[j]
                    gx = max(c['x'] - (a['x'] + a['w']), a['x'] - (c['x'] + c['w']))
                    gy = max(c['y'] - (a['y'] + a['h']), a['y'] - (c['y'] + c['h']))
                    if gx < 0 and gy < 0: kind = 'OVERLAP'
                    elif gx < 0 and gy < 8: kind = f'vertical {gy}px'
                    elif gy < 0 and gx < 8: kind = f'horizontal {gx}px'
                    else: continue
                    bad += 1
                    print(f"{e['id']}:{beat}  {kind}  «{a['text']}» / «{c['text']}»")
            for t in bx:
                if t['x'] < 0 or t['y'] < 0 or t['x'] + t['w'] > 1920 or t['y'] + t['h'] > 1080:
                    bad += 1; print(f"{e['id']}:{beat}  OUTSIDE  {t['text']!r} {t}")
    print(f'stops {stops}, blocks {blocks}, flags {bad}')
    tail(log); b.close()
if not blocks:
    print('nothing was checked: no text blocks')
    sys.exit(2)
sys.exit(1 if bad or log['errors'] or log['requests'] else 0)
