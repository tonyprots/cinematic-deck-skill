"""Arguments of still.py. With DECK set also a small poster in a real browser."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from PIL import Image, ImageChops, ImageStat

ROOT = Path(os.environ.get('SKILL_DIR', Path(__file__).resolve().parents[1] / 'skills/cinematic-deck'))
STILL = ROOT / 'scripts/still.py'


def run(*args, **env):
    return subprocess.run([sys.executable, '-IB', str(STILL), *args], capture_output=True, text=True, env={**os.environ, **env})


class Arguments(unittest.TestCase):
    def test_bad_values_stop_before_the_browser(self):
        for args, word in ((['a', 'x.jpg'], '.png'), (['a', 'x.png', '--passes', '0'], '--passes'), (['a', 'x.png', '--size', '9000x9000'], '--size'), (['a', 'x.png', '--lens', '-1'], 'negative')):
            r = run(*args, DECK='/nowhere.html')
            self.assertEqual(r.returncode, 2, args)
            self.assertIn(word, r.stderr)


@unittest.skipUnless(os.environ.get('DECK'), 'needs DECK, a built show')
class Poster(unittest.TestCase):
    def test_poster_keeps_the_tone_and_adds_shadows(self):
        with tempfile.TemporaryDirectory() as d:
            live, poster = f'{d}/live.png', f'{d}/poster.png'
            for out, extra in ((live, ['--plain']), (poster, ['--passes', '16'])):
                r = run('desk', out, '--size', '960x540', *extra)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            a, b = (Image.open(p).convert('L') for p in (live, poster))
            self.assertLess(abs(ImageStat.Stat(a).mean[0] - ImageStat.Stat(b).mean[0]), 20)
            self.assertGreater(ImageStat.Stat(ImageChops.difference(a, b)).mean[0], 0.3)

    def test_unknown_scene(self):
        r = run('nope', 'x.png')
        self.assertEqual(r.returncode, 1)
        self.assertIn('no such place', r.stderr)


if __name__ == '__main__':
    unittest.main()
