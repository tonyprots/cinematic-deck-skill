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
    """Return (duration, state(t)) pairs. Keep both scenes' clock histories across a seam."""
    out, past, previous, was = [], 100, 100, None
    for n, e in enumerate(scenes):
        lead = e['tdur'] if n and e['enterWith'] else 0
        if lead:
            out.append((lead, lambda t, e=e, w=past, a=was, prev=previous: {
                'id': e['id'], 'p': min(1, t / e['tdur']), 'past': w, 'starts': a, 'outgoingPast': prev}))
        skip = 0 if e['enterWith'] == 'match' else lead   # around a match both clocks stand still
        at = [0]
        holds = e.get('holds') or [None] * e['beats']
        for b in range(e['beats']):
            last = b == e['beats'] - 1
            pause = holds[b] if holds[b] is not None else hold
            d = e['starts'][b] if e['next'][b] else e['durs'][b] + pause
            if last and n == len(scenes) - 1: d = e['durs'][b] + end
            # Automatic steps run during entry. A click or another scene must wait for the seam to end.
            if last or not e['next'][b]: d = max(d, skip)
            if d > skip:
                out.append((d - skip, lambda t, e=e, b=b, s=skip, w=past, at=at: {
                    'id': e['id'], 'b': b, 't': t + s, 'past': min(w, 100), 'starts': at[:b + 1]}))
            at.append(at[b] + d)
            skip = max(skip - d, 0)
        previous, past, was = min(past, 100), d, at[:-1]
    return out


DRAW_FRAME = """async (T, q) => {
    if (q.p == null) T.seek(q.id, q.b, q.t, { past: q.past, starts: q.starts });
    else T.trans(q.id, q.p, { left: q.past, starts: q.starts, outgoingPast: q.outgoingPast });
    await T.settle?.();
}"""


def frames(timeline, fps):
    """Use one frame grid for the whole film, including seams between frame timestamps."""
    start, frame = 0.0, 0
    total = int(sum(duration for duration, _ in timeline) * fps + 1e-9)
    for duration, state in timeline:
        while frame < total and frame / fps < start + duration - 1e-9:
            yield state(max(0, frame / fps - start))
            frame += 1
        start += duration


def check_canvas(requested, actual):
    if tuple(requested) != tuple(actual):
        raise ValueError(f'requested {requested[0]}x{requested[1]}, stage is {actual[0]}x{actual[1]}. '
                         'Choose a smaller --size or increase maxCanvas in the show and rebuild.')


# Read the current frame before yielding control to the browser. The canvas may clear on the next tick.
JPEG = """async (T, w, q) => {
    await T.settle?.();
    const s = document.getElementById('stage'), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = w; c.height = Math.round(w * s.height / s.width);
    g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q).split(',')[1];
}"""


def words(pg, *, capture=False, notes=None):
    """Read each beat once. Optionally collect JPEGs at stops, one scene per browser message."""
    if notes is None:
        notes = pg.evaluate("__deck.test.notes?.()")
    rows = pg.evaluate("""() => __deck.test.list().map(e => ({
        id: e.id, title: e.title, beats: e.beats, durs: e.durs, starts: e.starts || [],
        tdur: e.tdur || 0, holds: e.holds || [], enter: e.enterWith || null,
        click: e.click || [], next: e.next || [] }))""")
    for e in rows:
        lines = notes.get(e['id'], []) if notes is not None else []
        e['notes'] = [lines[b] if b < len(lines) else '' for b in range(e['beats'])] if notes is not None else None
        result = pg.evaluate("""async ([id, beats, next, capture]) => {
            const T = __deck.test, says = [], frames = [], jpeg = """ + JPEG + """;
            for (let b = 0; b < beats; b++) {
                T.seek(id, b, 30);
                says.push(T.boxes().map(x => x.text));
                if (capture && (b === beats - 1 || !next[b])) frames.push([b, await jpeg(T, 1920, 0.86)]);
            }
            return capture ? {says, frames} : {says};
        }""", [e['id'], e['beats'], e['next'], capture])
        e.update(result)
    return rows


def still(pg, sid, beat, size=1920, q=0.86):
    """The settled picture of a beat as JPEG bytes."""
    return base64.b64decode(pg.evaluate("""([id, b, w, q]) => {
        const T = __deck.test, jpeg = """ + JPEG + """;
        T.seek(id, b, 30);
        return jpeg(T, w, q);
    }""", [sid, beat, size, q]))


def plain(s):
    """Text for comparison: one kind of space, no case, no punctuation."""
    return ' '.join(re.findall(r'[^\W_]+', s.lower().replace('ё', 'е')))


def tail(log):
    print('console:', log['errors'][:6] or 'clean', '| network:', sorted(set(log['requests']))[:6] or 'no requests')
