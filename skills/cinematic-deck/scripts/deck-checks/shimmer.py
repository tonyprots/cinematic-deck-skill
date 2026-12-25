"""Shimmer of fine textures while the camera moves. dyn.py cannot see it: it works on a small copy of the frame.

DECK=/abs/index.html [QS='?w=1'] [LIMIT=3] python -I shimmer.py [scene id ...]
Camera steps of 1/2400 s move the picture by a fraction of a pixel. A well filtered texture then changes evenly; a pattern
finer than a pixel jumps back and forth. Counts such pixels at the full size of the canvas, five moments per beat.
Flags a beat whose worst 48 px block has more than LIMIT % of them: the average over the frame hides a shimmering table edge."""
import json, os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

LIMIT, only = float(os.environ.get('LIMIT', 3)), sys.argv[1:]
JS = """([id, b, t]) => { const c = document.getElementById('stage'), W = c.width, H = c.height, F = [];
  const x = (window.__sh ||= document.createElement('canvas')); x.width = W; x.height = H; const g = x.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < 4; k++) { __deck.test.seek(id, b, t + k / 2400); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, W, H).data, L = new Int16Array(W * H);
    for (let i = 0; i < L.length; i++) L[i] = (d[4 * i] * 3 + d[4 * i + 1] * 6 + d[4 * i + 2]) / 10; F.push(L); }
  const [p, q, r, s] = F, B = 48, bw = Math.ceil(W / B), n = new Uint16Array(bw * Math.ceil(H / B)); let all = 0;
  for (let i = 0; i < p.length; i++) { const a = q[i] - p[i], e = r[i] - q[i], f = s[i] - r[i];
    if ((Math.abs(a) > 9 && Math.abs(e) > 9 && a > 0 !== e > 0) || (Math.abs(e) > 9 && Math.abs(f) > 9 && e > 0 !== f > 0)) { all++; n[((i / W / B) | 0) * bw + (((i % W) / B) | 0)]++; } }
  let m = 0; n.forEach((v, i) => { if (v > n[m]) m = i; });
  return { frame: 100 * all / p.length, block: 100 * n[m] / B / B, at: [(m % bw) * B, ((m / bw) | 0) * B], size: W + 'x' + H }; }"""
bad = seen = 0
with sync_playwright() as p:
    b = launch(p); pg, log = open_deck(b, test=True, dpr=1)
    for e in pg.evaluate('__deck.test.list()'):
        if only and e['id'] not in only: continue
        for bi, dur in enumerate(e['durs']):
            w = max((pg.evaluate(JS, [e['id'], bi, dur * k]) | {'t': dur * k} for k in (.15, .32, .5, .68, .85)), key=lambda r: r['block'])
            f = w['block'] > LIMIT; bad += f; seen += 1
            print(f"{e['id']}:{bi:<3} jumping pixels {w['frame']:6.2f} %  worst block {w['block']:5.1f} % at {w['at']} t={w['t']:.2f}  {w['size']}{'  <- SHIMMER' if f else ''}", flush=True)
    print(f'beats checked {seen}, flagged {bad}'); tail(log); b.close()
if not seen: sys.exit('nothing was checked: pass scene ids without a beat, e.g. shimmer.py mars')
