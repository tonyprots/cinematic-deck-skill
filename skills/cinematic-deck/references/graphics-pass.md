# The graphics pass

How to raise the picture of a show whose story is already approved. Learned on a full pass over a deck of about twenty procedural scenes: no library was added, most heavy scenes became cheaper, and every defect below was seen on a real frame.

## Contract

- Text, stops, timing and seams stay as approved. A better picture that moves a caption or a camera is a different task.
- Copy the current build aside before the first edit. Every later claim ("cleaner", "faster", "no new flicker") is a comparison with that copy.
- Leave flat explanatory slides flat. A chart does not need depth.

## Diagnose before choosing a library

Shoot every stop once, put the frames on sheets, and name the cause for each weak frame. In practice nearly all of them fall into this table:

| What the eye says | Cause | Fix |
|---|---|---|
| "Mannequins", "toys" | Figures assembled from cylinders and spheres, with gaps at the joints | One body-and-clothing surface: distance field → surface nets → bone weights, computed at load. Hem, cuffs, hood and folds belong to the field. Ready people and clothes: [figures](figures.md) |
| "Lamps are on, the room is dead" | Direct light with no bounce | `lightVolume` |
| "Pasted onto the floor" | No contact shadow and no reflection of this scene | `mirrorFloor`, or [a cheaper screen reflection](surfaces.md) in a heavy room; for small objects, a soft dark blob under each |
| "Shadows are stickers": a tall vase and a sheet of paper have the same soft edge | One blur for every distance | `shadows: 'soft'`, [light and air](light-and-air.md) |
| "The light is on, but there is no air" in a dark room | Nothing between the lamp and the wall | `air`, the same page |
| "Plastic metal" | A stock studio environment map and a perfectly even highlight | `envFrom` with the scene's own sky and light cards, then `surf` |
| "Ripples", "crawls", "lumpy" | Procedural detail finer than a pixel | Fade each octave out by its size on screen; see below |
| "Grey", "washed out" | Sky, fog or paper too close to white, vignette too strong | Repaint the background first; it moves the frame more than any effect |
| Blurry diagram | Depth of field on a wide shot of small marks | Almost no DOF wherever the viewer reads |

The functions are in [scene-light.js](../assets/scene-light.js); `makeLitRoom` in the same file shows them together. It needs `three` and a bundler.

Consider a library only for a cause that remains after this table. Check the renderer it targets (many current ones are WebGPU only, which means rewriting every GLSL shader), the exact three.js release it supports, its licence, and whether the engine already does the same thing. Write down the rejected ones with the reason, so that nobody researches them again.

## Rules that came from defects

**Procedural detail**
- Compute relief from differences in *object* coordinates, not from `dFdx`/`dFdy` of the height. Screen derivatives turn cloth into lumps and moiré as soon as the camera moves away.
- Fade a pattern by its frequency on screen, `1. - smoothstep(.4, 1.2, length(fwidth(p)) * freq)`, before it reaches the pixel grid. Do it for weave, brushing, paper grids and small waves.
- Take noise from a 64³ texture (`noiseTex`, `NOISE`). A sky or a planet evaluates dozens of octaves per pixel; hashing them can be half of the frame cost.
- Keep brushing weak. Strong brushing on steel reads as wood.

**Reflections**
- Metal shows only what surrounds it. If it is black, there is nothing where its visible faces look: add a light card there, not a stronger lamp.
- A mirror floor draws the scene a second time. Render it at about half size, blur it through mip levels, and hide what the mirror does not need.
- Water needs its own edge: a shadow falling across dry ground into a reflection makes a hard line. Bring the water up to the object or end it well before.

**Glass**
- `transmission` renders the whole scene again. For a thin-walled vessel use a transparent surface whose opacity comes from the highlight and Fresnel.
- Clear glass exposes what the old one hid. Recheck everything inside it: liquids must reach the surface they pour into.

**Light and text**
- After any change of background brightness rerun the contrast check. Better graphics can push captions below the readable limit without anyone touching the text.

## Budget

Measure before and after at the projection size with [cost.py](../scripts/deck-checks/cost.py), alone on the machine. `--objects` names what costs most; it is often not what you expect.

- Merge still objects by material (`mergeStatic`). A furnished room went from about 1,500 draw calls to under 300. Leave out everything that moves, and check animated children by eye afterwards.
- Spend what noise, glass and merging save on light and figures. State openly which scenes became heavier.
- Stutter, pauses and heat are a different task from the price of a frame: see [playback speed](playback-speed.md).
- Compare the time of the first entry into a scene as well: work done at build time returns as a pause there. Build the next scene during the current stop.

## Proof

1. One full capture of the delivered file into an empty folder, every stop, with an empty console.
2. Every seam at several points. Half-empty frames at the end of a transition are normal; compare them with the old build before calling them defects.
3. The motion, gap and contrast checks on both builds. Report only what is new, and say what was already there.
4. A before/after sheet made from the two clean runs. Open it and look at every pair.
5. Name what was not tested: the projector and a live run with clicks on the presenting laptop.
