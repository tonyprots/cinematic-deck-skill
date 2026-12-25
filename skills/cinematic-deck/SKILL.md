---
name: cinematic-deck
description: Build an interactive cinematic HTML presentation with art-directed worlds, long camera moves, staged reveals and material transitions. Use for an elaborate visual keynote, a cinematic lecture, or a request such as «кинематографичная презентация с длинными наездами и отъездами». Use html-deck for ordinary business slides.
---

# Direct a cinematic presentation

Give the audience a change they can witness and a conclusion they can reach for themselves. The presenter advances the argument by gesture. For readers, leave each settled composition intelligible and make the spoken thought available on demand. Write the show in the user's language.

Before writing any code, read the **production gates** near the end of this file; they decide the order of work (storyboard → reference scene → the rest).

A 3D show starts from a ready project, not from an empty file: after the storyboard is approved run `scripts/new-show.sh <folder>` and open [the engine guide](references/engine.md). It brings the engine, the finish of the picture, ten transitions, the text layer, overview and presenter window, offline build with fonts, public copy and three finished example scenes that set the level. Replace the examples, keep the engine.

## Reconstruct a world in code

When a reference earns its images through procedural rendering, use that same production constraint unless the user explicitly wants another medium. Author the visible subjects, surfaces, lighting, atmosphere and motion in executable code. Keep image-generation, photographic projections, third-party models, prepainted background plates and baked video out of this mode. Fonts are type. Runtime-generated textures and caches are legitimate when their source function ships with the show. The photographic and baked-media recipes elsewhere in this package apply only to other briefs.

Before multiplying scenes, build the hardest shot at audience resolution. Define its shared physical field (for example a height function of position and time) and three consumers: geometry or ray intersection, surface shading, and an object that responds. Place an identifiable unit in the scene. Write the physical event that must happen halfway through the camera move. Solve visibility from both sides of an interface when the camera crosses it. Sample the closest part, the crossing, and the departure in Chromium. A convincing stop should survive a change in time or viewpoint: the reflection moves, a shadow meets another surface, or a near object occludes a previously visible distant one. A camera dolly over a colored background cannot supply that evidence. For a technical diagram, encode the quantities in distances or durations and derive every moving mark from that same model.

Budget detail by apparent size. At silhouette scale establish recognition; at working distance add construction, joints and environmental contact; in macro use tool marks, angular highlights, changing optical path or material deformation. Use a seeded generator for stable subpixel detail and screen-space derivatives or mip filtering to prevent shimmer. For a worked small implementation of machined surfaces and reproducible paper, see [the engraving functions](assets/engraving.js). Reserve abstract illustration and typography for ideas those media can show more clearly. Inspect the whole show for external requests and embedded image/video payloads before handing it to a critic.

Use the [executable WebGL studies](assets/procedural-worlds.js) to inspect three complete approaches. Include the script locally, create a dedicated canvas with its intrinsic rendering dimensions, then call one factory once, e.g. `const render = makeOcean(canvas); render("basin", 13.4, canvas.width, canvas.height)`. Time is absolute from the start of a scene. Draw only the active canvas. To move the camera, edit the authored trajectory in that world. To change the phenomenon, find the shared state feeding its material, moving object and camera, then rebuild their relationship for the new subject.

| Factory | Scene and length | Inspect in motion |
|---|---|---|
| `makeOptical` | `reader` 24 s, `loop` 29 s | Resolution target through glass, refracted highlight, interference fringes, rotating wet lap. |
| `makeOcean` | `basin` 27 s, `shore` 24 s | A single crest meets two structures; the camera crosses the waterline. The same surface locates foam, reflected lights and a boat. |
| `makeCosmos` | `mirror` 25 s, `distance` 26 s, `night` 18 s | Occluding sails against stellar granulation; phase-matched departure into dust; one star dims against its neighbours. |

## Write the score

When the user explicitly requests a maximalist show on the scale of an elaborate reference, begin with [budgeting the whole production](references/production-budget.md). Write several contrasting treatments **before** selecting a recurring object. Estimate the running time of meaningful action and the number of independently developed worlds. An opening can be a social situation, an unassuming screen the audience expects to use, a question with a physical demonstration, or a thing someone could hold.

Let something happen that changes what the viewer expects. Carry the resulting question into the next scene. Bring an earlier gesture, viewpoint or object back when its meaning has changed. Write a line for each scene in a working score:

`first image → visible action → inference the audience can now make → object or movement handed to the next scene`

Use observable verbs. A growing queue and a rig that finishes just one test show a limit. For a forecast, establish the observation, identify the assumption when it begins to drive the picture, then let the audience see the consequence of changing a decision.

Vary what it means to look. Storyboard several middle frames as actual pictures. Stage a sight gag, an estimate the audience can get wrong, a physical experiment, a human consequence or an impossible scale according to the brief. Change what viewers discover, how they discover it and the world that makes the discovery visible. Build intimacy and humour into the rhythm of an expansive show. Give its boldest idea enough visual ambition to be startling.

Match the breadth of the score to the user's question. For an open-ended, maximalist brief about a whole future, the opening object is a point of departure. Once the mechanism is clear, follow a consequence **out of the first setting**. Let it change who can act, what becomes scarce, what people experience or what can physically exist. Show that consequence becoming the cause of a further change. Give the last act a discovery that would have been impossible to illustrate in the opening room. The return to a human-scale choice earns its place after the viewer has experienced that change. Allow as many scenes and beats as this causal chain needs.

Read the proposed middle third as if you had walked into the room late. Can you point to what has changed, feel its magnitude against an ordinary object and understand why it matters to the people or world in the brief? If decoding a long take requires remembering two previous conversions or an instrument protocol, simplify that dependency. In one production the two echoes, a chosen tick length and the lunar light delay described a correct experiment that three critics could explain. All three preferred a film whose moving subject kept meeting a chair, a house and a city. Give a concept air to become extraordinary. When a theme promises a whole possible future, stage what happens *in* that future for a substantial part of the running time.

For an explanatory keynote, consider an essay made of experiments. Each reveals another property of the **same phenomenon**. Try removing the names of the people and places from each act. Does the visible event still tell the viewer something precise about the subject? Try replacing the central mechanism with a windfall, a faster ordinary computer or a generous benefactor. If the second half works equally well, shorten that application and spend its time demonstrating something that only the central mechanism could do. Run the [continuity test](references/production-budget.md#keep-the-phenomenon-visible) before committing to a treatment.

## Build the show

Read the [staging and rendering guide](references/stagecraft.md) when choosing how to draw. For a world, a push-in or a pullback, use [directing a long take](references/long-take.md). Grow every tree, shrub and lawn from a recipe with [vegetation](references/vegetation.md). Give the important travel its own screen time and an event in the middle. Prototype the most difficult pair of neighbouring scenes and their seam first. Watch them at delivery size before building the rest.

Build the closest frame of each principal world first. A station concourse entered at eye level needs inhabited, individually legible detail at that distance. A universal field of stamped windows quickly exhausts what the camera can reveal. Build detail in the materials, geometry and active light at the largest intended projection. For a separately requested photographic treatment, [camera-projected photography](references/projected-photograph.md) explains how parallax and occlusion work inside a staged set. Compose captions, light and action together.

Set the settled poses before animating. Make back-navigation reproduce a pose exactly. For an object match, stage the shared edge, position, light or direction on both sides and keep the object recognisable through the seam. Make a clean cut where the story needs an interruption. The show is silent unless sound was asked for (see below).

Review thumbnails with the words blurred. If consecutive arguments repeatedly look like an illustration beside a text column, stage one **from inside the event**. Let an instrument, a surface, a moving object or an inhabited landscape take over the screen. Reveal the caption when the audience has seen what it names. Design the spatial transformation across a seam before selecting its effect. The [material renderer](assets/material-cut.js) can carry the previous frame physically into a new prop.

Provide a visible first advance, keyboard and touch, reduced motion, notes or a transcript and a way to revisit scenes. An offline HTML file needs its media and fonts embedded or bundled, correct character coverage and a thematic favicon.

## Production gates

Each gate comes from a defect a presenter caught on a real production. Read [the production lessons](references/production-lessons.md) once before the first build; re-read only after context compaction. It covers the reasons, the parallel sub-session protocol and the engine and capture traps.

These gates override the order implied by earlier sections. "Build the hardest shot first", "prototype the hardest pair and its seam first" and "render the closest view of each environment" all happen **after** the storyboard is approved. They describe the reference scene: the hardest stop plus its outgoing seam, built once, at final quality. By default the show is procedural-only (no generated, photographic or baked media) unless the user asks otherwise.

Scope to the deadline. Converting a business deck means a few worlds (about one per act), each hosting several stops. Multiple treatments, whole-future consequence chains and blind comparison with a reference belong only to an explicitly maximalist brief or a request to beat a reference. A chart keeps its exact values: show it as a sharp 2D layer or a screen inside the world, its key number on the first frame.

When the user asks for a quick look ("покажи хоть что-то через час"), the answer is the storyboard sheet. Say plainly that 3D starts with the reference scene after approval. Never answer a time-boxed request with a primitive 3D sketch.

1. **Storyboard before any 3D.** The first artifact is a storyboard sheet, not a scene: one card per stop with the on-screen text, the visible action, the transition and a 2D sketch. Show it to the content owner and fix the scene list before writing a camera. Never build a "rough 3D animatic" — it is where primitive scenes come from.
2. **The first 3D scene is the reference, built at final quality.** It has its shader environment, light, materials and closest-frame detail from the first commit. Later scenes start from its environment and material kit, never from an empty white stage. From that first build, put a visible `scene.beat` frame number in a corner.
3. **No primitive showings.** Bare boxes, spheres, cylinders or capsules without their own material, and a plain white or grey studio background, are banned on every showing, interim ones included. Before each showing, compare the contact sheet with the reference scene and list the scenes that fall short; those scenes are not shown.
4. **Beats autoplay.** Add a click only where the presenter must finish speaking. The number or claim a slide exists for is on its first frame. Closing sequences chain into the next scene without a click.
5. **Text is a sharp screen-space layer** drawn after grading at native resolution. Captions are large and placed beside what they name. Anchors freeze once the camera settles. Lines never overlap on a fast click.
6. **Every stop changes something, and every metaphor reads without its caption.** Nothing passes through anything else.
7. **Every seam has an owner and a frame contract.** Check it at 0, ¼, ½, ¾ and 1 of the transition, in the same mode the audience will see.
8. **Check in motion from the first build** with [the motion check](scripts/deck-checks/dyn.py). Run gaps, contrast and a payload search for embedded images and video before every merge and showing. The [deck checks](scripts/deck-checks/README.md) describe the test API they need.
9. **Spend tokens where the picture is.**
   - Run the asset studies (`assets/*.js`, 30–100 KB each) in a browser and `grep` the one function you need; never read them whole. Open a reference file only when its step comes up.
   - View contact sheets at reduced scale, one per scene, and discard intermediate frames; open a single frame at full size only to judge text or flicker.
   - Run captures and motion checks in the background and read only their flag lines.
   - Start parallel sub-sessions only after the storyboard is approved and the reference kit exists; brief each with its scenes, the kit and these gates, not the whole history.
   - Fix a scene a presenter has rejected twice by changing the idea, not by a third round of tuning.

## Raise the picture of a finished show

When the story is approved and the request is about graphics quality ("прокачай графику", "looks like primitives", "make it richer"), read [the graphics pass](references/graphics-pass.md). It keeps text, stops and timing fixed, looks for the cause in light, reflections, figures and noise before touching the engine or adding a library, and proves the result against the old build. [scene-light.js](assets/scene-light.js) carries the tools: bounce light, a mirror floor, a scene's own environment map, uneven metal, texture noise and static merging. Use the same tools for the reference scene of a new show.

For recognisable wood, brick, metal, stone or cloth, for grain that survives merging and for reflections in a floor, use [surfaces.js](assets/surfaces.js) and [floor-reflection.js](assets/floor-reflection.js); open [surfaces](references/surfaces.md) before choosing a material or writing one.

For vehicles, spacecraft, instruments and other machines use [hardware.js](assets/hardware.js) (painted hulls, foil, joints, cable looms, wheels); open [machines](references/hardware.md) first.

For beams of light in a dark room, the glow of a lamp, shadows that soften with distance, clear water, or a finished effect (explosion, silk, sparks) as a clip inside the show, open [light and air](references/light-and-air.md).

For people, use [figure.js](assets/figure.js) with the clothes in [wardrobe.js](assets/wardrobe.js); open [figures](references/figures.md) before casting a scene, making people talk, look at each other or walk, dressing somebody, letting a hand hold something or adding a garment.

**A show is silent by default**: no recordings, no player, no mute key in the build. Add sound only when the user asks for it or tells you to go all out («на максимум», "everything you've got"); a cinematic or ambitious brief alone is not such a request. Then use [scene-sound.js](assets/scene-sound.js) and open [sound](references/sound.md) before choosing the first recording. Only what physically happens on the screen sounds, on the second taken from its motion.

## Keep it smooth

The starter project has [smooth-show.js](assets/smooth-show.js) wired in: buffer size, warm-up, transitions, drawing rate. In an engine of your own wire it together with the reference scene. Open [playback speed](references/playback-speed.md) when wiring it, or on "it lags", "it stutters on the projector", "the laptop gets hot"; it starts with a table of causes. Before a showing run `live.py` from the [deck checks](scripts/deck-checks/README.md) with `COLD=1` at pixel ratio 2, alone on the machine: no shader is built on stage and no tick exceeds 50 ms.

## Rehearse and compare

Capture every beat and sample every important cut. Inspect each at projection size and then on a contact sheet. Redraw generic illustrations around the actual claim. Merge identical stops or give them a visible change. Rehearse the normal entry, rapid navigation, back, final stop, reduced-motion path and, if the show has sound, its unlocking by a gesture. Measure gaps between adjacent text/control blocks on every stop, fixing accidental gaps below 8 px. Check a small screen, the favicon and browser errors. The [rehearsal tool](scripts/rehearse.py) uses the capture contract in the staging guide.

When every scene is built, or on "look at it critically", "send the file to the organisers", "we need a backup", open [finishing](references/finishing.md): one critical round by fresh eyes with a hard list of what must not change, a public copy without the presenter's notes, a spare deck taken from the show. Keep the notes in one file of their own from the first build. The working file never leaves the project; only `public.html` with a clean `public.py` does.

Watch the longest shots at authored speed. Mark the second at which the viewer first understands the current event and the second at which the next discovery becomes visible. Give productive waiting a purpose. Trim a stretch that has already communicated everything on screen. Plot recognizable reference objects across a scale change, then inspect the actual handoff with captions covered. The [production guide](references/production-budget.md) provides a timing comparison and a geometric rehearsal. Rehearse the visible outcome of any audience choice.

If asked to beat a reference, give an independent critic both complete works under random labels with the same brief and viewing conditions. Save the verdict before revealing the key. Allow a tie. Ask for specific moments in both works, an overall preference and the actual viewing method. Revise the skill and the production after a loss or tie, then test the changed work with fresh eyes. Retain earlier results and the limits of the test.

For a concrete precedent, consult the [13-scene score of The Last Boring Slide](references/the-last-boring-slide.md) and the [technical shot breakdown](references/shot-breakdown.md).
