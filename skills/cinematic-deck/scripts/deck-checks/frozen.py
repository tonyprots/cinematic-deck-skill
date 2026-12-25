"""After a round of picture work: is everything that was not allowed to change still the same?

BEFORE=/abs/old.html DECK=/abs/new.html [OWN=id,id] ./slot.sh python -I frozen.py [/abs/sheet.jpg]
Flags: changed scenes, order, beats, clicks, words or notes; a picture changed outside OWN; new shadow lights; new embedded images; console, network.
Tells, without a flag: which beats look different, changed timing, triangles. STRICT=1 also flags timing changes.
The sheet holds the changed beats, before on the left."""
import io, os, re, sys
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _deck as D

OLD, NEW = Path(os.environ['BEFORE']).resolve(), D.DECK
OWN = set(filter(None, os.environ.get('OWN', '').split(','))); bad = 0
STRICT = os.environ.get('STRICT') == '1'
WEIGH = """() => Object.fromEntries(__deck.test.list().map(e => { let tri = 0, sh = 0, li = 0; if (!__deck.test.scene) return [e.id, null];
  __deck.test.scene(e.id).traverse(o => { if (o.isLight) { li++; if (o.castShadow) sh++; } const g = o.geometry; if (o.isMesh && g) tri += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
  return [e.id, { tri: Math.round(tri), sh, li }]; }))"""


def flag(s):
    global bad; bad += 1; print('  !', s)


def spot(k):  # the strongest changed spot of 8x8 px: film grain averages out, a moved object does not
    a, b = (v['pic'][k].resize((240, 135), Image.BOX) for v in V)
    return ImageChops.difference(a, b).convert('L').getextrema()[1]


V = []
with sync_playwright() as p:
    b = D.launch(p)
    for f in (OLD, NEW):
        pg, log = D.open_deck(b, test=True, dpr=1, path=f); w = D.words(pg)
        if not any(e['beats'] for e in w):
            print(f'nothing was checked: {f.name} has no beats')
            sys.exit(2)
        V.append({'w': w, 'log': log, 'kg': pg.evaluate(WEIGH), 'pic': {(e['id'], i): Image.open(io.BytesIO(D.still(pg, e['id'], i, 1920))).convert('RGB') for e in w for i in range(e['beats'])}}); pg.close()
    b.close()
A, B = V; ids = [[e['id'] for e in v['w']] for v in V]
if OWN - set(ids[1]):
    print('unknown scenes in OWN:', ', '.join(sorted(OWN - set(ids[1]))))
    sys.exit(2)
if ids[0] != ids[1]: flag(f'scenes or their order: {ids[0]} -> {ids[1]}')
old = {e['id']: e for e in A['w']}
for e in B['w']:
    o = old.get(e['id'])
    if not o: continue
    for k, name in (('title', 'title'), ('beats', 'number of beats'), ('enter', 'transition'), ('click', 'clicks'), ('next', 'clicks'), ('notes', 'presenter notes')):
        if o[k] != e[k]: flag(f"{e['id']}: {name} changed" + (f': {o[k]} -> {e[k]}' if k != 'notes' else ''))
    for i, (x, y) in enumerate(zip(o['says'], e['says'])):
        if x != y and set(x) == set(y):
            flag(f"{e['id']}:{i} order or number of repeated labels changed")
        for t in x:
            if t not in y: flag(f"{e['id']}:{i} words gone or changed: \"{t}\"")
        for t in y:
            if t not in x: flag(f"{e['id']}:{i} new words: \"{t}\"")
    for key in ('durs', 'starts', 'tdur', 'holds'):
        if o.get(key) != e.get(key):
            message = f"{e['id']}: timing {key} {o.get(key)} -> {e.get(key)}"
            if STRICT: flag(message)
            else: print('   ', message)
    g, h = A['kg'][e['id']], B['kg'][e['id']]
    if g and h:
        if h['sh'] > g['sh']: flag(f"{e['id']}: shadow lights {g['sh']} -> {h['sh']}")
        if h['li'] != g['li'] or abs(h['tri'] - g['tri']) > g['tri'] * .02: print(f"    {e['id']}: triangles {g['tri']} -> {h['tri']}, lights {g['li']} -> {h['li']}")
diff = []
for k in B['pic']:
    if k not in A['pic']: continue
    m = spot(k)
    if m <= 14: continue
    diff.append(k); s = f'{k[0]}:{k[1]} looks different (strongest spot {m} of 255)'
    if OWN and k[0] not in OWN: flag(s + ', and it is not your scene')
    else: print('   ', s)
pay = [len(re.findall(r'data:(?:image/(?:png|jpeg|webp|gif|avif)|video/)', f.read_text('utf8'))) for f in (OLD, NEW)]
if pay[1] > pay[0]: flag(f'embedded images or video: {pay[0]} -> {pay[1]}')
if B['log']['errors'] or B['log']['requests']: bad += 1
if len(sys.argv) > 1 and diff:
    S = Image.new('RGB', (1928, 548 * len(diff) + 4), 'white')
    for n, k in enumerate(diff):
        for j, v in enumerate(V): S.paste(v['pic'][k].resize((952, 536)), (8 + j * 960, 8 + n * 548))
    S.save(sys.argv[1], quality=86); print('sheet', sys.argv[1])
print(f"beats {len(B['pic'])}, look different {len(diff)}, notes {'compared' if B['w'] and B['w'][0]['notes'] is not None else 'NOT compared: no test.notes()'}, flagged {bad}")
D.tail(B['log']); sys.exit(1 if bad else 0)
