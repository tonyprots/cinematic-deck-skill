"""Зазоры между текстовыми блоками на каждой остановке деки: печатает пары ближе 8 px и наложения."""
import json, sys, pathlib
from playwright.sync_api import sync_playwright
import os
DIST = pathlib.Path(os.environ['DECK']).resolve()  # обязательна
ONLY = set(os.environ.get('ONLY', '').split(',')) - {''}
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(DIST.as_uri() + '?headless')
    pg.wait_for_function('window.ready || window.bootError', timeout=60000)
    lst = pg.evaluate('__deck.test.list()')
    stops = bad = 0
    for e in lst:
        if ONLY and e['id'] not in ONLY: continue
        for beat in range(e['beats']):
            bx = pg.evaluate(f"(() => {{ __deck.test.seek({json.dumps(e['id'])}, {beat}, 30); return __deck.test.boxes(); }})()")
            stops += 1
            for i in range(len(bx)):
                for j in range(i + 1, len(bx)):
                    a, c = bx[i], bx[j]
                    gx = max(c['x'] - (a['x'] + a['w']), a['x'] - (c['x'] + c['w']))
                    gy = max(c['y'] - (a['y'] + a['h']), a['y'] - (c['y'] + c['h']))
                    if gx < 0 and gy < 0: kind = 'НАЛОЖЕНИЕ'
                    elif gx < 0 and gy < 8: kind = f'по вертикали {gy}px'
                    elif gy < 0 and gx < 8: kind = f'по горизонтали {gx}px'
                    else: continue
                    bad += 1
                    print(f"{e['id']}:{beat}  {kind}  «{a['text']}» / «{c['text']}»")
            for t in bx:
                if t['x'] < 0 or t['y'] < 0 or t['x'] + t['w'] > 1920 or t['y'] + t['h'] > 1080:
                    bad += 1; print(f"{e['id']}:{beat}  ЗА КРАЕМ  «{t['text']}» {t}")
    print(f'остановок {stops}, замечаний {bad}')
    print('\n'.join(logs) or 'консоль чистая')
