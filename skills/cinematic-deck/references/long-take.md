# Directing a long take

Treat a cinematic move as an episode with its own running time. The transition establishes where we are. The shot then reveals something that could only be discovered by travelling through that space.

## Block the action in seconds

Write the opening camera pose, tracking subject, boundary crossed, scale reference on the far side and arrival pose. Decide when each becomes recognisable. In one 12-second move, the first two seconds might show a working machine part. A second part crosses the lens around five seconds and a workshop opens behind it. By nine seconds that workshop becomes one of many. Leave the remaining time to understand what multiplied. Choose timing from the actual path and reading time.

Give the camera a reason to move at each phase. It may follow a part, fall behind it and continue after the part stops to reveal its consequence. For a push-in, choose a distant landmark that can be recognised at close range. Find the frame where a familiar thing acquires a different purpose.

## Separate camera channels and detail scales

Author the eye, target, vertical field of view and roll. Use a perspective camera and a spline for position, with an independently timed target. Quaternions suit interpolation between camera orientations. Near objects should occlude distant ones and traverse the image faster. Change the focal length when the framing change belongs in the shot.

Across orders of magnitude, interpolate a positive distance in log space: `exp(mix(log(near), log(far), u))`. Place keys where viewers recognise new units. When precision or asset resolution runs out, switch representation under an occluder, through haze or against an aligned silhouette. Match direction, projected size and screen position across the switch.

Give each scale its own construction. At arm's length there is a joint, a fastener and wear. Across the room there are bays, doors and cranes. At city scale roads, terrain and atmosphere read first. Let large forms carry the horizon while shadows, material response and noise refine the foreground. Filter high frequencies using mip levels, derivatives or resolution-dependent geometry. Check for shimmer in motion.

Depth-tested meshes and instancing, analytical surfaces, volume shaders, prerendered camera moves and separately occluded depth layers create different kinds of shot. A strong lateral camera uncovers surfaces that a flat photograph never contained. Model those surfaces, mask in a new plate behind a physical foreground or prerender the difficult interval. Plan what a photograph can reveal before choosing its camera.

Freeze 0, 20, 40, 60, 80 and 100 percent and watch at normal speed. Reserve time for a new spatial fact in the middle and for understanding the finish. Vary the mechanism between major scenes. A travelling camera can be followed by a fixed camera through which a wave of light moves. Preserve landmark compositions under reduced motion.

## Reusable camera and worlds

[Camera rail](../assets/camera-rail.js) is a dependency-free classic script. Its keys independently control target, log distance, orientation and field of view. A monotone cubic preserves intermediate keys without stopping at each one. A reversal, a held value or an explicit stop has zero velocity in the channel concerned. Angles are degrees, Y is up. Express a purposeful turn across 360° with unwrapped angles.

```js
const cameraAt = CinematicRail.compile([
  {t:0,  target:[0,1,0], distance:2,   yaw:10, pitch:4,  fov:38},
  {t:4,  target:[0,1,0], distance:8,   yaw:18, pitch:8,  fov:38},
  {t:8,  target:[3,2,0], distance:28,  yaw:32, pitch:18, fov:42},
  {t:12, target:[6,2,0], distance:100, yaw:36, pitch:21, fov:45}
]);
const pose = cameraAt(6.5);
const anchor = CinematicRail.project(pose, [1,2,1], 1280, 720);
```

Transfer the eye, target, roll and field of view to a 3D camera, or use the projection for Canvas geometry and its labels. The projection returns depth and pixels per unit. Supply the environment, occluders and lighting for the actual shot.

[Orbital world](../assets/orbit-world.js) is an independent WebGL 2 study. Rays intersect separate surface, cloud and atmospheric shells. City/coast lighting follows the same sun. Seeded noise and a camera arc connect a low horizon to a visible disc.

```js
const world = createOrbitWorld(canvas);
if (world) world.draw(Math.min(elapsedSeconds / 12, 1));
```

When compositing into Canvas2D, call `drawImage` immediately after drawing the WebGL surface. Supply a held frame if WebGL 2 is unavailable and call `world.dispose()` when done.

[Lunar field](../assets/replication-field.js) is a separate study of an advancing process and a camera moving independently from it. One square metre of panels can undergo thirty illustrative doublings to cover about 1,074 km². Pass the decoded [original surface texture](../assets/regolith.webp) if available. Embed it as a data URL for a single-file show.

```js
const field = createReplicationField(canvas, decodedRegolithImage);
if (field) {
  field.draw(cameraProgress, deploymentLimit);
  const startingPoint = field.project([0.5, 0.1, -0.5]);
}
```

The first plate, bolts, boot prints, flags and lander share world coordinates. The camera overtakes the advancing field and waits by a tracked loader. Its boom lifts when the front arrives. A 54-metre antenna then turns before a ring station enters view. Inspect progress values 0.39, 0.54 and 0.68. Machinery and its cast shadows use the same articulated vertices. Terrain resolution and normal sampling follow projected patch size. At long range the coverage shader replaces individual cells with districts. Calling `draw(1, 1/3)` and `draw(1, 1)` shows ten and thirty doublings from the same camera position. The production cap also controls the machinery. Provide a fallback and call `field.dispose()` when leaving.

Adapt the separation between camera, mechanism and decision to the subject. A house could be the unit in a talk about island settlement, a gathering of pages in a printing lecture. Calculate the depicted result and its label from the same data.

## When something stands in the way

A front hides the rooms, a column crosses the hero, a shelf is about to hit the lens. `see-through.js` dissolves the obstacle in a fine grain. Unlike a transparent material it needs no sorting, keeps depth, corner shading and blur correct, and never shows its own back faces.

```js
import { seeThrough } from '../../engine/see-through.js';
mergeStatic(front); const wall = seeThrough(front, { sweep: [1, 0, 0] });             // melts from left to right
mergeStatic(row); const columns = seeThrough(row, { window: [0.62, 1.12] });          // half width and half height around the subject, metres
mergeStatic(shelf); const books = seeThrough(shelf, { near: [0.45, 1.5] });           // gone at 0.45 m from the lens, whole at 1.5 m
// in update(s), after aim(camera, ...)
wall.set({ keep: 1 - glide(s.at(1) / 3.2), t: s.t });
columns.set({ camera, at: [x, 0.92, z], open: smooth(s.at(1) / 0.9), t: s.t });       // at: the middle of the subject
books.set({ camera, t: s.t });
```

- Use it for a cutaway, a follow through a crowd of objects or a camera path through a shelf. When a subject passes behind a column for a moment, leave the column whole: the parallax is worth more. Finish what is behind a front first, with floor, ceiling and light.
- Call `seeThrough` after `mergeStatic`, `set` after the camera is placed. Every object gets its own copy of its material; to animate the material, take the copy from `wall.materials.get(original)`.
- `sweep` measures the things once, at the start: only for things that stand still. `window` and `near` follow moving ones. Options combine.
- `shadow: 'stays'` (default) keeps the light of the scene unchanged while the obstacle melts. `'goes'` takes the shadow away with `keep`; a half-gone shadow is grainy with `shadows: 'soft'`, so pass through it in motion.
- `t` moves the grain and hides it while something changes. For an object that stays half gone through a long stop leave `t` out, or the grain boils. A half-gone object also reads as "planned" or "removed": say in words which.
- Keep text off a melting object and off the path of whole ones. Two scenes of a `match` or `melt` need one clock.
- Glass inside the object fades by opacity. A custom shader needs `#include <project_vertex>`; without it the module stops with an error.
- Price: 0-0.9 ms a frame on an M1 at 2880 x 1620. A fully gone object is not drawn, unless its shadow stays.

## Diagnose a pullback that cancels growth

At constant field of view, projected object width is proportional to world width divided by camera depth. Double both and the object holds its size in frame. A related failure occurs when the previous landmark has already become a speck before the next one becomes recognisable. Extending either interval adds duration without a new experience for the eye.

Arrange a handoff. Let the camera pass the moving front to discover a recognisable thing ahead. Hold briefly while the front reaches, covers, crosses or moves that thing. Resume travelling to find the next measure. Let numbers arrive after the viewer can estimate the order of magnitude. One practical test is to hide titles and identify the old subject, the new reference and their relationship in one intermediate frame. A subject may leave after that relationship has been established.

Make a door lead to the next room, a beam pass across the lens, or a reflection reveal an object outside the frame. During a representation change, carry an edge, shadow, light or continuous sequence of events with the object. Inspect high-contrast backgrounds for a rectangular photograph corner. Inspect all major seams at mid-transition. Record what the incoming object physically becomes.

Review the final third separately. Give an audience choice a consequence in a place that viewers already know. A still, intimate aftermath can follow a dense take. For a silent test, pause immediately before, at and after every encounter. A viewer should be able to recover the verbs.

The [take tool](../scripts/take.py) captures nine equally spaced poses as a contact sheet or renders a silent MP4 at the authored duration. It needs Python, Pillow, Playwright with Chromium and, for video, ffmpeg. Select the scene ID from `__deck.test.list()` or a custom `deckReview.scenes`; this command takes a **one-based** beat number. The deterministic reel checks choreography. Measure live playback separately.

```sh
python scripts/take.py show.html crossing 2 crossing-study.jpg
python scripts/take.py show.html crossing 2 crossing.mp4 --fps 24
```

When a shot needs denoised reflections, detailed metalwork and true occlusion but the delivery device cannot render them live, use the [Cycles-to-browser workflow](prerender.md). It includes a working, independently modelled aperture and armillary camera move and a frame-addressable offline player.

## A lens that crosses moving water

The [water-column renderer](../assets/tide-world.js) is an original working study of an instrument mooring. The same wave height drives the surface intersection and buoy heave. A near-plane origin lets a moving waterline pass across the image. The shader calculates Fresnel reflection and refraction, total internal reflection from below, wavelength-dependent attenuation, sediment light, and depth-ordered kelp. Three suspended pressure housings carry the eye down to an anchor. The projection and optics can be adapted to a different subject. The supplied [floor material](../assets/cove-floor.webp) is an independently generated image.

Load the floor first and pass the decoded image to `createTideWorld(canvas, floorImage)`. For a camera rail sample `k`, call `world.draw({seconds, eye:k.eye, focus:k.target, field:k.fov, roll:k.roll})`. Distances are metres, the vertical axis is +Y, and angles are degrees. The buoy is centred at x=z=0. Useful values for an initial pose are a target of [-0.85,0.38,0], distance 5.65 m, yaw -24°, pitch 6° and vertical angle 45°. A later target of [0.27,-1.22,0] at distance 2.13 m and pitch -6.8° trains the lens on a submerged logger. Finish near [-0.27,-4.66,0] to reveal the bed. Call dispose() after capture or navigation. If WebGL 2 is unavailable, the factory returns null. A baked clip from the same camera is suitable on a weaker device.

The event the audience should see is the discovery of the parts of a single instrument that were previously hidden. For another scene replace the depicted assembly with the actual subject before rendering.
## Rehearse the three longest moves as a sequence

In a seventh blind screening all three readers preferred the new explanation of self-improvement and all three chose the older show. The strongest 35-second take worked. A later 11-second enlargement of forty miniature city plans revealed too little inside them. Three applications of the same shutter transition also cut through both sets of titles at once.

For a maximalist talk, plan several different *kinds of travel*. One can follow a working front as its unit of scale changes. Another can pass through a physical boundary to reveal a hidden cause. A third can escort a signal into a world it transforms. Choose what the brief actually needs. Render the three longest internal shots from different chapters early. For each shot, inspect five uncaptioned frames in order. Ask what exists at the midpoint that the first frame could not show, and what changes between the midpoint and the landing. If the answer is that the same picture is larger, enter it. Build geometry or a second representation inside it with motion and a consequence of its own.

Put the five frames beside those of the other two takes. Compare material, sense of space, choreography, physical reference objects and what each journey teaches. A viewpoint crossing into a new world needs foreground occlusion, something at middle distance that moves independently, a detailed far view and a change in the visible scale. The first and last frames alone routinely hide a weak middle.

At each material cut clear the outgoing explanatory text before the surface starts moving. Reveal the new headline after the eye has found its subject. A true shared object, such as a mark travelling through an aperture, can direct the cut without tearing through two unrelated text layers.

## Measure a handoff between units

Mark the two ends of a recognizable feature on each physical object. Choose a minimum projected size by inspecting a probe at the intended audience resolution. A silhouette can remain recognizable at a smaller size than a detail in a busy façade. Pass an optional `visibleAt(time, pose)` function for an object that enters later or is obscured. The helper checks the real field of view and both endpoints against the viewport.

```js
const spans = CinematicRail.landmarkSpans({
  poseAt: cameraAt, duration: 14, width: 1280, height: 720, sampleRate: 12,
  landmarks: [
    {name: "door", minPixels: 22, endsAt: () => [[0,0,0],[0,2.05,0]]},
    {name: "roof", minPixels: 36, endsAt: () => [[-6,6,-18],[6,6,-18]]}
  ]
});
console.table(spans);
```

The returned intervals name all features large enough to see in each sampled period. A span containing both names is an opportunity to transfer scale. If there is a gap, change the camera's aim, a landmark's position, the lens, or the moment a moving object enters. These are geometric estimates. Inspect the actual pixels to judge recognition, occlusion, lighting and texture.
