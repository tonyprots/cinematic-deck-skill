# Anatomy of the large shots

The time after a keypress, the transition across the scene boundary and the hold are independent. The boat's entrance fold lasts 3.4 s; the three beats inside the sea run for 4, 6 and 6 s. Each can be held separately.

## 3. The sea

The lens starts just above a moving surface. On the second beat, eye and target move, the lens reaches the waterline and the field of view opens from about 32° to 55°. The boat gives the eye somewhere to stay while the underwater chain explains the resistance above. At the break, the camera target picks up the hull's movement, leaving space ahead of it.

The shader searches then refines the intersection of each camera ray with a wave height field. Normals at several frequencies supply ripples. Sky reflection depends on view angle, thin crests transmit light, and foam at the hull, crests and impact site follows different patterns. Underwater, depth absorption and caustics establish a different optical medium. The band of water across the lens connects the two regimes.

The source refines the last interval seven times from above and eight from below. The reflected ray can hit the nearby paper hull. Looking straight into the water gives a base reflection of about two percent. Grazing views increase that contribution, while roughness broadens the sun highlight. Trace the moving object against the reflected direction if its appearance in the water matters to the shot.

Fourteen triangles describe the paper hull. Edge treatment distinguishes a bright folded ridge and its darker neighbour. Chain links take their directions from adjacent segment positions and alternate their rotation. Breaking the chain changes its state and the hull trajectory. The surface, hull, camera and illumination agree on the location of the waves.

For another subject, pick a physical boundary that the viewer can cross, two optical regimes and one object visible from both sides. A tunnel mouth or glazed cabin could serve the same purpose.

## 4. Loop · 10 s recursive push

Nested graphic sheets have their own coordinates, scale, rotation and printed components. Each child occupies its parent's place as the camera enters it. Gears, rollers, fan and successive sheets render separately. A number atlas carries version labels through scale changes. A motion-blur pass takes as many as 22 samples during fast movement. Nesting may continue through the hold. Use this structure when the output of a cycle really becomes the environment of the next one.

## 5. Swarm · 4, 6, 7 and 8 s

The camera starts on one screen and reveals a field of light. Its function supplies eye, target, field of view and roll. Incoming transition progress and four beats contribute differently eased distances along a common path. Small movements overlay that path. Near the camera individual screen surfaces are legible; farther away clusters take over, then a luminous geography at the horizon. Different grid strides, coast/cluster data, noise, lower-resolution reflections and atmospheric scattering keep the far view rich.

## 6. Dominoes · 14 s along the falling front

Each object is 1.5 times as tall as its predecessor. Camera and working coordinate scale follow the fall. A chair measures the tenth block at 5.6 s. A house and crane measure the chain at 8.4 s. The city measures the thirtieth. Surface finish changes with scale: small pieces have a manufactured finish, large ones show construction seams and weathering. Impacts kick dust and debris and shake the camera. Clouds measure the upper reaches. Depth, a 2048×2048 shadow map and half-resolution post passes support the shot. The repeated falling action survives each change of scene scale.

## 7. Calendar · 6 s deformation

Deform both paper and the printed day grid in common coordinates. Cells bulge; seams and perforations tighten. Hours and minutes give way to years within a square. Paper is sampled at appropriate levels of detail. Screen derivatives keep printed lines and numbers legible as their size changes. Paper deformation, tilt and camera movement have separate timing. A map, diagram or score could use the same principle when local distortion encodes a value.

## 8. Lamp · 11 s from darkness to a valley

Camera and light reveal the terrain at different times. Lights appear first. At 2.2 s an upper silhouette appears, by 4.4 s an arch and sun are legible, and at 6.6 s the near opening frames another arch. Text arrives near 8.8 s while the drift continues. An implicit distance field constructs self-similar arches. Large profiles define the openings; finer layers shape strata and erosion. Ray intersection, surface normals, light, distant haze, low fog and particles establish depth. Camera distance and clipping adapt to the local scale.

## 9. Select all · 12 s from Earth to the Sun

At 0 s the selection frames Earth. At 2.4 s a small dark disc passes before the light. At 4.8 s the solar surface becomes legible. By 7.2 s panel streams are visible and by 9.6 s they encircle the star. At 12 s light escapes through the shell. Earth uses a photographic map, cloud shell, city lights and atmospheric scattering. The star has separate granulation, spots, prominences and corona. Panels have positions, trajectories, orientation towards the source and differently lit faces. Disc size depends on camera distance and field of view. The light source also has a separate screen centre and size. Continuity comes from aligned silhouettes during changes of representation.

## 10. Aim · 14 s from target to star

The authored travel channel stores log longitudinal distance. Height, lateral movement, yaw, pitch, roll and field of view have independent keys. The target starts in a room. At 2.8 s terrain measures the beams, at 5.6 s the edge of Earth, at 8.4 s the Moon and its labelled miss, and at 11.2 s other bodies enter the frame. Both beams survive every change of representation. Floor reflections, distance-filtered terrain, Moon craters and planetary surfaces each supply a local spatial cue.

The camera can slow its translation while accelerating its turn. Between 7 and 9.8 s, longitudinal position changes by about 9 percent, while base vertical field of view opens from 34° to 55°. The audience gets time to find the second beam. Use independent eye, gaze and lens timing to reveal what matters at a landmark.

## 11. Futures · one camera, movable boundary

Both sides share the shore and viewing position. The camera reacts slightly to the pointer and moves slowly for 5 s on the last beat. A movable split lets viewers align corresponding details. A mirror camera supplies the water reflection. Terrain shadows and local occlusion are precomputed. Volumetric clouds are marched with early exit once opaque. Terraces, pavements and aligned reflectors have different materials. The familiar horizon makes the effect of a different objective visible.

The cloud pass permits up to 72 steps on the view ray. Inside dense regions, five additional samples towards the light estimate self-shadowing. The view march exits when transmittance falls below 0.02. For a new medium, an independent implementation can accumulate each interval's opacity as `a = 1 - exp(-extinction * density * stepLength)`. Add `transmittance * a * litColor` to radiance and then multiply transmittance by `1 - a`. Integrating the actual step length preserves density as the sampling rate changes.

## 12. You are here · 12 s down the ribbon, 7 s to look up

Thumbnails of eleven earlier scenes become surfaces on an exponential curve. A table maps path length to position on that curve. From 1.6 to 10.6 s the camera moves back with exponential acceleration and braking. Between 8.6 and 12 s a new viewpoint at the base gradually takes over. Position and orientation blend independently, the latter via quaternion interpolation. A second beat raises the gaze and widens the field of view from 38° to 50°. Loose paper in front supplies parallax. The same slope reads like a wall at a distance and a nearly flat floor underfoot.

## 13. Questions · 12 s for type, hold and tilt

Characters appear, the selection outline moves from the question to the whole page, and a shader rotates the rendered page about one degree while reducing it slightly to reveal its edges. Shadow, black backing and a creak make the small change perceptible. Rotation timing depends on the length of the typed line. The one-degree aiming error returns as an event in the stage itself.
