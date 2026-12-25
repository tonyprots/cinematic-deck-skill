"""The spare deck: one still per stop, taken from the show itself, so it cannot fall behind it. Works without WebGL, prints one stop per page.

DECK=/abs/show.html ./slot.sh python -I spare.py /abs/spare.html      N shows the notes, arrows and clicks turn the pages
NOTES=0 DECK=/abs/show.html ./slot.sh python -I spare.py /abs/out.html    without the notes, for outsiders
DECK=/abs/show.html python -I spare.py --check /abs/spare.html        flags a spare taken from another build of the show"""
import base64, hashlib, html, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D

ID = hashlib.sha256(D.DECK.read_bytes()).hexdigest()[:16]; out = Path(sys.argv[-1]).resolve()
if out.suffix != '.html': sys.exit(__doc__)
if '--check' in sys.argv:
    m = re.search(r'data-show="(\w+)"', out.read_text('utf8')); ok = bool(m) and m[1] == ID
    print('spare matches the show' if ok else f'  ! OLD SPARE: taken from {m[1] if m else "?"}, the show is {ID}. Run spare.py again'); sys.exit(0 if ok else 1)
from playwright.sync_api import sync_playwright

CSS = """@page{size:1920px 1080px;margin:0}html,body{margin:0;height:100%;background:#111}section{position:fixed;inset:0;display:none}section.on{display:block}img{width:100%;height:100%;object-fit:contain;display:block}
aside{display:none;box-sizing:border-box;height:24vh;overflow:auto;padding:16px 24px;background:#fff;color:#1d1d1d;font:20px/1.5 system-ui;white-space:pre-line}.n img{height:76vh}.n aside{display:block}
@media print{html,body{height:auto}section{position:static;display:block;width:1920px;height:1080px;break-inside:avoid;break-after:page}section:last-of-type{break-after:auto}img{height:100%!important}aside{display:none!important}}"""
JS = """const S=[...document.querySelectorAll('section')];let k=0;const go=n=>{k=Math.max(0,Math.min(S.length-1,n));S.forEach((s,i)=>s.classList.toggle('on',i===k));history.replaceState(null,'','#'+(k+1))};
addEventListener('keydown',e=>{const f=e.key;if(['ArrowRight','ArrowDown','PageDown',' ','Enter'].includes(f))go(k+1);if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(f))go(k-1);if(f==='Home')go(0);if(f==='End')go(S.length);if(e.code==='KeyN')document.body.classList.toggle('n');if(e.code==='KeyF')document.documentElement.requestFullscreen?.()});
addEventListener('click',()=>go(k+1));go((parseInt(location.hash.slice(1))||1)-1)"""
E = html.escape; stops = []; talk = os.environ.get('NOTES', '1') != '0'
with sync_playwright() as p:
    b = D.launch(p); pg, log = D.open_deck(b, test=True, dpr=1); W = D.words(pg)
    lang, title, icon = pg.evaluate("[document.documentElement.lang || 'en', document.title, document.querySelector('link[rel=icon]')?.href || '']")
    for e in W:
        note = []
        for i in range(e['beats']):
            note.append(e['notes'][i] if e['notes'] else '')
            if i < e['beats'] - 1 and i < len(e['next']) and e['next'][i]: continue  # the next beat starts by itself: no stop here
            stops.append((e['id'], i, D.still(pg, e['id'], i), '. '.join(e['says'][i]) or e['title'] or e['id'], '\n\n'.join(filter(None, note)))); note = []
    b.close()
body = ''.join(f'<section data-scene="{E(s)}" data-beat="{i}"><img alt="{E(alt)}" src="data:image/jpeg;base64,{base64.b64encode(j).decode()}">' + (f'<aside>{E(n)}</aside>' if talk and n else '') + '</section>\n' for s, i, j, alt, n in stops)
link = f'<link rel="icon" href="{E(icon)}">' if icon.startswith('data:') else ''
out.write_text(f'<!doctype html><html lang="{E(lang)}" data-show="{ID}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title>{link}<style>{CSS}</style></head><body>\n{body}<script>{JS}</script></body></html>', 'utf8')
print(f"stops {len(stops)}, {out.stat().st_size / 1048576:.1f} MB, notes {'inside: do not send this file out' if talk and any(s[4] for s in stops) else 'none'}"); D.tail(log)
