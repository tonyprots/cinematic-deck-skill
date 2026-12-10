# Project a painting onto a set

Use [projected-photograph.js](../assets/projected-photograph.js) for a short truck or push through an art-directed still. A dated sign, chipped masonry and a cast shadow can stay as sharp as the plate while the window recess changes shape and a travelling subject disappears behind a pier.

1. **Register the source.** Record the source camera's position, target, vertical field of view, image aspect and any lens shift. For an illustration, match the horizon and vanishing points, then align three landmarks at different depths. Supply the whole registered image, including its overscan. Bake out lens distortion first.
2. **Model the silhouette and the depth breaks.** Give the roof, sill, front wall, rear wall and jambs their distances. Cut actual openings in the mesh. A hole painted black still writes depth. Match the plate from the source camera before moving the viewing camera.
3. **Dress the reveals.** Paint a second, UV-mapped material for the surfaces the source cannot see. Derive its hue, grain size and lighting from the neighbouring wall. Give the back a separate material group if it needs a different finish. Remove the moving actor from the source plate and render it as ordinary geometry.

Load the classic script after Three.js is available to your scene code. The adapter accepts an injected Three namespace and a WebGLRenderer (tested with r186). The example assumes an existing scene, renderer, registered set meshes and a separately animated perspective camera.

```js
const image = new Image()
image.src = 'post-office-front.webp'
await image.decode()
const source = new THREE.PerspectiveCamera(33, image.naturalWidth / image.naturalHeight, .3, 80)
source.position.set(-.48, 3.47, 10.4)
source.lookAt(0, 2.08, 0)
const print = createProjectedPhotograph(THREE, renderer, {
  camera: source, image, proxies: [facade, innerWall, cornice],
  maxViewAngle: 35, featherAngle: 6, depthBias: .015
})
reverseTiles.colorSpace = THREE.SRGBColorSpace
facade.material = print.material({color: 0xffffff, map: reverseTiles})
innerWall.material = print.material({color: 0x385354})
// Add the live actor to the same scene; keep it out of the source proxy list.
renderer.render(scene, movingCamera)
// When leaving this set permanently: print.dispose()
```

**Coverage.** Pass every opaque static mesh that blocked the original lens, including foreground geometry that keeps its ordinary material. A one-time depth capture rejects the hidden part of the rear wall. Each visible fragment tests the source frustum, its facing direction and the angle between source and viewing rays. The last `featherAngle` degrees blend into the UV finish. At `maxViewAngle` only the finish remains. Use a tighter cone when a strong highlight or painted shadow betrays the camera move. Keep near and far planes close to the set. `depthBias` is a tolerance along the source camera's depth axis, in scene units; keep it smaller than the thinnest gap that must block the projection. `maxDepthSize` limits the longest edge of the visibility map (default 2048).

**Image contract.** Use a decoded sRGB HTML image or canvas with straight alpha and the source camera's aspect. Alpha controls ink coverage over the opaque finish. Texture decoding, coverage blending and display conversion run in linear-light order. The result writes ordinary depth. Transparent openings need cut geometry. The optional finish map uses the mesh UVs and multiplies the supplied finish colour. The adapter owns its projected materials, source texture and visibility target. The caller owns mesh geometry and finish maps.

**Shot limits.** Static ordinary meshes with conventional perspective depth are supported. Rebuild the projector after moving the set. Photograph a second plate or cut to another setup for a reverse angle that needs new detail. At rehearsal, capture the registered view, the furthest sideways view and the return. Watch the mouth of an opening and the object moving behind it at delivery size. A painted edge that crosses the mouth indicates a registration or depth error.
