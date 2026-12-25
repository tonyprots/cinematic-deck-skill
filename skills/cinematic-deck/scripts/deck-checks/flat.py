"""Compare a hand-made flat version to the show. DECK=/abs/show.html FLAT=/abs/flat.html python -I flat.py

Use <section class="slide" data-scene="id">. A scene can span consecutive slides.
data-extra marks a slide not in the show. data-differs="reason" allows other wording,
but signs, numbers and recognised units must still match in reading order."""
from collections import Counter
import difflib
from itertools import groupby
import os
from pathlib import Path
import re
import sys

READ = r"""() => [...document.querySelectorAll('.slide, [data-scene]')].map((s, i) => {
  const c = s.cloneNode(true), lines = [];
  c.querySelectorAll('.notes, aside, script, style').forEach(n => n.remove());
  let text = '';
  function flush() { if (text.trim()) lines.push(text.replace(/\s+/g, ' ').trim()); text = ''; }
  function visit(n) {
    if (n.nodeType === Node.TEXT_NODE) { text += n.textContent; return; }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const block = !/^(B|I|EM|STRONG|SPAN|A|SUP|SUB|MARK|SMALL)$/.test(n.tagName);
    if (block) flush();
    n.childNodes.forEach(visit);
    if (block) flush();
  }
  visit(c);
  return { n: i + 1, id: s.dataset.scene || null, extra: 'extra' in s.dataset,
           differs: s.dataset.differs ?? null, lines };
})"""

# Keep the unit vocabulary explicit. Treating every following word as a unit would
# turn a permitted rewrite into a numeric discrepancy. Horizontal spaces only:
# adjacent table cells on separate lines are never one thousands group.
NUMBER = re.compile(
    r'(?P<prefix>(?:[$€£¥₽+±−-][ \t\u00a0\u202f]*){0,2})'
    r'(?P<value>\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?)'
    r'(?:[ \u00a0\u202f]*(?P<scale>тыс|млн|млрд|трлн|million|billion|trillion)\b\.?)?'
    r'(?:[ \u00a0\u202f]*(?P<unit>[%‰₽$€£¥×]|°[CFС]?|п\.[ \u00a0\u202f]?п\.|'
    r'(?:руб(?:ль|ля|лей)?|долл(?:ар|ара|аров)?|евро|RUB|USD|EUR|GBP|'
    r'процент(?:а|ов)?|percent|bps|pp|[км]?[гм][²³]?|см[²³]?|мл|л|'
    r'mg|kg|g|mm|cm|km|m|ml|l|мс|сек|с|мин|ч|ms|s|sec|min|h|'
    r'seconds?|minutes?|hours?|days?|months?|years?|секунд[аыу]?|минут[аыу]?|час(?:а|ов)?|'
    r'день|дня|дней|месяц(?:а|ев)?|год[а]?|лет|'
    r'[кмгт]?(?:бит|б|гц|вт)|[kmgt]?(?:bit|b|hz|w))(?:/(?:с|ч|s|h))?\b))?', re.I)
ALIASES = {'₽': 'rub', 'руб': 'rub', 'рубль': 'rub', 'рубля': 'rub', 'рублей': 'rub',
           '€': 'eur', 'евро': 'eur', '$': 'usd', 'долл': 'usd', 'доллар': 'usd',
           'доллара': 'usd', 'долларов': 'usd', '£': 'gbp', 'процент': '%',
           'процента': '%', 'процентов': '%', 'percent': '%'}


def numbers(text):
    result = []
    for m in NUMBER.finditer(text):
        prefix, value, scale, unit = m.groups('')
        prefix = ''.join(prefix.split()).replace('−', '-')
        sign = ''.join(c for c in prefix if c in '+±-')
        currency = ''.join(c for c in prefix if c not in '+±-')
        value = ''.join(value.split()).replace(',', '.')
        unit = ''.join(unit.split())
        unit = ALIASES.get(unit.lower(), unit)
        if unit.lower() in ('usd', 'rub', 'eur', 'gbp'):
            unit = unit.lower()
        result.append(sign + value + scale.lower() + ALIASES.get(currency, currency) + unit)
    return result


def scene_lines(beats):
    """Count a persistent label once, two identical labels on one frame twice."""
    seen = Counter()
    for beat in beats:
        current = Counter()
        for line in beat:
            current[line] += 1
            if current[line] > seen[line]:
                yield line
        seen |= current


def main():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import _deck as deck
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = deck.launch(p)
        page, log = deck.open_deck(browser, test=True, dpr=1)
        scenes = deck.words(page)
        page.close()
        page = browser.new_page()
        page.goto(Path(os.environ['FLAT']).resolve().as_uri())
        slides = page.evaluate(READ)
        browser.close()
    if not slides or not any(s['beats'] for s in scenes):
        print('nothing was checked: empty show or flat deck')
        return 2

    bad = lines = 0

    def flag(message):
        nonlocal bad
        bad += 1
        print('  !', message)

    ids = [e['id'] for e in scenes]
    for slide in slides:
        if slide['extra']:
            continue
        if slide['id'] not in ids:
            flag(f"slide {slide['n']}: unknown or missing data-scene {slide['id']!r}")
        if slide['differs'] is not None and not slide['differs'].strip():
            flag(f"slide {slide['n']}: data-differs needs a reason")
    order = [key for key, _ in groupby(s['id'] for s in slides if not s['extra'])]
    if order != ids:
        flag(f'order: the show goes {ids}, the flat deck {order}')
    for scene in scenes:
        sid = scene['id']
        mine = [s for s in slides if not s['extra'] and s['id'] == sid]
        if not mine:
            flag(f'{sid}: no slide for this scene')
            continue
        parts = [line for s in mine for line in s['lines']]
        said = list(scene_lines(scene['says']))
        lines += len(said)
        want, have = numbers('\n'.join(said)), numbers('\n'.join(parts))
        if want != have:
            flag(f'{sid}: numbers in the show {want}, on the slides {have}')
        if any((s['differs'] or '').strip() for s in mine):
            continue
        # Match each phrase once, in reading order. An unordered search can accept
        # "B -10%, A +10%" in place of "A -10%, B +10%" after punctuation is folded.
        flat = ' ' + deck.plain(' '.join(parts)) + ' '
        cursor = 0
        for line in said:
            label = deck.plain(line)
            if not label:
                continue
            start = flat.find(f' {label} ', cursor)
            if start == -1:
                near = difflib.get_close_matches(line, parts, 1, .3)
                flag(f'{sid}: missing or out of order: "{line}"' + (f' (closest: "{near[0]}")' if near else ''))
            else:
                cursor = start + len(label) + 1
    print(f'scenes {len(scenes)}, slides {len(slides)}, lines compared {lines}, flagged {bad}')
    deck.tail(log)
    if not lines and not bad:
        print('nothing was checked: no text in the show')
        return 2
    return int(bool(bad or log['errors']))


if __name__ == '__main__':
    sys.exit(main())
