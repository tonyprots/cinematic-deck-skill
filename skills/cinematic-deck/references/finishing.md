# Finishing a show: the critical round, the public copy, the spare deck

Open when every scene is built and the show is about to be shown or handed over. Checks: `frozen.py`, `public.py`, `spare.py`, `flat.py` in [deck checks](../scripts/deck-checks/README.md).

## The critical round

One round over finished scenes: look as a stranger, fix the few worst things, prove that nothing else moved. Without hard limits such a round rewrites captions, adds flourishes and slows the show down, a day before the date.

1. **Freeze.** Copy the current build to `before.html` and the scene's sources to a backup folder.
2. **Look without the words.** Capture the last frame of every beat and the middle of every long move with the captions hidden. Give them to somebody who has not worked on the scene (a fresh subagent) with the critic's brief below. The author of a scene sees what was meant.
3. **Choose.** Of the critic's list take the two to four most visible defects per scene. Compare what the critic read in the picture with what the scene must say: a mismatch goes first. A good scene is left alone, and the report says so.
4. **Fix**, one scene at a time.
5. **Prove.** `frozen.py` with 0 flags and a look at its before/after sheet; `gaps.py`, `contrast.py`, `dyn.py` clean; `live.py` before and after on the same quiet machine: the mean no more than 1 ms worse (a single pair of runs differs by up to 2 ms on its own: take turns, three runs each, compare the averages), no repeated tick over 50 ms, no shader built on stage.
6. **Report** in five lines: weak, done, numbers before and after, left for others. What is not finished and proved by the deadline goes back to the backup.

One round is the default. A second one needs a reason in the first report.

### Forbidden during the round

Put this list into the brief of everybody who touches a scene, with the exceptions of this show filled in:

- Changing words, numbers, sources, presenter notes, the order of scenes, the number of clicks.
- Adding decorative motion: fly-bys, hidden jokes, idle wobble. A new style, font or theme for one scene: the reference scene decides.
- Lights with shadows, passes, libraries, downloaded models or pictures.
- Touching the files of others. A change needed in the engine or the shared kit is a request in the report.
- Deleting, publishing, sending anything out.
- *Decisions of the owner on people, colours and brands: one line each.*

`frozen.py` enforces the parts a machine can see: words, order, clicks, notes, shadow lights, embedded images and, with `OWN=`, pictures of other people's scenes. The rest is read on the before/after sheet.

### Brief for the critic

> These are frames of a stage show, in order, without captions. Look at each at full size, as from the last row of a hall. You change nothing.
> For every scene: (1) what does the picture say, in one sentence, and where does the eye go first; (2) defects, the most visible first, each with the frame and the place in it. Look for: objects that float, pass through each other or cast no contact shadow; wrong scale, hands that miss what they hold; bare shapes without material, flat or burnt-out light, dirty shadows; empty or crowded corners, important things cut by the edge; a frame that repeats the previous one.
> Say plainly when a scene is good. Do not propose new objects, jokes or motion. Do not guess the intention: say what is seen.

## The public copy

Organisers ask for the file, and the working one carries the presenter's notes.

- **Keep the notes in one file of their own** (`notes.js`: scene to a line per beat). Nothing else holds those words. The public build puts an empty module in its place, with esbuild: `alias: { '#notes': PUBLIC ? './no-notes.js' : './notes.js' }`. Cutting notes out of scene sources by pattern misses the first one written differently.
- The notes panel and its key are inert without notes. Drop the key from the help too.
- Expose `__deck.test.notes()`. `public.py` takes the notes from the running working copy and looks for every run of five words in the public file, then compares scenes and captions, and searches for paths, addresses and `PRIVATE=` words (names from the notes, a client).
- Two files, two names that cannot be confused. Rebuild both after every edit.

## The spare deck

The hall computer may have no WebGL, the projector may choke. Have a file that opens anywhere.

- **By default take it from the show**: `spare.py` writes one still per stop into one HTML file with the same notes under N; printing it gives a PDF. It carries the fingerprint of the build: `spare.py --check` flags a spare older than the show. `NOTES=0` makes the one for outsiders.
- **A hand-made flat deck** is worth its price only when it must be edited in an office program, read without a speaker, or hold more detail. Then every edit of a caption or number goes into both on the same day. Mark every slide with `data-scene` and run `flat.py`: it compares scenes, order, words and numbers. Deliberate differences are marked in the file (`data-extra`, `data-differs="why"`), not remembered.
- Open the spare once on the computer of the hall.

## One command before handing over

The four files drift apart when they are built by hand. Keep a `release.sh` in the project and send nothing built another way:

```sh
set -e; export DECK=$PWD/dist/index.html; C=/abs/deck-checks; PY="python -I"      # stops at the first flag
node build.mjs; PUBLIC=1 node build.mjs
PUBLIC=$PWD/dist/public.html $PY $C/public.py
$PY $C/spare.py $PWD/dist/spare.html; NOTES=0 $PY $C/spare.py $PWD/dist/spare-public.html
FLAT=$PWD/dist/flat.html $PY $C/flat.py                                          # only with a hand-made flat deck
```
