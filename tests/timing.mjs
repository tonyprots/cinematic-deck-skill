import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

// The starter supplies type=module only after installation. Keep these tests runnable on plain Node 18.
const dir = process.env.SKILL_DIR ? pathToFileURL(process.env.SKILL_DIR + '/') : new URL('../skills/cinematic-deck/', import.meta.url);
const source = readFileSync(new URL('assets/show-clock.js', dir));
const { Clock } = await import('data:text/javascript;base64,' + source.toString('base64'));

test('desk enters on the same beat in live playback and in an arbitrary captured frame', () => {
  const scene = { beats: [{ dur: 1.2 }, { dur: 2.4 }, { dur: 1.8, click: true }] };
  const live = new Clock(scene), capture = new Clock(scene);
  for (let frame = 1; frame <= 75; frame++) {
    live.advance(1 / 60, true);
    capture.reset();
    capture.advance(frame / 60, true);
    assert.equal(live.beat, capture.beat);
    assert.ok(Math.abs(live.at(live.beat) - capture.at(capture.beat)) < 1e-8);
  }
  assert.equal(live.beat, 1);
  assert.ok(Math.abs(live.at(1) - .53) < 1e-8);
  live.advance(4);
  assert.equal(live.beat, 1);
  assert.equal(live.remaining(false, 3, true), null);
});

test('a late frame preserves chained starts and stops at the next click', () => {
  const clock = new Clock({ beats: [{ dur: 1 }, { dur: 1.8, click: true }, { dur: 3.2, gap: -.3 }, { dur: 2.2, full: true }] });
  clock.advance(5);
  clock.begin(1);
  clock.advance(4.25);
  assert.equal(clock.beat, 3);
  assert.ok(Math.abs(clock.at(3) - .27) < 1e-8);
  assert.equal(clock.at(0), 9.25);
});

test('reduced motion gives each finished pose its own reading time after the fade', () => {
  const clock = new Clock({ beats: [{ dur: 1 }, { dur: 1, click: true, hold: .75 }] });
  clock.complete(0, true);
  clock.advance(.9, true);
  assert.equal(clock.remaining(true, 3, true), 3);
  clock.advance(3);
  assert.equal(clock.remaining(true, 3, true), 0);
  clock.complete(1, true);
  assert.equal(clock.remaining(true, 3, false), .75);
  clock.advance(.75);
  assert.equal(clock.remaining(true, 3, false), 0);
});

test('flow waits for a reduced pose, while Back stays on the previous scene', () => {
  const clock = new Clock({ beats: [{ dur: 2 }], flow: true, gap: .5 });
  clock.advance(2);
  assert.equal(clock.remaining(false, 3, true), .5);
  clock.complete(0, true);
  assert.equal(clock.remaining(false, 3, true), 3);
  clock.complete(0);
  assert.equal(clock.remaining(false, 3, true), null);
});
