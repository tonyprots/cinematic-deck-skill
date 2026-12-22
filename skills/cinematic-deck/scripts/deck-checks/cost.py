"""Цена кадра и предметов: мс, вызовы отрисовки, треугольники, затем предметы, без которых кадр заметно дешевле.

DECK=/abs/index.html ~/.venvs/playwright/bin/python -I cost.py id:beat ... [--objects]
  без --objects — одна строка на остановку (быстро, для таблицы «до и после»);
  --objects     — дополнительно прячет по одному прямому потомку сцены и пишет разницу.
Нужны __deck.test.renderer и __deck.test.scene(id); другой доступ к сцене — SCENE='выражение JS от id'.
Замер шумит на 10–20 %: разницу меньше этого не считать результатом. Гонять в одиночку, без других съёмок."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

DECK = Path(os.environ['DECK']).resolve()  # обязательна
SCENE = os.environ.get('SCENE', '__deck.test.scene(id)')
ANGLE = os.environ.get('ANGLE', 'metal' if sys.platform == 'darwin' else 'gl')
objects = '--objects' in sys.argv
specs = [a for a in sys.argv[1:] if not a.startswith('--')]
JS = r"""([id, k, objects]) => {
  const T = __deck.test, r = T.renderer, gl = r.getContext(), px = new Uint8Array(4);
  let t = 30;
  const frame = () => { T.seek(id, k, t += 1 / 60); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const ms = n => { frame(); const t0 = performance.now(); for (let i = 0; i < n; i++) frame(); return (performance.now() - t0) / n; };
  ms(20);  // видеокарта разгоняется не сразу: без прогрева база завышена
  const base = Math.min(ms(8), ms(8)), auto = r.info.autoReset;
  r.info.autoReset = false; r.info.reset(); frame();
  const out = { ms: +base.toFixed(1), calls: r.info.render.calls, ktris: Math.round(r.info.render.triangles / 1000), objects: [] };
  r.info.autoReset = auto;
  if (!objects) return out;
  const scene = (id => SCENE_EXPR)(id);
  for (const o of [...scene.children]) {
    if (o.isLight || !o.visible) continue;
    const before = Math.min(ms(4), ms(4)), masks = []; let meshes = 0;
    o.traverse(x => { masks.push([x, x.layers.mask]); x.layers.mask = 0; if (x.isMesh) meshes++; });
    const without = Math.min(ms(4), ms(4));
    for (const [x, m] of masks) x.layers.mask = m;
    const d = Math.min(before, ms(4), ms(4)) - without;  // база снята до и после предмета
    if (d > 1) out.objects.push([+d.toFixed(1), `${o.name || o.type}, мешей ${meshes}, у точки ${o.position.toArray().map(v => +v.toFixed(1))}`]);
  }
  out.objects.sort((a, b) => b[0] - a[0]);
  return out;
}""".replace('SCENE_EXPR', SCENE)

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=[f'--use-angle={ANGLE}', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1440, 'height': 810}, device_scale_factor=2)
    pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:300]))
    pg.goto(DECK.as_uri() + '?headless')
    pg.wait_for_function('window.ready || window.bootError', timeout=90000)
    err = pg.evaluate('window.bootError || null')
    if err: sys.exit(f'сборка не запустилась: {err}')
    for a in specs:
        sid, _, k = a.partition(':')
        r = pg.evaluate(JS, [sid, int(k or 0), objects])
        print(f"{a}: {r['ms']} мс, вызовов {r['calls']}, тыс. треугольников {r['ktris']}", flush=True)
        for d, name in r['objects'][:10]: print(f'   {d:5} мс  {name}')
    b.close()
