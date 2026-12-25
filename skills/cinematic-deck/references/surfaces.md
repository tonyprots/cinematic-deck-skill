# Surfaces: wood, brick, metal, stone, cloth

Open when surfaces look like plastic, a merged table loses its wood grain, joints or weave shimmer in motion, or a floor needs reflections. Code: [surfaces.js](../assets/surfaces.js), [floor-reflection.js](../assets/floor-reflection.js), `mergeStatic` in [scene-light.js](../assets/scene-light.js). Fix light and environment first ([the graphics pass](graphics-pass.md)): a good recipe in flat light still looks like plastic.

## Use

```js
import { make, surface } from './surfaces.js';
const top = make('wood', ['#7C5334', '#B98C5E'], { roughness: 0.4 });   // the same call returns the same material
const door = make('enamel', ['#2F5E57', '#8C7A66'], { chips: 0.75 });    // the second colour shows through the chips
mergeStatic(root);                                                      // after placing everything that never moves
```

Recipes: `wood blocks brick plaster enamel brushed brass castIron leather cloth paper marble slate stone snow`. Colours are uniforms: ten colours of cloth are one shader. A change to the GLSL, or a different `chips`, is a new shader and must be warmed up with the scene.

`surf(material, …)` in scene-light.js stays the tool for adding slight unevenness to an existing material. Take `surface()` when the material must be recognisable by itself.

## Which space the pattern lives in

| `space` | Pattern follows | For | Fails when |
|---|---|---|---|
| `world` | the room, metres | walls, floors, stone, brick: courses run on through neighbouring blocks | the object moves: the pattern swims through it |
| `object` | the object before its transform | props, enamel, leather, cloth, books | the object is scaled (the pattern scales too); after a merge it follows the merged group |
| `grain` | x along the longest side of each part | wood, brushed metal | the part was neither merged nor passed to `grain(mesh)`: it falls back to the object's own axes |

Merging bakes the transforms, so a shader can no longer tell which way a board runs: vertical legs get horizontal rings, like stacked discs. `mergeStatic` therefore writes the `aGrain` attribute (position along each part, in metres, plus a random tone per part) for materials with `userData.grain`. Call `grain(mesh)` yourself for a wooden part that moves and is not merged. Model a table as separate boards and legs, not as one block: each part is one piece of wood.

## Writing a recipe

`surface({ space, colors, base, height, paint, extra })`; the header of the file lists the variables. Sizes are in metres: a brick is 0.26 × 0.078, a thread 0.0011. Measure one real object before choosing numbers.

1. **Three scales.** Large (a metre: stains, unevenness of tone), middle (the unit: a board, a brick, each with its own tone) and fine (fibre, pores). With one scale the surface looks printed.
2. **Roughness varies together with colour.** Pores and joints are rougher, worn spots smoother. Under a moving camera this does more than colour.
3. **Every fine pattern fades** through `show(frequency)` before it gets smaller than a pixel, and fades to its average, not to zero: `mix(.5, pattern, show(f))`. Otherwise distant surfaces change brightness.
4. **Relief is in metres and goes in `height`**, not in a bent normal. The height is evaluated at three points; keep it to a few noise reads. Taking `dFdx` of the height is cheaper but works in 2×2 pixel blocks, so joints come out stepped. In the example the difference was slight at projection distance and cost 0.3–0.6 ms: worth it for close shots.
5. **Turn the noise.** `vn` and `fbm` lie on a grid along the axes. As fine relief that reads as knitting on snow and a maze of right angles on leather. Close-up detail uses `vr`, `fbr` (turned grid) or `cells` (irregular grains, cracks).
6. **Broad relief uses `vp`.** The card blends texels in steps of 1/256; on a wide, tall relief the steps show as a fine square net. `vp` blends in the shader for eight reads instead of one: keep it for one or two broad shapes.
7. **Do not compute what has faded.** `fine(p, octaves, frequency)` skips the noise when the pattern is smaller than a pixel; `fbr(…) * show(…)` pays for it anyway.
8. **Look for the giveaway.** Concentric circles centred on every block, closed loops in marble (a level line of noise always closes; use bent planes), a black joint of constant width, a perfectly blank enamel: each says "generated". Move the centre outside the block, let a vein swell and die out, make the edge uneven, leave brush strokes.
9. **Keep contrast low.** Strong rings on a narrow leg read as fluting; a strong joint reads as a grid.

Look at each recipe on a flat plate and on a sphere, close up and at the distance of the shot.

## Reflections in the floor

| | `createFloorReflection` | `mirrorFloor` |
|---|---|---|
| Shows | only what is already on the screen | everything, including what is behind the camera |
| Cost | the same for any scene (about 1 ms on an Apple M1) | another drawing of the scene |
| For | parquet, tiles, stone in a heavy room | a mirror-like floor, water, a light scene, objects whose hidden side must be seen |

Order: world → floor reflection → depth of field and occlusion → grading. Pass the depth texture of the same frame and a separate target. Take the strength from the scene: 0.6–0.9 for a waxed floor.

- **Outdoors strength is 0.** The floor is found by its height, so snow or grass at that height starts to shine.
- An object that leaves the frame takes its reflection with it; the effect fades near the edges, so keep the main reflected object away from them.
- Do not randomise the first step of the ray: the noise turns into a grid of dots under tables.
- A reflection brightens the floor under captions: run `contrast.py` again.

## Proof

- `shimmer.py` for textures in motion. `dyn.py` does not see them: it compares small copies of the frame, and stayed at zero flags in a build with fading switched off. `shimmer.py` gave at most 1.2 % in the worst block normally and 6–14 % in such builds.
- Before believing an on/off comparison, check that the two frames differ at all: a switch that never reached the page looks exactly like "no effect".
- Orders of magnitude from a room with four tables, a dozen kinds of surface and one shadow (Apple M1): all recipes against flat colours +2 to 3 ms a frame; merging 605 → 39 draw calls and 20.7 → 17.2 ms.
