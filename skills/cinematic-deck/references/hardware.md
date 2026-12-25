# Machines: hulls, joints, cables, wheels

Open when the picture has a vehicle, a spacecraft, an instrument, a robot or a machine tool, or when one of them looks like smooth plastic boxes. Code: [hardware.js](../assets/hardware.js), on top of [surfaces.js](../assets/surfaces.js). Fix the light first ([graphics pass](graphics-pass.md)): bare metal without an environment is black.

## Why a machine looks like a toy

Not for lack of polygons. In order of effect:

1. **One box, one colour.** A real body is layers: a frame, sheets standing 1-2 cm off it, a rim, a tray below, doors with screws. Every layer gives a thin shadow. Build three or four before any detail.
2. **Parts meet by passing through each other.** Between two moving parts there is a housing with a flange and bolts: `joint()`.
3. **Nothing leads anywhere.** Power and signals travel in cables. A `loom()` of 3-5 thin ones with ties every 15-20 cm sets the scale better than any texture; a single rope as thick as all of them reads as a toy.
4. **Clean and even.** Paint chips at the edges of sheets, grime runs down from joints, dust climbs from the wheels and lies on what looks up. Dust is the colour of the ground of this very scene.
5. **No small print.** One plate with a number, one with a warning: `label()`. Nobody reads them, everybody misses them.

## Use

```js
import { hull, alloy, foil, solarCells, loom, joint, roverWheel, label } from './hardware.js';
const P = { color: '#E9E6DE', dust: '#B4714A' };                                    // paint, dust of the place
const body = hull(P, { panel: [0.46, 0.21], dusty: 0.75, low: [-0.22, 0.12] });      // sheets 46 x 21 cm, dirty below, clean above
const door = hull(P, { panel: null, bolt: 0, dusty: 0.5 });                          // one piece
joint(arm, 0.066, 0.15, { body: dark, metal: turned });                              // axis along y
loom(body, [[0, 0, -0.8], [0, 0.01, 0], [0, 0, 0.8]], { r: 0.0085, count: 4, mats: wires, tie });
```

| Material | For | Parameters to set |
|---|---|---|
| `hull` | painted sheet metal | `panel` (metres, or `null`), `bolt` pitch, `screw` radius, `round` = radius for a cylinder along y, `dusty`, `wear`, `low` |
| `alloy` | shafts, brackets, treads | `turned: true` for anything made on a lathe, `dusty` |
| `foil` | crumpled gold or silver film | `size` of a facet: about a fifth of the part, `crease` about a tenth of `size` |
| `quilt` | thermal blankets, padded walls | `cell`, `puff`, `round` |
| `solarCells` | panels | `cell`, `dust`. Fades to an even tone when a cell is smaller than a pixel |

Parts: `lathe` (a profile), `cable`, `loom`, `joint`, `roverWheel`, `label`. All sizes are metres, all patterns live in the part's own axes: build in real size, never `mesh.scale`.

- `low: [dirtiest, clean]` are heights in the part's own axes. For a part that should have no gradient put both far below it.
- Each set of parameters is one shader. Four or five materials dress a whole machine; make them once and share them.
- Sheet size follows the part: 2-4 sheets along the short side. Joints on a curved dish or a narrow tube read as floor tiles: `panel: null`.
- Two or three paints of close tone, one dark, one metal, one accent (foil). More looks like a construction set.
- A surface seen from the side for the whole shot needs geometry, not only relief: rim, screws, hinges, louvres.
- White paint and foil burn out first. If the hull is a flat white patch, lower the key light before darkening the paint.
- `ao` in the look ties the layers together: `aoRadius` about 0.3 for a machine the size of a car, less for an instrument.
- `castShadow` on cables and screws is worth its price in a close-up and nothing in a wide shot.

Look at the finished machine from the camera of the shot, at the closest moment, next to a photograph of a similar real one. Name three things the photograph has and yours does not, add those, stop.
