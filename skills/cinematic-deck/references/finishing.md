# Finishing a show: the critical round, the public copy, the spare deck

Open when every scene is built and the show is about to be shown or handed over. Checks: `frozen.py`, `public.py`, `spare.py`, `flat.py` in [deck checks](../scripts/deck-checks/README.md).

## The critical round

One round over finished scenes: look as a stranger, fix the few worst things, prove that nothing else moved. Without hard limits such a round rewrites captions, adds flourishes and slows the show down, a day before the date.

1. **Freeze.** Copy the current build to `before.html` and the scene's sources to a backup folder.
2. **Look without the words.** Use `shoot.py --no-captions` in a fresh shots directory. Capture the last frame of every beat and the middle of every long move with the captions hidden. Give them to somebody who has not worked on the scene (a fresh subagent) with the critic's brief below. The author of a scene sees what was meant.
3. **Choose.** Of the critic's list take the two to four most visible defects per scene. Compare what the critic read in the picture with what the scene must say: a mismatch goes first. A good scene is left alone, and the report says so.
4. **Fix**, one scene at a time.
5. **Prove.** Run [the finishing checks](../scripts/deck-checks/README.md#individual-checks) with `BEFORE` pointing to the saved build, `DECK` to the new one and `STRICT=1`. Inspect the comparison sheet. Resolve flags from `frozen.py`, `gaps.py`, `contrast.py` and `dyn.py`. Alternate three quiet `live.py` runs per build. The mean may rise by at most 1 ms. Investigate repeated ticks over 50 ms and any shader built on stage.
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

- **Keep the notes in one file of their own** (`src/notes.js`, one line per beat). Import them through `#notes`. The [starter build](../assets/starter/build.mjs) maps that alias to `src/no-notes.js` in the public copy. Cutting notes out of scene sources by pattern misses the first one written differently.
- The notes panel and its key are inert without notes. Drop the key from the help too.
- Expose `__deck.test.notes()` on both builds. A talk without notes exports `NOTES = {}`. The public build must always return `{}`, including when the working file has old scenes or surplus notes. The starter rejects direct imports of `src/notes.js` in the public build.
- `public.py` compares scenes and captions, checks the complete notes object and looks for phrases of up to five words from the notes in the file, except for text already on screen. It also flags paths, addresses and `PRIVATE=` words (for example a client name). Review photos, video, audio and their metadata separately.
- The starter embeds the engine and three.js licences, plus the notices for bundled adaptations. Keep the licences when moving the project. Check rights and add notices for any fonts, media or code you bring in.

## The spare deck

The hall computer may have no WebGL, the projector may choke. Have a file that opens anywhere.

- **Take the spare from the matching show.** `spare.py` writes one still per stop into one HTML file. Print it for a PDF. Only the presenter version can show notes with N. Build the public spare from the checked public show. Each spare records the source fingerprint and the audience. `--check` verifies both and rejects a notes panel in a public spare.
- **A hand-made flat deck** can serve readers without a speaker, editors in office software or a more detailed handout. Update both versions together. Mark every slide with `data-scene` and run `flat.py`. It compares scenes and captions in reading order, including signs, numbers and recognised units. Mark extra slides with `data-extra`. Use `data-differs="why"` to allow rewording in a scene. In that case the numeric sequence must still match. Check the rewritten labels and any unusual units by eye.
- Open the spare once on the computer of the hall.

## One command before handing over

After [rehearsal](../SKILL.md#rehearsal), run `./release.sh` in the starter project to build and check all four copies together. If the show changes, repeat the checks and rebuild the set before handover. Use only the output of a successful run.

Set `PY` to a Python executable with Playwright and its Chromium installed, or activate that environment. `CHECKS` can override the project's `tools/deck-checks/` directory.

| Who | Interactive | Spare |
|---|---|---|
| Presenter only | `dist/index.html` | `dist/spare-presenter.html` |
| Audience | `dist/public.html` | `dist/spare-public.html` |

Hand over only the requested audience files. Never send the whole directory or a legacy `spare.html` whose audience is unknown.

To recheck a spare later, or compare a hand-made flat deck:

```sh
PY=${PY:-python3}
DECK=dist/public.html NOTES=0 "$PY" -I tools/deck-checks/spare.py --check dist/spare-public.html
DECK=dist/index.html NOTES=1 "$PY" -I tools/deck-checks/spare.py --check dist/spare-presenter.html
# Optional. Use the full deck-checks directory in the skill for this check.
CHECKS=/abs/path/to/cinematic-deck/scripts/deck-checks
DECK=dist/index.html FLAT=dist/flat.html "$CHECKS/slot.sh" "$PY" -I "$CHECKS/flat.py"
```
