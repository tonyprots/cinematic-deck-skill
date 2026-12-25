"""The show as a video: every frame is drawn at its exact moment, so the film is smooth on any computer. Needs ffmpeg.

DECK=/abs/index.html python -I film.py /abs/out.mp4 [--fps 60] [--size 1920x1080] [--hold 2.6] [--tail 4] [--from id] [--to id]
Beats chain as in the live show; a beat that waits for a click gets --hold seconds. Silent, like the show itself.
About 25 frames a second on an Apple M1 at 1920 x 1080: run films longer than a minute in the background, through slot.sh."""
import argparse, base64, os, subprocess, sys, time
from pathlib import Path
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent / 'deck-checks'))
from _deck import DRAW_FRAME, check_canvas, frames, launch, open_deck, plan, tail
from playwright.sync_api import sync_playwright

a = argparse.ArgumentParser(); a.add_argument('out'); a.add_argument('--fps', type=int, default=60); a.add_argument('--size', default='1920x1080'); a.add_argument('--hold', type=float, default=2.6); a.add_argument('--tail', type=float, default=4); a.add_argument('--from', dest='a'); a.add_argument('--to', dest='b')
o = a.parse_args(); W, H = map(int, o.size.split('x'))
if min(W, H) <= 0 or W % 2 or H % 2: a.error('--size must have positive even dimensions for H.264')
if o.fps <= 0 or min(o.hold, o.tail) < 0: a.error('use positive --fps and non-negative --hold and --tail')
SHOT = """async (q) => { const c = document.getElementById('stage'), draw = """ + DRAW_FRAME + """;
  await draw(__deck.test, q);
  return new Promise(r => c.toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(b); }, 'image/jpeg', 0.96)); }"""


with sync_playwright() as p:
    br = launch(p); pg, log = open_deck(br, test=True, dpr=1, size=(W, H)); S = pg.evaluate('__deck.test.list()'); ids = [e['id'] for e in S]
    try:
        check_canvas((W, H), pg.evaluate("() => { const c = document.getElementById('stage'); return [c.width, c.height]; }"))
    except ValueError as err:
        br.close()
        sys.exit(str(err))
    S = S[ids.index(o.a) if o.a else 0:ids.index(o.b) + 1 if o.b else None]
    P = plan(S, o.hold, o.tail); total = sum(d for d, _ in P); N = int(total * o.fps + 1e-9)
    if not N: sys.exit('no frames to encode, check the scene range and fps')
    print(f'{total:.1f} s, {N} frames', flush=True)
    Path(o.out).parent.mkdir(parents=True, exist_ok=True)
    ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(o.fps), '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', o.out], stdin=subprocess.PIPE)
    t0 = time.time()
    for f, state in enumerate(frames(P, o.fps)):
        ff.stdin.write(base64.b64decode(pg.evaluate(SHOT, state)))
        if f % 600 == 599: print(f'{f + 1}/{N}  {(f + 1) / (time.time() - t0):.0f} frames/s', flush=True)
    ff.stdin.close(); code = ff.wait(); br.close()
print(f'{o.out}  {os.path.getsize(o.out) / 1e6:.1f} MB'); tail(log); sys.exit(code)
