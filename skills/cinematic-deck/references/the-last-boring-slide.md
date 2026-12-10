# The Last Boring Slide — a 13-scene score

The saved self-contained HTML, scene source and Chromium playback give 13 scenes, 43 presenter-controlled beats and 12 boundaries. Ten effects are registered, including a fade. Treat the talk's figures and forecasts as the author's material and verify any claims used in another talk. [Public artifact](https://claude.ai/artifact/Cy2d8Vn63CnzCtonA1LSah)

| Scene · beats | What happens | What carries into the cut |
|---|---|---|
| 1. Office · 3 | The agenda, Arial and blue footer establish an ordinary deck. The long third beat edits it in front of the audience until a chart appears. | The white chart fills the screen, then acquires edges and thickness. |
| 2. Tower · 4 | A curve that lay against its axis climbs a white tower into cloud. Dates and former heights preserve the measure. | The chart folds into a boat. The earlier image survives on its sides. |
| 3. Anchor · 3 | The camera at the waterline finds the anchor chain beneath the boat. Breaking the connection releases tension. | Foam sweeps the lens and a flat yellow machine appears behind the droplets. |
| 4. Loop · 4 | A fan gives a fraction an area, gears couple and one small machine becomes the next machine's contents. | The coloured mechanism becomes one glowing rectangular screen. |
| 5. Swarm · 4 | A single screen becomes a terrain of working screens. A clock accumulates hypothetical years of thought during the audience's own time. | The surface comes apart in turning pieces. |
| 6. Dominoes · 3 | The same growth ratio takes a chain from tabletop to skyline. City towers measure the last block. | Its numbered face fills the frame. Impact introduces a wall calendar over 1.9 s. |
| 7. Calendar · 4 | Equal days distort until a year's activity fits in one square. | The edge of the paper frames a dark landscape. |
| 8. Lamp · 3 | One light barely reveals rock, several sketch a valley and dawn reveals its great arches. | A bright source and defocus connect the valley to a lit planet. |
| 9. Select all · 3 | A selection box from the office takes hold of Earth. An assembly gradually encloses the light source. | The picture contracts into a luminous line and opens a room with a target. |
| 10. Aim · 4 | An error of one degree starts small, then the beams travel to astronomical distances. Undo is disabled in the edit menu. | A tear runs through the menu and opens onto two outcomes. |
| 11. Futures · 3 | The audience moves the boundary between two futures of the same shore. One camera keeps the comparison legible. | The landscape reduces to one frame among the previous scenes. |
| 12. You are here · 2 | Travel back down a ribbon of those scenes. From its base the rising curve looks flat. | The camera enters one white slide on that ribbon. |
| 13. Questions · 3 | The office footer returns. The question changes and the whole page finally tilts by one degree. | A held silence gives the original aiming error its final meaning. |

## What the source establishes

A scene object carries an ID, beat list, speaker notes, incoming transition and renderer factory. Each beat has a duration, optional delay and hold. Input directs the clock. A repeated advance can accelerate an unfinished scene transition before the next beat. Even the page counter takes part in the story, rising to infinity and later returning to one.

WebGL 2 and three.js compose the image. Fragment shaders generate water, clouds, atmosphere, lighting and materials. Text drawn on a 2D canvas becomes a texture, so its position survives a fold. The 5,077,528-byte HTML contains the engine, nine font files, an Earth image and thirteen thumbnails. The thumbnails serve both the overview and the final ribbon.

A transition takes two scene textures and progress. The nested rectangular entry lasts 3.2 s, the exit 2.8 s, the fold 3.4 s, the wave 2.6 s and the contraction to a line 2.4 s. Timing gives a viewer time to recognise intermediate states.

Web Audio synthesises impact, material resonance, wind and water from oscillators, noise and filters, scheduled by scene and beat. Presenter controls include sound, notes, overview, blackout and autoplay. Holds are part of the composition.

The engine warms scenes, parks distant resources and changes framebuffer resolution against measured frame time. The linear size steps are 1, 0.84, 0.70 and 0.58. Test-mode seek advances simulation at 1/60 s and the transition probe can stop at a specified fraction. Measure actual playback on the delivery device.

The public evidence establishes timings, implementation and visible choices. The author's conversation, sketches, later prompts and production order are unknown. Prototype a single adjacent pair, then ask a viewer to follow its shared object through a before/middle/after strip. The [shot breakdown](shot-breakdown.md) covers the sea and the last ten scenes in more detail.
