"""One still per stop. Runs without WebGL and prints one stop per page.

DECK=/abs/index.html PUBLIC=/abs/public.html ./slot.sh python -I spare.py --release
DECK=/abs/index.html ./slot.sh python -I spare.py /abs/spare-presenter.html
NOTES=0 DECK=/abs/public.html ./slot.sh python -I spare.py /abs/spare-public.html
NOTES=0 DECK=/abs/public.html python -I spare.py --check /abs/spare-public.html"""
import hashlib, html, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D
import public

CSS = """@page{size:1920px 1080px;margin:0}html,body{margin:0;height:100%;background:#111}section{position:fixed;inset:0;display:none}section.on{display:block}img{width:100%;height:100%;object-fit:contain;display:block}
aside{display:none;box-sizing:border-box;height:24vh;overflow:auto;padding:16px 24px;background:#fff;color:#1d1d1d;font:20px/1.5 system-ui;white-space:pre-line}.n img{height:76vh}.n aside{display:block}
@media print{html,body{height:auto}section{position:static;display:block;width:1920px;height:1080px;break-inside:avoid;break-after:page}section:last-of-type{break-after:auto}img{height:100%!important}aside{display:none!important}}"""
JS = """const S=[...document.querySelectorAll('section')];let k=0;const go=n=>{k=Math.max(0,Math.min(S.length-1,n));S.forEach((s,i)=>s.classList.toggle('on',i===k));history.replaceState(null,'','#'+(k+1))};
addEventListener('keydown',e=>{const f=e.key;if(['ArrowRight','ArrowDown','PageDown',' ','Enter'].includes(f))go(k+1);if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(f))go(k-1);if(f==='Home')go(0);if(f==='End')go(S.length);if(e.code==='KeyN'&&document.querySelector('aside'))document.body.classList.toggle('n');if(e.code==='KeyF')document.documentElement.requestFullscreen?.()});
addEventListener('click',()=>go(k+1));go((parseInt(location.hash.slice(1))||1)-1)"""


def fingerprint(source):
    return hashlib.sha256(source.read_bytes()).hexdigest()[:16]


def verify(data, identity, audience):
    root = re.search(r'<html\b[^>]*>', data, re.I)
    if not root or f'data-show="{identity}"' not in root[0] or f'data-audience="{audience}"' not in root[0]:
        sys.exit(f'wrong show or audience: rebuild the {audience} spare')
    if audience == 'public' and re.search(r'<aside\b', data, re.I):
        sys.exit('the public spare contains speaker notes')
    if '<section ' not in data:
        sys.exit('the spare has no stops')


def render(copy, identity, audience):
    lang, title, icon, licences = copy.meta
    E = html.escape
    sections = []
    for e in copy.scenes:
        start = 0
        for i, jpeg in e['frames']:
            if not jpeg or not re.fullmatch(r'[A-Za-z0-9+/]+=*', jpeg):
                sys.exit('invalid spare frame')
            alt = '. '.join(e['says'][i]) or e['title'] or e['id']
            note = '\n\n'.join(filter(None, e['notes'][start:i+1])) if audience == 'presenter' and e['notes'] else ''
            aside = f'<aside>{E(note)}</aside>' if note else ''
            sections.append(f'<section data-scene="{E(e["id"])}" data-beat="{i}"><img alt="{E(alt)}" src="data:image/jpeg;base64,{jpeg}">{aside}</section>\n')
            start = i + 1
    link = f'<link rel="icon" href="{E(icon)}">' if icon.startswith('data:') else ''
    data = f'<!doctype html><html lang="{E(lang)}" data-show="{identity}" data-audience="{audience}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title>{link}<template id="show-licenses">{E(licences, quote=False)}</template><style>{CSS}</style></head><body>\n{"".join(sections)}<script>{JS}</script></body></html>'
    verify(data, identity, audience)
    return data


def build(browser, jobs):
    # Read each source in its own page. Check both copies before writing either spare.
    paths = [path for pair in jobs.values() for path in pair]
    for i, path in enumerate(paths):
        if any(path.resolve() == other.resolve() or (path.exists() and other.exists() and path.samefile(other))
               for other in paths[:i]):
            sys.exit('sources and spares must be separate files')
    identities = {source: fingerprint(source) for source, _ in jobs.values()}
    copies = {}
    for audience, (source, _) in jobs.items():
        copy = public.read_copy(browser, source, audience, capture=True,
                                notes_required=len(jobs) == 2 or audience == 'public')
        if audience == 'public' and copy.notes != {}:
            sys.exit('the public show must return {} from test.notes()')
        if copy.log['errors'] or copy.log['requests']:
            D.tail(copy.log)
            sys.exit('console or network activity while capturing the spare')
        copies[audience] = copy
    if len(jobs) == 2:
        raw = jobs['public'][0].read_text('utf8')
        errors = public.check(copies['presenter'], copies['public'], raw, os.environ.get('PRIVATE', ''))
        if errors:
            sys.exit('\n'.join(errors))
    if any(fingerprint(path) != identity for path, identity in identities.items()):
        sys.exit('a show changed during capture, run the release again')
    for audience, (source, out) in jobs.items():
        data = render(copies[audience], identities[source], audience)
        out.write_text(data, 'utf8')
        inside = 'notes inside: do not send this file out' if '<aside>' in data else 'no notes'
        print(f'{audience} spare: {data.count("<section ")} stops, {out.stat().st_size / 1048576:.1f} MB, {inside}')


def main():
    if sys.argv[1:] == ['--release']:
        sources = {'presenter': D.DECK, 'public': Path(os.environ['PUBLIC']).resolve()}
        jobs = {a: (path, path.with_name(f'spare-{a}.html')) for a, path in sources.items()}
    else:
        out = Path(sys.argv[-1]).resolve()
        if out.suffix != '.html' or out == D.DECK:
            sys.exit(__doc__)
        mode = os.environ.get('NOTES', '0' if out.name == 'spare-public.html' else '1')
        if mode not in ('0', '1'):
            sys.exit('NOTES must be 0 (public) or 1 (presenter)')
        audience = 'presenter' if mode == '1' else 'public'
        if out.name in ('spare-presenter.html', 'spare-public.html') and out.name != f'spare-{audience}.html':
            sys.exit('spare filename disagrees with NOTES')
        if '--check' in sys.argv:
            verify(out.read_text('utf8'), fingerprint(D.DECK), audience)
            print(f'{audience} spare matches the show')
            return
        jobs = {audience: (D.DECK, out)}
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = D.launch(p)
        try:
            build(browser, jobs)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
