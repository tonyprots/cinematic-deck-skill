"""Проверка в динамике: шагает по каждому биту и стыку с шагом 1/30 с, ищет мерцание и скачки.
Запуск: ~/.venvs/playwright/bin/python -I tools/dyn.py [id ...]   (DECK — путь к сборке)
Мерцание: доля пикселей, которые за два соседних шага меняются сильно и в разные стороны (туда-обратно).
Скачок: разница соседних кадров намного выше обычной для этого бита.
Анализ идёт в странице (уменьшенный кадр 480×270); тройки кадров у флагов — в $SHOTS/dyn/ (по умолчанию shots/ рядом со сборкой)."""
import os, sys, json, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
DECK = Path(os.environ['DECK']).resolve()  # обязательна
OUT = Path(os.environ.get('SHOTS', DECK.parent / 'shots')) / 'dyn'; OUT.mkdir(parents=True, exist_ok=True)
FPS = int(os.environ.get('FPS', 30))
ANGLE = os.environ.get('ANGLE', 'metal' if sys.platform == 'darwin' else 'swiftshader')  # на видеокарте в разы быстрее
only = sys.argv[1:]
JS = r"""
window.__dyn = { prev: [], urls: [], md: [] };
window.__dynStep = (fn, keep) => {
  fn();
  const c = document.getElementById('stage'), W = 480, H = 270;
  const t = window.__dynC || (window.__dynC = Object.assign(document.createElement('canvas'), { width: W, height: H }));
  const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, L = new Int16Array(W * H);
  for (let i = 0; i < L.length; i++) L[i] = (d[4 * i] * 3 + d[4 * i + 1] * 6 + d[4 * i + 2]) / 10;
  const S = window.__dyn; S.prev.push(L); if (S.prev.length > 3) S.prev.shift();
  const url = keep ? c.toDataURL('image/jpeg', .8) : null; S.urls.push(url); if (S.urls.length > 3) S.urls.shift();
  const r = { md: null, flk: 0, box: null };
  const n = S.prev.length;
  if (n >= 2) { const a = S.prev[n - 2], b = S.prev[n - 1]; let s = 0; for (let i = 0; i < b.length; i++) s += Math.abs(b[i] - a[i]); r.md = s / b.length; }
  if (n === 3) {
    // мерцание считаем по блокам 8×8 (32 px на 1920): блок мерцает, если в нём ≥35 % пикселей «туда-обратно».
    // Мелкие летящие частицы так не набирают блок, а мерцающий пол, монитор или контур фигуры — набирают.
    const [p0, p1, p2] = S.prev, B = 8, bw = W / B, bh = H / B, cnt = new Uint16Array(bw * bh);
    for (let i = 0; i < p1.length; i++) { const a = p1[i] - p0[i], b = p2[i] - p1[i];
      if (Math.abs(a) > 18 && Math.abs(b) > 18 && (a > 0) !== (b > 0)) { const x = i % W, y = (i / W) | 0; cnt[((y / B) | 0) * bw + ((x / B) | 0)]++; } }
    let k = 0, x0 = bw, y0 = bh, x1 = -1, y1 = -1;
    for (let j = 0; j < cnt.length; j++) if (cnt[j] >= B * B * 0.35) { k++; const x = j % bw, y = (j / bw) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    r.flk = k; if (k) r.box = [x0 * 32, y0 * 32, (x1 + 1) * 32, (y1 + 1) * 32];
  }
  return r;
};
0;
"""
flags = []
def run(pg, calls):
    pg.evaluate("window.__dyn = { prev: [], urls: [], md: [] }")
    return [pg.evaluate(f"window.__dynStep(() => {{ {c} }}, false)") for c in calls]
def hold(pg, calls, tags):
    # камера стоит: любое «туда-обратно» крупных участков — мерцание
    rs = run(pg, calls)
    fl = [(r['flk'], i) for i, r in enumerate(rs) if r['flk'] >= 2]
    if len(fl) >= 3:
        w, i = max(fl)
        flags.append({'kind': 'мерцание', 'at': tags[i - 1], 'кадров': len(fl), 'из': len(rs), 'блоков': w, 'box': rs[i]['box']}); shot(pg, calls, i, 'flk-' + tags[i - 1])
def sweep(pg, calls, tags):
    # одиночный выброс: разница кадров много больше обоих соседей
    md = [r['md'] for r in run(pg, calls)]
    for i in range(2, len(md) - 1):
        a, b, c = md[i - 1], md[i], md[i + 1]
        if b > 10 and b > 4 * max(a, c, 0.8):
            flags.append({'kind': 'скачок', 'at': tags[i], 'diff': round(b, 1), 'соседи': [round(a, 1), round(c, 1)]}); shot(pg, calls, i, 'jmp-' + tags[i])
def shot(pg, calls, i, name):
    urls = [pg.evaluate(f"(() => {{ {calls[j]}; return document.getElementById('stage').toDataURL('image/jpeg', .8); }})()") for j in range(max(0, i - 2), i + 1)]
    html = ''.join(f'<img src="{u}" style="width:640px">' for u in urls)
    (OUT / (name.replace(':', '_').replace('>', '-') + '.html')).write_text(f'<body style="margin:0;display:flex">{html}</body>')
def seam(pg, ca, cb, tag):
    r = run(pg, [ca, cb])[1]
    if r['md'] > 6:
        flags.append({'kind': 'шов', 'at': tag, 'diff': round(r['md'], 1)}); shot(pg, [ca, cb], 1, 'seam-' + tag)
with sync_playwright() as p:
    b = p.chromium.launch(args=[f'--use-angle={ANGLE}', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(DECK.as_uri() + '?headless'); pg.wait_for_function('window.ready || window.bootError', timeout=90000)
    pg.evaluate(JS)
    lst = pg.evaluate('__deck.test.list()')
    for k, e in enumerate(lst):
        if only and e['id'] not in only: continue
        sid = json.dumps(e['id'])
        if k > 0:
            pv = lst[k - 1]; psid = json.dumps(pv['id']); n = max(3, int(e['tdur'] * FPS))
            tc = [f"__deck.test.trans({sid}, {j / n})" for j in range(n + 1)]
            sweep(pg, tc, [f"{pv['id']}>{e['id']}@{j/n:.2f}" for j in range(n + 1)])
            seam(pg, f"__deck.test.seek({psid}, {len(pv['durs']) - 1}, 30)", tc[0], f"{pv['id']}-end>trans")
            seam(pg, tc[-1], f"__deck.test.seek({sid}, 0, {e['tdur']})", f"trans>{e['id']}-start")
        for bi, dur in enumerate(e['durs']):
            n = int((dur + 0.4) * FPS)
            sweep(pg, [f"__deck.test.seek({sid}, {bi}, {j / FPS})" for j in range(n + 1)], [f"{e['id']}:{bi}:{j / FPS:.2f}" for j in range(n + 1)])
            if bi + 1 < len(e['durs']):
                seam(pg, f"__deck.test.seek({sid}, {bi}, 30)", f"__deck.test.seek({sid}, {bi + 1}, 0)", f"{e['id']}:{bi}>{bi + 1}")
            if not e['next'][bi]:
                t0 = max(0, dur - 0.2); m = 40
                hold(pg, [f"__deck.test.seek({sid}, {bi}, {t0 + j / 60})" for j in range(m)], [f"{e['id']}:{bi}:{t0 + j / 60:.2f}" for j in range(m)])
        print(e['id'], 'готово', flush=True)
(OUT / 'flags.json').write_text(json.dumps(flags, ensure_ascii=False, indent=1))
from collections import Counter
print('флагов', len(flags), dict(Counter(f['kind'] for f in flags)))
for f in flags: print(json.dumps(f, ensure_ascii=False))
