# Sound: only what happens on the screen

**Off by default.** Open only when the user asked for sound or told you to go all out, or when existing sound is late, too loud, or feels like an interface. Code: [scene-sound.js](../assets/scene-sound.js). Preparation of recordings: [prepare-sfx.py](../scripts/prepare-sfx.py). Checks: `mix.py` and `sound.py` in [deck checks](../scripts/deck-checks/README.md).

## The rule

A sound needs a visible physical cause at that second: a latch turns, a foot lands, a lamp lights, a sheet slides. Text, numbers, cards, charts and transitions stay silent; a whoosh under a title turns the show into an interface. Silence is a valid choice for a beat and for a whole scene. The story must work with the sound off: halls lose it.

Test for every line of the table: point at the object that made the noise. `sound.py --frames` gives one frame per cue; look at all of them.

## Use

```js
import { createSound, at, crossings } from './scene-sound.js';
const cues = { hall: [                                    // a list per beat: [name, second of the beat, { gain, rate }]
  [],                                                     // nothing moves
  [['door', M.door]],
  at('step', crossings(M.walked, contacts, M.walk)),      // the second each foot lands
] };
const sound = createSound({ files, cues });               // files: name -> bytes of an mp3
await sound.prepare();                                    // behind the loading screen
// click and key handlers:    sound.unlock(); next();
// every live frame:          sound.frame(sceneId, beat, secondsIntoBeat, { chained })
```

- **Take the second from the motion, not by ear.** Keep the times of an event in one place and let both the scene and the cue table read them. `crossings` finds the moment a motion passes a level. Move the event, and its sound moves too.
- **`frame` follows the clock of the picture.** Firing all sounds of a beat at the click is simpler, but after one slow frame every later sound runs ahead of the picture. Here at most the sound already scheduled is off.
- Jumps, going back and finished poses are silent by themselves: their time is past every cue. A click ahead of time cancels what has not begun and fades the rest. Pass `chained: true` for a beat that starts by itself, so the previous one may ring out.
- **Repeats must differ.** `at` varies the speed by a few per cent; with several recordings, `at(['sheet1', 'sheet2', 'sheet3'], times)` takes them in turn, which is better. Bounces get weaker and slightly higher.
- During a transition pass the incoming scene. Never call `frame` from the test API or a capture.

## Recordings

Take recordings of real objects; synthesised knocks and clicks sound like a toy. Before copying a file, open its page and read the licence there: a note in a project is not proof. CC0 needs no credit, CC BY needs a visible one, "non-commercial" does not fit a paid event. `prepare-sfx.py` refuses a sound without a source and a licence and writes `CREDITS.md`.

Entries for `sfx.json` that worked, CC0 on their pages in December 2026 (check again; the recordings are not part of this skill). Numbers are pages of freesound.org/s/:

| Sound | Source | start, length, s | Filter, Hz | LUFS |
|---|---|---|---|---|
| door handle and door | 104020 | 0.335, 2.1 | 60 to 6000 | -27 |
| latching switch | 815493 | 0.088, 0.4 | 80 to 5000 | -30 |
| lamp lights (a breaker) | 130154 | 0.03, 0.35 | 60 to 4000 | -30 |
| object lands | 484898 | 0.595, 0.5 | 50 to 2200 | -29 |
| sheet slides over a table, three takes | [casino pack](https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips), `card-shove-1`, `-3`, `-2` | 0.165 / 0.15 / 0.215, 0.55 | 250 to 5500 | -32 |
| one step on wood | 398780 | 1.305, 0.4 | 60 to 3800 | -32 |

The times belong to the previews of the site; another copy of the file may start elsewhere.

- **Match the shape of the sound to the motion.** A sheet that is pushed and brakes is loudest at once and dies away before it stops. An even hiss that swells and outlasts the motion reads as somebody breathing and feels eerie. Compare the length and the loudest moment of the recording with the motion before you judge its tone.
- **Where to look.** Packs with several takes of one action beat single files: the CC0 sets on opengameart.org and kenney.nl, also mirrored on GitHub. A licence of a repository does not prove the licence of a recording inside it; follow it to the page of the author.
- **You cannot hear.** Put the finalists on one page, a button per variant, played at the intervals of the scene, and let the user choose.
- **Cut the silence at the start.** Recordings begin 40 to 260 ms before the sound is heard, enough for a box to land in silence. The script prints `onset` and flags everything over 30 ms.
- Cut the bottom and the top. Rumble overloads a hall, hiss gives a recording away.
- Mono, 96 kbit/s: 4 to 25 KB per sound.

## Loudness

Sounds stay under the voice. Starting point: -27 to -32 LUFS for the loudest 400 ms, peaks near -13 dB, one accent of the show up to -20. Measure a beat as a whole: three lamps and a switch add up. `mix.py` flags a beat above -24 LUFS, peaks above -6 dB, and beats too quiet to hear. These are numbers for the file: walk to the last row at the working volume before the show.

## Traps

- **The first click may freeze the picture for about 200 ms**: the first audio context wakes the sound service of the browser. `prepare` asks for the list of devices behind the loading screen, which wakes it without a permission prompt; the click then costs a few milliseconds. A context created before a gesture does the same but may leave a warning in the console.
- A browser plays nothing before the first click or key. Do not put a sound that matters on the opening frame.
- A headless run proves that a sound starts on time, not that it is right. Listen to the whole show once, on speakers.
