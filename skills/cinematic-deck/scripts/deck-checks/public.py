"""DECK=/abs/index.html PUBLIC=/abs/public.html [PRIVATE='word,name'] ./slot.sh python -I public.py

Compare the two running shows and scan the public file. A show without speaker notes exports {} in both builds.
"""
import html, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D


def read_copy(browser, path, expected):
    pg, log = D.open_deck(browser, test=True, dpr=1, path=path)
    audience, notes = pg.evaluate("[document.documentElement.dataset.audience, __deck.test.notes?.()]")
    if audience and audience != expected:
        sys.exit(f'expected the {expected} copy, got {audience}')
    if not isinstance(notes, dict):
        sys.exit(f'{expected} copy must expose __deck.test.notes() (an empty object if there are no notes)')
    scenes = D.words(pg)
    pg.close()
    if not scenes:
        sys.exit(f'no scenes in the {expected} copy')
    return scenes, notes, log


def check(work, pub, raw, private=''):
    scenes, notes, _ = work
    other, public_notes, log = pub
    errors = []
    # Inspect the complete map. Projecting it onto list() loses deleted scenes and trailing beats.
    if public_notes:
        errors.append('the public copy must return {} from test.notes()')
    shown = lambda rows: [(e['id'], e['title'], e['beats'], e['says']) for e in rows]
    if shown(scenes) != shown(other):
        errors.append('scenes, order or captions differ')
    raw = re.sub(r'data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+', ' ', raw)
    text = re.sub(r'\\u(?:\{([\da-fA-F]{1,6})\}|([\da-fA-F]{4}))|\\x([\da-fA-F]{2})',
                  lambda m: chr(min(int(m[1] or m[2] or m[3], 16), 0x10FFFF)), raw)
    text = html.unescape(re.sub(r'\\[nrt]', ' ', text)).replace('\\', '')
    flat = ' ' + D.plain(re.sub(r'<br ?/?>', ' ', text)) + ' '
    seen = ' ' + ' | '.join(D.plain(t) for e in scenes for s in e['says'] + [[e['title'] or '']] for t in s) + ' '
    count = runs = 0
    for sid, lines in notes.items():
        if not isinstance(lines, list) or not all(isinstance(n, str) for n in lines):
            errors.append(f'{sid}: expected an array of notes')
            continue
        for i, n in enumerate(lines):
            if not n.strip():
                continue
            count += 1
            words = D.plain(re.sub(r'<[^>]+>', ' ', n)).split()
            size = min(5, len(words))
            if not size:
                continue
            for j in range(len(words) - size + 1):
                phrase = ' ' + ' '.join(words[j:j + size]) + ' '
                runs += 1
                if phrase in flat and phrase not in seen:
                    errors.append(f'{sid}:{i} note found in the public file')
                    break
    for w in filter(None, map(D.plain, private.split(','))):
        if f' {w} ' in flat:
            errors.append('private word found')
    for name, rx in (('path', r'(?:/Users/|/home/|[A-Z]:\\Users\\)[\w.-]+'), ('address', r'[\w.+-]+@[\w-]+\.[a-z]{2,}'),
                     ('source map', r'sourceMappingURL\S*'), ('HTML comment', r'<!--')):
        if re.search(rx, raw):
            errors.append(f'{name} found in the public file')
    if log['errors'] or log['requests']:
        errors.append('console or network activity')
    print(f'notes {count}, runs of words looked for {runs}, scenes compared {len(other)}, flagged {len(errors)}')
    return errors


def main():
    from playwright.sync_api import sync_playwright
    public = Path(os.environ['PUBLIC']).resolve()
    if public.samefile(D.DECK):
        sys.exit('DECK and PUBLIC must be separate files')
    with sync_playwright() as p:
        browser = D.launch(p)
        work = read_copy(browser, D.DECK, 'presenter')
        pub = read_copy(browser, public, 'public')
        browser.close()
    errors = check(work, pub, public.read_text('utf8'), os.environ.get('PRIVATE', ''))
    for error in errors:
        print('  !', error)
    D.tail(pub[2])
    return int(bool(errors))


if __name__ == '__main__':
    sys.exit(main())
