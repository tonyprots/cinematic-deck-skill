"""The spare deck: one still per stop, taken from the show itself, so it cannot fall behind it. Works without WebGL, prints one stop per page.

DECK=/abs/index.html ./slot.sh python -I spare.py /abs/spare-presenter.html
NOTES=0 DECK=/abs/public.html ./slot.sh python -I spare.py /abs/spare-public.html
NOTES=0 DECK=/abs/public.html python -I spare.py --check /abs/spare-public.html"""
import base64, hashlib, html, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D

ID = hashlib.sha256(D.DECK.read_bytes()).hexdigest()[:16]
out = Path(sys.argv[-1]).resolve()
if out.suffix != '.html' or out == D.DECK: sys.exit(__doc__)
mode = os.environ.get('NOTES', '0' if out.name == 'spare-public.html' else '1')
if mode not in ('0', '1'): sys.exit('NOTES must be 0 (public) or 1 (presenter)')
talk = mode == '1'
audience = 'presenter' if talk else 'public'
if out.name in ('spare-presenter.html', 'spare-public.html') and out.name != f'spare-{audience}.html':
    sys.exit('spare filename disagrees with NOTES')


def verify():
    data = out.read_text('utf8')
    root = re.search(r'<html\b[^>]*>', data, re.I)
    if not root or f'data-show="{ID}"' not in root[0] or f'data-audience="{audience}"' not in root[0]:
        sys.exit(f'wrong show or audience: rebuild the {audience} spare')
    if not talk and re.search(r'<aside\b', data, re.I):
        sys.exit('the public spare contains speaker notes')
    if '<section ' not in data:
        sys.exit('the spare has no stops')


if '--check' in sys.argv:
    verify()
    print(f'{audience} spare matches the show')
    sys.exit(0)
from playwright.sync_api import sync_playwright

CSS = """@page{size:1920px 1080px;margin:0}html,body{margin:0;height:100%;background:#111}section{position:fixed;inset:0;display:none}section.on{display:block}img{width:100%;height:100%;object-fit:contain;display:block}
aside{display:none;box-sizing:border-box;height:24vh;overflow:auto;padding:16px 24px;background:#fff;color:#1d1d1d;font:20px/1.5 system-ui;white-space:pre-line}.n img{height:76vh}.n aside{display:block}
@media print{html,body{height:auto}section{position:static;display:block;width:1920px;height:1080px;break-inside:avoid;break-after:page}section:last-of-type{break-after:auto}img{height:100%!important}aside{display:none!important}}"""
JS = """const S=[...document.querySelectorAll('section')];let k=0;const go=n=>{k=Math.max(0,Math.min(S.length-1,n));S.forEach((s,i)=>s.classList.toggle('on',i===k));history.replaceState(null,'','#'+(k+1))};
addEventListener('keydown',e=>{const f=e.key;if(['ArrowRight','ArrowDown','PageDown',' ','Enter'].includes(f))go(k+1);if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(f))go(k-1);if(f==='Home')go(0);if(f==='End')go(S.length);if(e.code==='KeyN'&&document.querySelector('aside'))document.body.classList.toggle('n');if(e.code==='KeyF')document.documentElement.requestFullscreen?.()});
addEventListener('click',()=>go(k+1));go((parseInt(location.hash.slice(1))||1)-1)"""
E = html.escape; stops = []
with sync_playwright() as p:
    b = D.launch(p); pg, log = D.open_deck(b, test=True, dpr=1)
    source, notes, licences = pg.evaluate("""[document.documentElement.dataset.audience, __deck.test.notes?.(),
        document.getElementById('show-licenses')?.content.textContent || '']""")
    if source and source != audience: sys.exit(f'use the {audience} show for this spare')
    if not talk and notes != {}: sys.exit('the public show must return {} from test.notes()')
    W = D.words(pg)
    lang, title, icon = pg.evaluate("[document.documentElement.lang || 'en', document.title, document.querySelector('link[rel=icon]')?.href || '']")
    for e in W:
        note = []
        for i in range(e['beats']):
            note.append(e['notes'][i] if e['notes'] else '')
            if i < e['beats'] - 1 and i < len(e['next']) and e['next'][i]: continue  # the next beat starts by itself: no stop here
            stops.append((e['id'], i, D.still(pg, e['id'], i), '. '.join(e['says'][i]) or e['title'] or e['id'], '\n\n'.join(filter(None, note)))); note = []
    b.close()
if not stops: sys.exit('no stops to capture')
if log['errors'] or log['requests']:
    D.tail(log)
    sys.exit('console or network activity while capturing the spare')
body = ''.join(f'<section data-scene="{E(s)}" data-beat="{i}"><img alt="{E(alt)}" src="data:image/jpeg;base64,{base64.b64encode(j).decode()}">' + (f'<aside>{E(n)}</aside>' if talk and n else '') + '</section>\n' for s, i, j, alt, n in stops)
link = f'<link rel="icon" href="{E(icon)}">' if icon.startswith('data:') else ''
out.write_text(f'<!doctype html><html lang="{E(lang)}" data-show="{ID}" data-audience="{audience}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title>{link}<template id="show-licenses">{E(licences, quote=False)}</template><style>{CSS}</style></head><body>\n{body}<script>{JS}</script></body></html>', 'utf8')
verify()
print(f"stops {len(stops)}, {out.stat().st_size / 1048576:.1f} MB, notes {'inside: do not send this file out' if talk and any(s[4] for s in stops) else 'none'}"); D.tail(log)
