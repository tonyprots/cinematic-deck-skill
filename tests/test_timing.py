"""Replay invariants shared by film.py and jolts.py. No browser required."""
import importlib.util
import os
from pathlib import Path
import unittest
from unittest.mock import patch


ROOT = Path(os.environ.get('SKILL_DIR', Path(__file__).resolve().parents[1] / 'skills/cinematic-deck'))
spec = importlib.util.spec_from_file_location('deck_timing', ROOT / 'scripts/deck-checks/_deck.py')
deck = importlib.util.module_from_spec(spec)
with patch.dict(os.environ, DECK='unused.html'):
    spec.loader.exec_module(deck)


def scene(name, **options):
    return dict({'id': name, 'beats': 1, 'enterWith': 'dive', 'tdur': 1.25,
                 'durs': [2], 'next': [False], 'starts': [2.5]}, **options)


class Timing(unittest.TestCase):
    def test_desk_clock_runs_through_the_seam(self):
        desk = scene('desk', beats=3, durs=[1.2, 2.4, 1.8], starts=[.72, 2.9, 2.3],
                     next=[True, False, False])
        plan = deck.plan([scene('morning'), desk, scene('evening')], hold=1)
        states = [state(0) for duration, state in plan if duration > 0]
        self.assertEqual(states[2]['b'], 1)
        self.assertAlmostEqual(states[2]['t'], .53)
        self.assertAlmostEqual(states[3]['starts'][2], .72 + 2.4 + 1)
        self.assertEqual(states[4]['starts'], states[3]['starts'])
        self.assertEqual(states[4]['outgoingPast'], states[2]['past'])
        self.assertAlmostEqual(states[4]['past'], 1.8 + 1)

    def test_match_freezes_time_and_authored_waits_override_default(self):
        for hold in (1, 3):
            plan = deck.plan([scene('a', holds=[.75]), scene('b', enterWith='match', tdur=.4),
                              scene('c', enterWith='cut', tdur=0)], hold=hold, end=2)
            self.assertEqual([d for d, _ in plan], [2.75, .4, 2 + hold, 4])
            self.assertEqual(plan[2][1](0)['t'], 0)
            self.assertEqual(plan[3][1](0)['past'], 2 + hold)

    def test_flow_cannot_leave_before_its_own_entrance_ends(self):
        short = scene('b', durs=[.4], next=[True], starts=[.45])
        plan = deck.plan([scene('a'), short, scene('c')], hold=3)
        incoming = next(state(0) for _, state in plan if state(0)['id'] == 'c')
        self.assertEqual(incoming['past'], 1.25)

    def test_fractional_frame_at_a_seam_is_not_rounded_away(self):
        # 1.25 seconds covers 37.5 frames at 30 Hz. Frame 38 keeps the half-frame of elapsed time.
        plan = deck.plan([scene('a'), scene('b')], hold=1)
        shots = list(deck.frames(plan, 30))
        self.assertAlmostEqual(shots[90 + 37]['p'], 37 / 37.5)
        self.assertAlmostEqual(shots[90 + 38]['t'], 38 / 30)

    def test_reject_mismatched_canvas_before_encoding(self):
        deck.check_canvas((1920, 1080), [1920, 1080])
        with self.assertRaisesRegex(ValueError, '3840x2160.*2880x1620'):
            deck.check_canvas((3840, 2160), [2880, 1620])


if __name__ == '__main__':
    unittest.main()
