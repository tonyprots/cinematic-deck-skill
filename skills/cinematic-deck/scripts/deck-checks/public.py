"""Is the copy for outsiders the same show without the presenter's words?

DECK=/abs/working.html PUBLIC=/abs/public.html [PRIVATE='word,name'] ./slot.sh python -I public.py
The notes come from the running working copy, so it does not matter how they were removed. Every run of five words is looked for in the whole public file.
Also flags: scenes or words that differ, notes the public copy still returns, PRIVATE words, paths, addresses, comments and source maps."""
import html, os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D

PUB = Path(os.environ['PUBLIC']).resolve(); bad = 0


def flag(s):
    global bad; bad += 1; print('  !', s)


raw = re.sub(r'data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+', ' ', PUB.read_text('utf8'))
text = re.sub(r'\\u\{?([0-9A-Fa-f]{4,6})\}?|\\x([0-9A-Fa-f]{2})', lambda m: chr(min(int(m[1] or m[2], 16), 0x10FFFF)), raw)
text = html.unescape(re.sub(r'\\[nrt]', ' ', text)).replace('\\', '')
flat = ' ' + D.plain(re.sub(r'<br ?/?>', ' ', text)) + ' '
with sync_playwright() as p:
    b = D.launch(p); pg, _ = D.open_deck(b, test=True, dpr=1); work = D.words(pg); pg.close()
    pg, log = D.open_deck(b, test=True, dpr=1, path=PUB); pub = D.words(pg); b.close()
if not work or work[0]['notes'] is None: sys.exit('the working copy has no __deck.test.notes(): nothing to look for')
notes = [(e['id'], i, n) for e in work for i, n in enumerate(e['notes']) if n.strip()]
if not notes: sys.exit('the working copy has no notes: wrong file in DECK?')
seen = ' ' + ' | '.join(D.plain(t) for e in work for s in e['says'] + [[e['title'] or '']] for t in s) + ' '
runs = 0
for sid, i, n in notes:
    w = D.plain(re.sub(r'<[^>]+>', ' ', n)).split(); k = min(5, len(w)); hit = []
    for j in range(len(w) - k + 1):
        r = ' ' + ' '.join(w[j:j + k]) + ' '; runs += 1
        if r in flat and r not in seen: hit.append(r.strip())
    if hit: flag(f'{sid}:{i} note is in the public file: "{hit[0]}..." ({len(hit)} of {len(w) - k + 1} places)')


def shown(L): return [(e['id'], e['title'], e['beats'], e['says']) for e in L]


if len(work) != len(pub): flag(f'scenes {len(work)} -> {len(pub)}')
for x, y in zip(shown(work), shown(pub)):
    if x != y: flag(f'{x[0]}: the public copy shows something else')
if any(n for e in pub for n in e['notes'] or []): flag('the public copy still returns notes')
for w in filter(None, (D.plain(x) for x in os.environ.get('PRIVATE', '').split(','))):
    if f' {w} ' in flat: flag(f'private word "{w}"')
for name, rx in (('path', r'(?:/Users/|/home/|[A-Z]:\\Users\\)[\w.-]+'), ('address', r'[\w.+-]+@[\w-]+\.[a-z]{2,}'), ('source map', r'sourceMappingURL\S*'), ('HTML comment', r'<!--.{0,60}')):
    for m in sorted({m[:80] for m in re.findall(rx, raw)})[:5]: flag(f'{name}: {m}')
if log['errors'] or log['requests']: bad += 1
print(f'notes {len(notes)}, runs of words looked for {runs}, scenes compared {len(pub)}, flagged {bad}'); D.tail(log); sys.exit(1 if bad else 0)
