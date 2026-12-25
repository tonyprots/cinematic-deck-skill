# Producing a cinematic keynote

## Choose a visual argument

Write the last thought you want the audience to have and the mistaken prediction they could make in the first minute. Make three brief treatments in genuinely different media. A performer with a physical prop, an apparently ordinary interface that starts acting on its own, and an impossible landscape have different theatrical possibilities. Invent the subject, setting and visual language afresh. Choose the treatment that can support several discoveries about the brief.

For an open-ended future, let a bold assumption produce consequences worth travelling to see. Give observed events a source. Signal a hypothetical result at the instant it enters the picture. Show what may happen if a limiting assumption fails. In a talk about self-improvement, the audience needs to see what changed in the process that makes the next generation. Parallel work, faster execution and inherited improvements produce different results. A single causal demonstration can establish the distinction and release the rest of the show to explore its consequences.

## Draw the actual middle frames

Put the start, midpoint and arrival of each planned journey side by side. Arrange the journeys as rows. Render **the closest view of each important environment** at audience resolution before committing to the route. If the camera approaches a street, the façades, signage, ground, cast shadows, people and moving things must work at street distance. If it arrives at a microscopic surface, commission the surface and the action on it. A detailed establishing shot cannot supply missing close-range geometry.

Give each act a distinct visual premise. Look for a change in what the audience is actually doing with its eyes. They might inspect an impossibly small discrepancy, watch a character make a choice, predict the outcome of a physical experiment, search for a landmark or see a familiar convention break. A room full of machines, a city full of window boxes and a grid of illuminated units can share the same composition despite showing different subjects. Cover the captions and compare the middle frames. Replace a repeated visual premise with a scene that calls for another kind of perception.

For photo-rich scenery, project art onto the planes or volumes it depicts. Put a moving subject in the same depth buffer. Paint a second view for the region it uncovers. The [photographic projection guide](projected-photograph.md) covers the useful range of this technique. For an extreme angle change or a journey through a medium, give the camera a fully modelled environment, a dedicated shader or a rendered film. Allow a graph, a typographic performance or a deliberate hard cut to carry other beats. An elaborate keynote gains scale when it can also be intimate, playful and quiet.

## Earn the seconds in a long take

Make a little timeline of **recognition events**. At each mark, name what the viewer first sees, the earlier object that still locates it, and the new conclusion available to the eye. The chair, house and skyline in a long spatial comparison each introduce a new unit. A longer row of identical spinning components does not automatically introduce another one. If the central action has already resolved, put the next discovery there or cut to it.

The reference has 43 steps and 289.1 seconds of internal action. Its median step is 6 seconds. Its three longest internal steps from distinct non-opening, non-closing scenes are 14, 14 and 12 seconds, together 13.84% of the total. In a losing 345-second treatment, the median was also 6 seconds but the three journeys lasted 42, 31 and 30 seconds, together 29.86%. Viewers enjoyed one of those long shots and felt they had understood the early part of another well before the camera moved on. Use these numbers to locate an editing question. Set the final duration by what the audience needs to witness.

Run the [score comparison](../scripts/score-profile.py) on the rehearsal data. It reports the median, the selected scene and beat of each long take, and their share of authored time.

```sh
python scripts/score-profile.py rehearsal/capture.json --compare reference-score.json
```

On an important spatial comparison, plot two recognizable points on each reference object with [the camera rail](../assets/camera-rail.js). Rehearse where two units can be seen together. The rendered film also needs enough contrast, correct occlusion and time for recognition. A detailed [worked framing example](long-take.md#measure-a-handoff-between-units) shows how to inspect the overlap.

## Let the join do something

Storyboard the exact last image, the half-transition image and the first fully legible image of the next scene. Give the outgoing texture a material owner. It can buckle with paper, become a reflection on water, pass out of focus across a lens, wrap around a curved object or remain on a screen as the camera steps behind it. Preserve perspective, apparent size and the direction of the motivating action. If the two scenes only need a change in time, use the cut a filmmaker would choose. Give an unusual transfer a different purpose from its neighbour.

For a journey of several minutes, budget several independently composed environments. Prototype the hardest **pair** and their join before producing all the scenes. With a team, give artists complete worlds with independently testable entry points. The director owns the common clock, seam, shared state and final trim. Generate or model the expensive art early. Inspect the opening, middle, arrival and both directions of navigation on the real renderer.

## Keep the phenomenon visible

An essay can use a different experiment in each chapter. Ask what each one reveals about the subject itself. Trace one consequence to a place or a person the audience cares about, then use the consequence to pose the next question. If an entire final act could be triggered by an ordinary windfall or a faster conventional machine, give it a discovery specific to the central claim.

Work backwards from the final measurement. Can the last shot reveal something about the accumulated journey that the opening made hard to predict? Earlier marks, events and images may serve as the units of a new relation. A brief return to human scale can let that discovery land. Review the action with titles covered and at its native tempo. Preserve the exact production and skill snapshot for a blind comparison.

## Scope an ambitious treatment

Vary what it means to look. Storyboard several middle frames as actual pictures. Stage a sight gag, an estimate the audience can get wrong, a physical experiment, a human consequence or an impossible scale according to the brief. Change what viewers discover, how they discover it and the world that makes the discovery visible. Build intimacy and humour into the rhythm of an expansive show. Give its boldest idea enough visual ambition to be startling.

Match the breadth of the score to the user's question. For an open-ended, maximalist brief about a whole future, the opening object is a point of departure. Once the mechanism is clear, follow a consequence **out of the first setting**. Let it change who can act, what becomes scarce, what people experience or what can physically exist. Show that consequence becoming the cause of a further change. Give the last act a discovery that would have been impossible to illustrate in the opening room. The return to a human-scale choice earns its place after the viewer has experienced that change. Allow as many scenes and beats as this causal chain needs.

Read the proposed middle third as if you had walked into the room late. Can you point to what has changed, feel its magnitude against an ordinary object and understand why it matters to the people or world in the brief? If decoding a long take requires remembering two previous conversions or an instrument protocol, simplify that dependency. In one production the two echoes, a chosen tick length and the lunar light delay described a correct experiment that three critics could explain. All three preferred a film whose moving subject kept meeting a chair, a house and a city. Give a concept air to become extraordinary. When a theme promises a whole possible future, stage what happens *in* that future for a substantial part of the running time.

For an explanatory keynote, consider an essay made of experiments. Each reveals another property of the **same phenomenon**. Try removing the names of the people and places from each act. Does the visible event still tell the viewer something precise about the subject? Try replacing the central mechanism with a windfall, a faster ordinary computer or a generous benefactor. If the second half works equally well, shorten that application and spend its time demonstrating something that only the central mechanism could do. Run the [continuity test](#keep-the-phenomenon-visible) before committing to a treatment.
