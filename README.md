<div align="center">

# cinematic-deck

**Turn a talk or a slide deck into a cinematic presentation: procedural 3D worlds, long camera moves and staged reveals, written in three.js by your AI agent.**

An agent skill for **Claude Code**, **Codex** and any coding agent that can run a shell.
Storyboard first, one reference scene at final quality, then the whole show as a single offline HTML file,
checked for text, contrast, flicker and seams before you see it.

[![Claude Code](https://img.shields.io/badge/Claude_Code-skill-B4462A)](#install)
[![Codex](https://img.shields.io/badge/Codex-skill-B4462A)](#install)
[![Any agent](https://img.shields.io/badge/any_agent-SKILL.md-B4462A)](#install)
[![Release](https://img.shields.io/github/v/release/tonyprots/cinematic-deck-skill?label=release&color=B4462A)](https://github.com/tonyprots/cinematic-deck-skill/releases/latest)
[![MIT](https://img.shields.io/badge/licence-MIT-1E1C1A)](LICENSE)

<img src="docs/media/hero.webp" width="880" alt="cinematic-deck demo, a tour of the Solar System: the Sun, an astronaut at a space station, a rover and a helicopter on Mars, the rings of Saturn, a probe passing Neptune, and an old man at his desk with a brass orrery">

<sub>A tour of the Solar System made with this skill: six worlds, each handing the camera to the next. The clip above is sped up.
At normal speed: <a href="docs/media/demo.mp4">MP4, 44 s</a>.</sub>

</div>

---

## Quick start

```bash
npx skills add tonyprots/cinematic-deck-skill --skill cinematic-deck
```

Then ask your agent: *"Use cinematic-deck. Turn deck/index.html into a cinematic keynote with long camera moves.
Start with the storyboard."* You get a storyboard to approve, then a reference scene, then the full show as one
HTML file. Other ways to install are [below](#install).

### Try the example locally

From the repository root with Node.js 18+, Python, Playwright, Chromium and Pillow installed, choose a new project folder.

```sh
skills/cinematic-deck/scripts/new-show.sh ./show
PY="$(command -v python3)" ./show/release.sh
DECK="$PWD/show/dist/index.html" python3 -IB skills/cinematic-deck/scripts/deck-checks/check.py --stage
```

Open `show/dist/index.html` to rehearse. The example follows three pages per weekday through thirteen weeks to a 195-page manuscript. Press **A** to play through or use the arrow keys. The audience files are `public.html` and `spare-public.html`. Keep `index.html` and `spare-presenter.html` with the presenter. The separate [check suite](skills/cinematic-deck/scripts/deck-checks/README.md) reports whether the show is ready for review.

## Why

A strategy talk usually ends up as 20 slides of bullets that nobody remembers. A cinematic keynote, where the
audience watches the argument happen, normally needs a motion studio and weeks of work. Video models are quick,
but they guess: text melts, numbers drift, and the presenter cannot click through it live.

**cinematic-deck** takes a different route. Your agent writes the show **as code**: every surface, light and
camera move is three.js and WebGL, every number is the real number, and the result is an interactive deck the
presenter drives with a clicker. Change one line of copy and only that line changes.

## What you get

- 🗂️ **Storyboard before any 3D.** One card per stop with the on-screen text, the visible action, the transition
  and a sketch. You fix the scene list here, while changes cost minutes.
- 🎬 **One reference scene sets the bar.** The first 3D scene is built at final quality (shader environment,
  physical light, materials, an event in the middle of the camera move) and becomes the kit for every other scene.
  No grey boxes on a white stage, not even in a preview.
- 🌍 **Procedural worlds.** A planet, a city, an office, water, optics, space: everything on screen is code.
  No image generation, stock photos or baked video unless you ask for them.
- 🎥 **Long takes with something happening.** Push-ins, pullbacks, scale changes from orbit to a desk, crossing a
  waterline, material transitions that carry the last frame into the next prop.
- ⏯️ **Built for a live talk.** Beats run on their own, the presenter clicks only where they need to finish a
  sentence. Keyboard, touch, speaker notes, reduced motion and a visible `scene.beat` number for feedback.
- 🔤 **Sharp text.** Captions are a separate screen-space layer at native resolution, placed beside what they name,
  with no blur, no jitter and no white-on-white.
- 🔍 **Checks a reviewer would make.** Contact sheets of every stop, text gaps under 8 px, contrast estimates under each
  caption, a frame-by-frame motion check for flicker and seam jumps, and a search for embedded images and video.
- 🏗️ **A working show from the first minute.** `new-show.sh` creates a project with an engine, 13 transitions, sharp
  text, overview, presenter window, offline build and three finished example scenes. The agent replaces the scenes
  and keeps the engine.
- 🧍 **People who act.** Twelve ready stylised characters, a wardrobe of separate garments, expressions, speech,
  glances, gestures, a walk without sliding feet and hands that reach what they hold.
- 🧱 **Materials and machines.** Wood, brick, marble, metal and cloth as recipes, floor reflections, painted hulls,
  foil, joints and wheels, beams of light, soft shadows, clear water.
- 🌧️ **Weather.** Rain, snow and blown sand that begin on a click, stay out from under a roof and catch the light of
  the lamps. A wall of sand can come from the horizon.
- 🪟 **Things that get out of the way.** A house front melts to show the rooms, a window follows a person past columns,
  a shelf dissolves before it hits the lens.
- 🚀 **Smooth on stage.** Warm-up of shaders behind the loading screen, quality that adapts at rest, less heat while
  you talk, and a check that clicks through the show and reports every pause.
- 🔇 **Silent by default.** Ask for sound and it comes from what physically happens on the screen, timed by the motion.
- 📦 **Ready to hand over.** A public copy without your notes, a spare deck of stills and an MP4 export.
- 🧪 **Runnable studies, not a blank page.** WebGL worlds for optics, ocean and cosmos, a water column, an orbit,
  a replication field, a camera rail, a material cut and an aperture pass.
- 🧭 **Rules from real feedback.** Nine production gates distilled from a long deck rebuilt as
  procedural scenes over several feedback rounds. Each gate names the defect it prevents.
- 💡 **A graphics pass for a finished show.** Finds why a frame looks cheap (no bounce light, borrowed reflections,
  noise finer than a pixel) and fixes it without touching the text, the timing or the engine.

<img src="docs/media/gallery.jpg" width="880" alt="Six frames from another production: Earth at night, an office, a person giving an agent a goal, a row of agents with badges, a knowledge graph and a webinar screen above the sea">

<img src="docs/media/people.jpg" width="880" alt="Three procedural characters in a sunlit room: a woman in a yellow sweater, an old man with a grey beard and a man in glasses talk to each other">

<sub>People from <code>figure.js</code> and <code>wardrobe.js</code>: geometry, hair and cloth are code, no downloaded models.</sub>

## How it works

<img src="docs/media/pipeline.svg" width="880" alt="Pipeline: storyboard, reference scene, kit, scenes, checks, show">

1. **Storyboard.** The agent reads your deck or talk, writes one line per scene
   (`first image → visible action → what the audience can now infer → what is handed to the next scene`)
   and shows you a sheet of 2D cards. **You approve the scene list.**
2. **Reference scene.** The hardest stop and its outgoing seam, built once at final quality.
3. **Kit.** Its environment, light rig, materials and text layer become the starting point for every other scene.
4. **Scenes.** One file per scene, beats that run on their own, seams designed as frame contracts.
5. **Checks.** Contact sheets, gaps, contrast, motion check and payload search before every showing. Scenes that
   fall short of the reference are held back, and the agent tells you which.
6. **Show.** One offline HTML file with fonts embedded, a favicon, notes and a way to revisit any scene.

## Production gates

| Gate | Prevents |
|---|---|
| Storyboard in 2D before any 3D | Rough 3D animatics that turn into primitive scenes; polishing scenes that later get cut |
| First 3D scene is the reference, at final quality | Showing "white studio + low-poly primitives" and rebuilding twice |
| No primitive showings, interim included | Bare boxes and spheres on a plain background |
| Beats autoplay. Lead with the claim and let demonstrations reveal the result after the evidence | Wasted clicks and empty opening frames |
| Text is a sharp screen-space layer | Blurry, tiny, overlapping, jittering or white-on-white captions |
| Every stop changes something; metaphors read without captions | Duplicates, misread metaphors, objects passing through each other |
| Every seam has an owner and a frame contract | Missing transitions, page flips, jumps, white flashes |
| Motion check from the first build | Flicker on floors, monitors and metal that static screenshots never show |
| Spend tokens where the picture is | Reading 100 KB assets, re-reading references, parallel helpers before the kit exists |

The reasoning behind each gate is in [production-lessons.md](skills/cinematic-deck/references/production-lessons.md).

## Install

Requirements: a Chromium-based browser with WebGL 2. For the capture and check scripts: **Python 3.9+**,
[Playwright](https://playwright.dev/python/) with Chromium, and Pillow. **Node.js 18+** for the starter project (it installs three.js and esbuild), ffmpeg for MP4 and sound.
Blender only for the optional iris render.

### Any agent, with the skills CLI

```bash
npx skills add tonyprots/cinematic-deck-skill --skill cinematic-deck
```

### Claude Code

As a plugin:

```text
/plugin marketplace add tonyprots/cinematic-deck-skill
/plugin install cinematic-deck@tonyprots-cinematic-deck
```

If you already have it as `cinematic-deck@tonyprots`, see [Plugin installed before 1.6.1](#plugin-installed-before-161).

Or as a copied folder:

```bash
git clone --depth 1 https://github.com/tonyprots/cinematic-deck-skill /tmp/cinematic-deck-skill
cp -R /tmp/cinematic-deck-skill/skills/cinematic-deck ~/.claude/skills/
```

Restart Claude Code, then ask: *"Use cinematic-deck. Turn deck/index.html into a cinematic keynote with long
camera moves. Start with the storyboard."*

### Codex

```bash
git clone --depth 1 https://github.com/tonyprots/cinematic-deck-skill /tmp/cinematic-deck-skill
cp -R /tmp/cinematic-deck-skill/skills/cinematic-deck ~/.codex/skills/
```

### Any other agent

Point your agent at [`skills/cinematic-deck/SKILL.md`](skills/cinematic-deck/SKILL.md). The skill is plain
Markdown, JavaScript and Python. It needs a shell, a browser it can drive headless and a way to look at images.

## Updating

Once per conversation the agent runs [`update_check.py`](skills/cinematic-deck/scripts/update_check.py). If a newer
release is out, it tells you the number and asks. Nothing is updated without your yes. The command depends on how the
skill was installed:

| Installed with | Update |
|---|---|
| skills CLI, in a project | `npx skills update cinematic-deck -p -y` from the project folder |
| skills CLI, for all projects | `npx skills update cinematic-deck -g -y` |
| Claude Code plugin | `claude plugin update cinematic-deck@tonyprots-cinematic-deck`, then restart |
| a clone of this repository | `git pull --ff-only` in the clone |
| `cp -R`, as shown above | delete `/tmp/cinematic-deck-skill` and repeat the two commands |

- An update replaces the files of the skill. If you edited them, save your version first.
- Shows you have already made keep their own copy of the engine and do not change. When a release improves the engine,
  its notes list the files to copy.
- GitHub is asked at most once a week, for the number of the latest release. Nothing about your shows is sent.
  To turn the check off, set `CINEMATIC_DECK_NO_UPDATE_CHECK=1`.
- Versions before 1.6.0 cannot check for themselves: update them once by hand with the same commands.

### Plugin installed before 1.6.1

Before 1.6.1 the plugin marketplace of this repository was called `tonyprots`, and so were the marketplaces of
[html-deck](https://github.com/tonyprots/html-deck-skill) and [transcriber](https://github.com/tonyprots/transcriber-skill).
Claude Code does not accept two marketplaces with the same name, so only one of the three plugins could be installed.
Now each marketplace has its own name.

You do not need to reinstall. The plugin stays in your list as `cinematic-deck@tonyprots`, and the other two install
next to it. The old command still updates it:

```bash
claude plugin update cinematic-deck@tonyprots
```

Commands with the new name do not work on such an install. To switch, remove the old marketplace, which also
uninstalls the plugin, and install again:

```bash
claude plugin marketplace remove tonyprots
claude plugin marketplace add tonyprots/cinematic-deck-skill
claude plugin install cinematic-deck@tonyprots-cinematic-deck
```

If you carry `settings.json` over to another computer, replace the old name in it: the key `tonyprots` with
`tonyprots-cinematic-deck` in `extraKnownMarketplaces`, and `cinematic-deck@tonyprots` with
`cinematic-deck@tonyprots-cinematic-deck` in `enabledPlugins`. The plugin does not install there under the old name.

## What's inside

| Path | Contents |
|---|---|
| [`SKILL.md`](skills/cinematic-deck/SKILL.md) | The method: score, worlds in code, building, production gates, rehearsal |
| [`references/`](skills/cinematic-deck/references) | Staging and rendering, directing a long take, production budget, production lessons, the engine, people, materials, machines, light and air, playback speed, sound, finishing, the graphics pass, vegetation, a scene-by-scene study of *The Last Boring Slide* and its shot breakdown |
| [`assets/`](skills/cinematic-deck/assets) | Runnable WebGL studies: optics, ocean and cosmos worlds, water column, orbit world, replication field, camera rail, material cut, aperture pass, engraving, meadow take, and `scene-light.js`: bounce light, mirror floor, scene-made environment map, uneven metal |
| [`assets/starter/`](skills/cinematic-deck/assets/starter), [`scripts/new-show.sh`](skills/cinematic-deck/scripts/new-show.sh) | A ready project: engine, build, notes, public copy, three example scenes |
| [`figure.js`](skills/cinematic-deck/assets/figure.js), [`wardrobe.js`](skills/cinematic-deck/assets/wardrobe.js) | Procedural people and their clothes |
| [`surfaces.js`](skills/cinematic-deck/assets/surfaces.js), [`hardware.js`](skills/cinematic-deck/assets/hardware.js), [`air.js`](skills/cinematic-deck/assets/air.js) | Materials, machine parts, light in the air |
| [`weather.js`](skills/cinematic-deck/assets/weather.js), [`see-through.js`](skills/cinematic-deck/assets/see-through.js) | Rain, snow and sand, obstacles that dissolve |
| [`scripts/rehearse.py`](skills/cinematic-deck/scripts/rehearse.py) | Captures every stop and seam of a show through a small capture contract |
| [`scripts/deck-checks/`](skills/cinematic-deck/scripts/deck-checks) | Contact sheets, text gaps, contrast, motion and seam checks, live smoothness, the cost of a frame by object, the public copy and the spare deck |
| [`scripts/score-profile.py`](skills/cinematic-deck/scripts/score-profile.py), [`take.py`](skills/cinematic-deck/scripts/take.py) | Timing profile of a show, long-take study |
| [`scripts/film.py`](skills/cinematic-deck/scripts/film.py) | The show as an MP4 |
| [`scripts/render-iris.py`](skills/cinematic-deck/scripts/render-iris.py) | Optional Blender render of an iris transition |
| [`scripts/update_check.py`](skills/cinematic-deck/scripts/update_check.py) | Tells the agent about a newer release and the command to install it |
| [`tests/`](tests) | Regression tests for timing, delivery, text checks, updates and browser playback |

### Test a change to the skill

After building the example in [Quick start](#quick-start), run these from the repository root in the same Python environment.

```sh
MODULES="$PWD/show/node_modules" python3 -IB -m unittest discover -s tests
node --test tests/timing.mjs
DECK="$PWD/show/dist/index.html" python3 -IB tests/browser_smoke.py
```

The browser test needs all four files from `release.sh`. It checks the starter's manuscript on arrival, autoplay with reduced motion, both audience copies, speaker backups and the storyboard. Use `check.py --stage` on your own show.

## FAQ

**Is this an AI video generator?** No. No pixels come from an image or video model. The agent writes three.js
code, and the browser renders it live, so the presenter can click, go back and pause.

**When should I use it instead of ordinary slides?** For a keynote where the picture carries the argument: a
strategy talk, a product vision, a lecture. For a weekly update, use a slide skill such as
[html-deck](https://github.com/tonyprots/html-deck-skill).

**How long does it take?** Hours, not minutes. A 10–20 minute show usually takes several feedback rounds. The
storyboard and the reference scene exist so that those rounds are spent on the story, not on rebuilding.

**Can I use my brand?** Yes. Fonts, colours and logos go into the kit with the reference scene. Logos are taken
from the official source, never drawn from memory.

**Will it run on the presenter's laptop?** The skill asks for adaptive render quality with legible text at the
lowest setting, but its checks measure performance headless. Rehearse on the presenting machine before the talk.

**Which agents does it work with?** Anything that can read Markdown, run a shell and look at images. It was built
and tested with Claude Code.

## Limitations

- The quality bar depends on the model and its WebGL skill. The gates block the known failure modes, but judging
  a picture still needs a human.
- The checks expect the deck to expose a small test API (`window.__deck.test`: `list`, `seek`, `trans`, `boxes`,
  `perf`, `renderer`, `scene`); see [the checks README](skills/cinematic-deck/scripts/deck-checks/README.md). `rehearse.py` and `take.py` use this API directly and also support the custom
  `deckReview` contract described in [stagecraft.md](skills/cinematic-deck/references/stagecraft.md#capture-contract).
- People are stylised, not photoreal. A sharply bent elbow shows the seam of a sleeve, and four or five detailed
  figures in one shot is a practical limit on a laptop.
- *The Last Boring Slide* is someone else's published work. The skill contains a written analysis of it, not its
  code or assets.

## Licence

[MIT](LICENSE) © 2026 Anton Protsenko. Third-party MIT code is listed in
[UPSTREAM.md](skills/cinematic-deck/UPSTREAM.md) with its licences.
