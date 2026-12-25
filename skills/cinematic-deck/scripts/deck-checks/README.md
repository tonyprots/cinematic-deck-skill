# Deck checks

Checks used on a real production, with project paths removed. Run them with Python and Playwright (here `~/.venvs/playwright`; any environment with `playwright` and `Pillow` works), and always pass an absolute `DECK` in the same command:

```sh
DECK=/abs/path/index.html ~/.venvs/playwright/bin/python -I shoot.py id:0:0.15 id:1:30 trans:id:0.5 --sheet name --dpr 2
DECK=/abs/path/index.html ONLY=id,id ~/.venvs/playwright/bin/python -I gaps.py       # text blocks closer than 8 px or overlapping
DECK=/abs/path/index.html ONLY=id,id ~/.venvs/playwright/bin/python -I contrast.py   # WCAG ratio under each text block
DECK=/abs/path/index.html FPS=15 ~/.venvs/playwright/bin/python -I dyn.py id id      # flicker, spikes, seams in motion
DECK=/abs/path/index.html ~/.venvs/playwright/bin/python -I cost.py id:0 id:2 --objects    # ms, draw calls and the objects that cost most
```

Payload search before a merge or showing (every hit must be a font or a runtime texture):

```sh
grep -oE 'data:(image/(png|jpeg|webp|gif|avif)|video/[a-z0-9]+)' /abs/path/index.html | sort | uniq -c
```

`dyn.py` renders on the GPU on macOS and in software elsewhere; set `ANGLE` to change the backend. Judge its flags against a run on the previous build: only new or larger ones belong to your change. It looks at a small copy of the frame and does not see shimmer of fine textures; `shimmer.py` does (`DECK=… ./slot.sh $PY shimmer.py [id …]`, full size, tiny camera steps).

Transitions and screens. Each prints flags, exits with 1 when there are any and leaves sheets in `$SHOTS`; look at them, the middle of a seam has no number.

```sh
DECK=/abs/path/index.html ./slot.sh $PY seam.py [id ...]       # is p = 0 the last frame of A and p = 1 the first of B; is a match seam really equal
DECK=/abs/path/index.html HOLD=1 ./slot.sh $PY jolts.py [first] [last]   # the running show frame by frame: jumps and frozen moments; again with HOLD=3
DECK=/abs/path/index.html ./slot.sh $PY screens.py [id ...]    # ten window sizes on the go: 4:3, 16:10, 21:9, a phone, a 4K projector
```

Speed checks. They open the deck without `?headless`, click `ArrowRight` like a presenter and default to `DPR=2`. Run a measurement through `quiet.sh` and any other capture through `slot.sh`: browsers running side by side spoil each other's numbers. What the results mean: [playback speed](../../references/playback-speed.md).

```sh
export DECK=/abs/path/index.html; PY="$HOME/.venvs/playwright/bin/python -I"
COLD=1 CONTROL=1 ./quiet.sh $PY live.py 0 4   # tick intervals per scene and transition, pauses, shaders built on stage
COLD=1 ./quiet.sh $PY load.py                 # loading by stage
./slot.sh $PY shaders.py                      # poses the warm-up missed
COLD=1 ./quiet.sh $PY stall.py scene-id 2     # browser trace around one pause
./quiet.sh $PY usage.py 0 3                   # video card, processor, frames a second: in motion and at rest
```

`live.py` on a busy computer says so in its last line: good numbers still count, bad ones do not. A long show: measure it in parts, `live.py 0 14`, `live.py 15 29`. `dyn.py` flags a jump that is meant (a lamp goes on): name it, `OK=night:3`; a `seam` flag next to a match is often only fading text, `seam.py` decides.

`COLD=1` imitates the first launch on another computer, `QS='?name=value'` passes a query string, `CONTROL=1` runs an empty page alongside to separate the computer's own pauses.

Sound checks, for a deck wired with [scene-sound.js](../../assets/scene-sound.js). What to do with the results: [sound](../../references/sound.md).

```sh
$PY mix.py                       # needs ffmpeg: loudness of every beat, errors in the cue table
./slot.sh $PY sound.py [0 4]     # clicks through live: every cue on its second of the picture; hurried click, back, mute
$PY shoot.py $($PY sound.py --frames)   # one frame per cue: is the cause of the sound visible?
```

Finishing checks. When and why: [finishing](../../references/finishing.md). Each exits with 1 when something is flagged.

```sh
BEFORE=/abs/old.html OWN=id ./slot.sh $PY frozen.py /abs/sheet.jpg    # words, order, clicks, notes untouched; what looks different
PUBLIC=/abs/public.html PRIVATE='name' ./slot.sh $PY public.py        # DECK is the working copy: do its notes survive in the public file?
./slot.sh $PY spare.py /abs/spare.html                                # a still per stop in one file; --check: is it from this build?
FLAT=/abs/flat.html ./slot.sh $PY flat.py                             # a hand-made flat deck against the show
```

Output goes to `$SHOTS` (default `shots/` next to the build). Runs longer than ~2 min go in the background.

## Test API the deck must expose

The page loads with `?headless`, sets `window.ready = true` (or `window.bootError`) and draws into `<canvas id="stage">`. `window.__deck.test` provides:

| Method | Returns / does |
|---|---|
| `list()` | `[{id, beats, durs[], next[], click[], enterWith, tdur, title}]`; `next[b]` is true when beat `b + 1` starts by itself; optional `starts[b]`: how many seconds after beat `b` it does |
| `seek(id, beat, tb, {early})` | Renders scene `id` at beat `beat`, `tb` seconds into the beat. It must reproduce the **live** pose; no shortcut branches. |
| `trans(id, p)` | Renders the transition into `id` at progress `p` ∈ [0, 1]. |
| `boxes()` | Screen boxes of visible text blocks `{x, y, w, h, text}` for gaps and contrast. |
| `notes()` | `{id: [note of every beat]}`, for the finishing checks. |
| `perf(id, frames)` | Mean ms per frame. |
| `renderer`, `scene(id)` | The `WebGLRenderer` and the built `THREE.Scene`, for `cost.py`. Without `scene`, pass `SCENE='<JS expression of id>'`. |
| `warm()` | Runs the warm-up in test mode, for `shaders.py`. |
| `cues()`, `cueProblems()` | `sound.list(scenes)` and `sound.problems(scenes)` with `scenes = [{id, beats: [{dur}]}]`, for the sound checks. |

The speed checks also need the live part of `window.__deck`:

| Member | Returns / does |
|---|---|
| `info()` | `{index, id, beat, beats, moving, rest, t}`: `t` is the seconds into the beat, `moving` during a transition, `rest` when the beat has finished and nothing chains on. |
| `jump(k, beat, complete)` | Goes to scene number `k`; `complete` shows the beat finished. |
| `next()`, `sound` | One click forward; the object returned by `createSound()`, for the sound checks. |
| `quality`, `drawn` | Current quality level; how many frames were drawn so far. |
| `warmLog` | The object returned by `warmShow()`, for `load.py`. |

Capture pixels with `stage.toDataURL()`, not `page.screenshot`.
