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

`dyn.py` renders on the GPU on macOS and in software elsewhere; set `ANGLE` to change the backend. Judge its flags against a run on the previous build: only new or larger ones belong to your change.

Output goes to `$SHOTS` (default `shots/` next to the build). Runs longer than ~2 min go in the background.

## Test API the deck must expose

The page loads with `?headless`, sets `window.ready = true` (or `window.bootError`) and draws into `<canvas id="stage">`. `window.__deck.test` provides:

| Method | Returns / does |
|---|---|
| `list()` | `[{id, beats, durs[], next[], enterWith, tdur, title}]` |
| `seek(id, beat, tb, {early})` | Renders scene `id` at beat `beat`, `tb` seconds into the beat. It must reproduce the **live** pose; no shortcut branches. |
| `trans(id, p)` | Renders the transition into `id` at progress `p` ∈ [0, 1]. |
| `boxes()` | Screen boxes of visible text blocks `{x, y, w, h, text}` for gaps and contrast. |
| `perf(id, frames)` | Mean ms per frame. |
| `renderer`, `scene(id)` | The `WebGLRenderer` and the built `THREE.Scene`, for `cost.py`. Without `scene`, pass `SCENE='<JS expression of id>'`. |

Capture pixels with `stage.toDataURL()`, not `page.screenshot`.
