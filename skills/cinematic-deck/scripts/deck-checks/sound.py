"""Live check of the cues: does every sound of the table really start, on its second of the picture, and does it stop when it must?

DECK=/abs/index.html [LIMIT=60] python -I sound.py [first scene] [last scene]     clicks through the show, compares with the table (ms)
DECK=/abs/index.html python -I sound.py --frames                                   prints arguments for shoot.py: one frame per cue
The frames are the only check of the rule itself: on each of them the cause of the sound must be visible.
After the pass: a hurried click must cancel and fade the sounds of the beat, going back and mute must be silent."""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

LIMIT, args = float(os.environ.get('LIMIT', 60)), [a for a in sys.argv[1:] if not a.startswith('--')]
# the picture's second is read when the sound is really heard, not when it is scheduled: a stall in between shows up as an offset
SPY = """window.__log = []; { let wait = []; const look = () => { requestAnimationFrame(look); wait = wait.filter(([e, c, t]) => { if (c.currentTime < t) return !e.stopped; const i = __deck.info(); if (i.id === e.id && i.beat === e.beat) e.at = i.t - (c.currentTime - t); return false; }); }; requestAnimationFrame(look); const P = AudioBufferSourceNode.prototype, s = P.start, q = P.stop;
  P.start = function (t) { if (window.__deck && this.context instanceof AudioContext) { const i = __deck.info(), d = t - this.context.currentTime; this.__e = { id: i.id, beat: i.beat, name: this.buffer.label, at: i.t + d, stopped: null }; __log.push(this.__e); wait.push([this.__e, this.context, t]); } return s.call(this, t); };
  P.stop = function (t) { if (this.__e) this.__e.stopped = t === undefined ? 'cancelled' : 'faded'; return q.apply(this, arguments); }; }"""
bad = 0
with sync_playwright() as p:
    b = launch(p)
    if '--frames' in sys.argv:
        pg, _ = open_deck(b, test=True, dpr=1, size=(640, 360)); print(' '.join(f"{c['id']}:{c['beat']}:{c['at'] + 0.04:.2f}" for c in pg.evaluate('__deck.test.cues()'))); b.close(); sys.exit()
    class B:  # open_deck asks for a page; this one has the spy in it before the deck starts
        def new_page(self, **k): c = b.new_context(**k); c.add_init_script(SPY); return c.new_page()
    pg, log = open_deck(B(), dpr=1, size=(960, 540)); L = pg.evaluate('__deck.test.cues()'); S = pg.evaluate('__deck.test.list()'); a = int(args[0]) if args else 0; z = int(args[1]) if len(args) > 1 else len(S) - 1
    done = lambda: pg.wait_for_function('__deck.info().rest', timeout=60000)
    pg.keyboard.press('Shift'); pg.evaluate('k => { __deck.sound.unlock(); __log.length = 0; __deck.jump(k); }', a); seen = set()
    while True:
        done(); i = pg.evaluate('__deck.info()'); k = (i['id'], i['beat'])
        if k in seen: break
        seen |= {(S[j]['id'], q) for j in range(a, i['index'] + 1) for q in range(S[j]['beats']) if j < i['index'] or q <= i['beat']}  # chained beats pass by themselves
        if i['index'] >= z and i['beat'] == i['beats'] - 1: break
        pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(60)
    got = pg.evaluate('__log'); worst = 0
    for c in L:
        if (c['id'], c['beat']) not in seen: continue
        m = next((g for g in got if not g.get('used') and (g['id'], g['beat'], g['name']) == (c['id'], c['beat'], c['name']) and abs(g['at'] - c['at']) < 0.5), None)
        if not m: bad += 1; print(f"{c['id']}:{c['beat']} {c['name']} at {c['at']:.2f} s  <- DID NOT SOUND"); continue
        m['used'] = True; off = (m['at'] - c['at']) * 1000; worst = max(worst, abs(off)); cut = m['stopped'] and f"  ({m['stopped']} by the next beat)" or ''
        if abs(off) > LIMIT: bad += 1
        print(f"{c['id']}:{c['beat']} {c['name']:10} table {c['at']:5.2f} s  heard {off:+4.0f} ms{cut}{'  <- OFF' if abs(off) > LIMIT else ''}")
    for g in got:
        if not g.get('used'): bad += 1; print('NOT IN THE TABLE', g)
    print(f'cues checked {sum(1 for c in L if (c["id"], c["beat"]) in seen)}, worst {worst:.0f} ms')
    # hurry, back, mute: on the beat whose sounds last longest
    c = max(L, key=lambda c: c['at'] + c['len']); k = [s['id'] for s in S].index(c['id']); go = '([k, b]) => { __deck.jump(k); for (let i = 0; i < b; i++) __deck.next(); __log.length = 0; }'
    if c['beat'] < S[k]['beats'] - 1 or k < len(S) - 1:
        pg.evaluate(go, [k, c['beat']]); pg.wait_for_function('n => __log.length >= n', arg=1, timeout=20000); pg.wait_for_timeout(50); n = pg.evaluate('__log.length'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
        left = [e for e in pg.evaluate('__log')[:n] if not e['stopped']]; bad += bool(left); print('hurried click:', 'SOUND GOES ON' if left else 'the old sounds stop')
    pg.evaluate('() => { __log.length = 0; }'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(1500); n = pg.evaluate('__log.length'); bad += bool(n); print('back:', f'{n} SOUNDS' if n else 'silent')
    pg.evaluate('() => { __deck.sound.mute(true); }'); pg.evaluate(go, [k, c['beat']]); done(); n = pg.evaluate('__log.length'); bad += bool(n); print('mute:', f'{n} SOUNDS' if n else 'silent')
    print('flagged', bad); tail(log); b.close()
