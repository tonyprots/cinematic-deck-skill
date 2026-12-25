# Production lessons

Learned on a real production: a long business deck turned into procedural three.js scenes over several feedback rounds, with a coordinator and parallel sub-sessions. The defects traced to the causes below. Each rule names the defect that produced it.

## 1. Gate quality before the first showing

- **Storyboard first, in 2D.** Each stop has words, a source, an action, a sketch, the intended inference, the visible evidence and a transition. Sheet to copy: [storyboard.html](../assets/storyboard.html). It fixes the scene list with the content owner at the cost of minutes, not rebuilds. Do not substitute a "rough 3D animatic": every primitive scene in that production started as one.
- **The first 3D scene is the reference scene, at final quality from its first commit**: shader environment, real light, an event during the camera move, detail matched to shot size. Extract its environment, lighting rig and materials into a kit; every later scene starts from that kit.
  - *Defect:* v1 and v2 were shown as "white studio + low-poly primitives"; two full rebuilds followed. Only the planet scene reached the bar, and it became the reference in v3.
- **Banned on any showing, interim included:** bare primitives (box, sphere, cylinder, capsule) without their own material; a plain white or grey studio background; flat-coloured `MeshBasicMaterial` stand-ins for physical objects.
- **Pre-showing comparison:** put the contact sheet next to the reference scene's sheet and write one line per scene — matches / falls short and why. Scenes that fall short are fixed or withheld, and the presenter is told which.

## 2. Beats run on their own; clicks are rare

- Default every beat to autoplay. Add a click only where the presenter must finish a sentence before the picture moves on.
- On a status slide the key number or claim is visible on the **first frame** after the transition. For an experiment, show the question or premise first, then let the action reveal the answer.
  - *Defect:* the key figures of one slide were requested "show immediately" in four separate rounds.
- The first frame after any transition already has the scene's world and its headline. An empty background, a half-drawn title or objects still assembling count as defects.
- Closing sequences chain automatically (pullback → reaction → next scene) with no waiting click and no pause longer than about 1 s.
- Trim every move to the second at which it has communicated. "Too long" was a comment in every round.

## 3. Text is a separate, sharp layer

- Render text after grading and post-processing, in screen space at native device resolution: no mipmaps, pixel-snapped, never grained or upscaled. Keep the canvas at the device pixel size up to 2880 px wide; cap only the 3D picture below that ([playback speed](playback-speed.md)).
  - *Defect:* the canvas was capped at 1920 px on retina, and text inside the scene render target went blurry everywhere.
- Captions are big words placed next to the thing they name, not small subtitles at the bottom edge.
- No text over a moving or bright object. Give white text a scrim, or move it. Run a contrast check on every stop, the HUD frame number included.
- Text anchored to moving 3D objects must **freeze its anchor** once the camera settles. Otherwise it jitters (the "text jumps" defect).
- In a fast-click sequence, an incoming line must never overlap the outgoing one. Fast-forward the outgoing motion and hold before the next line enters.

## 4. A metaphor must read correctly without its caption

- Start with the reference pair. Capture it with `shoot.py --no-captions` and ask a critic who has not seen the caption: "What does this picture say?" Compare the answer with the source slide's claim.
  - *Defect:* game tokens that read as gambling, falling money that pointed at the wrong cause, a network diagram that looked like a biological specimen.
- Physical plausibility is part of legibility:
  - nothing passes through anything (a tool through a door, a moving part through its holder);
  - every object hangs on something visible;
  - characters walk along aisles, not through windows.

## 5. Every stop must change something

- Before building, run the score through one question per stop: "What does the viewer learn here that they did not know one stop ago?" If the answer is nothing, merge the stop or cut it.
  - *Defect:* duplicate phrases in neighbouring scenes, twin frames (1.2/2.1), and a whole scene repeating the previous one.

## 6. Design every seam explicitly

- Each seam has one owner and a one-line contract: "last frame of A shows X at screen position P = first frame of B".
- Check frames at transition progress 0, 0.25, 0.5, 0.75 and 1.
- Watch for these seam defects:
  - a missing transition;
  - a page flip where a camera move was expected;
  - a jump just before the cut;
  - a double zoom;
  - a white flash.
- If a scene renders differently in live playback than in test seek (for example a `live` flag that skips an entry glide), seam checks compare the wrong frames. Either make seek reproduce the live entry or verify the seam in live playback.

## 7. Check in motion from the first build

- Static contact sheets do not show flicker. Run a frame-by-frame motion check (`scripts/deck-checks/dyn.py`) on every scene as soon as it exists, not before the showing.
  - *Defect:* the presenter, not the tooling, found floor, monitor, window, door-light and brushed-metal flicker in three consecutive rounds.
- Specular aliasing:
  - set a roughness floor (≥ 0.35 on brushed metal);
  - add derivative-based roughness, e.g. `max(r, length(fwidth(normal)) * k)`;
  - reduce anisotropy.
- Thin emissive edges and high-frequency geometry under a moving camera need mip filtering or must be removed.

## 8. Figures at their closest frame

- Build and inspect characters at the largest size they appear: hands, lanyards, badges, chest details.
- What a character sits on or holds moves with it (chair turns with the body; the badge faces the camera, front side out).

## 9. Brand and naming

- Show your own brand only where the story is about you. A scene about "the world" uses neutral or competitor marks.
- Take logos from the official source, not from memory. Use full official product names exactly as the brand writes them; never a shortened or internal name.

## 10. Procedural means procedural

- Before every merge, search the build for embedded raster/video payloads (`data:image/png`, `data:image/jpeg`, `data:image/webp`, `<video`, `.mp4`), and justify each hit (fonts and runtime-generated textures are fine).
  - *Defect:* a sub-session inserted a generated photo.

## 11. Lock the scene list before polishing

- The storyboard (rule 1) is the place to cut scenes. Ask the content owner explicitly which stops survive before polishing any of them.
  - *Defect:* four scenes were polished across 3–4 rounds and then cut after the stakeholder meeting.
- Put a visible frame number `scene.beat` in a corner from the first build. Feedback refers to it ("5.3 flickers"); without it, the first rounds of feedback were ambiguous.

## Parallel sub-sessions

- One scene = one file (`scene-<id>.js`). Each sub-session works in its own copy and touches only its scene files and `<id>-*.js` helpers. The engine and shared modules have a single owner (the coordinator).
- When two owners must touch one file, record the base version, have the second owner rebase onto the current main version, and merge three-way. Never sync a whole directory over someone's copy.
- The merge picks up files by owner prefix. Check the build for missing new files right after each merge.
- Split each feedback round into a file: per-owner sections plus the verbatim dictation at the end. Conflicts are resolved by the verbatim text, and the presenter's direct word beats a coordinator's fix.
- Handoff notes live inside the project (for example `drafts/`) and are referenced by absolute path. Message sessions by their stable id, not their display name.
- Before deleting a scene, list which of its frames the presenter asked to keep.
- A round of improvements over finished scenes goes by [finishing](finishing.md): its forbidden list belongs in every brief, and the coordinator runs `frozen.py` with `OWN=` on each hand-in.

## Capture and tooling gotchas

- Write every full capture run into a new empty folder. Frames left from an intermediate build look exactly like defects of the final one, and they end up in the before/after sheet.
- `page.screenshot` does not capture a WebGL canvas reliably. Read `#stage.toDataURL()` after rendering the exact pose.
- Wait for `window.ready` before capturing anything. Capture text checks at DPR 2.
- Environment variables and the working directory do not persist between shell calls: use absolute paths and set `DECK=` in the same command. Run captures longer than ~2 min in the background.
- The Playwright venv has no numpy. Do pixel analysis in page JS on a downscaled canvas.
- three.js traps met here:
  - the camera far plane clips a sky sphere;
  - `inverse(projectionMatrix)` loses precision with a huge near/far ratio, so build rays from the projection terms;
  - sprite scale is in metres;
  - project to screen only after the camera update;
  - point lights and large shadow maps eat the frame budget: prefer emissive pools and one shadow caster;
  - age-driven effects must be bounded, or they fill completed beats.
- Patch source with scripts that assert the exact old text. Avoid broad `sed` replace-all. Avoid non-breaking spaces in shell heredocs.
