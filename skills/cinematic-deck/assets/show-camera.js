// Camera work of a scene. A pose is { pos: [x, y, z], look: [x, y, z], fov }; metres, +Y up, the vertical angle in degrees.
//   const way = rail([wide, near, macro]);                         in build()
//   aim(camera, way.at(glide(s.p(1))), s);                         in update(): the camera is a pure function of the scene's clock
// Hard cuts, holds and exact seconds: camera-rail.js.
import * as THREE from 'three';

const V = a => (a.isVector3 ? a.clone() : new THREE.Vector3(...a)), FOV = 32;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const inOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2; };
export const out = t => 1 - (1 - clamp(t)) ** 3;
export const glide = t => 1 - (1 - smooth(t)) ** 1.8;                                            // a soft start and a long braking: for push-ins
export const part = (t, from, dur, f = out) => f(clamp((t - from) / dur));                       // progress of a movement inside a beat

// Metres walked t seconds after the first step: starts and stops softly. The step phase for figure.pose is metres / person.step * Math.PI, or the feet slide.
export const walked = (t, metres, seconds) => { t = clamp(t / seconds); return metres * (t < 0.12 ? t * t / 0.24 : t > 0.88 ? 0.88 - (1 - t) ** 2 / 0.24 : t - 0.06) / 0.88; };

export function rail(poses) {
  const line = k => (poses.length > 1 ? new THREE.CatmullRomCurve3(poses.map(p => V(p[k])), false, 'centripetal') : { getPoint: () => V(poses[0][k]) }), P = line('pos'), L = line('look'), F = poses.map(p => p.fov ?? FOV);
  return { at(u) { u = clamp(u); const x = u * (F.length - 1), i = Math.max(0, Math.min(F.length - 2, Math.floor(x))); return { pos: P.getPoint(u), look: L.getPoint(u), fov: mix(F[i], F[i + 1] ?? F[i], smooth(x - i)) }; } };
}
export const between = (a, b, t) => ({ pos: V(a.pos).lerp(V(b.pos), t), look: V(a.look).lerp(V(b.look), t), fov: mix(a.fov ?? FOV, b.fov ?? FOV, t), up: a.up || b.up ? V(a.up || [0, 1, 0]).lerp(V(b.up || [0, 1, 0]), t).normalize() : undefined });

// The same object in two scenes, both in motion: a seam nobody sees. One path in units of the object, tau = 0 at the seam; both scenes import it:
//   export const relay = handover(tau => ({ pos: [x, y, z], look: [x, y, z], fov, up }));
//   A: aim(camera, relay.leave(own, s.t - DUR, obj, { size, over }), s)     its last frames run along the relay, past the seam too
//   B: aim(camera, relay.enter(own, s.t, obj, { size, over }), s)           and enter: 'melt'
// own - the pose of the scene's own path; obj - an Object3D (the path turns and moves with it) or a point; size - of the object in that scene;
// turn - radians about y, to bring the light of the two scenes to the same side; over - seconds of the change between the two paths.
export function handover(path) {
  const UP = new THREE.Vector3(0, 1, 0), put = (tau, obj, { size = 1, turn = 0 } = {}) => {
    const c = path(tau); if (obj.isObject3D) obj.updateWorldMatrix(true, false); const f = v => { const q = V(v).applyAxisAngle(UP, turn).multiplyScalar(size); return obj.isObject3D ? q.applyMatrix4(obj.matrixWorld) : q.add(V(obj)); };
    const up = V(c.up || [0, 1, 0]).applyAxisAngle(UP, turn); if (obj.isObject3D) up.transformDirection(obj.matrixWorld); return { pos: f(c.pos), look: f(c.look), fov: c.fov ?? FOV, up };
  };
  return { put, leave: (own, tau, obj, o = {}) => between(own, put(tau, obj, o), smooth((tau + (o.over ?? 1.4) + 0.12) / (o.over ?? 1.4))), enter: (own, tau, obj, o = {}) => between(put(tau, obj, o), own, smooth((tau - 0.55) / (o.over ?? 1.4))) };
}

// s: the scene's clock. sway - breath of a hand-held camera, metres; follow - how far it leans after the pointer.
// Both are 0 on the first and the last frame around a match seam, or the edges double.
export function aim(camera, pose, s = null, { sway = 0.004, follow = 0.012 } = {}) {
  const p = V(pose.pos), l = V(pose.look), d = p.distanceTo(l);
  if (s) { const t = s.t; p.x += Math.sin(t * 0.37) * sway + s.mx * follow * d * 0.3; p.y += Math.sin(t * 0.29 + 1.3) * sway * 0.7 - s.my * follow * d * 0.2; p.z += Math.cos(t * 0.31) * sway * 0.6; }
  camera.position.copy(p); if (pose.up) camera.up.copy(V(pose.up)); else camera.up.set(0, 1, 0); camera.lookAt(l); const f = pose.fov ?? FOV; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
}
// Where a point of the world is in the 1920 x 1080 frame; the third number is above 1 when it is behind the camera.
const v = new THREE.Vector3();
export const onScreen = (camera, point) => { v.copy(point.isVector3 ? point : v.set(...point)).project(camera); return [(v.x + 1) * 960, (1 - v.y) * 540, v.z]; };
