"""Numerical and visual checks. No browser required."""
from contextlib import redirect_stdout
import io
import os
from pathlib import Path
import runpy
import sys
import unittest
from unittest.mock import MagicMock, patch

from PIL import Image


ROOT = Path(os.environ.get('SKILL_DIR', Path(__file__).resolve().parents[1] / 'skills/cinematic-deck'))
CHECKS = ROOT / 'scripts/deck-checks'
contrast = runpy.run_path(str(CHECKS / 'contrast.py'))
estimate = contrast['estimate']
flat = runpy.run_path(str(CHECKS / 'flat.py'))
numbers = flat['numbers']


class Contrast(unittest.TestCase):
    def test_motion_samples_stop_before_the_next_automatic_beat(self):
        scene = dict(beats=2, durs=[3, 1], starts=[2, 0], next=[True, False])
        self.assertEqual(list(contrast['samples'](scene, False)), [(0, None), (1, None)])
        self.assertEqual(list(contrast['samples'](scene, True)), [
            (0, None), (0, .5), (0, 1), (0, 1.5), (1, None), (1, .25), (1, .5), (1, .75)])

    def test_saturated_colors_on_white(self):
        for color, expected in (('#ff0000', 3.99848), ('#ff6600', 2.93602), ('#000000', 21)):
            image = Image.new('RGBA', (20, 5), 'white')
            image.paste(color, (0, 0, 10, 5))
            for paired in (True, False):
                self.assertAlmostEqual(estimate(image, paired), expected, places=4)

    def test_read_only_the_background_beneath_the_ink(self):
        image = Image.new('RGBA', (40, 4), 'white')
        image.paste((0, 0, 0, 0), (0, 0, 20, 4))
        image.paste('white', (0, 0, 4, 4))
        image.paste('black', (24, 0, 40, 4))
        self.assertEqual(estimate(image, True), 1)
        image.paste('black', (0, 0, 4, 4))
        image.paste((220, 220, 220, 128), (4, 0, 5, 4))
        self.assertEqual(estimate(image, True), 21)
        image.paste((0, 0, 0, 0), (0, 0, 4, 4))
        self.assertIsNone(estimate(image, True))


class Numbers(unittest.TestCase):
    def test_spacing_currency_and_decimal_separator(self):
        self.assertEqual(numbers('−1\u202f234,5 млн ₽'), numbers('-1 234.5 млн руб.'))
        self.assertEqual(numbers('$ 200'), numbers('200 USD'))
        self.assertEqual(numbers('10\n100'), ['10', '100'])

    def test_substitutions_change_the_sequence(self):
        for a, b in [('−12 %', '+12 %'), ('30%', '30'), ('3 млн ₽', '3 млрд ₽'),
                     ('5 кг', '5 г'), ('50 мс', '50 с'), ('2 ₽', '2 €'), ('45 minutes', '45 hours'),
                     ('5% / 10%', '10% / 5%'), ('3 / 3', '3')]:
            self.assertNotEqual(numbers(a), numbers(b), (a, b))

    def test_count_a_label_once_as_the_scene_builds_up(self):
        lines = flat['scene_lines']([['50%'], ['50%', '50%'], ['50%', '50%', '20%']])
        self.assertEqual(list(lines), ['50%', '50%', '20%'])


class Status(unittest.TestCase):
    """Simulate browser results so command exit codes can be tested without WebGL."""
    def test_verdict_prioritizes_errors_and_requires_coverage(self):
        verdict = runpy.run_path(str(CHECKS / 'check.py'))['verdict']
        for statuses, expected in (([], 2), ([0], 0), ([0, 3], 3), ([3, 0, 2], 2), ([3, 2, 1, 0], 1)):
            self.assertEqual(verdict(statuses), expected)

    def setUp(self):
        self.deck = MagicMock()
        self.page = MagicMock()
        self.deck.open_deck.return_value = (self.page, {'errors': [], 'requests': []})

    def status(self, name, **options):
        with patch.dict(sys.modules, {'_deck': self.deck, 'playwright.sync_api': MagicMock()}), \
                patch.dict(os.environ, {'ONLY': '', 'STRICT': '0', 'OWN': '', **options}), \
                patch.object(sys, 'argv', [name]), patch.object(sys, 'path', sys.path.copy()), \
                patch.object(sys, 'dont_write_bytecode', True), redirect_stdout(io.StringIO()), \
                self.assertRaises(SystemExit) as result:
            runpy.run_path(str(CHECKS / (name + '.py')), run_name='__main__')
        return result.exception.code

    def test_empty_and_unknown_selection_are_not_success(self):
        for name in ('contrast', 'gaps'):
            self.page.evaluate.return_value = []
            self.assertEqual(self.status(name), 2)
            self.page.evaluate.return_value = [{'id': 'a', 'beats': 1}]
            self.assertEqual(self.status(name, ONLY='a,b'), 2)

    def test_overlap_fails_but_eight_pixel_gap_passes(self):
        a = dict(x=0, y=0, w=100, h=20, text='a')
        for x, code in ((90, 1), (107, 1), (108, 0)):
            self.page.evaluate.side_effect = [[{'id': 'a', 'beats': 1}], [a, dict(a, x=x)]]
            self.assertEqual(self.status('gaps'), code)

    def test_shader_flags_and_empty_scan(self):
        for count, flags, code in ((0, [], 2), (1, ['program added'], 1), (1, [], 0)):
            self.page.evaluate.side_effect = [1, [{'id': 'a'}], (count, flags), 1]
            self.assertEqual(self.status('shaders', NOWARM='1'), code)

    def test_allowed_rewording_cannot_change_numbers(self):
        slide = dict(id='a', n=1, extra=False, differs='summary')
        self.deck.words.return_value = [dict(id='a', beats=1, says=[['Signed total −120 ₽']])]
        page = self.deck.launch.return_value.new_page.return_value
        for label, code in [('Result -120 RUB', 0), ('Result 120 ₽', 1), ('Result -120 ₽ and 20 ₽', 1)]:
            page.evaluate.return_value = [dict(slide, lines=[label])]
            self.assertEqual(self.status('flat', FLAT='unused.html'), code)

    def test_signs_stay_with_their_labels_when_the_number_sequence_is_identical(self):
        slide = dict(id='a', n=1, extra=False, differs=None)
        self.deck.words.return_value = [dict(id='a', beats=1, says=[['A −10%', 'B +10%']])]
        self.deck.plain.side_effect = lambda text: ' '.join(text.translate(str.maketrans('', '', '%+−-')).split())
        page = self.deck.launch.return_value.new_page.return_value
        for labels, code in [(['A -10%', 'B +10%'], 0), (['B -10%', 'A +10%'], 1)]:
            page.evaluate.return_value = [dict(slide, lines=labels)]
            self.assertEqual(self.status('flat', FLAT='unused.html'), code)

    def test_changes_to_timing_fail_only_in_strict_mode(self):
        # Both inputs have identical words and pixels.
        src = CHECKS / 'frozen.py'
        self.deck.DECK = src
        image = io.BytesIO()
        Image.new('RGB', (8, 8), 'white').save(image, format='PNG')
        self.deck.still.return_value = image.getvalue()
        self.page.evaluate.return_value = {'a': None}
        scene = dict(id='a', title='a', beats=1, click=[False], next=[False], notes=[],
                     enter=None, says=[['a']], durs=[1], starts=[1], tdur=0)
        for key, changed in [('durs', [2]), ('starts', [2]), ('tdur', .5), ('holds', [.1])]:
            for strict in (0, 1):
                self.deck.words.side_effect = [[scene], [dict(scene, **{key: changed})]]
                self.assertEqual(self.status('frozen', BEFORE=str(src), STRICT=str(strict)), strict)


if __name__ == '__main__':
    unittest.main()
