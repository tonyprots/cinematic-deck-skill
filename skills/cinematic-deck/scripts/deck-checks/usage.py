"""How hard the computer works: video card, processor and drawn frames, in motion and on a finished slide.

DECK=/abs/index.html [DPR=2] python -I usage.py [scene number ...]      100 % of processor = one core.
Video card load comes from ioreg, macOS only (-1 elsewhere). It understates the gain: at rest the chip also lowers its clock."""
import os, re, subprocess, sys, time
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _deck import launch, open_deck, tail
from playwright.sync_api import sync_playwright

run = lambda *c: subprocess.run(c, capture_output=True, text=True).stdout


def gpu():
    if sys.platform != 'darwin': return -1
    m = re.search(r'"Device Utilization %"=(\d+)', run('ioreg', '-r', '-d', '1', '-c', 'IOAccelerator')); return int(m[1]) if m else -1


def cpu():
    """Processor seconds of the browsers started by this script."""
    kids, sec = {}, {}
    for l in run('ps', '-Ao', 'pid,ppid,time').splitlines()[1:]:
        a, par, t = l.split(); kids.setdefault(par, []).append(a); d, _, t = t.rpartition('-'); s = 0
        for x in t.split(':'): s = s * 60 + float(x)
        sec[a] = s + 86400 * int(d or 0)
    q, tot = list(kids.get(str(os.getpid()), [])), 0
    while q: k = q.pop(); tot += sec.get(k, 0); q += kids.get(k, [])
    return tot


def sample(pg, s):
    c, n, t, g = cpu(), pg.evaluate('__deck.drawn || 0'), time.time(), []
    while time.time() - t < s: g.append(gpu()); time.sleep(.35)
    d = time.time() - t
    return f"card {sum(g) / len(g):3.0f} %, processor {(cpu() - c) / d * 100:3.0f} %, drawn {(pg.evaluate('__deck.drawn || 0') - n) / d:4.1f} fps"


print(f'before the start: card {gpu()} %, system load {os.getloadavg()[0]:.1f}')
with sync_playwright() as p:
    b = launch(p); pg, log = open_deck(b); L = pg.evaluate('__deck.test.list()')
    for k in map(int, sys.argv[1:] or range(len(L))):
        pg.evaluate(f'__deck.jump({k}, 0, false)'); mv = sample(pg, 2.5)
        pg.evaluate(f"__deck.jump({k}, {L[k]['beats'] - 1}, true)"); time.sleep(6); st = sample(pg, 4)
        print(f"{L[k]['id']:14} in motion: {mv} | at rest: {st}", flush=True)
    tail(log); b.close()
