# Third-party work in this skill

All MIT; licence texts in `licenses/`. Read before running, 2026-12-25.

- `assets/soft-shadow.js`: adapted from hieugi/scenewright, `lighting-rig.js` (Hieu Nguyen, 2026), rewritten for the shadow maps of three r186.
- `assets/air.js`: our code; the order of passes, the fixed jitter and the halo of lamps only follow michaelheina/threejs-cinematic-skill-for-agents (`references/post-chain.md`).
- `assets/procedural-worlds.js`: the hash functions are "Hash without Sine" (David Hoskins, 2014), marked in the code.
- `assets/clear-water.js`: Aureliengmz/clearwater (Lumaris, 2026); the page, input, tap rings and adaptive resolution are removed. The MIT notice stays in the file.
- `assets/weather.js`: shaders adapted from veyra-lang/labs, `web/rover-pack/rainfall.mjs` and `fire.mjs` (Alexander Belov, 2026, commit 8b45559, read 2026-12-31). Rewritten so that every piece is a function of the scene clock; the box in front of the camera, roofs, the storm front and the seeds are ours.
- `assets/see-through.js`: the idea and the grain before the light are adapted from veyra-lang/labs, `web/rover-pack/veil.mjs` (Alexander Belov, 2026, commit 8b45559, read 2026-12-31); the noise of its shadows is "Hash without Sine" (David Hoskins, 2014). The window around a subject, the sweep, the distance to the lens, quarter-pixel grain and leaving shadows are ours.
- Effects, worlds, clouds and the ocean for clips: pradeepxkapoor/phenomena, gokayfem/glsl-studies, lovisdotio/cloud-lab, noniv/web-ocean (2026), kept in the `motion-film` skill, not copied here.
