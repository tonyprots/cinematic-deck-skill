"""Pictures of the deck without a window, straight from the canvas.

DECK=/abs/index.html [SHOTS=/abs/folder] python -I shoot.py cover:0:0.5 cover:0:3 trans:about:0.5 --sheet cover
  id:beat:tb     scene, beat, seconds since the beat began (30 by default: the beat is over)
  trans:id:p     the transition into the scene at progress p, 0..1
  all            the last beat of every scene
  --sheet NAME   also a contact sheet, NAME-sheet.jpg
  --no-captions  hide the starter's text layer and number the files for a blind review
  --perf ID      ms per frame of a scene
"""
import base64, io, json, os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

DIST = Path(os.environ['DECK']).resolve()
SHOTS = Path(os.environ.get('SHOTS', DIST.parent / 'shots'))
SHOTS.mkdir(parents=True, exist_ok=True)

args = sys.argv[1:]
sheet = None
pre = []
QS = '&' + os.environ['QS'].lstrip('?&') if os.environ.get('QS') else ''  # same as --q
DPR = 1
perf = []
blind = '--no-captions' in args
if blind: args.remove('--no-captions')
specs = []
i = 0
while i < len(args):
    a = args[i]
    if a == '--sheet': sheet = args[i + 1]; i += 2; continue
    if a == '--perf': perf.append(args[i + 1]); i += 2; continue
    if a == '--eval': pre.append(args[i + 1]); i += 2; continue
    if a == '--dpr': DPR = float(args[i + 1]); i += 2; continue
    if a == '--q': QS = '&' + args[i + 1]; i += 2; continue
    specs.append(a); i += 1

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=[
        '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb',
        '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport=({'width': 1440, 'height': 810} if DPR > 1 else {'width': 1920, 'height': 1080}), device_scale_factor=DPR)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    t = time.time()
    pg.goto(DIST.as_uri() + '?headless' + QS)
    pg.wait_for_function('window.ready || window.bootError', timeout=60000)
    err = pg.evaluate('window.bootError || null')
    if err:
        print('BOOT ERROR', err); print('\n'.join(logs)); sys.exit(1)
    print(f'ready in {time.time() - t:.1f} s')
    for js0 in pre: pg.evaluate(js0)
    if blind:
        if not pg.evaluate("""() => {
          const scenes = window.__deck?.S;
          if (!scenes?.length || !scenes.every(e => e.overlay)) return false;
          for (const e of scenes) e.overlay.visible = false;
          return true;
        }"""):
            sys.exit('--no-captions needs a show with a separate overlay per scene')
    if specs == ['all']:
        lst = pg.evaluate('__deck.test.list()')
        specs = [f"{e['id']}:{e['beats'] - 1}:30" for e in lst]
    files = []
    for s in specs:
        parts = s.split(':')
        if parts[0] == 'trans':
            sid, pr = parts[1], float(parts[2])
            js = f"(async () => {{ const r = __deck.test.trans({json.dumps(sid)}, {pr}); await __deck.test.settle?.(); return [r, document.getElementById('stage').toDataURL('image/jpeg', .9)]; }})()"
            name = f'trans-{sid}-{pr:.2f}'
        else:
            sid = parts[0]
            beat = int(parts[1]) if len(parts) > 1 else 0
            tb = float(parts[2]) if len(parts) > 2 else 30
            js = f"(async () => {{ const r = __deck.test.seek({json.dumps(sid)}, {beat}, {tb}); await __deck.test.settle?.(); return [r, document.getElementById('stage').toDataURL('image/jpeg', .9)]; }})()"
            name = f'{sid}-{beat}-{tb:g}'
        t1 = time.time()
        r, url = pg.evaluate(js)
        if blind: name = f'frame-{len(files) + 1:03}'
        f = SHOTS / f'{name}.jpg'
        f.write_bytes(base64.b64decode(url.split(',', 1)[1]))
        files.append(f)
        print(f'{f.name}  {time.time() - t1:.2f} s  {r}')
    for sid in perf:
        ms = pg.evaluate(f'__deck.test.perf({json.dumps(sid)}, 40)')
        print(f'perf {sid}: {ms:.1f} ms a frame')
    if logs:
        print('--- console ---'); print('\n'.join(logs[:40]))
    b.close()

if sheet and files:
    from PIL import Image, ImageDraw
    cols = 3 if len(files) > 4 else 2 if len(files) > 1 else 1
    tw, th = 640, 360
    rows = (len(files) + cols - 1) // cols
    S = Image.new('RGB', (cols * tw + (cols + 1) * 8, rows * (th + 26) + 8), 'white')
    d = ImageDraw.Draw(S)
    for k, f in enumerate(files):
        im = Image.open(f).convert('RGB').resize((tw, th), Image.LANCZOS)
        x, y = 8 + (k % cols) * (tw + 8), 8 + (k // cols) * (th + 26)
        S.paste(im, (x, y)); d.text((x, y + th + 4), f.stem, fill=(60, 60, 70))
    out = SHOTS / f'{sheet}-sheet.jpg'
    S.save(out, quality=88)
    print('sheet', out)
