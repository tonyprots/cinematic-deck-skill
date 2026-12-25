"""Shared by the speed checks: opens the deck the way a presenter's browser does.

DECK  absolute path of the build (required)      QS     query string, e.g. '?w=1'
DPR   device pixel ratio, 2 = a 4K screen        ANGLE  graphics backend
COLD  1 = like the first launch on another computer: a random mark in every shader misses the driver's cache"""
import base64, os, re, sys
from pathlib import Path

DECK = Path(os.environ['DECK']).resolve()
QS = os.environ.get('QS', '')
DPR = float(os.environ.get('DPR', 2))
ANGLE = os.environ.get('ANGLE', 'metal' if sys.platform == 'darwin' else 'gl')
ARGS = [f'--use-angle={ANGLE}', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
COLD = r"""{ const N = (1000 + Math.random() * 1e6).toFixed(3), P = WebGL2RenderingContext.prototype, o = P.shaderSource;
  P.shaderSource = function (s, t) {
    if (this.getShaderParameter(s, this.SHADER_TYPE) === this.FRAGMENT_SHADER) t = t.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, m => m + ' if (gl_FragCoord.x < -' + N + ') discard; ');
    return o.call(this, s, t); }; }"""


def launch(p):
    return p.chromium.launch(headless=True, args=ARGS)


def open_deck(b, test=False, at=0, dpr=DPR, size=(1920, 1080), timeout=400, path=None):
    """Returns (page, log): log['errors'] is the console, log['requests'] is everything that is not the file itself."""
    pg = b.new_page(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=dpr)
    log = {'errors': [], 'requests': []}
    pg.on('console', lambda m: log['errors'].append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: log['errors'].append(f'[pageerror] {e}'))
    own = Path(path or DECK).resolve().as_uri()
    pg.on('request', lambda r: log['requests'].append(r.url[:120]) if not r.url.startswith(('data:', 'blob:', own)) else None)
    if os.environ.get('COLD'): pg.add_init_script(COLD)
    q = (QS + ('&' if QS else '?') + 'headless') if test else QS
    pg.goto(own + q + (f'#{at}' if at else ''))
    pg.wait_for_function('window.ready || window.bootError', timeout=timeout * 1000)
    err = pg.evaluate('window.bootError || null')
    if err: sys.exit(f'the build did not start: {err}')
    return pg, log


def plan(scenes, hold=2.6, end=4):
    """The show in real time: [(seconds, state(t))] with states {id, b, t, past, starts} or {id, p, past}. hold: seconds where the presenter would click.
    starts: when each beat of the scene really began, so its own clock (sway, a slow push) runs on through a click."""
    out, past, was = [], 100, None
    for n, e in enumerate(scenes):
        lead = e['tdur'] if n and e['enterWith'] else 0
        if lead: out.append((lead, lambda t, e=e, w=past, a=was: {'id': e['id'], 'p': min(1, t / e['tdur']), 'past': w, 'starts': a}))
        skip = 0 if e['enterWith'] == 'match' else lead   # around a match both clocks stand still
        at = [0]
        for b in range(e['beats']):
            last = b == e['beats'] - 1; d = e['starts'][b] if e['next'][b] else e['durs'][b] + hold
            if last and n == len(scenes) - 1: d = e['durs'][b] + end
            out.append((max(d - skip, 0), lambda t, e=e, b=b, s=skip, w=past, at=at: {'id': e['id'], 'b': b, 't': t + s, 'past': w, 'starts': at[:b + 1]})); at.append(at[b] + d); skip = max(skip - d, 0)
        past, was = d, at[:e['beats']]
    return out


def words(pg):
    """What the audience reads and what the presenter does: per scene its id, title, clicks, and the texts and the note of every beat."""
    return pg.evaluate("""() => { const T = __deck.test, N = T.notes ? T.notes() : null; return T.list().map(e => ({ id: e.id, title: e.title, beats: e.beats, durs: e.durs, enter: e.enterWith || null, click: e.click || [], next: e.next || [],
      says: Array.from({ length: e.beats }, (_, b) => { T.seek(e.id, b, 30); return T.boxes().map(x => x.text); }), notes: N ? Array.from({ length: e.beats }, (_, b) => (N[e.id] || [])[b] || '') : null })); }""")


def still(pg, sid, beat, size=1920, q=0.86):
    """The settled picture of a beat as JPEG bytes."""
    return base64.b64decode(pg.evaluate("""async ([id, b, w, q]) => { __deck.test.seek(id, b, 30); await __deck.test.settle?.(); const s = document.getElementById('stage'), c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = w; c.height = Math.round(w * s.height / s.width); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }""", [sid, beat, size, q]).split(',', 1)[1])


def plain(s):
    """Text for comparison: one kind of space, no case, no punctuation."""
    return ' '.join(re.findall(r'[^\W_]+', s.lower().replace('ё', 'е')))


def tail(log):
    print('console:', log['errors'][:6] or 'clean', '| network:', sorted(set(log['requests']))[:6] or 'no requests')
