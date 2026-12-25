"""A hand-made flat version against the show: the same scenes, order, words and numbers?

DECK=/abs/show.html FLAT=/abs/flat.html ./slot.sh python -I flat.py
Every slide of FLAT names its scene: <section class="slide" data-scene="id">; several slides may share one. Marks for what differs on purpose:
data-extra - the show has no such scene; data-differs="why" - other wording here (numbers are still compared)."""
import difflib, os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D

FLAT = Path(os.environ['FLAT']).resolve(); bad = lines = 0
READ = r"""() => [...document.querySelectorAll('.slide, [data-scene]')].map((s, i) => { const c = s.cloneNode(true), T = []; c.querySelectorAll('.notes, aside, script, style').forEach(n => n.remove());
  (function f(n) { const kids = [...n.children].filter(k => !/^(B|I|EM|STRONG|SPAN|A|BR|SUP|SUB|MARK)$/.test(k.tagName)); if (kids.length) kids.forEach(f); else if (n.textContent.trim()) T.push(n.textContent.replace(/\s+/g, ' ').trim()); })(c);
  return { n: i + 1, id: s.dataset.scene || null, extra: 'extra' in s.dataset, differs: s.dataset.differs ?? null, lines: T }; })"""


def numbers(s): return {re.sub(r'\s', '', n).replace(',', '.') for n in re.findall(r'\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?', s)}


def flag(s):
    global bad; bad += 1; print('  !', s)


with sync_playwright() as p:
    b = D.launch(p); pg, log = D.open_deck(b, test=True, dpr=1); W = D.words(pg); pg.close()
    pg = b.new_page(); pg.goto(FLAT.as_uri()); L = pg.evaluate(READ); b.close()
if not L: sys.exit('no slides found in FLAT')
ids = [e['id'] for e in W]
for s in L:
    if not s['id'] and not s['extra']: flag(f"slide {s['n']} names no scene (data-scene or data-extra)")
    elif s['id'] and s['id'] not in ids: flag(f"slide {s['n']}: the show has no scene \"{s['id']}\"")
order = list(dict.fromkeys(s['id'] for s in L if s['id'] in ids)); want = [i for i in ids if i in order]
if order != want: flag(f'order: the show goes {want}, the flat deck {order}')
for e in W:
    mine = [s for s in L if s['id'] == e['id']]
    if not mine: flag(f"{e['id']}: no slide for this scene"); continue
    parts = [t for s in mine for t in s['lines']]; flat = ' ' + D.plain(' '.join(parts)) + ' '; have = numbers(' \n '.join(parts)); free = any(s['differs'] is not None for s in mine)
    said = list(dict.fromkeys(t for says in e['says'] for t in says))
    for t in said:
        lines += 1; lost = numbers(t) - have
        if lost: flag(f"{e['id']}: {', '.join(sorted(lost))} is in the show (\"{t}\") and not on the slide")
        elif f' {D.plain(t)} ' not in flat and not free:
            near = difflib.get_close_matches(t, parts, 1, .3); flag(f"{e['id']}: the show says \"{t}\", the slide " + (f'"{near[0]}"' if near else 'does not have it'))
    more = have - numbers(' \n '.join(said))
    if more: print(f"    {e['id']}: numbers only on the slide: {', '.join(sorted(more)[:12])}")
print(f'scenes {len(W)}, slides {len(L)}, lines compared {lines}, flagged {bad}'); D.tail(log); sys.exit(1 if bad else 0)
