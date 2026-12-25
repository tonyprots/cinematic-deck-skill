# Playback speed

Why a finished show stutters and how to prove it no longer does. The code is [smooth-show.js](../assets/smooth-show.js): four independent parts without imports. Read this when wiring them, or when someone says "it lags".

## Find the cause first

| What the presenter sees | Usual cause | Part or fix |
|---|---|---|
| Fine on the laptop, stutters on a 4K screen; lowering the quality does nothing | The quality level is applied before the width ceiling | `createQuality`, `fitSize` |
| A pause of 0.5-2 s at the first entry or when a lamp switches on, never the second time | Shaders are built during the show | `warmShow` |
| Every transition drops frames | Two full scenes are drawn, one of them covered | `createSeams` |
| Fan noise and heat while the presenter just talks | 60 frames a second on a finished slide | `createPace` |
| One scene is slow at rest | Something the frame does not show | see "Hidden cost" |
| Random pauses in every scene | Another browser, a call, a render in the background | `quiet.sh`, `CONTROL=1` |

## Rules

**Size.** Ceiling first, level second. On a 3840 px canvas with a 1920 px ceiling, `3840 * 0.62` is still above the ceiling, so with the wrong order every level draws the same picture. Keep two ceilings: the canvas (text) follows the screen up to 2880 px, the 3D picture stays at 1920 px or less and is stretched by the last pass. Take a level per scene, remember it, change it only at rest, and keep the buffers of each level: rebuilding them is itself a pause.

**Display rate.** Measure it with `displayPeriod()` before the show. A 4K projector on an old cable runs at 30 Hz, and its normal 33 ms must not count as a slow video card.

**Warm-up.** Draw into the show's own buffers. Drivers build a pipeline for a colour format, depth and sample count; a small stand-in buffer warms the wrong one and everything is built again on stage. Hand all programs over with `compile` first (they build in parallel), then draw each object once per combination of lamps. Step through beats by 0.25 s: a lamp made visible in the middle of a beat changes every lit material in the scene.

**Transitions.** `see(p, aspect)` tells which scene is in the frame; take it from the numbers of the transition shader and add a margin for blur. A hidden scene keeps its last picture. The less visible one is drawn into a smaller set. With `hold` the outgoing scene is frozen, so the incoming camera must stand still until the seam ends, otherwise edges double.

**Pace.** Full rate in motion, 30 at rest, 10 where only grain moves, 0 when the screen is blacked out or nobody has touched anything for five minutes. The last picture stays on the screen. Any input restores the full rate at the next tick. Do not slow down on loss of focus: the notes window may have it while the show is on the projector. Do not judge quality from intervals at a reduced rate (`pace.steady`).

**Hidden cost.** Look here before simplifying what the audience sees:
- a lamp with intensity 0 and `castShadow` still renders its shadow map: set `visible = false`, and include the switched-on state in the warm-up;
- geometry behind a wall or outside the frame still goes into shadow maps and into a mirror floor;
- a blur or glow pass of zero strength still runs;
- shadow maps can be refreshed every second frame when the lamp stands still.

## Wiring

```js
const quality = createQuality({ make: (w, h) => makeBuffers(w, h), drop: disposeBuffers });
const seams = createSeams({ render: drawSceneInto, targets: () => ({ a: quality.set.a, b: quality.set.b, lite: quality.lite.a }) });
const pace = createPace();

quality.frame = await displayPeriod();            // nothing is drawn yet
quality.resize(canvas.width, canvas.height);      // and on every resize
deck.warmLog = await warmShow({ renderer, scenes, seams: seamDraws, progress });

function frame(now) {
  requestAnimationFrame(frame);
  const ms = pace.tick(now, { moving: !!trans || !beatDone(), still: scene.still, hidden: fullyBlack, busy: quality.pending(scene.id) });
  if (!ms) return;
  if (!trans && pace.steady) { if (quality.adapt(ms, scene.id, beatDone())) pace.hold(); } else quality.calm();
  step(Math.min(ms / 1000, 0.05));                // after a sleep the interval is huge
  if (!trans) present(seams.still(scene));
  else { const { A, B } = seams.draw({ a: from, b: to, p, aspect, see: seam.see, hold: seam.hold }); present(blend(A, B, p)); }
}
```

`drawSceneInto(entry, target)` must take the size of its intermediate buffers from the set `target` belongs to. Call `quality.enter(id)` on entering a scene and `quality.enter(from, to)` when a transition starts. Call `pace.wake()` on any input. In `warmShow`, use `quality.each(...)` inside one scene's `draw`, so the memory of every level is allocated before the show.

## Prove it

Measure at device pixel ratio 2 with a cold shader cache, one run at a time. At ratio 1 or with a warm cache both main defects are invisible.

```sh
export DECK=/abs/path/index.html; PY="$HOME/.venvs/playwright/bin/python -I"
COLD=1 CONTROL=1 ./quiet.sh $PY live.py      # clicks through the show; 0 programs built, 0 ticks over 50 ms
./slot.sh $PY shaders.py                     # which pose the warm-up missed
COLD=1 ./quiet.sh $PY stall.py scene-id 2    # why one place pauses
./quiet.sh $PY usage.py                      # load in motion and at rest
COLD=1 ./quiet.sh $PY load.py                # what the warm-up costs, by stage
```

Compare with the previous build in the same minutes, not with numbers from yesterday. Give each part a switch while you measure, so a gain can be attributed.

Reference run: a five-scene test show with shadowed lamps, a mirror floor and a 60-tap lens pass, Apple M1, headless Chromium, canvas 2880 px, cold cache.

| | Without the module | With it |
|---|---|---|
| Longest pause | 1,400 ms | 33 ms |
| Pauses over 100 ms in one run | 6 | 0 |
| Mean tick inside transitions, the pause itself left out | 22-25 ms | 17 ms |
| Scenes drawn per transition frame | 2.0 | 1.0-1.4 |
| Overloaded card: 3D width after adapting | 1786 px, 31 ms | 1421 px, 20 ms |
| Frames a second on a finished slide | 60 | 30, still scenes 10 |
| Loading | 2.5 s | 4.5 s |

The warm-up is paid for in loading time; show a progress bar.
Load percentages of the video card understate the gain at rest, because the chip lowers its clock as well.
