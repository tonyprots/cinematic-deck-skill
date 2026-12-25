"""Loudness of every beat, mixed offline by the deck itself. Also catches errors in the cue table.

DECK=/abs/index.html [LOUD=-24] [QUIET=-45] [PEAK=-6] [WAV=/abs/folder] python -I mix.py
Needs ffmpeg. One sound at the right level says nothing about five at once: the beat is measured as a whole.
LUFS is the loudest 400 ms. LOUD and PEAK keep a quiet speaker audible; below QUIET nobody in a hall hears it."""
import array, base64, os, re, struct, subprocess, sys, tempfile
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright
from pathlib import Path

E = lambda k, d: float(os.environ.get(k, d))
LOUD, QUIET, PEAK, KEEP = E('LOUD', -24), E('QUIET', -45), E('PEAK', -6), os.environ.get('WAV')
JS = """async ([id, b]) => { const m = await __deck.sound.mix(id, b); if (!m) return null; const u = new Uint8Array(m.data.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return [m.rate, btoa(s)]; }"""
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    b = launch(p); pg, log = open_deck(b, test=True, dpr=1, size=(640, 360)); L = pg.evaluate('__deck.test.cues()'); bad = pg.evaluate('__deck.test.cueProblems()')
    for x in bad: print('TABLE', x)
    n, scenes = len(bad), pg.evaluate('__deck.test.list().map(s => s.id)')
    for id, bt in dict.fromkeys((c['id'], c['beat']) for c in L):
        r = pg.evaluate(JS, [id, bt])
        if not r: continue
        raw = base64.b64decode(r[1]); w = Path(KEEP or tmp) / f'{id}-{bt}.wav'; w.parent.mkdir(parents=True, exist_ok=True)
        w.write_bytes(struct.pack('<4sI4s4sIHHIIHH4sI', b'RIFF', 36 + len(raw), b'WAVE', b'fmt ', 16, 3, 1, r[0], r[0] * 4, 4, 32, b'data', len(raw)) + raw)
        e = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(w), '-af', 'apad=pad_dur=1,ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
        M, P = max(float(x) for x in re.findall(r'M:\s*(-?[\d.]+)', e)), float(re.findall(r'Peak:\s*(-?[\d.]+)', e)[-1])
        f = 'LOUD' if M > LOUD or P > PEAK else 'INAUDIBLE' if M < QUIET else ''; n += bool(f); names = [c['name'] for c in L if (c['id'], c['beat']) == (id, bt)]
        print(f"{id + ':' + str(bt):14} {len(raw) / 4 / r[0]:4.1f} s {M:6.1f} LUFS  peak {P:6.1f} dB  {' '.join(f'{k}x{names.count(k)}' for k in dict.fromkeys(names))}{'  <- ' + f if f else ''}")
    mute = [s for s in scenes if s not in {c['id'] for c in L}]; print('cues', len(L), '| silent scenes:', ' '.join(mute) or 'none', '| flagged', n); tail(log); b.close()
