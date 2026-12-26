# Deliver a prerendered camera move

A physically difficult shot can render offline and still stop on a presenter's cue. The scene owns the clock. Its settled frames, live projection and capture interface all use the same rendered sequence. Titles, choice controls and annotations remain vector or DOM overlays.

The [Cycles example](../scripts/render-iris.py) builds a lens barrel with thirteen moving leaves, fasteners, a graduated scale, a second environment and its own camera. It uses Blender 5.2, Cycles, denoising and Metal where available, with a CPU fallback. It renders into a new directory and skips existing frames for recovery. Pick a new output directory after changing the scene or settings. Set width and samples to the delivery budget. Inspect five positions before rendering all frames. A physically fixed up direction prevents an unwanted roll when the lens approaches the instrument axis.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/render-iris.py -- --out proof --frames 0,42,84,126,168 --count 169 --width 960 --samples 16
blender -b --factory-startup --python-exit-code 1 -P scripts/render-iris.py -- --out shot --frames all --count 169 --width 960 --samples 16
ffmpeg -framerate 24 -i shot/lens-%03d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p -g 12 -bf 0 -movflags +faststart shot.mp4
```

The starting pose should forecast the crossing. Stage a visible event at middle distance that only this camera can reveal. Here the opening iris uncovers a moving astronomical instrument and the camera passes between the real leaves. Change environment, motion and material for a new subject. Check fine engraving, specular highlights, occlusion, depth of field and denoiser flicker at final viewing size.

In a show built on the engine a clip is a scene: `createClip` and `pictureScene`, [light and air](light-and-air.md#an-effect-as-a-clip), which also has 24 ready effects, 30 worlds, clouds and an ocean. The rest of this page is for a page without the engine.

For a single-file deliverable embed the encoded MP4 in a data URL. The tested [baked-take player](../assets/baked-take.js) exposes the underlying video element for native playback, canvas compositing and capture:

```js
const take = createBakedTake(embeddedMovieURL, 24);
await take.ready;
stage.append(take.video);
await take.playFrom(0);                      // presenter advances into the take
if (await take.seek(authoredSeconds)) {       // deterministic screenshot or reduced motion
  ctx.drawImage(take.video, 0, 0, width, height);
}
take.pause();
```

Clamp seeks to the centre of a real encoded frame. A superseded seek resolves false so an older request cannot overwrite a newer frame. If presenting on a canvas, draw current decoded frames from the video frame callback or the existing rendering loop. On exit call `take.dispose()`. Keep a poster for initial load or for a browser that cannot decode the codec. For choices at one camera pose, pre-render matched branches or render the variable elements live. An arbitrary new camera requires a spatial scene.
