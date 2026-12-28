"""Delivery checks without Chromium. Set MODULES to a local node_modules for the starter test."""
from contextlib import redirect_stdout
import hashlib
import io
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch


ROOT = Path(os.environ.get('SKILL_DIR', Path(__file__).resolve().parents[1] / 'skills/cinematic-deck')).resolve()
CHECKS = ROOT / 'scripts/deck-checks'
with patch.dict(os.environ, DECK='unused.html'), patch.object(sys, 'path', list(sys.path)), patch.dict(sys.modules):
    spare = runpy.run_path(str(CHECKS / 'spare.py'))
    public = spare['public']
    check = public.check


def show(notes):
    return public.Copy([{'id': 'a', 'title': 'Title', 'beats': 1, 'says': [['Hello']]}], notes, {'errors': [], 'requests': []})


class Delivery(unittest.TestCase):
    def test_release_checks_both_inputs_before_writing_either_spare(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            jobs = {a: (root / f'{a}.html', root / f'spare-{a}.html') for a in ('presenter', 'public')}
            for source, _ in jobs.values():
                source.write_text('clean')
            def read(browser, source, audience, *, capture, notes_required):
                self.assertTrue(capture and notes_required)
                if reason == 'rebuilt' and audience == 'public':
                    jobs['presenter'][0].write_text('different build')
                copy = show({'a': ['Private note']} if audience == 'presenter' else {})
                copy.scenes[0].update(frames=[[0, 'AAAA']], notes=['Private note'])
                return copy._replace(meta=('en', 'Title', '', ''))
            for reason in ('private word', 'rebuilt', 'ok'):
                private = 'clean' if reason == 'private word' else ''
                with patch.object(public, 'read_copy', side_effect=read) as mock, patch.dict(os.environ, PRIVATE=private):
                    if reason == 'ok':
                        spare['build'](None, jobs)
                    else:
                        with self.assertRaises(SystemExit):
                            spare['build'](None, jobs)
                        self.assertFalse(any(out.exists() for _, out in jobs.values()))
                    self.assertEqual(mock.call_count, 2)
            for audience, (source, out) in jobs.items():
                data = out.read_text()
                self.assertEqual('Private note' in data, audience == 'presenter')
                spare['verify'](data, spare['fingerprint'](source), audience)

    def test_notes_may_be_missing_only_for_a_single_presenter_spare(self):
        rows = [{'id': 'a', 'title': 'Title', 'beats': 2, 'next': [False, False]}]
        def page(notes):
            def evaluate(js, args=None):
                if 'dataset.audience' in js: return [None, notes]
                if 'document.title' in js: return ['en', 'Title', '', '']
                if 'T.seek' in js: return {'says': [['One'], ['Two']], 'frames': [[0, 'AAAA'], [1, 'AAAA']]}
                return [dict(e) for e in rows] if 'test.list()' in js else notes
            return SimpleNamespace(evaluate=evaluate, close=lambda: None), {'errors': [], 'requests': []}
        with tempfile.TemporaryDirectory() as folder:
            source, other, out = (Path(folder) / f'{n}.html' for n in ('show', 'public', 'spare'))
            source.write_text('show')
            other.write_text('public')
            def build(notes, jobs):
                said = io.StringIO()
                with patch.object(public.D, 'open_deck', side_effect=lambda *a, **k: page(notes)), redirect_stdout(said):
                    spare['build'](None, jobs)
                return said.getvalue(), out.read_text()
            single = {'presenter': (source, out)}
            said, data = build(None, single)
            self.assertIn('no notes', said)
            self.assertNotIn('<aside>', data)
            # An empty scene or a gap in its list is not a note.
            for notes in ({'a': None}, {'a': [None, '']}):
                self.assertNotIn('<aside>', build(notes, single)[1])
            said, data = build({'a': [None, 'Private note']}, single)
            self.assertIn('do not send this file out', said)
            self.assertIn('<aside>Private note</aside>', data)
            for jobs in ({'public': (source, out)}, {**single, 'public': (other, Path(folder) / 'spare-public.html')}):
                with self.assertRaises(SystemExit) as stop:
                    build(None, jobs)
                self.assertIn('must expose', str(stop.exception))

    def test_check_full_map_even_when_the_show_has_no_notes(self):
        clean = show({})
        self.assertFalse(check(clean, clean, ''))
        different = show({})
        different.scenes[0]['next'] = [True]
        self.assertTrue(check(clean, different, ''))
        phrase = 'Please omit this detail today'
        for stale in ({'removed': [phrase]}, {'a': ['', phrase]}):
            self.assertTrue(check(clean, show(stale), ''))
            self.assertTrue(check(show(stale), clean, phrase))
        self.assertTrue(check(clean, clean, r'\u041A\u043E\u04341', private='Код1'))

    def test_spare_identity_and_notes(self):
        with tempfile.TemporaryDirectory() as folder:
            deck = Path(folder) / 'public.html'
            deck.write_bytes(b'public')
            fingerprint = hashlib.sha256(deck.read_bytes()).hexdigest()[:16]
            spare = deck.with_name('spare-public.html')
            for audience, aside, source, ok in [
                ('public', '', fingerprint, True), ('presenter', '', fingerprint, False),
                ('public', '<aside>Speaker only</aside>', fingerprint, False), ('public', '', 'old', False),
            ]:
                spare.write_text(f'<html data-show="{source}" data-audience="{audience}"><section data-scene="a">{aside}</section></html>')
                run = subprocess.run([sys.executable, '-I', '-B', CHECKS / 'spare.py', '--check', spare],
                                     env=dict(os.environ, NOTES='0', DECK=str(deck)), capture_output=True)
                self.assertEqual(run.returncode == 0, ok, run.stderr)

    @unittest.skipUnless(os.environ.get('MODULES'), 'set MODULES to run the offline starter build')
    def test_release_uses_checked_public_source_and_embeds_notices(self):
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder) / 'show & notes'
            env = dict(os.environ, MODULES=str(Path(os.environ['MODULES']).resolve()), DECK_SLOT_HELD='1')
            env.pop('CHECKS', None)
            subprocess.run(['bash', ROOT / 'scripts/new-show.sh', project], env=env, check=True)
            (project / 'src/notes.js').write_text("export const NOTES = {old:['Speaker-only marker']};")
            # Keep both real builds. A single browser process receives both sources.
            runner = project / 'fake python'
            runner.write_text("""#!/bin/bash
printf '%s %s %s %s\\n' "${2##*/}" "${DECK##*/}" "${PUBLIC##*/}" "${3##*/}" >> calls
""")
            runner.chmod(0o755)
            subprocess.run([project / 'release.sh'], env=dict(env, PY=str(runner)), check=True)
            self.assertEqual([line.split() for line in (project / 'calls').read_text().splitlines()], [
                ['spare.py', 'index.html', 'public.html', '--release'],
            ])
            for name in ('index', 'public'):
                text = (project / f'dist/{name}.html').read_text()
                self.assertEqual('Speaker-only marker' in text, name == 'index')
                for file in ('licenses/LICENSE-cinematic-deck', 'node_modules/three/LICENSE', 'licenses/LICENSE-scenewright'):
                    self.assertTrue((project / file).read_text().strip() in text, file)
            self.assertFalse(check(show({}), show({}), text))
            with (project / 'src/main.js').open('a') as f:
                f.write("\nimport { NOTES as direct } from './notes.js'; window.more = direct;\n")
            run = subprocess.run(['node', 'build.mjs'], cwd=project, env=dict(env, PUBLIC='1'), capture_output=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertIn(b'src/notes.js', run.stderr)


if __name__ == '__main__':
    unittest.main()
