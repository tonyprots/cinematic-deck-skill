# Staging and rendering

## Put an argument on screen

| Scene task | What to stage | What should survive a mute viewing |
|---|---|---|
| Acceleration | Run one trial end to end, then several in the same duration. Keep an independent clock and a fixed landmark. | The audience can point to the thing that sped up and the thing that kept its pace. |
| Scale | Introduce a familiar unit. Travel until the same unit is visibly part of a larger whole. | Objects, parallax, horizon and atmosphere still convey the change when the numbers are hidden. |
| Feedback | Follow one output into the next cycle, where it changes how the machine works. Repeat from a familiar camera position. | A viewer can name both the source of amplification and a condition that could arrest it. |
| Choice | Stage two futures of one place with the same camera, scale and lighting. Let the viewer change a condition. | Both the keyboard and the visible gesture reveal a meaningful cost or benefit in the world. |
| Return | Show the opening object from its original camera position. Give it one small change that now has consequences. | The ending remains legible after covering the closing sentence. |

A river lecture might return to the same pier at different water levels. A talk on sound might follow a record groove into a mixing channel and back down to the stylus. The topic supplies the geometry and the reason to move.

## Select the medium per shot

For a close-up, establish construction, fastenings, signs of use, directional lighting, contact shadows and a known unit. In a landscape, arrange a foreground occluder, an action at middle distance and a horizon with its own atmospheric treatment. A measurement wants a comparable before/after, a natural unit and a result within the field of view. Allow a shot to speak without a title.

* Art-directed photography or a rendered scene suits architecture, people and elaborate environments. Specify viewpoint, lens, light, material and any negative space. Check object recognition and perspective at the held frame.
* An orbit, physical deformation or changing physical parameter needs the corresponding geometry, a procedural renderer or prerecording from one. Verify mutual occlusion and shadows at the target quality setting. A prerender plus live measurement overlays is a viable combination.
* A measurement, comparison or rule change can use the visual vocabulary of the actual instrument. Drive the needle, text and queue from the same model.
* Keep costly detail in the audience-facing pass. Reduce off-screen work first. Check provenance and permission for embedded material.

Inspect each rendering path that can reach the audience. Stop at the instant the viewer must read the result, hide the caption and count the same objects in the live render, encoded frame and any software fallback. Check at delivery size with overlays restored. A camera can move until the entire scene is in frame while an instrument tray or scale mark remains hidden. In one two-reader experiment, sorting triangles by their average distance drew a large tabletop over one reader's output. A per-pixel depth test restored the one-versus-three comparison. A matched still or baked shot can also deliver the complete evidence on a device without WebGL.

## Define the beat and the cut

For a keyhole, paper slot or dark instrument port, use an actual opening in the foreground image. Make a second world with its own scale behind it. The [aperture pass](../assets/aperture-pass.js) derives a softly edged alpha channel only inside a supplied image region. It keeps the rest of the dark foreground intact. Choose the thresholds while viewing individual paper fibres or chips along the edge. Supply decoded same-origin images or embedded data URLs. For a shape whose interior cannot be isolated by luminance, use an artist-authored alpha mask.

```js
const pass = createAperturePass(paper, {region: [0.40, 0.46, 0.19, 0.08]});
pass.draw(ctx, drawInteriorAtCurrentTime, {
  width: 1600, height: 900, aim: pass.opening, zoom: cameraScale
});
```

In the piano cut, the first camera moves towards a note hole until its projected height exceeds the viewport. Behind the paper, the second camera has a small independent move: it exposes a leather bellows and the hammer responds. Preserve surface fibres at medium distance and control the interior exposure as the lens enters the shadow. Rehearse before, on and after the crossing. The released film can use the same prepared plate as a WebGL texture.

Store scene ID, beats, duration, hold and spoken line. Compute a pose from a beat and local time. At a click stop, hold a finished composition; autoplay also allows time for reading. Seed stochastic effects and advance simulations with explicit time steps so reverse navigation and deterministic capture agree.

Compose the exit and entrance at matching screen coordinates. A mask, physical fold or camera can sample two surfaces at progress 0…1. A shared geometry or foreground layer can carry a simple object. Two render textures support refraction or folding with the earlier picture still visible on the material. Inspect both endpoints and the quarter, half and three-quarter poses. A show is silent unless [sound](sound.md) was asked for.

Warm the next heavy scene, retire unused textures and cap the render buffer. Measure first meaningful frame and interactive playback on the target device. Retain legible text and a finished composition at a lower setting.

## Capture contract

The starter already exposes `window.__deck.test`. Both `rehearse.py` and `take.py` use it directly, including on earlier starter builds. `--query "?headless"` on `rehearse.py` skips live warm-up. For a custom show, expose `window.deckReview.scenes` as an array of `{id, beats: [{seconds, note}]}`. Each duration is the elapsed time from that beat's start to its settled frame. `deckReview.ready` may be a promise. Resolve `seek(sceneId, beatIndex, seconds)` and `transition(incomingId, fraction)` after rendering and holding that exact pose. The API uses a zero-based beat index. A local JavaScript adapter can implement the contract on another engine.

```sh
python scripts/rehearse.py show.html rehearsal-01
```

The [capture script](../scripts/rehearse.py) uses Python, Playwright and an installed Chromium browser. It opens the show offline, records every stop at 1280×720 and five phases per seam. It writes scene timings and browser errors to `capture.json`. A custom `deckReview` can include notes, so keep reports private. Pass a local adapter with `--adapter` when needed. Test the user-facing controls separately.

## Carry the actual pixels around a turn

The [material transition](../assets/material-cut.js) uploads two held scene images once. It exposes the incoming world as a depth-tested mesh deforms the outgoing image. UVs stay attached to the original surface. The supplied drum pose curls a printed measurement into a physical recording drum. Compose the receiving prop in the incoming camera first. Match its centre, silhouette and axis before settling its local material into the next frame.

```js
const transfer = CinematicMaterialCut.create(effectCanvas);
if (transfer) {
  transfer.frames(heldChartCanvas, incomingInstrumentCanvas);
  const roll = CinematicMaterialCut.drum({x:0.66, y:0.5, radius:0.10, height:0.61});
  transfer.draw(transitionProgress, roll);
}
```

For another object, supply a pose callback `(u, v, t, aspect, positions, index)`. Write x, y and z at `index` in that array. Initial x/y are normalised UV coordinates from the top left. Positive z moves towards the lens in units of frame width. Use enough mesh segments for the tightest bend, then verify the source image is still recognisable halfway through. The optional third draw argument sets the amount of incoming material on the mesh. Lighting follows the instantaneous surface normal. Draw the completed incoming scene on a fallback cut if WebGL 2 is unavailable and call `dispose()` when the textures can be released.
