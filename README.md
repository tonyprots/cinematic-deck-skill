<div align="center">

# cinematic-deck: cinematic three.js presentations for Claude Code and Codex

**An agent skill that turns a talk or a slide deck into an interactive cinematic presentation: procedural 3D worlds, long camera moves, staged reveals and material transitions, all in one offline HTML file.**

Written in code, not generated: every surface, light and camera move is authored in three.js/WebGL.
The skill directs the agent from a storyboard to a reference scene to a rehearsed, checked show.

[![Claude Code](https://img.shields.io/badge/Claude_Code-skill-B4462A)](#quick-start)
[![Codex](https://img.shields.io/badge/Codex-skill-B4462A)](#quick-start)
[![Release](https://img.shields.io/github/v/release/tonyprots/cinematic-deck-skill?label=release&color=B4462A)](https://github.com/tonyprots/cinematic-deck-skill/releases/latest)
[![MIT](https://img.shields.io/badge/license-MIT-1E1C1A)](LICENSE)

<img src="docs/media/preview.jpg" width="880" alt="Six frames from a procedural presentation made with the skill: a lens over a copper plate, a lapping machine, a wave tank with breakwaters, a harbour town at dusk, a solar sail against the Sun and a night sky">

<sub><a href="#quick-start">Quick start</a> · <a href="#how-the-skill-works">How it works</a> · <a href="#production-gates">Production gates</a> · <a href="#whats-inside">What's inside</a> · <a href="#limitations">Limitations</a> · <a href="#по-русски">По-русски</a></sub>

</div>

## Quick start

Install the skill with the [skills CLI](https://github.com/vercel-labs/skills) and pick your agent (Node.js and npm required):

```bash
npx skills add tonyprots/cinematic-deck-skill --skill cinematic-deck
```

Then ask the agent:

> Use cinematic-deck. Turn my 12-slide product launch deck (deck/index.html) into a cinematic
> presentation with long camera moves, in the spirit of The Last Boring Slide. Start with the storyboard.

What you get, in order:

1. **A storyboard sheet**: one card per stop with the on-screen text, the visible action, the transition and a 2D sketch. You approve the scene list here, while changes are cheap.
2. **A reference scene** at final quality: shader environment, real light, materials, an event in the middle of the camera move. It sets the bar for every other scene.
3. **The full show** as one offline HTML file: keyboard and touch navigation, speaker notes, reduced-motion path, a visible `scene.beat` frame number for feedback, thematic favicon.

For an ordinary business deck use a slide skill such as [html-deck](https://github.com/tonyprots/html-deck-skill). This skill is for a keynote where the picture carries the argument.

## How the skill works

- **A change the audience can witness.** Every scene is written as `first image → visible action → inference the audience can now make → object handed to the next scene`. A slide's claim becomes a physical event: a wave meets two breakwaters, a sail casts a shadow on a star.
- **Procedural by default.** Subjects, surfaces, light, atmosphere and motion are code. No image generation, stock photos or baked video unless you ask for them. Fonts and runtime-generated textures are fine.
- **Detail budgeted by shot size.** Silhouette for recognition, construction and contact at working distance, tool marks and changing highlights in macro. Seeded noise and screen-space derivatives keep fine detail from shimmering.
- **Long takes with an event in the middle.** The skill covers camera rails, push-ins and pullbacks, crossing a waterline, scale changes and material transitions that carry the previous frame into the next prop.
- **Rehearsal, not guesswork.** Capture every beat and seam, inspect contact sheets, measure text gaps and contrast, run a frame-by-frame motion check for flicker and seam jumps.

## Production gates

The gates come from a real production: a 21-slide strategy deck rebuilt as 19 procedural scenes over seven feedback rounds. About 120 defects traced back to eleven causes. Each gate prevents one class of them.

| Gate | Prevents |
|---|---|
| Storyboard in 2D before any 3D | Rough 3D animatics that turn into primitive scenes; polishing scenes that later get cut |
| First 3D scene is the reference, at final quality | Showing "white studio + low-poly primitives" and rebuilding twice |
| No primitive showings, interim included | Bare boxes and spheres on a plain background |
| Beats autoplay; the key number is on the first frame | Wasted clicks, empty first frames, "show it immediately" in every round |
| Text is a sharp screen-space layer | Blurry, tiny, overlapping, jittering or white-on-white captions |
| Every stop changes something; metaphors read without captions | Duplicates, misread metaphors, objects passing through each other |
| Every seam has an owner and a frame contract | Missing transitions, page flips, jumps, white flashes |
| Motion check from the first build | Flicker on floors, monitors and metal that static screenshots never show |
| Spend tokens where the picture is | Reading 100 KB assets, re-reading references, parallel helpers before the kit exists |

The full reasoning is in [production-lessons.md](skills/cinematic-deck/references/production-lessons.md).

## What's inside

| Path | Contents |
|---|---|
| [`SKILL.md`](skills/cinematic-deck/SKILL.md) | The method: score, worlds in code, building, gates, rehearsal |
| [`references/`](skills/cinematic-deck/references) | Staging and rendering, directing a long take, production budget, production lessons, a scene-by-scene study of The Last Boring Slide and its shot breakdown |
| [`assets/`](skills/cinematic-deck/assets) | Runnable WebGL studies: optics, ocean and cosmos worlds, a water column, an orbit world, a replication field, camera rail, material cut, aperture pass, engraving |
| [`scripts/rehearse.py`](skills/cinematic-deck/scripts/rehearse.py) | Captures every stop and seam of a show through a small capture contract |
| [`scripts/deck-checks/`](skills/cinematic-deck/scripts/deck-checks) | Contact sheets, text gaps, contrast and a frame-by-frame motion check |
| [`scripts/score-profile.py`](skills/cinematic-deck/scripts/score-profile.py), [`take.py`](skills/cinematic-deck/scripts/take.py) | Timing profile of a show, long-take study |
| [`scripts/render-iris.py`](skills/cinematic-deck/scripts/render-iris.py) | Optional Blender render of an iris transition |

The asset studies are meant to be run, not read: include one locally, create a canvas and call its factory, e.g. `makeOcean(canvas)("basin", 13.4, w, h)`.

## Requirements

- An agent that reads skills: Claude Code, Codex or any agent with skill support.
- A Chromium-based browser with WebGL 2 to view the show.
- For the capture and check scripts: Python 3.9+, [Playwright](https://playwright.dev/python/) with Chromium, and Pillow for the contrast check.
- Blender only for `render-iris.py`.

## Limitations

- This is a heavy, multi-hour job, not a quick slide export. A 10–20 minute show takes several feedback rounds.
- The quality bar depends on the model and its WebGL skill. The gates block the known failure modes, but judging a picture still needs a human.
- The checks assume the deck exposes a small test API (`window.__deck.test`: `list`, `seek`, `trans`, `boxes`, `perf`); see [the checks README](skills/cinematic-deck/scripts/deck-checks/README.md). `rehearse.py` uses its own contract, described in [stagecraft.md](skills/cinematic-deck/references/stagecraft.md#capture-contract).
- Performance is measured headless. Test on the presenting laptop before the talk.
- The Last Boring Slide is someone else's published work. The skill contains a written analysis of it, not its code or assets.

## По-русски

**cinematic-deck** — скилл для Claude Code и Codex, который превращает доклад или деку в интерактивную кинематографичную презентацию на three.js. Миры, свет и пролёты камеры пишутся кодом, результат — один офлайн-HTML. Работа идёт по шагам. Сначала раскадровка в 2D, на ней утверждается список сцен. Потом эталонная сцена в финальном качестве. Потом остальная дека с проверками текста, контраста и мерцания в движении. Правила работы выведены из настоящего проекта: 19 сцен и семь раундов правок. Установка: `npx skills add tonyprots/cinematic-deck-skill --skill cinematic-deck`.

## License

[MIT](LICENSE) © 2026 Anton Protsenko
