# Deck checks

Run these commands from this directory. Activate a Python environment with Playwright, its Chromium browser and Pillow. Use the same shell for the setup and commands below.

```sh
export DECK=/abs/path/index.html
PY=$(command -v python3)
```

## One verdict

```sh
"$PY" -IB check.py           # gaps, contrast, seams, motion, one-second holds, shader warm-up and media scan
"$PY" -IB check.py --stage   # also sample lighting, test ten sizes, use three-second holds and measure cold playback at DPR 2
```

Exit 0 means the selected checks passed, 1 means a failure, 2 means incomplete coverage or invalid input, and 3 requires review (motion, media or an inconclusive timing measurement). A failure takes precedence over incomplete results, which take precedence over review. Inspect flagged images and note intentional events by scene and time. The media scan covers common image and video data URLs. Inspect the bundler inputs too, since binary modules can hide the media type. Run `check.py` directly so each child can acquire the right capture slot. Building audience copies is a [separate step](../../references/finishing.md).

Contrast is a diagnostic. In the current starter it compares glyph interiors with the same pixels behind them, using linear RGB. Old engines without glyph meshes get a labelled whole-box estimate. By default the check samples the settled frame. `--stage` checks text at DPR 2 and samples fully revealed labels at ¼, ½ and ¾ of each beat up to the next automatic start. Inspect brief flashes and fades in motion separately. `STRICT=1` makes timing changes fail `frozen.py`, motion flags fail `dyn.py`, and intervals over 50 ms affect the exit code of `live.py`.

## Individual checks

These examples use the starter's scene IDs. Replace them for your own show. Beat numbers start at zero.

```sh
./slot.sh "$PY" -IB shoot.py --no-captions morning:0 desk:1 desk:2 evening:1 --sheet review
./slot.sh "$PY" -IB shoot.py desk:0:0.15 desk:1:30 trans:desk:0.5 --sheet name --dpr 2
DPR=2 ONLY=morning,desk ./slot.sh "$PY" -IB gaps.py       # overlap or less than 8 px
DPR=2 SAMPLE_LIGHT=1 ./slot.sh "$PY" -IB contrast.py
FPS=15 ./slot.sh "$PY" -IB dyn.py morning desk            # flicker, spikes, seams in motion
./slot.sh "$PY" -IB cost.py desk:0 desk:2 --objects       # ms, draw calls and costly objects
```

Payload search before a merge or showing (every hit must be a font or a runtime texture):

```sh
grep -oE 'data:(image/(png|jpeg|webp|gif|avif)|video/[a-z0-9]+)' /abs/path/index.html | sort | uniq -c
```

`dyn.py` renders on the GPU on macOS and in software elsewhere; set `ANGLE` to change the backend. Judge its flags against a run on the previous build: only new or larger ones belong to your change. It looks at a small copy of the frame and does not see shimmer of fine textures; `shimmer.py` does (`DECK=… ./slot.sh "$PY" -IB shimmer.py [id …]`, full size, tiny camera steps).

Transitions and screens. These commands report problems via their exit status. Inspect the seam and screen images in `$SHOTS`, including the middle of each seam.

```sh
./slot.sh "$PY" -IB seam.py       # is p = 0 the last frame of A and p = 1 the first of B; is a match seam really equal
HOLD=1 ./slot.sh "$PY" -IB jolts.py   # the running show frame by frame: jumps and frozen moments; again with HOLD=3
./slot.sh "$PY" -IB screens.py    # ten window sizes on the go: 4:3, 16:10, 21:9, a phone, a 4K projector
```

Speed checks. They open the deck without `?headless`, click `ArrowRight` like a presenter and default to `DPR=2`. Run a measurement through `quiet.sh` and any other capture through `slot.sh`: browsers running side by side spoil each other's numbers. What the results mean: [playback speed](../../references/playback-speed.md).

```sh
COLD=1 CONTROL=1 ./quiet.sh "$PY" -IB live.py   # tick intervals per scene and transition, pauses, shaders built on stage
COLD=1 ./quiet.sh "$PY" -IB load.py                 # loading by stage
./slot.sh "$PY" -IB shaders.py                      # poses the warm-up missed
COLD=1 ./quiet.sh "$PY" -IB stall.py desk 2     # browser trace around one pause
./quiet.sh "$PY" -IB usage.py                   # video card, processor, frames a second: in motion and at rest
```

`live.py` on a busy computer says so in its last line: good numbers still count, bad ones do not. A long show: measure it in parts, `live.py 0 14`, `live.py 15 29`. `dyn.py` flags a jump that is meant (a lamp goes on): name it, `OK=night:3`; a `seam` flag next to a match is often only fading text, `seam.py` decides.

`COLD=1` imitates the first launch on another computer, `QS='?name=value'` passes a query string, `CONTROL=1` runs an empty page alongside to separate the computer's own pauses.

Sound checks, for a deck wired with [scene-sound.js](../../assets/scene-sound.js). What to do with the results: [sound](../../references/sound.md).

```sh
"$PY" -IB mix.py                       # needs ffmpeg: loudness of every beat, errors in the cue table
./slot.sh "$PY" -IB sound.py     # clicks through live: every cue on its second of the picture; hurried click, back, mute
"$PY" -IB shoot.py $("$PY" -IB sound.py --frames)   # one frame per cue: is the cause of the sound visible?
```

Finishing checks. When and why: [finishing](../../references/finishing.md). Each exits with 1 when something is flagged.

```sh
STRICT=1 BEFORE=/abs/old.html OWN=desk ./slot.sh "$PY" -IB frozen.py /abs/sheet.jpg    # words, order, clicks, notes untouched; what looks different
PUBLIC=/abs/public.html PRIVATE='name' ./slot.sh "$PY" -IB public.py        # DECK is the working copy: do its notes survive in the public file?
PUBLIC=/abs/public.html ./slot.sh "$PY" -IB spare.py --release            # check both copies and write both spares in one run
NOTES=1 ./slot.sh "$PY" -IB spare.py /abs/spare-presenter.html
DECK=/abs/public.html NOTES=0 ./slot.sh "$PY" -IB spare.py /abs/spare-public.html
DECK=/abs/public.html NOTES=0 "$PY" -IB spare.py --check /abs/spare-public.html
FLAT=/abs/flat.html ./slot.sh "$PY" -IB flat.py                             # a hand-made flat deck against the show
```

Output goes to `$SHOTS` (default `shots/` next to the build). Runs longer than ~2 min go in the background.

## Test API the deck must expose

The page loads with `?headless`, sets `window.ready = true` (or `window.bootError`) and draws into `<canvas id="stage">`. `window.__deck.test` provides:

| Method | Returns / does |
|---|---|
| `list()` | Each scene has `id, beats, durs[], next[], starts[], click[], enterWith, tdur, title` and optional `holds[]`. When `next[b]` is true the next beat or scene runs automatically. Its required `starts[b]` is the interval in seconds from the start of beat `b`. |
| `seek(id, beat, tb, {early, follow, past, starts})` | Renders `tb` seconds into the beat. Here `starts` gives absolute beat start times on this scene's clock. `past` is the previous scene's final beat age on departure. Use `follow: true` to advance through automatic steps. |
| `trans(id, p, {left, starts, outgoingPast})` | Renders the transition into `id` at progress `p` ∈ [0, 1]. The incoming clock runs unless the seam is a match. Supply the outgoing scene's final beat age, absolute beat starts and previous-scene age respectively. |
| `maxCanvas` | Maximum width of the 16∶9 frame in pixels. Screen checks assume 2880 for older builds. |
| `boxes()` | Screen boxes of visible text blocks `{x, y, w, h, text}` for gaps and contrast. |
| `notes()` | `{id: [note of every beat]}`, for the finishing checks. Only a presenter spare of an older show works without it. |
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
