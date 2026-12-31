# Beams, halo, soft shadows, weather, water, a clip inside the show

Open when a scene is about light, when shadows look equally pasted on, when it should rain, snow or blow sand, or when the brief wants an explosion, silk, sparks or a sheet of clear water. Everything is wired into the engine and costs nothing until a scene asks for it.

| Need | How | Price, M1, 1920 x 1080 |
|---|---|---|
| light seen in the air of a dark room | `look: { air: 1 }` and `light` returned by `build()` | +4 ms a frame |
| a lamp that glows like on film | `look: { halo: 0.5 }` | +1.5 ms |
| shadows sharp at the foot, soft far away | `shadows: 'soft'` in `SHOW` | 20 ms a frame against 16 |
| rain, snow, blown sand, a storm on its way | `weather.js` in the scene | under 1 ms, 2-6 draw calls |
| an effect nobody can compute live | a clip through `picture.js` | as a video: next to nothing |
| clear shallow water | `clear-water.js` through `picture.js` | 23 ms; about 35 on a canvas 2880 wide |

Beams with soft shadows look best of all and take 24.6 ms, about 40 frames a second: use the pair where light is the subject.

## Beams in dusty air

```js
export const evening = { id: 'evening', look: { air: 1, halo: 0.5 }, beats: [{ dur: 4 }],
  build({ renderer }) { const key = sun(scene, '#FFC98A', 7, [-2.1, 1.75, -0.55], [0, 0.1, -0.2], 1.3); /* ... */ return { scene, camera, light: key, update }; } };
```

- For a dark room with one strong directional or spot light and something that cuts it: a window frame, blinds, a figure. Without an obstacle there are no beams, only haze.
- `airDensity` 0.25 is air in a room, 0.5 a dusty workshop; above that objects in the shade turn grey. `airFall` thins the dust with height, `airFar` is the depth in metres, `airScatter` how much brighter it is towards the lamp.
- Every gap around the window lets light in: close the wall, or the haze covers the whole picture. A blind may be a mesh with `colorWrite: false`: only the shadow map sees it.
- Lower `environmentIntensity` to 0.1-0.2: beams drown in even light. Run `contrast.py`: haze lifts the dark place under a caption.
- `halo` is seen only around things brighter than 1: a flame, a bulb, a glint. `fringe: 0.006` adds a faint colour fringe at the edges.
- The dust drifts with the time of the scene. Around a `match` seam the two clocks differ, so keep `air` 0 in such a pair.

## Soft shadows

`shadows: 'soft'` is a choice for the whole show. The size of the lamp is an angle: `light.userData.angle = 0.0093` for the sun, 0.03 for sun through a window, 0.1-0.16 for a large window; 0.05 when nothing is set.

- One directional light with a shadow per scene. Spot and point lights get a hard edge: `castShadow = false` for them, and a show lit by lamps keeps the default.
- Keep the bounds of the shadow camera tight: softness is limited to 0.12 of its width. After changing them call `softSun(light, angle)` again.
- Meshes added after `build()` need `castFront(mesh)`, or a bright crescent appears at the foot.
- Thin twigs far from the surface may show faint streaks: a smaller angle.
- Written for three r186 and throws on a release whose shader differs. Do not take `installPCSS` from scenewright: its anchors are gone in r186.

## Rain, snow, blown sand

```js
import { weather, stormFront, speedOf } from '../../engine/weather.js';
const sky = weather(scene, { kind: 'rain', wind: [2.4, 0.6], lamps: [street], tone: '#26303D', roofs: [{ min: [-0.4, -2.4], max: [3, -0.8], top: 2.5, open: true }] });
return { scene, camera, update(s) { sky.set(s.t, { amount: smooth(s.at(1) / 3.5) }); } };
```

- Metres and m/s. `amount` 0-1 adds drops one by one, so rain can begin and stop on a click; `density` 0.3 is a drizzle, 2 a downpour. Wind along the frame reads better than wind towards the lens.
- Night: `tone` is the colour of a drop away from every lamp, so give it the dark blue of the scene, or the rain glows by itself. `lamps` are the point and spot lights of the scene; drops shine around them, most of all when the lamp is behind the rain. By day leave both out.
- `roofs` keep a place dry and are wet on top. `open: true` for an awning: slanted rain gets in at the edge. A closed room (rain seen through a door) is a box that also covers the camera. A house is a box with `splash: false`. Without them it rains through the ceiling.
- Nothing gets wet or white by itself: dark ground with `look: { refl: 0.3-0.6 }` or `mirrorFloor` for wet asphalt, rounded slabs of `make('snow')` on roofs and sills.
- `mist` is haze over wet ground, drifting snow or dust. `splash: 0` over water or grass.
- A camera faster than about 3 m/s needs `ride: speedOf(t => path(t), s.t)`, or drops fall straight down past the windscreen. `lens: 0.7` puts drops on the glass; it is off because they sit on captions too: for a shot without text.
- The storm on its way: `front = stormFront(scene, { kind: 'sand', from: [0, -1] })`, then `front.set(s.t, { away, power })` with `away` falling from 180 to 25. `camera.far` above `away + reach` (220). Bring `scene.fog`, the background, the sun and `amount` to the colour of the storm as it arrives, and fade `power`. The light under the title changes too: in our trial an accent word fell to 1.6:1 once the sand came. Run `contrast.py` on both ends.
- `dyn.py` reports falling drops and flakes as `flicker`. Compare with a build where `sky.root.visible = false`: what is left there is a real fault.
- Build it after `mergeStatic`. Not with `still: true`: 10 frames a second. A scene at rest gets 30, which the length of a streak allows for. After five minutes without a key the show sleeps and the rain stops in the air: open with `?sleep=1800` for a long talk over one picture.
- Two scenes of a `match` or `melt` in the same rain need one clock ([motion through a seam](engine.md#transitions)), or every drop jumps.

## An effect as a clip

24 physical scenes (explosion, sparks, silk, soap bubbles, lava, lightning, a black hole and more) come with the `motion-film` skill. The same command makes 30 ready worlds (canyon, reef, volcano, wave, galaxies), eight kinds of clouds and an open ocean under a volumetric sky. They take 0.3-4 s a frame, so the deck shows a finished take:

```sh
node ../motion-film/scripts/effect_clip.mjs list                                      # from this skill's folder; needs node playwright and ffmpeg
node ../motion-film/scripts/effect_clip.mjs 55 --out /abs/show/clips/silk.mp4 --seconds 4
node ../motion-film/scripts/effect_clip.mjs world:canyon --out /abs/show/clips/canyon.mp4 --seconds 6 --params '{"slide":[0,20]}'
node ../motion-film/scripts/effect_clip.mjs cloud:sea --shot dawn --out /abs/show/clips/sea.mp4 --params '{"move":[0,0,2]}'
node ../motion-film/scripts/effect_clip.mjs ocean --shot sunset --out /abs/show/clips/ocean.mp4 --params '{"forward":4}'
ffmpeg -i silk.mp4 -c:v libx264 -crf 19 -g 15 -bf 0 -pix_fmt yuv420p -an silk-deck.mp4   # 6 -> 3 MB; sparks are heavier
```

```js
import silk from '../../clips/silk-deck.mp4'; import { createClip, pictureScene, PLAIN } from '../../engine/picture.js';
export const reveal = { id: 'reveal', enter: 'fade', night: true, look: PLAIN, beats: [{ dur: 4 }, { dur: 1, click: true }],
  build({ title, rise }) { const clip = createClip(silk), head = title('...'); return { ...pictureScene(clip.texture), settle: clip.settle, update(s, dt) { clip.at(s.t, dt); rise(head, s.at(1)); } }; } };
```

- `--perf 1` forecasts the time and writes nothing, `--draft 1` makes a small quick take for the rehearsal. Parameters, shots and names: `../motion-film/reference/EFFECTS.md`, `list`. Worlds loop every 3 s; a landscape needs `slide`, or it looks like a photograph.
- Live they cost the deck nothing but a video. For something the camera walks through or stands in, build the world: `procedural-worlds.md`, `tide-world.js`.
- Return `settle`: thumbnails, `shoot.py` and `film.py` wait for the exact frame through it. Pass `dt`: live, the video plays by itself; on a jump the frame is looked up.
- The beat lasts as long as the clip. Its last frame stays, so end on a composition that can hold a caption.
- It is a whole shot with its own light and camera. One or two per show; not an object inside a room.
- This is baked media: the rule "procedural only" needs the owner's consent, and the file adds its megabytes to the deck.

## Clear water

A finished picture: waves, stones seen through them, moving light on the bottom, a lens star on the sun. For an opening, a pause, a background behind a title. It is not lit by the scene and nothing stands in it: `makeOcean` and `tide-world.js` stay the tool for a boat or a pier.

```js
build({ title, rise }) {
  const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const tex = canvasTexture(c), head = title('...'); let draw = null, now = 0;
  const paint = () => { if (draw) { draw(now, { y: 1.1 + now * 0.2, pitch: -0.7 }); tex.needsUpdate = true; } }, ready = clearWater(c).then(f => { draw = f; });
  return { ...pictureScene(tex), settle: async () => { await ready; paint(); }, update(s) { now = Math.min(s.t, 8); paint(); rise(head, s.at(0), 0.3); } };
}
```

- Best between pitch -0.95 (stones) and -0.23 (horizon), the eye 1-2.6 m above the water. The far shore is a flat strip: do not hold a shot on it.
- `clearWater(c, { glare: false })` drops the star over the glints, the dearest step. On a slow machine make the canvas 1440 x 810.
- The stones are one embedded picture, 0.33 MB, made by the author's own script. Bright glints wander: put a caption on the sky or on a `veil`.

Origins and licences: [UPSTREAM.md](../UPSTREAM.md).
