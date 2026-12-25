// Transitions that read as movement through a building. Each one: { dur, see, hold, cam, make(look) }.
//   match            - the same place, frame to frame: the last picture of A equals the first of B, the outgoing scene is not drawn
//   cut              - at once, both in motion: when something fills the frame, or the subject keeps its place and speed
//   right left       - into the next room: the cut edge of a wall passes by
//   up down          - to another storey: a floor slab passes by
//   pan              - along the same room: a wooden post passes by
//   dive back        - into a point of A (inst.dive = [x, y] in 1920 x 1080), or out to a wider view
//   door             - through a real opening in A that shows B (inst.doorway, see createDoorway)
//   melt             - the same object at the same place on both sides, both scenes in motion: a short crossfade nobody sees (handover() in show-camera.js)
//   screen           - out of a picture: the whole frame of A turns out to be on a screen, a window, a visor of B (inst.screen)
//   fade             - when none of these is true to the story
// see(p, aspect) tells smooth-show.js which picture is on screen, so a covered scene is not drawn. cam moves both cameras a little:
// near objects shift against far ones, and the cut reads as travel, not as two sliding photographs.
import * as THREE from 'three';
import { seePush, seeWindow } from './smooth-show.js';

export const ease = p => (p < 0.5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2);
const HEAD = /* glsl */`uniform sampler2D tA, tB; uniform float p; float asp(){ return uRes.x / uRes.y; } vec3 A(vec2 q){ return texture(tA, vec2(q.x / asp(), q.y)).rgb; } vec3 B(vec2 q){ return texture(tB, vec2(q.x / asp(), q.y)).rgb; }\n`;
const uni = o => ({ tA: { value: null }, tB: { value: null }, p: { value: 0 }, ...o });
const lin = c => new THREE.Color(c);
const shift = (c, x, y) => { c.translateX(x); c.translateY(y); c.updateMatrixWorld(); }, zoom = (c, k) => { c.fov *= k; c.updateProjectionMatrix(); };

// colours of the cut: plaster, brick, wood. Take them from the show's own walls.
const CUTS = {
  wall: { T: 0.36, glsl: `vec3 cut(float w, float u){ float e = min(w, 1. - w); vec2 g = vec2(w * T, u) / vec2(.092, .034); float row = floor(g.y); g.x += mod(row, 2.) * .5; vec2 id = vec2(floor(g.x), row), f = fract(g), d = min(f, 1. - f) * vec2(.092, .034);
    vec3 b = uBrick * (.6 + .75 * rnd(id + 3.)) * (.8 + .4 * fbm(vec2(w * T, u) * 40.)); b = mix(uPlaster * .62, b, smoothstep(.0016, .0042, min(d.x, d.y))); vec3 s = uPlaster * (.9 + .15 * vn(vec2(w * 30., u * 14.)));
    return mix(s, b, smoothstep(.075, .085, e)) * (.72 + .28 * smoothstep(.085, .16, e) + .28 * (1. - smoothstep(.07, .085, e))); }` },
  floor: { T: 0.36, glsl: `vec3 cut(float w, float u){
    if (w > .86) { float x = u / .075, f = fract(x); return uWood * (.75 + .5 * rnd(vec2(floor(x), 5.))) * (.8 + .35 * vn(vec2(u * 60., w * 90.))) * smoothstep(0., .05, min(f, 1. - f)) * (.75 + .25 * smoothstep(.86, .9, w)); } // boards
    float x = abs(mod(u + .2, .62) - .31); if (w > .7 || x > .06) { float dark = w > .7 ? .5 : .24; return uWood * dark * (.6 + .7 * fbm(vec2(u * 30., w * 14.))) * (w < .06 ? 3. : 1.); }  // filling, the dark between the joists, ceiling boards
    return uWood * (.62 + .5 * vn(vec2(x * 90., w * 26.))) * (.45 + .75 * smoothstep(.06, .03, x)); }` },
  post: { T: 0.075, glsl: `vec3 cut(float w, float u){ float e = min(w, 1. - w); return uWood * (.5 + .55 * vn(vec2(w * 22., u * 3.)) + .25 * vn(vec2(w * 60., u * 9.))) * (.45 + .75 * smoothstep(0., .16, e)) * (1. - .35 * exp(-abs(e - .2) / .02)); }` },
};
function section(kind, dx, dy, dur, colors) {
  const { T, glsl } = CUTS[kind], K = 0.55;
  return {
    dur, see: seePush({ axis: dy ? 'y' : 'x', gap: T, ease, blur: 0.045 }),
    cam(p, a, b) { const e = ease(p); shift(a, dx * K * e, dy * K * e); shift(b, -dx * K * (1 - e), -dy * K * (1 - e)); },
    make: look => look.pass(HEAD + `uniform vec2 uD; uniform vec3 uPlaster, uBrick, uWood; const float T = ${T.toFixed(3)}; const bool V = ${!!dy};\n` + glsl + /* glsl */`
      vec3 frame(vec2 q, float s, float L, float lum){ float c = V ? q.y : q.x, g = V ? uD.y : uD.x; if (g < 0.) c = L - c; float w = c + s - L;
        if (w < 0.) return A(q + uD * s) * (1. - .42 * exp(w / .05) * smoothstep(0., .06, s));                       // the slab throws a shade on both pictures
        if (w > T) return B(q + uD * (s - L - T)) * (1. - .42 * exp((T - w) / .05) * smoothstep(0., .06, L + T - s));
        w /= T; if (g < 0.) w = 1. - w; return cut(w, V ? q.x : q.y) * lum * (.8 + .25 * smoothstep(0., .5, min(w, 1. - w))); }
      void main(){ float a = asp(), L = V ? 1. : a, e = p < .5 ? 4. * p * p * p : 1. - pow(2. - 2. * p, 3.) / 2., v = p < .5 ? 12. * p * p : 3. * pow(2. - 2. * p, 2.), s = e * (L + T); vec2 q = vec2(vUv.x * a, vUv.y);
        vec3 m = vec3(0.); for (int i = 0; i < 9; i++) { vec2 z = vec2(i % 3, i / 3) * .3 + .2; m += mix(texture(tA, z).rgb, texture(tB, z).rgb, e); } float lum = clamp(dot(m / 9., vec3(.3, .6, .1)) * 1.9, .1, 1.2); // lit like the rooms on both sides
        vec3 c = vec3(0.); for (int i = 0; i < 8; i++) { float t = (float(i) + rnd(gl_FragCoord.xy)) / 8. - .5; c += frame(clamp(q + uD * t * v * (L + T) * .0075, vec2(.0005), vec2(a, 1.) - .0005), s, L, lum); }
        gl_FragColor = vec4(c / 8., 1.); }`, uni({ uD: { value: new THREE.Vector2(dx, dy) }, uPlaster: { value: lin(colors.plaster) }, uBrick: { value: lin(colors.brick) }, uWood: { value: lin(colors.wood) } })),
  };
}
const dive = inward => ({
  dur: 1.25, see: seeWindow(0.72, 0.32),
  cam(p, a, b) { const e = ease(p); if (inward) zoom(b, 1 + 0.42 * (1 - e)); else { zoom(a, 1 + 0.5 * e); zoom(b, 1 - 0.38 * (1 - e)); } },
  make: look => look.pass(HEAD + /* glsl */`uniform vec2 uZ; void main(){ float a = asp(); vec2 q = vec2(vUv.x * a, vUv.y), z = vec2(uZ.x * a, uZ.y), c = vec2(a, 1.) * .5; float ka = ${inward ? '1. + 2.6 * p * p' : '1.'}, sp = sin(3.14159 * p); vec3 x = vec3(0.), y = x;
    for (int i = 0; i < 8; i++) { float t = (float(i) + rnd(gl_FragCoord.xy)) / 8. - .5; x += A(clamp(z + (q - z) / (ka * (1. + t * .13 * sp)), vec2(0.), vec2(a, 1.))); y += B(clamp(c + (q - c) * (1. + t * .07 * sp), vec2(0.), vec2(a, 1.))); }
    gl_FragColor = vec4(mix(x, y, smoothstep(.34, .7, p)) / 8., 1.); }`, uni({ uZ: { value: new THREE.Vector2(0.5, 0.5) } })),
});
const plain = f => look => look.pass(HEAD + `void main(){ vec2 q = vec2(vUv.x * asp(), vUv.y); gl_FragColor = vec4(mix(A(q), B(q), ${f}), 1.); }`, uni());

// B returns screen: { at: () => [4 corners in the world: left bottom, right bottom, right top, left top], round: 0..1, tint, bulge, from }.
// At p = 0 the picture of A fills the frame wherever the camera of B stands; it settles on the object by p = `from` (0.45) and gives way to B's own surface at the end.
const screenSeam = () => ({
  dur: 1.7, make: look => look.pass(HEAD + /* glsl */`uniform mat3 uH; uniform vec4 uK; uniform vec3 uTint;   // uK: round, bulge, how far it has settled, aspect of the object
    void main(){ vec2 q = vec2(vUv.x * asp(), vUv.y); vec3 b = B(q), h = uH * vec3(vUv, 1.); vec2 u = h.xy / h.z, c = u - .5; float e = uK.z;
      vec2 s = vec2(uK.w, 1.), d = abs(c) * s - (.5 * s - uK.x * .5 * min(s.x, s.y) * e); float R = uK.x * .5 * min(s.x, s.y) * e, sd = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - R, px = max(fwidth(sd), 1e-5);
      float in_ = h.z > 0. ? 1. - smoothstep(-px, px, sd) : 0.; float r2 = dot(c, c) * 4.; vec2 w = clamp(.5 + c * (1. + uK.y * e * (r2 - .35)), .001, .999);
      vec3 a = texture(tA, w).rgb; a *= mix(vec3(1.), uTint * (1. - .55 * r2 * step(.01, uK.y)), e);
      gl_FragColor = vec4(mix(b, a + b * .25 * e, in_ * (1. - smoothstep(.62, 1., p))), 1.); }`, uni({ uH: { value: new THREE.Matrix3() }, uK: { value: new THREE.Vector4(0, 0, 0, 1.78) }, uTint: { value: new THREE.Color(1, 1, 1) } })),
  // the matrix that takes a point of the frame to a point of the object
  set(u, p, camera, sc) {
    const e = ease(Math.min(1, p / (sc.from ?? 0.45))), full = [[0, 0], [1, 0], [1, 1], [0, 1]], v = new THREE.Vector3(), W = sc.at(), P = W.map((c, i) => { v.set(...(c.isVector3 ? c.toArray() : c)).project(camera); return [full[i][0] + (v.x * 0.5 + 0.5 - full[i][0]) * e, full[i][1] + (v.y * 0.5 + 0.5 - full[i][1]) * e]; });
    const [a, b, c, d] = P, x1 = b[0] - c[0], x2 = d[0] - c[0], x3 = a[0] - b[0] + c[0] - d[0], y1 = b[1] - c[1], y2 = d[1] - c[1], y3 = a[1] - b[1] + c[1] - d[1], D = x1 * y2 - x2 * y1, g = (x3 * y2 - x2 * y3) / D, k = (x1 * y3 - x3 * y1) / D;
    u.uH.value.set(b[0] - a[0] + g * b[0], d[0] - a[0] + k * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + k * d[1], a[1], g, k, 1).invert(); const V3 = q => (q.isVector3 ? q : new THREE.Vector3(...q));
    u.uK.value.set(sc.round || 0, sc.bulge || 0, e, V3(W[0]).distanceTo(V3(W[1])) / V3(W[1]).distanceTo(V3(W[2]))); if (sc.tint) u.uTint.value.set(sc.tint);
  },
});

export const makeSeams = (colors = {}) => { const c = { plaster: '#E4DCCD', brick: '#8E4B36', wood: '#8A6038', ...colors }; return {
  cut: { dur: 0, make: plain('1.') }, match: { dur: 0.4, hold: true, make: plain('smoothstep(0., 1., p)') }, fade: { dur: 0.9, make: plain('smoothstep(.1, .9, p)') }, melt: { dur: 0.5, make: plain('smoothstep(0., 1., p)') }, screen: screenSeam(),
  right: section('wall', 1, 0, 1.55, c), left: section('wall', -1, 0, 1.55, c), up: section('floor', 0, 1, 1.45, c), down: section('floor', 0, -1, 1.45, c), pan: section('post', 1, 0, 1.7, c),
  dive: dive(true), back: dive(false), door: { dur: 2.1, portal: true, make: plain('smoothstep(.84, .98, p)') },
}; };

// The opening of a door: a plane that shows the next scene while the camera flies through it.
//   const d = createDoorway({ w: 1, h: 2.1 }); d.mesh.position.set(x, 1.05, z); scene.add(d.mesh);
//   return { ..., doorway: { ...d, open: k => { hinge.rotation.y = -1.7 * k; } } };   and the next scene has enter: 'door'
// Close the door in update(): the engine opens it during the transition. The path from the last pose to the opening must be free.
export function createDoorway({ w, h, glow = '#ffe7c2' }) {
  const u = { tB: { value: null }, uOn: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uS: { value: 1 }, uGlow: { value: lin(glow) } }, V = THREE.Vector3;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'out vec4 c; void main(){ gl_Position = c = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'in vec4 c; uniform sampler2D tB; uniform float uOn, uS; uniform vec2 uC; uniform vec3 uGlow; void main(){ vec2 q = (c.xy / c.w * .5 + .5 - uC) / uS + .5; gl_FragColor = vec4(uOn > .5 ? texture(tB, clamp(q, .002, .998)).rgb : uGlow * .5, 1.); }' }));
  const at = new V(), to = new V(), n = new V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m = new THREE.Matrix4(), a = new V(), b = new V();
  return { mesh, off() { u.uOn.value = 0; },
    // p 0..1: the camera leaves its pose and ends in the opening; picture - the incoming scene
    fly(p, camera, picture) {
      mesh.updateWorldMatrix(true, false); mesh.getWorldPosition(at); n.set(0, 0, 1).transformDirection(mesh.matrixWorld); if (n.dot(to.copy(camera.position).sub(at)) < 0) n.negate();
      const e = ease(Math.min(1, Math.max(0, (p - 0.12) / 0.8))); to.copy(at).addScaledVector(n, camera.near * 1.5); q0.copy(camera.quaternion); m.lookAt(to, at, camera.up); q1.setFromRotationMatrix(m);
      camera.position.lerp(to, e); camera.quaternion.slerpQuaternions(q0, q1, Math.min(1, e * 1.6)); camera.updateMatrixWorld();
      a.set(-w / 2, -h / 2, 0).applyMatrix4(mesh.matrixWorld).project(camera); b.set(w / 2, h / 2, 0).applyMatrix4(mesh.matrixWorld).project(camera);
      const size = e > 0.97 ? 1 : Math.min(1, Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / 2), k = THREE.MathUtils.smoothstep(size, 0.55, 1); // the next room seen whole in the opening, then life-size
      u.uC.value.set(THREE.MathUtils.lerp((a.x + b.x) / 4 + 0.5, 0.5, k), THREE.MathUtils.lerp((a.y + b.y) / 4 + 0.5, 0.5, k)); u.uS.value = Math.max(0.05, size); u.tB.value = picture; u.uOn.value = 1;
    } };
}
