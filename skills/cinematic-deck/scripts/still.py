"""One frame of a finished show at poster quality: light from the whole surroundings with shadows, soft lamps, a real lens.

DECK=/abs/index.html python -I still.py id[:beat[:seconds]] /abs/cover.png [--size 2560x1440] [--passes 192] [--no-captions]
  --size      pixels of the file; 2:1 and other shapes show more of the set at the sides, up to 17 %
  --passes    64 for a look at the framing, 192 for the final
  --lens M    radius of the lens in metres, 0.01-0.02 for people and machines; replaces the show's own blur (0: keeps it)
  --focus M   distance that stays sharp; without it the point at which the main lamp looks
  --sun R     half the angle of the sun, radians (0.005: the real one; 0.02: haze)     --lamp M  radius of the other lamps, metres
  --sky K     strength of the surroundings (1: as in the show)
  --area M    half of the place that gets these shadows, metres; without it as wide as the main lamp's
The show is not changed or rebuilt. More than 1920 pixels of 3D detail needs a show from this version of the engine."""
import argparse, base64, json, os, sys, time
from pathlib import Path
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent / 'deck-checks'))

a = argparse.ArgumentParser(); a.add_argument('shot'); a.add_argument('out'); a.add_argument('--size', default='2560x1440'); a.add_argument('--passes', type=int, default=192); a.add_argument('--no-captions', action='store_true'); a.add_argument('--plain', action='store_true', help='one pass, as in the live show: for comparison')
for k, d in dict(lens=0, focus=0, sun=0.005, lamp=0.03, sky=1, area=0, reach=8, ao=0.3).items(): a.add_argument('--' + k, type=float, default=d)
a.add_argument('--map', type=int, default=4096); a.add_argument('--center', type=float, nargs=3)


def shot(text):
    p = text.split(':')
    return p[0], int(p[1]) if len(p) > 1 else 0, float(p[2]) if len(p) > 2 else 30.0


def main():
    o = a.parse_args(); W, H = map(int, o.size.split('x')); sid, beat, at = shot(o.shot)
    if min(W, H) < 64 or max(W, H) > 4096: a.error('--size: from 64 to 4096 pixels a side')
    if not 2 <= o.passes <= 1024: a.error('--passes: from 2 to 1024')
    if min(o.lens, o.focus, o.sun, o.lamp, o.sky, o.area) < 0 or o.reach <= 0: a.error('distances and strengths cannot be negative')
    if Path(o.out).suffix.lower() != '.png': a.error('the file must be a .png')
    import _deck
    from playwright.sync_api import sync_playwright
    _deck.QS = (_deck.QS + '&' if _deck.QS else '?') + f'still={max(W, round(H * 16 / 9))}'
    with sync_playwright() as p:
        br = _deck.launch(p); t = time.time()
        try:
            pg, log = _deck.open_deck(br, test=True, dpr=1, size=(W, H))
            ids = {e['id']: e['beats'] for e in pg.evaluate('__deck.test.list()')}
            if sid not in ids or not 0 <= beat < ids[sid]: sys.exit(f'no such place: {sid}:{beat}. Scenes and beats: {ids}')
            _deck.check_canvas((W, H), pg.evaluate("() => { const c = document.getElementById('stage'); return [c.width, c.height]; }"))
            pg.evaluate('([i, b, s]) => { __deck.test.seek(i, b, s); return __deck.test.settle?.(); }', [sid, beat, at])
            grab = "document.getElementById('stage').toDataURL('image/png')"
            if o.plain:
                if o.no_captions: pg.evaluate('i => { __deck.S.find(e => e.d.id === i).overlay.visible = false; }', sid)
                url = pg.evaluate(f'([i, b, s]) => {{ __deck.test.seek(i, b, s); return {grab}; }}', [sid, beat, at]); note = {'passes': 1}
            else:
                pg.add_script_tag(path=str(Path(__file__).with_suffix('.js')))
                q = dict(id=sid, beat=beat, at=at, passes=o.passes, captions=not o.no_captions, center=o.center, map=o.map, **{k: getattr(o, k) for k in ('lens', 'focus', 'sun', 'lamp', 'sky', 'area', 'reach', 'ao')})
                note, url = pg.evaluate(f'q => {{ const n = stillGather(q); return [n, {grab}]; }}', q)
        except ValueError as e: sys.exit(str(e))
        finally: br.close()
    Path(o.out).parent.mkdir(parents=True, exist_ok=True); Path(o.out).write_bytes(base64.b64decode(url.split(',', 1)[1]))
    print(f'{o.out}  {W}x{H}  {time.time() - t:.0f} s  {json.dumps(note)}'); _deck.tail(log); sys.exit(1 if log['errors'] else 0)


if __name__ == '__main__': main()
