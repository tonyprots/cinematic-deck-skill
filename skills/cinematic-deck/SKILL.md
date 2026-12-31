---
name: cinematic-deck
description: Create or refine a cinematic three.js HTML presentation with procedural worlds, long camera moves and staged reveals. Use for an elaborate visual keynote, a cinematic lecture, «кинематографичная презентация с длинными наездами», or rehearsing, troubleshooting and exporting an existing cinematic-deck show. Use html-deck for ordinary business slides.
---

# Direct a cinematic presentation

Let the audience witness a change and infer the point. Keep the presenter in control of the argument. Write the show in the user's language.

## Start with the requested task

| Task | Start here | Evidence to return |
|---|---|---|
| New show or a conversion | [Storyboard](#storyboard), then a reference scene and its outgoing transition | What a viewer inferred, the finished offline file and rehearsal results |
| Improve an approved show | Save a baseline. Use the [graphics pass](references/graphics-pass.md) and [critical round](references/finishing.md) | Matched frames and a strict `frozen.py` comparison of words, notes, clicks, timing and order |
| Diagnose stutter, heat or loading | Reproduce the exact moment. Use [playback speed](references/playback-speed.md) and compare like-for-like runs | The cause, the change and a repeat measurement at the same quality |
| Make a cover, a poster or a link preview | An existing build and [a poster frame](references/engine.md#a-poster-frame) | The picture, compared with the live frame and viewed at 400 px |
| Rehearse, prepare copies or export video | Use the existing build for [rehearsal](#rehearsal), [delivery](#delivery) or [MP4](references/engine.md#a-film-of-the-show) | Only the requested files and checks relevant to them |

Keep an existing project's engine and approved content unless the user asks for a change. A new WebGL show uses the starter. Open references only as their subjects come up.

**New version of the skill.** Once per conversation, at the start, run `python3 <skill folder>/scripts/update_check.py`. It asks GitHub at most once a week and is usually silent. If it prints a new version, tell the user the number and ask whether to update now. On a yes, first warn that the update replaces the skill's files together with any edits made in them, then run the printed command and run the check again with `--now`. Silence means the update is in place: reread this file and go on. The same message means it is not, for example because the install is pinned to an old tag: say so and work with the current version. For a Claude Code plugin trust the answer of the command itself, since the new version loads after a restart. On a no, or without an answer, work with the current version and do not bring it up again in this conversation. Never update without consent. Existing shows keep their own copy of the engine and do not change.

## Storyboard

For a new show, establish the audience, decision or discovery, deadline, running time and source material. For a business deck, use a few worlds, often one per act. Preserve chart values, units, signs and sources. Derive related numbers and visible quantities from one model. Mark where observation gives way to assumption or forecast.

For an explicitly maximalist brief, compare contrasting treatments and budget the action with [the production guide](references/production-budget.md). Study the user's reference if supplied. For *The Last Boring Slide*, see its [score](references/the-last-boring-slide.md). Develop original scenes for this brief.

Copy [the storyboard sheet](assets/storyboard.html). Write a card for every presenter stop with the words, source, sketch, action, clicks and transition. State **what the viewer should infer** and **what visible change proves it**. For a camera journey, sketch its middle too. A return to a familiar room works when something has changed there.

Show the sheet for approval before starting 3D, unless the user has already approved the plan or asked you to proceed independently. A quick preview at this point is the sheet. Skip rough 3D mockups.

## Build and test the hardest pair first

1. Run `scripts/new-show.sh <new-folder>` and follow [the engine guide](references/engine.md). Replace all example scenes, text, notes, title, language and icon. Use a single shared kit and check [brand names and logos](references/production-lessons.md#9-brand-and-naming) where relevant.
2. Build the hardest scene and its outgoing seam at delivery resolution. Start with the closest view, finished lighting, materials and environment. Show what happens midway through the move. Keep the visible `scene.beat` number for review. Avoid bare primitives and placeholder studios even in previews.
3. **Test the inference before expanding.** Use `shoot.py --no-captions` on the beginning, important intermediate poses and result. Give the numbered images to a fresh reviewer without the expected answer. Ask what changed, how much time seems to pass and what remains in the next shot. Compare their reading with the storyboard. If the intended mechanism is missing, change the action or framing before polishing. Exact labels and figures can remain in the text layer.
4. Rehearse the pair live and verify that seeking reproduces the entrance. Check the seam at 0, ¼, ½, ¾ and 1 and the first frame after it. Use one owner per seam and specify the object, screen position and motion carried across. Vary how long the presenter waits. Verify that navigation back restores the intended pose.
5. Expand from the approved kit. Give [parallel contributors](references/production-lessons.md#parallel-sub-sessions) only their scenes, the shared kit, acceptance criteria and an independent build. Review each contact sheet against the reference before showing it. Fix weak scenes or tell the owner which are withheld. After two rejections of the same idea, revisit the idea.

## Direct each scene

- Every stop changes what the audience knows. Autoplay internal beats. Add a click where the speaker needs to finish a thought. Keep a slide's key claim visible on entry. A staged demonstration can reveal its answer after the evidence. Chain the closing action automatically when speech permits.
- Keep objects in contact with what supports them and clear of obstacles. Share props across wide and close views. Keep projected text sharp after grading at native resolution and clear of moving or bright objects. Freeze anchors when the camera settles. Try rapid clicks and verify adjacent lines never collide.
- Let a viewer who arrives halfway through understand the stakes. Check the middle frames together. If the same text-and-illustration layout repeats, put the camera inside the event. Watch the longest takes at authored speed and trim time after the last discovery.
- Default to procedural visuals. Keep downloaded models, generated or photographic plates and baked video out of a procedural brief. Embed fonts with the characters and licences the show needs. For an explicitly photographic treatment see [projection](references/projected-photograph.md). Get consent before using a baked clip in a procedural show.
- **Silent by default.** Include no player, recordings or mute key unless the user requests sound or expressly asks for everything («на максимум»). Then follow [sound](references/sound.md). Time each cue to a visible cause and verify silent playback still makes sense.

## Choose a technique

| Subject | Open when needed |
|---|---|
| Rendering, physical fields, optics, ocean, space | [Stagecraft](references/stagecraft.md), [procedural studies](references/procedural-worlds.md) |
| Camera paths, a wall or object in the way, transitions | [Long takes](references/long-take.md), [engine transitions](references/engine.md#transitions), [material cuts](assets/material-cut.js) |
| Surfaces, grain, floor reflections and vegetation | [Surfaces](references/surfaces.md), [vegetation](references/vegetation.md) |
| People, clothing, gaze, walking and grip | [Figures](references/figures.md) |
| Machines, vehicles and mechanisms | [Hardware](references/hardware.md) |
| Light beams, glow, soft shadows, rain, snow, dust storms and water | [Light and air](references/light-and-air.md) |

Run large studies in a browser and inspect only the functions you need. Use small sheets for composition and full-size frames for type, contact, texture and flicker.

## Rehearsal

After each edit, rebuild the working copy (`node build.mjs` in the starter) and [check](scripts/deck-checks/README.md#individual-checks) the affected scenes and transitions in motion. Scan for embedded media before each merge and justify each hit. For capture problems see [tooling notes](references/production-lessons.md#capture-and-tooling-gotchas).

Before a showing, run [`check.py --stage`](scripts/deck-checks/README.md#one-verdict). Check gaps of at least 8 px, contrast through changes of light, motion, seams, payloads and shader warm-up. Measure the live show alone with a cold cache at DPR 2. Investigate any program built on stage or tick over 50 ms. Record actual resolution and quality. Recheck on a quiet machine if load confounds the result.

Verify a visible first advance, keyboard, touch, overview, notes, back, rapid clicks, last stop, autoplay with reduced motion, small screen, favicon, errors and offline operation. For sound, test gesture unlocking and mute. For the finished show run [one critical round](references/finishing.md) with the approved content frozen.

If asked to beat a reference, show both complete works in random order under blind labels with the same brief and conditions. Save the verdict before revealing the key. Allow a tie and record specific moments, viewing method and limits. Revise the production after a loss or tie and retest. Propose reusable lessons separately. Edit this skill only when requested.

## Delivery

Prepare fresh copies from the final build using the starter's [`./release.sh`](references/finishing.md#one-command-before-handing-over). Keep speaker notes in their own module. Only the checked `public.html` and `spare-public.html` are audience copies. Keep working files, speaker backups and review data private. For MP4, verify duration, dimensions and the actual cuts in the exported video. State any skipped checks. External delivery requires the user's instruction.
