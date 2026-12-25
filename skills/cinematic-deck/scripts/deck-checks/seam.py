"""Seams: the last frame of a scene, the transition at 0, 1/4, 1/2, 3/4, 1 and the first frame of the next scene.

DECK=/abs/index.html [SHOTS=folder] [LIMIT=2] python -I seam.py [id of the incoming scene ...]   default: every scene
Flags a jump at either end of a transition: p = 0 must be the last frame of A, p = 1 the first frame of B (mean difference 0..255,
words included). A match seam also needs A and B equal, or it is only a dissolve. One sheet per seam in $SHOTS/seams: look at the middle."""
import base64, io, json, os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
from _deck import DECK, launch, open_deck, tail
from playwright.sync_api import sync_playwright

OUT = Path(os.environ.get('SHOTS', DECK.parent / 'shots')) / 'seams'; OUT.mkdir(parents=True, exist_ok=True); LIMIT = float(os.environ.get('LIMIT', 2)); bad = 0
def diff(a, b): return ImageStat.Stat(ImageChops.difference(a, b).convert('L')).mean[0]
with sync_playwright() as p:
    b = launch(p); pg, log = open_deck(b, test=True, dpr=1); L = pg.evaluate('__deck.test.list()'); ids = [e['id'] for e in L]
    def shot(js):
        s = pg.evaluate("""js => { (new Function('T', js))(__deck.test); const s = document.getElementById('stage'), c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, 640, 360); return c.toDataURL('image/jpeg', .9); }""", js)
        return Image.open(io.BytesIO(base64.b64decode(s.split(',', 1)[1]))).convert('RGB')
    for s in sys.argv[1:] or ids[1:]:
        k = ids.index(s); A, B = L[k - 1], L[k]; hold = B['enterWith'] == 'match'
        sid = json.dumps(s)
        a = shot(f"T.seek({json.dumps(A['id'])}, {A['beats'] - 1}, {100 + A['durs'][-1]})")
        mid = [shot(f"T.trans({sid}, {q})") for q in (0, .25, .5, .75, 1)]
        z = shot(f"T.seek({sid}, 0, {0 if hold else B['tdur']}, {{ follow: true }})")
        d0 = None if B['enterWith'] == 'cut' else diff(a, mid[0])
        d1, ab = diff(mid[-1], z), diff(a, z)
        flag = (d0 is not None and d0 > LIMIT) or d1 > LIMIT or (hold and ab > 6); bad += flag
        start = ' cut' if d0 is None else f'{d0:4.1f}'
        print(f"{A['id']} -> {s:12} {B['enterWith']:6} start {start}  end {d1:4.1f}" + (f'  A to B {ab:4.1f}' if hold else '') + ('  FLAG' if flag else ''), flush=True)
        sheet = Image.new('RGB', (640 * 4, 720), 'white'); [sheet.paste(i, (n % 4 * 640, n // 4 * 360)) for n, i in enumerate([a, *mid, z])]; sheet.save(OUT / f"{A['id']}-{s}.jpg", quality=86)
    tail(log); bad += len(log['errors']); b.close()
print('flags:', bad, ' sheets:', OUT); sys.exit(1 if bad else 0)
