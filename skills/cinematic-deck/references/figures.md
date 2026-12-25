# People: figure, face, hair, clothes

Open when a scene needs people, a person must change clothes, or existing figures look like toys at the hairline, the collar or the cuffs. Code: [figure.js](../assets/figure.js) (skeleton, head, hands, hair, pose), [wardrobe.js](../assets/wardrobe.js) (garments, cloths, twelve ready people), [sculpt.js](../assets/sculpt.js) (distance fields to mesh). Skin and cloth come from [surfaces.js](../assets/surfaces.js).

The style is a stylised sculpted grown-up, about five and a half heads tall, not a photoreal human. Decide that this fits the deck before building scenes around it.

## Use

```js
import { figure } from './figure.js';
import { LOOKS, tee, blazer, jeans, sneakers } from './wardrobe.js';
const a = figure(LOOKS[3]);                                               // a ready person
const b = figure({ face: 7, skin: '#BC855E', hair: { cut: 'long', color: '#2A1A12' }, height: 1.66, waist: true,
  outfit: [tee(), blazer({ color: '#B4552F' }), jeans(), sneakers()] });  // from the skin outwards
scene.add(b.root); b.pose({ t, point: 1 });                               // every frame, from the scene clock
```

- `y = 0` is the floor, the face looks to `+z`. `r` and `l` in `arms` and `hands` are the person's own right and left.
- To sit: `root.position.y = seatTop - person.seat` and `pose({ sit: 1 })`. Garments that joints cannot bend (a skirt) swap geometry.
- `pose` is a pure function of its arguments, so seeking and capture agree with the live show. Breathing, blinking and glances come from `t`; give each person a different offset.
- Vary people by face, build (`waist`, `belly`, `broad`, `height`), hair, `age` (0..1, wrinkles) and skin. The same face in a new shirt is recognised as a copy.
- Dress for the place and the season. Historical or work clothes are one more garment in the same list, not another figure. Ready ones: `apron`, `cookHat`, `overalls`, `waistcoat`, `flatCap`, `beanie`, `lanyard`. An apron goes over a shirt, a tee or a sweater: the pocket of a hoodie comes through it.

## A face that acts

```js
const eyes = f => [f.root.position.x, f.root.position.y + f.height * 0.9, f.root.position.z];
ann.pose({ t, talk: 1, gesture: 'explain', look: eyes(max), mood: { smile: 0.4 } });          // speaks to max
max.pose({ t: t + 11, sit: 1, look: eyes(ann), mood: { smile: 0.8, open: 0.7, squint: 0.5 } }); // laughs
```

| `pose` | What it does |
|---|---|
| `mood` | `smile` -1..1, `open` and `round` 0..1 (mouth), `brow` -1..1, `worry` and `squint` 0..1. A resting face goes to `figure({ mood })` and is mixed under it |
| `talk` 0..1 | jaw, lips, brows and small nods of somebody speaking, from `t` |
| `look` | a point of the world: the eyes go first, the neck takes the rest, up to about 60 degrees. Beyond that turn the person |
| `gesture` | `explain clasp hips think crossed`, or `['explain', k]` with k 0..1 to come in and out. Add your own to `GESTURES` |

- Starting points: surprise `brow 1, open 0.6, round 1`; anger `smile -0.8, brow -0.9`; doubt `brow -0.3, worry 0.4`.
- Everyone in the shot looks at something: the speaker, the thing, the one who comes in. A crowd looking ahead reads as dummies however good the faces are.
- Reactions come one after another: 0.2 s between people, half a second for the turn. All at once is a choir.
- One person speaks and gestures, the others only listen. Ramp `talk`, `gesture` and `mood` over 0.3-0.5 s, never switch them.

## Hands that hold

```js
const goal = [x, y, z];                                                              // of the palm, in the world
a.root.position.copy(p); a.root.rotation.y = r;                                      // first the person, then the pose
a.pose({ t, reach: { r: [...goal, smooth(s.at(1) / 0.9)] }, hands: { r: 'hold' } });  // 4th number: 0 the arm's own pose, 1 at the goal
mug.position.copy(a.palm('r', 0.045));                                               // 4.5 cm in front of the palm
```

- The arm bends by itself and lands within millimetres. An arm reaches about 0.6 m from the shoulder; further away it is straight and `palm()` stays short of the goal: move the person.
- Before the grip the thing lies where it lay, after it the thing follows `palm()`. The goal at the moment of the grip is the thing minus the same 4.5 cm.
- Handing over: both reach to the two sides of one point, the thing goes `lerp(palmA, palmB, k)` over 0.3-0.4 s, then the giver's fourth number returns to 0.
- The elbow is a hinge and stays out of the body: it bends forward and down, and swings outwards when the way is blocked. It cannot save a bad stance. If the hand works on the other side of the body, turn or move the person until the thing is in front of the shoulder of that hand.
- `face: { l: [0, -1, 0] }` says where the palm looks, a direction in the world: down on a table, a knob or the handle of a vertical crank, inwards on the side of a box, forward on a door. Without it the palm follows the forearm. The forearm and the wrist share the turn. If the wrist still looks broken, choose the other hand or another handle.
- `bow: 0.2` leans the body towards the work (radians). A person at a low table with a straight back and an outstretched arm reads as a dummy.
- Moving handles (a crank, a lever): the goal is the world position of the grip plus the thickness of the hand, about 6 cm on the side the palm comes from. Take it after `updateWorldMatrix(true, true)`.
- With both hands: one goal per side of a box, thing at the middle of the two palms.
- Hand shapes: `rest point open type hold grip offer` (`grip` closes round a bar). `pose` also takes `walk swing wave crouch lookUp turn armsUp sit type point arms`; `parts` gives the joints for anything else.
- Walking: `const m = walked(t, metres, seconds)`, put the person `m` along the path, `walk: m / person.step * Math.PI` (`step` is 0.6, shorter in a skirt). Then the feet do not slide. `swing` 0.7-1 walks a full step; ramp it from 0 in 0.3 s at the start and back at the end. A natural pace is about 1 m/s.

## A new garment

A garment is data: `{ key, covers, bare, pieces(B) }`; the header of `wardrobe.js` lists the fields. The body knows nothing about clothes.

1. Start from `B.torso(x, y, z)`, the body of this very person. `B.torso(…) - 0.01` is a layer one centimetre out, so the cut follows a belly or a waist without extra work.
2. `covers` names the slots taken over from the garments below: a hidden sleeve is not built and cannot poke through. `bare` names the skin that shows.
3. **No thin shells.** A wall thinner than two grid steps comes out torn and dotted. Make a collar, lapel or pocket a solid layer: `body - offset`, cut by a region. For an open end (cuff, hem) subtract a cavity that leaves a wall of two steps or more, or lower `step` for that part.
4. **Hide a cut under a band.** A neckline cut straight through knitwear is ragged. Lay a round band on the edge as a separate part with a fine step; measure it from the cloth surface, not from a fixed height, so it fits every build.
5. Bound every region on all sides. A lapel without a lower limit keeps going below the hem.
6. Patterns, seams and prints use `rest`, the coordinates before the pose, so they stay on the cloth when the arm moves. Unroll sleeves and legs around their axis, but the torso by `x`: by angle, stripes fan out from the neck.
7. `key` names the cut, not the colour. Same key, same geometry: ten pairs of jeans cost one build.

## Hairline

A row of equal locks ending on one line looks like a comb. What removes it:

- skin tinted with the hair colour just under the line (attribute `aHair`), fading over about a centimetre;
- the dark base stops behind the line, and the tips lie on the forehead instead of hanging in the air;
- a few hundred thin, short locks with pointed roots cross the line at random depths;
- near the forehead the locks of a short cut point **down**. With a direction that goes up and forward it shows separate teeth and a bare visor. When changing a cut, check this first.

Limit the tint to the hair volume itself: a beard line taken only by height paints the whole neck.

## Alive, not a mannequin

What separated a lifeless crowd from a living one, in order of effect:

- **Skin is redder than it looks right on a swatch.** A grey-beige swatch turns grey under a neutral light. Take a saturated peach or a warm brown (`SKINS`), add blush on cheeks, nose and ears, and let light wrap past the terminator with more red than blue. No clear coat: gloss reads as plastic.
- **Light the people, not only the room.** Warm key from the front quarter, a warm fill from the ground, a background of the same warmth. A grey fill undoes the skin.
- **Eyes open, whites bright.** A lid over a third of the iris reads as sleepy; a thick lower lid reads as a bag. Keep lids thin.
- **Short chin, wide mouth.** Empty space under a small mouth is the first thing that looks like a dummy.
- **Shoulders slope.** A straight bar under the cloth plus a sleeve pivot at its height gives lantern sleeves.
- **No two stances alike.** `seed` gives every person their own weight shift, arm swing and elbow bend.
- A cut whose locks part in two directions leaves the bare base along the parting: comb it one way, or put locks across.

## Proportions

They live in one line of constants at the top of `figure.js` (`HEAD LEG LIMB ARM CUFF TORSO HAND SOLE`): parts are sculpted once and scaled around their joints. Change the build there, not in the fields, and look at the whole figure from the front, the side and the back after each change.

- What reads as a doll, in order: a big head on short legs, limbs as thick tubes, mitten-small hands, huge shoes, no neck. Legs are half of the height; a hand covers a face from the chin to the middle of the forehead.
- From the side a body is an S, not a plank: the neck leans forward, the small of the back goes in, the seat comes out. Bend only the back (`spine`); the same curve on the front gives everybody a belly. Men get about half of the women's curve.
- Neighbouring parts are scaled together. A torso narrower than the pelvis lets the trousers out from under the hem.
- A stretched limb needs round ends: the ball of a knee stretched with the leg becomes a bump as soon as it bends (`round` in `figure.js`).
- What hangs from the pelvis (a skirt, an apron) is as long as the stretched legs: heights go through `up()` and `down()` in `wardrobe.js`. The cloth of a walking skirt is pushed by the knees in the shader (`uLegs`).

## Sculpting a face

- Profile first. If the side view has no brow, nose bridge, lips and chin of its own, no texture will save the front.
- **Judge the form bald and in grey clay.** Hair, skin and glasses hide a wrong skull. Put one matt grey material on everybody, take the hair off, and shoot all heads through an orthographic camera from the front, three quarters and the side; then the bodies from the front, side and back.
- What to look for, in the order it was found here: a forehead that slopes back at once (it is upright up to the hairline); a face that narrows like an egg (the jaw has a corner under the ear and a line to the chin); hollows cut into the temples; a mouth narrower than the distance between the pupils; a thin neck standing straight up.
- After a change of the skull look at every haircut again: hairlines are written in head coordinates. A forehead moved forward comes through a fringe, and a side line raised too far makes a high bald forehead (`line`, third number: its upper limit).
- A round mouth is an O: raise the upper edge and hide the teeth, or surprise looks like a small smile.
- Eyes sit in sockets under a brow ridge, not on the surface; the jaw has an underside, and the neck starts behind it.
- The mouth is low and has thickness. Lips, teeth and the line between them are painted in the coordinates of the already moved skin (`vE`), so they stay on the lips when the jaw opens.
- Expression is one displacement formula for skin, beard and moustache. A separate one for the beard parts from the chin on the first smile.

## Cost

Measured on an Apple M1 at 1920 × 1080 with one shadow light; measure again in your scene.

| | Triangles | Frame, per person | Build, per new person |
|---|---|---|---|
| full | about 470,000 | about 3 ms | about 0.7 s |
| `lo: true` | about 90,000 | about 1 ms | about 0.1 s |

- Build people behind the loading screen, never on a click.
- Keep full figures to four or five in a shot and make the distant ones `lo`. Twelve full ones do not hold 60 frames a second on that machine.
- `lo` drops buttons, laces, eyelids, expressions and finger poses: not for a face the audience reads.
- Locks are real geometry, so hair shimmers slightly while the camera travels; `shimmer.py` may flag a crowd even when nothing else is wrong. Lock normals close to those of the head, and one common tone at a distance, cut it from 14 % to 5.5 % of the worst block here. Prefer a slow move over a crowd.

## Look before accepting

Every person close up, from the front, side and back; chest height for collars and necklines; the feet. Then the scene itself: soles on the floor, hands on the table and not in it, every arm that holds or turns something from two sides through the whole movement (elbow, wrist, sleeve against the body), no two people blinking together. `shoot.py` with a scene that shows one person per beat makes the sheets.

Known limits: checks and stripes bend on the shoulders seen from the side; a gilet over a hoodie intersects its hood; sleeves are separate parts, so a sharply bent elbow shows its seam; the shadow of a walking skirt keeps the shape of a standing one; a seat is about 0.39 m high for a person of 1.76 m (`person.seat`), so build chairs to it or the feet hang; the seat of a sitting person is round and goes about 2 cm into the chair, so do not sit people on glass or on a thin bar.
