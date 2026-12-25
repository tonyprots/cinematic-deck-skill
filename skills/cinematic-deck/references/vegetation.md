# Grow vegetation from recipes

Use [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) (`threejs-tree-gen`, MIT) whenever a tree, shrub, crop, grass or rock appears on screen. It grows 2,037 presets from a species name and a seed: wood, foliage, bark maps with height, wind and impostors, all in Three.js. Do not model a tree by hand and never stand in a cone or a sphere for one: gate 3 bans it, and the library makes the real one in seconds.

[meadow-take.js](../assets/meadow-take.js) is a working study: a 22 s push from a wide shot of a lone oak to its bark, with a gust at the midpoint, grass, terrain and five impostor trees. Run it before planning a vegetated world, and copy only the part you need.

## Install and bundle

```sh
npm install three@0.187.0 github:SamG-Coder/ProcThreeTree#v2.21.0
```

Install it while there is a network: a show made with `MODULES=` offline does not have it. Pin the tag: a new version grows different trees from old seeds. The module imports `three` itself, so set `resolve.dedupe: ['three']` in Vite. The whole species catalog is bundled: expect about 2.4 MB of JS (807 KB gzip) before any scene code. For an offline single file, inline it with `assetsInlineLimit`.

## Write the recipe into the score

A tree is `{species, seed}` plus a few settings. Put them in the storyboard card next to the shot, as you would a lens. The same recipe grows the same plant on every machine, so a seek reproduces the live frame and the motion check sees no false flicker. Choose species with `findSpecies({tags, anyTags, excludeTags})` rather than from memory.

## Budget by apparent size

| Distance | Build | Measured on M1 |
|---|---|---|
| Hero, under 30 m | `createTree({species, seed, detail: 'closeup', resolution: 1024, barkResolution: 1024, ridges, weathering, scars, lichen})` | English Oak 13 m: 608 k triangles, 2–3 s to grow |
| Background | `bakeImpostor(renderer, tree, {grid: 5, tile: 192})` + `createTreeLOD(tree, atlas, 70)` | 0.5–1 s per tree |
| Ground | `createGrassTile({preset: 'meadow', size: 8})`, at most 8 × 8 m per tile; clone it | dense tile about 96 k triangles; `quality: 'mobile'` about 14 k |

The probe frame held 4.7 M triangles and 110 draw calls and ran at a 33 ms median (p95 50 ms) at 1600 × 900 on an M1. For a 4K projector at device pixel ratio 2, use `quality: 'mobile'` everywhere except the tiles under the hero, and lower the shadow map.

## Closest frame of the bark

The bark shader traces relief in up to 13 steps. At 0.8 m and more, facing the trunk, it reads as cracks, ridges and lichen. Closer than 0.5 m it steps into visible layers, and at a grazing angle near the silhouette it smears into streaks. For a full-screen bark shot, either keep the camera beyond 0.8 m and near-frontal, or render that take offline in Cycles from a GLB, where the relief is real geometry ([prerender](prerender.md)). The GLB route was not tested in the probe.

Find the bark point by raycasting from the planned camera side to the trunk axis at the target height; never hard-code it, since every species and seed puts the surface elsewhere.

## Wind is the event

Call `tree.updateWind(seconds, amount)` and `tile.updateWind(seconds, amount)` from the scene clock, never from wall time, so a seek lands on the same pose. A gust shaped as a Gaussian in time gives the long take its midpoint event: crown and grass move together.

## Ground and loading traps

- Keep hills out of the camera corridor. A hill rising under the eye fills the bottom of frame with the terrain's backface.
- The grass tile border is visible in a wide shot. Lay cheap tiles across the whole wedge the opening camera sees and tint the far terrain to the average grass colour, not to the soil.
- Growing the probe took 5–10 s on the viewer's machine. Grow during the first stop, behind its text, or bake GLBs and impostor atlases at build time and embed them.
- Remove the loading overlay after its fade; an invisible overlay still holds its text and confuses checks.
