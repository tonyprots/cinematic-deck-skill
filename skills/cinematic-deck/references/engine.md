# The show engine and the starter project

Use the starter for a new WebGL show after the storyboard. Preserve a working engine when editing an existing show. Run from the skill folder with Node 18+ and npm. Rehearsal checks use Python with Playwright, Chromium and Pillow.

```sh
scripts/new-show.sh /abs/path/show            # copies the starter and the engine, installs three and esbuild, builds dist/index.html
# Offline alternative to the line above: MODULES=/abs/node_modules scripts/new-show.sh /abs/path/show
```

After editing the show, run `node build.mjs` in the project folder. Use the [individual checks](../scripts/deck-checks/README.md#individual-checks) on `dist/index.html` for the affected scenes and transitions.

| File | What to do with it |
|---|---|
| `src/show.js` | the order of scenes, colours of the cut walls, fonts, the common look |
| `src/kit.js` | the set of this show: materials, light, lamps, small parts. Change it first, from the approved storyboard; every scene builds from it |
| `src/scenes/*.js` | `room.js` (a room, a person, a switch; the same room at night) and `desk.js` (a close-up, a table, a figure with a pointer). `manuscript.js` shares the calendar, desk props and weekly bundles between wide and close views. Replace the three scenes and their shared props |
| `src/notes.js` | what the presenter says; the only file with these words |
| `src/about.mjs` | title, language, icon, colour of the loading screen |
| `fonts/` | woff2, ttf or otf: `Name-700.woff2`, variable `Name-400-900.woff2`, cut by alphabets `Name-700.latin.woff2` + `Name-700.cyrillic.woff2`: embedded, used by name in `show.js` |
| `engine/` | a copy of the modules. Do not edit; a missing feature goes into the scene |

## A scene

```js
export const depot = {
  id: 'depot', title: 'One queue, two gates', enter: 'right', look: { refl: 0.4, dof: 2, focus: 7, range: 8 },
  beats: [{ dur: 2 }, { dur: 3 }, { dur: 1.5, click: true }],
  build({ renderer, title, card, text, leader, rise }) {                // once; everything heavy happens here
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 60), way = rail([far, near]), head = title('One queue, _two gates_');
    return { scene, camera, update(s) {                                 // every frame: a pure function of the clock
      aim(camera, way.at(glide(s.p(1))), s); gate.position.y = 2 * smooth(s.at(2) / 0.8); rise(head, s.at(0), 0.3);
    } };
  },
};
```

- `s.at(i)` is the time since beat `i` began, large and negative before it; `s.p(i, dur, delay)` runs from 0 to 1; `s.t` is the time in the scene. Every pose follows from these. No `Math.random()`, no counters, no "add a little each frame": back, thumbnails, the warm-up and every check draw moments out of order.
- The incoming clock runs during a transition except for `match`. Chained beats can start before the transition ends. A click and a `flow` exit wait until it ends. Reduced motion holds each finished stop for its reading time in autoplay.
- Beats chain, each begins at 60 % of the one before, so one click builds a slide in 4-6 seconds. `click: true` waits for the presenter, `full: true` waits for the end of the previous beat (somebody must arrive before pressing the switch), `gap` adds or takes seconds. `flow: true` on a scene leads into the next one without a click, `still: true` marks a last beat in which only grain moves: it is drawn 10 times a second.
- Camera helpers are in `show-camera.js`: `rail`, `aim`, `between`, `glide`, `part`, `onScreen`; `walked(t, metres, seconds)` is for somebody walking.
- `kit.js` also has `pierced(w, h, d, holes)`, a wall with openings, and `windowFrame`. Seen from outside, a building needs both faces of the wall and a dim room behind the glass.
- Keep the light count stable by changing `intensity`. Only hide a shadow light when its measured cost warrants it. Warm both visibility states and rerun `shaders.py` and cold `live.py`.
- A thing that must not throw a shadow (a beam of light, a glass, a lamp shade around its own light) needs `castShadow = false` **and** `receiveShadow = false`: with soft (VSM) shadows a receiver is drawn into the shadow map too.
- A `PointLight` casts no shadow in this engine. For a lamp whose shadows matter put a `SpotLight` with a wide angle (up to 1.3 rad) in the same place next to it, `shadow.camera.near` just past the bulb.
- Materials from `make()` measure their pattern in the object's own metres. Build geometry in its real size: `mesh.scale` stretches the grain.
- In your own shaders keep `pow`, `sqrt`, `log` and division away from negative numbers and zero, and clamp the argument of `exp`. The look replaces a broken pixel with black, so such a mistake shows as a black hole, not as an error.
- A normal map seen from afar: where relief is finer than a pixel the averaged normal is short. Use its length to soften the light there, or the surface shimmers in flight.
- The set must continue past the frame by a sixth on each side and above: other screens show it.

## Text

`createText()` hands its functions to `build()`; coordinates are 1920 × 1080 from the upper left. `title lead big text` write, `counter` is a figure that changes on screen (a clock, a sum), `card veil rule` lie under text, `table` grows row by row, `take` is the conclusion of a scene, `leader` points at an object. Everything has `set()`; `rise(item, seconds, delay)` makes it appear. `*bold*`, `_accent_`, `\n`. `night: true` on the scene switches to light ink.

| Call | Options, defaults | `set()` |
|---|---|---|
| `text(s, o)` | `x y`, `size 40`, `width` (wraps), `align`, `ax` (0 left, 0.5 centre), `color`, `display` (title font) | `{ a, r, dx, dy, s }`: opacity, wipe from the top 0..1, shift, scale |
| `title lead big` | the same with sizes 60, 34 and a key figure | the same |
| `counter(o)` | `x y`, `size 72`, `max 8` characters, `chars` | `('0:08:19', { a, dx, dy })` |

The other signatures are one line each in `show-text.js`: read the function you use. Sizes that work in a hall: title 60, lead 34, body 28, nothing under 22, a key figure 120-220. `table` grows by rows; for cells that appear one at a time use a `card` and separate `text`.

Light text needs a dark place in the picture and the other way round, during the whole beat: a lamp that goes on turns a readable title into an unreadable one. Use `veil({ side: 'top' })` or a `card`, and `contrast.py`. Call `onScreen()` for the end of a `leader` each frame; its start stays put.

## Look

Defaults in `LOOK` (`show-look.js`) suit a room; override per scene, or return `look` from `build()` and change it as the camera moves. `ao` with `aoRadius` in the scale of the scene (0.5 a room, 0.12 a table top), `refl` for a floor (0 outdoors), `dof focus range` (0 wherever the viewer reads small marks), `bloom`, `air halo fringe` (beams of light in dust and the glow of film: [light and air](light-and-air.md)), `exposure contrast saturation`, `shadows lights` (tint of the dark and the bright parts), `vignette grain`. What each part costs: `cost.py`, or set it to 0.

## Transitions

| `enter` | Use | Needs |
|---|---|---|
| `match` | the workhorse: the next slide in the same place, frame to frame | last frame of A equal to the first of B: one builder for both scenes, `sway: 0` and `follow: 0` there. `seam.py` measures it |
| `right` `left` `up` `down` | another room, another storey: the cut of a wall or a floor slab passes | wall colours in `SHOW.colors` |
| `pan` | further along the same hall | |
| `dive` `back` | into an object of A, out to a wider view | `dive: [x, y]` returned by A's `build()`, in frame coordinates |
| `door` | through a door that really opens; once or twice a show | `doorway` from `createDoorway()` returned by A, the door closed in `update()`, a free path to it |
| `fade` | when none of these is true to the story | |
| `melt` | the seam nobody sees: the same object in the same place on both sides, both scenes in motion | a relay from `handover()`, below |
| `screen` | out of a picture: the whole frame of A turns out to be on a screen, in a window, in a visor of B | B returns `screen: { at: () => [4 world corners: left bottom, right bottom, right top, left top], round, bulge, tint }` and starts its camera close to that object |
| `cut` | instant: a change of place inside a film, white into white or dark into dark | the same brightness on both sides, reached with `look.exposure` over the last and first half second |

**Motion through a seam.** A presenter clicks while things still move. Whatever turns, drifts or settles at the end of A must go on in B from the same place: `s.past` is the number of seconds A stood on its last beat (100 when it was opened directly), so B computes the shared object from `lastTimeOfA + s.past`, not from its settled pose. Otherwise the picture jumps at the click, and no check of settled scenes sees it: `jolts.py` does.

**A relay between two places.** One object belongs to both scenes, the camera comes up to it in A and leaves it in B, and the crossfade sits where the object fills most of the frame. Both scenes import one path, in units of the object:

```js
export const onRock = handover(tau => ({ pos: [Math.sin(0.36 * tau) * 1.3, 0.16, Math.cos(0.36 * tau) * 1.3], look: [0, 0, 0], fov: 44 }));  // tau = 0 at the seam
aim(camera, onRock.leave(own, s.t - DUR, rock, { size: 0.9 }), s, { sway: 0, follow: 0 });      // scene A, last beat ends at DUR
aim(camera, onRock.enter(own, s.t, iceBlock, { size: 2.4 }), s, { sway: 0, follow: 0 });        // scene B, enter: 'melt'
```

- Choose the carrier while writing the storyboard: a thing with the same outline in both places (a boulder and a block of ice, a solar cell and a wall of them, a planet and its model, a lamp and a sun). If you cannot name one, use `door`, `pan` or a wall cut.
- The path never stops at the seam: speed there is what hides it. Closest point about 0.25 s after `tau = 0`.
- Same geometry and the same relief function on both sides; only colour and light change. `turn` rotates the path about y to bring the light of both scenes to the same side; keep the sky behind the object of similar brightness.
- The object fills at least half the frame at the seam. A small one leaves two different backgrounds to be compared.
- Whatever turns goes on turning: one function of `tau` for both scenes.
- Clear the way: sample the camera path in `build()` and drop every scattered rock or prop within its own radius. Flying through one is a jolt.
- Text of A is gone 0.3 s before the seam, text of B comes 0.6 s after it.

A film without a presenter: every scene `flow: true, gap: 0`, the camera never quite at rest (a slow push goes on under the last title), 5-8 s a scene, a different kind of place, scale and light each time. Join the scenes with relays (`melt`), one or two `screen`, and `match` where the object really is the same. A row of cuts and fades reads as a slide show; keep `cut` for one deliberate surprise.

Keep one direction per meaning: right is the next topic, up is the level above. Two neighbouring transitions of the same kind are fine, two different ones for the same kind of step are not.

## What the presenter gets

Arrows, space, click, swipe and a remote; a click on the left edge goes back. `O` all scenes with pictures, `N` notes, `P` a presenter window with notes, the next scene and a clock, `F` full screen, `A` autoplay, `B` black, `?` help, `R` motion on or off (off by default where the system asks for reduced motion). The address keeps the place, so a reload returns to it. The number in the corner is `scene.beat`: remarks refer to it; `createDesk(show, { numbers: false })` hides it.

## A film of the show

```sh
DECK=/abs/dist/index.html ./deck-checks/slot.sh python -I film.py /abs/film.mp4 --hold 2.4   # in scripts/, needs ffmpeg
```

Draws every frame at its exact moment, so the film is smooth even on a busy computer: 1920 × 1080, 60 frames a second, silent, 17-25 frames drawn a second. `--hold` sets the default pause at a click. A beat’s `hold` overrides it. `--from` and `--to` choose scenes. `--size` requests even pixel dimensions. The encoder rejects a canvas of a different size before writing. For 4K set `maxCanvas: 3840` in the export build and increase `maxW` too if the 3D layer needs 4K detail. Check the actual encoded dimensions. Watch it once: this is also the fastest way to judge the rhythm of the whole show.

## A poster frame

```sh
DECK=/abs/dist/index.html python -I still.py mars:0:3.6 /abs/cover.png --size 2560x1280 --lens 0.014 --no-captions   # in scripts/
```

One picture for a cover, a poster or a link preview, drawn in 64-192 passes from the finished build. The live show stays as it is. In every pass a lamp stands for one direction of `scene.environment` and casts a shadow, the sun and the lamps move within their real size, and the lens shifts. What it adds: darkness under and between things, shadows that soften with distance, real depth of field, clean edges. What stays: composition, materials and overall tone. 10-30 seconds on an Apple M1, up to a minute the first time.

- Look first: `--plain` gives the live frame, `--passes 64` a draft. Below 128 passes separate copies of a shadow can show on a plain wall. Use 192 for the final.
- `--lens` 0.01-0.02 for people and machines, more for small things on a table. `--focus` is the distance that stays sharp. Without it the point at which the main lamp looks is sharp.
- `--sky` makes the light of the surroundings stronger, `--area` widens the place with these shadows. Large walls, floors and hills receive them and cast none, otherwise a closed room would go black.
- The surroundings are taken only from `envFrom()`. Read `surroundings` in the output: if it says "not taken", only edges, lamps and the lens have improved.
- More passes do not save a weak frame. A stop of the show is often a poor cover. Add a scene to a copy of the project: the most detailed model, a camera below its middle, the sun low behind it, small stones or things in the foreground, an empty quarter for the title. Then check the result at 400 pixels wide.
- GitHub shows an animated WebP in a README: it is several times cleaner than a GIF of the same weight. Compress every frame separately with `cwebp` and join them with `webpmux`; `img2webp` stores differences between frames and leaves squares in a smooth sky.

## Before a showing

Run [check.py --stage](../scripts/deck-checks/README.md#one-verdict) before the showing. Review the pictures as well as the verdict. Run the separate [release step](finishing.md#one-command-before-handing-over) when preparing copies for handover.

If a scene is slower than its neighbours, shading of the whole frame is usually the cause, not triangles: fewer point lights, a cheaper recipe on the largest surface, `aoFade` and `dof` off where nobody sees them.
