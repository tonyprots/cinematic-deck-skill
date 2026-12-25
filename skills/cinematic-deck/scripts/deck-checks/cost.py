"""What a frame and its objects cost: ms, draw calls, triangles, then the objects whose absence makes the frame noticeably cheaper.

DECK=/abs/index.html ~/.venvs/playwright/bin/python -I cost.py id:beat ... [--objects]
  without --objects: one line per stop, quick, for a before and after table;
  --objects: also hides the children of the scene one at a time and prints the difference.
Needs __deck.test.renderer and __deck.test.scene(id); another way to the scene: SCENE='a JS expression of id'.
Noise is 10-20 %: a smaller difference is not a result. Run it alone, without other captures."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

DECK = Path(os.environ['DECK']).resolve()
SCENE = os.environ.get('SCENE', '__deck.test.scene(id)')
ANGLE = os.environ.get('ANGLE', 'metal' if sys.platform == 'darwin' else 'gl')
objects = '--objects' in sys.argv
specs = [a for a in sys.argv[1:] if not a.startswith('--')]
JS = r"""([id, k, objects]) => {
  const T = __deck.test, r = T.renderer, gl = r.getContext(), px = new Uint8Array(4);
  let t = 30;
  const frame = () => { T.seek(id, k, t += 1 / 60); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const ms = n => { frame(); const t0 = performance.now(); for (let i = 0; i < n; i++) frame(); return (performance.now() - t0) / n; };
  ms(20);  // the video card needs a moment to speed up; without it the base is too high
  const base = Math.min(ms(8), ms(8)), auto = r.info.autoReset;
  r.info.autoReset = false; r.info.reset(); frame();
  const out = { ms: +base.toFixed(1), calls: r.info.render.calls, ktris: Math.round(r.info.render.triangles / 1000), objects: [] };
  r.info.autoReset = auto;
  if (SCENE_OK) { const q = [(id => SCENE_EXPR)(id)]; while (q.length) { const o = q.pop(); if (!o.visible) continue; if (o.isLight && o.castShadow && !(o.intensity > 0)) out.dark = (out.dark || 0) + 1; q.push(...o.children); } }
  if (!objects) return out;
  const scene = (id => SCENE_EXPR)(id);
  for (const o of [...scene.children]) {
    if (o.isLight || !o.visible) continue;
    const before = Math.min(ms(4), ms(4)), masks = []; let meshes = 0;
    o.traverse(x => { masks.push([x, x.layers.mask]); x.layers.mask = 0; if (x.isMesh) meshes++; });
    const without = Math.min(ms(4), ms(4));
    for (const [x, m] of masks) x.layers.mask = m;
    const d = Math.min(before, ms(4), ms(4)) - without;  // the base is taken before and after the object
    if (d > 1) out.objects.push([+d.toFixed(1), `${o.name || o.type}, meshes ${meshes}, near ${o.position.toArray().map(v => +v.toFixed(1))}`]);
  }
  out.objects.sort((a, b) => b[0] - a[0]);
  return out;
}""".replace('SCENE_OK', 'true' if 'SCENE' in os.environ else '!!T.scene').replace('SCENE_EXPR', SCENE)

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=[f'--use-angle={ANGLE}', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1440, 'height': 810}, device_scale_factor=2)
    pg.on('pageerror', lambda e: print('ERROR', str(e)[:300]))
    pg.goto(DECK.as_uri() + '?headless' + os.environ.get('QS', '').replace('?', '&'))
    pg.wait_for_function('window.ready || window.bootError', timeout=90000)
    err = pg.evaluate('window.bootError || null')
    if err: sys.exit(f'the build did not start: {err}')
    for a in specs:
        sid, _, k = a.partition(':')
        r = pg.evaluate(JS, [sid, int(k or 0), objects])
        print(f"{a}: {r['ms']} ms, calls {r['calls']}, thousand triangles {r['ktris']}" + (f", dark lamps with a shadow {r['dark']}: give them visible = false" if r.get('dark') else ''), flush=True)
        for d, name in r['objects'][:10]: print(f'   {d:5} ms  {name}')
    b.close()
