"""Contrast of text at every stop: the pixels of the frame under each text block, its light and dark ends (5th and 95th percentile), the WCAG ratio.
Flags below 4.5, for large text below 3.
DECK=… ONLY=id,id ~/.venvs/playwright/bin/python -I contrast.py"""
import io, json, os, pathlib
from playwright.sync_api import sync_playwright
from PIL import Image
DIST = pathlib.Path(os.environ['DECK']).resolve()
ONLY = set(os.environ.get('ONLY', '').split(',')) - {''}
LIN = [(c / 255 / 12.92) if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4 for c in range(256)]
def pct(h, q):
    tot = sum(h); acc = 0
    for i, v in enumerate(h):
        acc += v
        if acc >= tot * q: return LIN[i]
    return LIN[255]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb'])
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    pg.goto(DIST.as_uri() + '?headless' + os.environ.get('QS', '').replace('?', '&')); pg.wait_for_function('window.ready || window.bootError', timeout=60000)
    bad = n = 0
    for e in pg.evaluate('__deck.test.list()'):
        if ONLY and e['id'] not in ONLY: continue
        for beat in range(e['beats']):
            bx, url = pg.evaluate(f"(() => {{ __deck.test.seek({json.dumps(e['id'])}, {beat}, 30); return [__deck.test.boxes(), document.getElementById('stage').toDataURL('image/png')]; }})()")
            import base64
            L = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('L')
            k = L.width / 1920
            for t in bx:
                x0, y0, x1, y1 = [int(round(v * k)) for v in (t['x'], t['y'], t['x'] + t['w'], t['y'] + t['h'])]
                x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, L.width), min(y1, L.height)
                if x1 - x0 < 4 or y1 - y0 < 4: continue
                h = L.crop((x0, y0, x1, y1)).histogram(); n += 1
                lo, hi = pct(h, 0.03), pct(h, 0.97)
                cr = (hi + 0.05) / (lo + 0.05)
                big = t['h'] >= 40
                if cr < (3.0 if big else 4.5):
                    bad += 1
                    print(f"{e['id']}:{beat}  {cr:4.1f}:1  {'large' if big else 'small'}  «{t.get('text','')[:40]}»")
    print(f'blocks {n}, flags {bad}')
