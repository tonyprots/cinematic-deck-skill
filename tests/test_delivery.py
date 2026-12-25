"""Delivery checks without Chromium. Set MODULES to a local node_modules for the starter test."""
import hashlib
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(os.environ.get('SKILL_DIR', Path(__file__).resolve().parents[1] / 'skills/cinematic-deck')).resolve()
CHECKS = ROOT / 'scripts/deck-checks'
with patch.dict(os.environ, DECK='unused.html'), patch.object(sys, 'path', list(sys.path)), patch.dict(sys.modules):
    check = runpy.run_path(str(CHECKS / 'public.py'))['check']


def show(notes):
    return [{'id': 'a', 'title': 'Title', 'beats': 1, 'says': [['Hello']]}], notes, {'errors': [], 'requests': []}


class Delivery(unittest.TestCase):
    def test_check_full_map_even_when_the_show_has_no_notes(self):
        clean = show({})
        self.assertFalse(check(clean, clean, ''))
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
            # Substitute the browser process only. Keep both real esbuild runs and check the handoff order.
            runner = project / 'fake python'
            runner.write_text("""#!/bin/bash
printf '%s %s %s %s\\n' "${2##*/}" "${DECK##*/}" "${PUBLIC##*/}" "${3##*/}" >> calls
""")
            runner.chmod(0o755)
            subprocess.run([project / 'release.sh'], env=dict(env, PY=str(runner)), check=True)
            self.assertEqual([line.split() for line in (project / 'calls').read_text().splitlines()], [
                ['public.py', 'index.html', 'public.html'],
                ['spare.py', 'index.html', 'spare-presenter.html'],
                ['spare.py', 'public.html', 'spare-public.html'],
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
