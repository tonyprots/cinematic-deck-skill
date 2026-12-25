// A whole shot that is a finished picture: a video clip (an effect computed beforehand) or a canvas with its own renderer.
// It fills the frame on any screen and stands in the show like every other scene, with captions, transitions and thumbnails.
//   import bytes from '../clips/burst.mp4';                          build.mjs puts the file inside the show
//   build({ rise, title }) { const clip = createClip(bytes), shot = pictureScene(clip.texture), head = title('…');
//     return { ...shot, settle: clip.settle, update(s, dt) { clip.at(s.at(1), dt); rise(head, s.at(0)); } }; }     look: PLAIN
//   build() { const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const tex = canvasTexture(c); let draw; clearWater(c).then(f => { draw = f; });
//     return { ...pictureScene(tex), settle: …, update(s) { draw?.(s.t, …); tex.needsUpdate = true; } }; }     see references/light-and-air.md
import * as THREE from 'three';

export const PLAIN = { ao: 0, bloom: 0, vignette: 0, grain: 0, contrast: 1, saturation: 1 }; // the picture is already graded

export function pictureScene(texture, { background = '#000' } = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 10); scene.background = new THREE.Color(background);
  const m = new THREE.MeshBasicMaterial({ map: texture, depthTest: false, depthWrite: false, fog: false });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = vec4(transformed, 1.); gl_Position = vec4(position.xy, 0., 1.);'); };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; scene.add(o);
  o.onBeforeRender = r => { // cover: the edges are cropped, never stretched
    const t = r.getRenderTarget(), i = texture.image, w = i.videoWidth || i.width, h = i.videoHeight || i.height; if (!t || !w) return; const k = (t.width / t.height) / (w / h);
    texture.repeat.set(Math.min(1, k), Math.min(1, 1 / k)); texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2); texture.updateMatrix(); m.uniformsNeedUpdate = true;
  };
  return { scene, camera };
}
export function canvasTexture(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }

// source: bytes of an mp4 (h264) or an address. at(t, dt): t seconds since the clip began, dt as update() gets it: above 0 the show is
// running and the video plays by itself, 0 is a jump (back, a thumbnail, a check) and the exact frame is looked up. Before 0 it stands
// on the first frame, after the end on the last. The beat that plays it needs dur = the length of the clip.
export function createClip(source, { fps = 30 } = {}) {
  const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: typeof source === 'string' ? source : URL.createObjectURL(new Blob([source], { type: 'video/mp4' })) });
  const texture = new THREE.VideoTexture(v); texture.colorSpace = THREE.SRGBColorSpace; let want = 0, asked = -1;
  const failed = () => new Error('the clip cannot be decoded: ' + (v.error?.message || 'h264 mp4 expected')), ready = new Promise((ok, no) => { v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', () => no(failed()), { once: true }); });
  ready.catch(e => console.error(e)); v.load();
  const end = () => (v.duration || 0) - 0.5 / fps, frame = () => Math.min(Math.max(0, end()), (Math.floor(want * fps + 1e-4) + 0.5) / fps); // the middle of a real frame
  const seek = () => { if (v.readyState < 1) return; const f = frame(); if (Math.abs(asked - f) > 1e-4) { asked = f; v.currentTime = f; } };
  v.addEventListener('seeked', () => { texture.needsUpdate = true; });
  return {
    video: v, texture, ready,
    at(t, dt = 0) {
      want = Math.max(0, t); if (dt > 0 && t > 0 && want < end()) { asked = -1; if (v.paused && !v.seeking) { if (Math.abs(v.currentTime - want) > 0.12) v.currentTime = want; v.play().catch(() => {}); } else if (!v.seeking && Math.abs(v.currentTime - want) > 0.25) v.currentTime = want; return; }
      if (!v.paused) v.pause(); seek();
    },
    // resolves when the asked frame is on the texture: the engine waits for it before a thumbnail, a capture or a frame of the film
    async settle() { await ready; v.pause(); seek(); while (v.seeking) await new Promise(r => v.addEventListener('seeked', r, { once: true })); texture.needsUpdate = true; },
  };
}
