"""One verdict for a show. DECK=/abs/index.html python -I check.py [--stage]"""
import argparse
import os
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
LABELS = {0: 'pass', 1: 'fail', 2: 'incomplete', 3: 'review'}


def verdict(results):
    return next((code for code in (1, 2, 3) if code in results), 0) if results else 2


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage', action='store_true', help='also resize live, test a longer wait and measure cold playback')
    opts = parser.parse_args()
    path = Path(os.environ.get('DECK', ''))
    if not path.is_file():
        parser.error('set DECK to the built HTML file')
    # Never present a partial scene filter, a known-jump list or a skipped warm-up as full coverage.
    env = dict(os.environ, DECK=str(path.resolve()), STRICT='1', REVIEW='1')
    for key in ('ONLY', 'OK', 'NOWARM', 'COLD', 'CONTROL', 'FPS', 'DPR', 'SAMPLE_LIGHT'):
        env.pop(key, None)
    results = {}
    payloads = re.findall(r'data:(?:image/(?:png|jpeg|webp|gif|avif)|video/[a-z0-9.+-]+)', path.read_text('utf8'), re.I)
    results['payloads'] = 3 if payloads else 0
    if payloads:
        print('Review embedded media against the brief:', len(payloads), sorted(set(payloads)))
    text = {'DPR': '2'} if opts.stage else {}
    checks = [('gaps', text), ('contrast', {**text, 'SAMPLE_LIGHT': '1'} if opts.stage else {}),
              ('seam', {}), ('dyn', {}), ('jolts', {'HOLD': '1'}), ('shaders', {})]
    if opts.stage:
        checks += [('screens', {}), ('jolts', {'HOLD': '3'}), ('live', {'COLD': '1', 'CONTROL': '1', 'DPR': '2'})]
    for name, options in checks:
        label = name + ('@' + options['HOLD'] if 'HOLD' in options else '')
        wrapper = HERE / ('quiet.sh' if name == 'live' else 'slot.sh')
        print('---', label, flush=True)
        status = subprocess.run([str(wrapper), sys.executable, '-IB', str(HERE / (name + '.py'))],
                                env={**env, **options}).returncode
        results[label] = status if status in LABELS else 1
    print(' | '.join(f'{name} {LABELS[code]}' for name, code in results.items()))
    return verdict(list(results.values()))


if __name__ == '__main__':
    sys.exit(main())
