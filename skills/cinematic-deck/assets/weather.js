// Rain, snow and blown sand inside a three.js scene, with splashes, mist at the ground, drops on the lens and the wall of a coming storm.
//   const sky = weather(scene, { kind: 'rain', wind: [1.5, 0.4], lamps: [street], roofs: [{ min: [-2, -3], max: [2, -1], top: 2.6, open: true }] });
//   update(s) { sky.set(s.t, { amount: smooth(s.at(1) / 3) }); }
// A piece lives in a box in front of the camera that wraps, so a few thousand of them fill any set and stay in the world while one drives past.
// The video card moves everything. The same t gives the same picture, in any order: no counters, nothing kept from the frame before.
/*! weather.js: shaders adapted from veyra-lang/labs, web/rover-pack/rainfall.mjs and fire.mjs, MIT, Copyright (c) 2026 Alexander Belov */
import * as THREE from 'three';

// Metres and seconds. fall: speed downwards; drift: how much of the wind it takes; open: how long a piece draws its streak; sheet: a far quad that holds many.
const KINDS = {
  rain: { id: 0, fall: 8.4, drift: 0.5, wide: 0.0036, long: 0.9, open: 1 / 26, power: 0.95, sheet: [0.9, 2.4, 0.6], tone: '#C8D3E0', mist: 0.25, count: [12000, 900] },
  snow: { id: 1, fall: 1.15, drift: 0.85, wide: 0.0105, long: 0.32, open: 1 / 60, power: 0.95, sheet: [1.8, 1.8, 0.8], tone: '#F4F7FC', mist: 0, count: [20000, 1400] },
  sand: { id: 2, fall: 0.35, drift: 1.15, wide: 0.0042, long: 0.5, open: 1 / 40, power: 0.62, sheet: [0.7, 3.4, 0.15], tone: '#D3A469', mist: 1, count: [9000, 600] },
};
const V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4;
const linear = c => { const k = new THREE.Color(c); return new V3(k.r, k.g, k.b); };

// LAMPS and ROOFS are defines: a set without them pays nothing.
const HEAD = /* glsl */`
uniform float uTime, uAmount, uCount, uGround; uniform vec3 uSpeed, uTone;
#if ROOFS > 0
uniform vec4 uRoof[ROOFS]; uniform vec2 uTop[ROOFS]; // x0 z0 x1 z1; height, 1 when open at the sides
#endif
#if LAMPS > 0
uniform vec4 uLampAt[LAMPS], uLampTo[LAMPS]; uniform vec3 uLamp[LAMPS]; // place and inner cosine; direction and outer cosine; colour
#endif
float shown(){ return clamp((uAmount * 1.09 - float(gl_InstanceID) / uCount) * 12., 0., 1.); } // more pieces, not brighter ones
// Dry is the place from which one looks back along the flight of a drop and meets a roof. Slanted rain gets in under an awning, as it should.
bool dry(vec3 p){
#if ROOFS > 0
  for (int i = 0; i < ROOFS; i++) { float h = uTop[i].x - p.y; if (h <= .004) continue; vec4 r = uRoof[i]; vec2 q = p.xz - uSpeed.xz * h / max(.2, -uSpeed.y);
    if (q.x > r.x && q.x < r.z && q.y > r.y && q.y < r.w) return true;
    if (uTop[i].y < .5 && p.x > r.x && p.x < r.z && p.z > r.y && p.z < r.w) return true; }
#endif
  return false;
}
// Water and ice are seen against the lamp behind them, much less with the lamp at one's back.
vec3 litBy(vec3 p){ vec3 s = uTone;
#if LAMPS > 0
  vec3 v = normalize(p - cameraPosition);
  for (int i = 0; i < LAMPS; i++) { vec3 d = uLampAt[i].xyz - p; float r2 = dot(d, d); d /= sqrt(r2 + 1e-6);
    s += uLamp[i] * smoothstep(uLampTo[i].w, uLampAt[i].w, dot(-d, uLampTo[i].xyz)) * (.35 + 1.65 * pow(max(0., dot(v, d)), 3.)) / (r2 + .3); }
#endif
  return s * 4. / (4. + max(s.r, max(s.g, s.b))); } // a drop right at the bulb must not flash
float seen(vec3 c){ return clamp(.12 + 1.5 * max(c.r, max(c.g, c.b)), 0., 1.); } // an unlit drop at night is not there at all
const vec4 NOWHERE = vec4(2., 2., 2., 1.);`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const FALL_V = HEAD + /* glsl */`
attribute vec4 seed; uniform vec3 uBox, uWay, uRide; uniform vec4 uForm, uHaze; uniform float uKind, uVeil, uLines;
varying vec2 st; varying vec3 vTone; varying float vA, vSeat;
void main(){
  float own = .82 + .36 * seed.w; vec3 way = uWay * own;
  if (uKind == 1.) { way.x += .22 * sin(uTime * (.9 + seed.w) + seed.x * 40.); way.z += .22 * cos(uTime * (.8 + seed.x) + seed.y * 40.); } // a flake sways
  vec3 mid = cameraPosition - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * uHaze.w * .5, at = mod(seed.xyz * uBox + way - mid + uBox * .5, uBox) - uBox * .5, world = at + mid, rim = abs(at) / uBox; float away = distance(world, cameraPosition);
  vA = shown() * smoothstep(uHaze.x, uHaze.y, away) * (1. - smoothstep(uHaze.z, uHaze.w, away)) * smoothstep(.5, .43, max(rim.x, max(rim.y, rim.z)));
  if (vA < .004 || world.y < uGround || dry(world)) { gl_Position = NOWHERE; return; }
  vec3 go = uSpeed * own - uRide; float len = min(uForm.y, length(go) * uForm.z);
  vec4 a = viewMatrix * vec4(world, 1.), b = viewMatrix * vec4(world + normalize(go) * max(len, uForm.x), 1.); if (a.z > -.03 || b.z > -.03) { gl_Position = NOWHERE; return; }
  vec2 dir = b.xy / b.z - a.xy / a.z; float l = length(dir); dir = l > 1e-5 ? dir / l : vec2(0., 1.);
  float px = -a.z * 2. / (projectionMatrix[1][1] * uLines), w = uForm.x * (.7 + .6 * seed.y), wide = max(w, px * 1.25); // never thinner than a pixel: fainter instead
  vA *= mix(1., w / wide, uVeil > .5 ? 0. : .8); if (uKind == 1.) vA = min(1., vA * 1.2);
  vec4 p = mix(a, b, position.y + .5); p.xy += vec2(-dir.y, dir.x) * position.x * wide * (uVeil > .5 ? 1. : 2.);
  st = position.xy * 2.; vSeat = seed.x * 91. + seed.z * 37.; vTone = litBy(world); vA *= seen(vTone); gl_Position = projectionMatrix * p;
}`;
const FALL_F = /* glsl */`
varying vec2 st; varying vec3 vTone; varying float vA, vSeat; uniform float uKind, uVeil, uPower;
float h1(float n){ return fract(sin(n * 17.3 + vSeat) * 4375.5); }
void main(){ float a = 0.;
  if (uVeil > .5 && uKind == 1.) { vec2 g = (st * .5 + .5) * 4., c = floor(g); float n = c.x + c.y * 4. + 1., r = .05 + .06 * h1(n + 40.); vec2 o = vec2(h1(n), h1(n + 20.)) * .6 + .2; // a handful of far flakes
    a = smoothstep(r, r * .3, length(g - c - o)); }
  else if (uVeil > .5) { float x = (st.x * .5 + .5) * 14., id = floor(x), h = h1(id), h2 = fract(h * 57.31), y = st.y * .5 + .5, w = max(.13, 1.4 * fwidth(x)); // thin streaks, side by side, fainter once thinner than a pixel
    a = smoothstep(w, 0., abs(fract(x) - .2 - .6 * h2)) * min(1., 1.6 * .13 / w) * smoothstep(h * .55, h * .55 + .12, y) * smoothstep(h * .55 + .45, h * .55 + .3, y) * (.4 + .6 * h2) * (1. - st.x * st.x); }
  else if (uKind == 0.) a = (1. - abs(st.x)) * smoothstep(1., .55, abs(st.y)) * (.75 + .25 * st.y);
  else a = smoothstep(1., uKind == 1. ? .25 : .5, length(st));
  a *= vA * uPower; if (a < .003) discard; gl_FragColor = vec4(vTone, a);${OUT}}`;

// Mist over wet ground, drifting snow, dust
const PUFF_V = HEAD + /* glsl */`
attribute vec4 seed; uniform vec3 uBox, uWay; uniform float uSize; varying vec2 st, vTurn; varying vec3 vTone; varying float vA, vHigh;
void main(){
  vec3 at = mod(seed.xyz * uBox + uWay * (.7 + .6 * seed.w) - cameraPosition + uBox * .5, uBox) - uBox * .5, world = vec3(at.x + cameraPosition.x, uGround + uSize * (.1 + .62 * seed.y * seed.y), at.z + cameraPosition.z);
  float away = length(at.xz); vA = smoothstep(1.6, 4.5, away) * (1. - smoothstep(uBox.x * .34, uBox.x * .5, away)) * (.55 + .45 * sin(uTime * .7 + seed.w * 40.));
  if (vA < .01 || dry(world)) { gl_Position = NOWHERE; return; }
  float s = uSize * (.7 + .8 * seed.w); vec4 p = viewMatrix * vec4(world, 1.); p.xy += position.xy * vec2(s * 1.7, s);
  st = position.xy * 2.; vTurn = seed.xz * 7.; vHigh = (world.y - uGround + s * (position.x * 1.7 * viewMatrix[1][0] + position.y * viewMatrix[1][1])) / uSize; vTone = litBy(world); vA *= seen(vTone); gl_Position = projectionMatrix * p;
}`;
const PUFF_F = /* glsl */`
varying vec2 st, vTurn; varying vec3 vTone; varying float vA, vHigh; uniform sampler2D tCloud; uniform float uPower, uTime;
void main(){ float n = texture2D(tCloud, st * vec2(.13, .09) + vTurn + vec2(uTime * .021, 0.)).g * .62 + texture2D(tCloud, st * .31 - vTurn - vec2(uTime * .03, 0.)).r * .38;
  float a = smoothstep(1., .1, length(st) + (.55 - n) * 1.15) * vA * uPower * smoothstep(0., .45, vHigh) * smoothstep(1., .5, length(st)); if (a < .003) discard; gl_FragColor = vec4(vTone * (.82 + .36 * n), a);${OUT}}`;

// Splashes: a crown of five drops and a flat ring. Each place has its own beat, and every beat of it lands somewhere else.
const HIT_V = HEAD + /* glsl */`
attribute vec4 seed, spot; attribute float level; uniform float uArea; varying vec2 st, vAge; varying vec3 vTone; varying float vA;
void main(){
  float beat = .3 + .3 * seed.w, t = uTime / beat + seed.z * 7., n = floor(t), k = fract(t) * beat / (.13 + .09 * seed.y); if (k >= 1. || shown() < .5) { gl_Position = NOWHERE; return; }
  vec3 r = fract(sin(vec3(12.9, 37.7, 78.2) * (mod(n, 997.) * .173 + seed.x * 9.1) + seed.y * 17.) * 4375.5), world;
  if (spot.z > 0.) world = vec3(spot.x + r.x * spot.z, level, spot.y + r.y * spot.w);
  else { vec2 c = cameraPosition.xz - normalize(vec2(viewMatrix[0][2], viewMatrix[2][2]) + 1e-4) * uArea * .5; world.xz = mod(r.xy * uArea - c + uArea * .5, uArea) - uArea * .5 + c; world.y = uGround; }
  if (dry(world + vec3(0., .001, 0.))) { gl_Position = NOWHERE; return; }
  vec4 p = viewMatrix * vec4(world, 1.); if (p.z > -.35) { gl_Position = NOWHERE; return; }
  float size = (.03 + .036 * r.z) * (spot.z > 0. ? .7 : 1.); p.xy += vec2(position.x * 2.1 * (.4 + .8 * k), position.y + .3) * size; p.xyz *= 1. - .1 / length(p.xyz); // a little nearer, or the ground cuts the ring
  st = vec2(position.x * 2., position.y + .3); vAge = vec2(k, seed.y * 9. + r.x); vTone = litBy(world); vA = seen(vTone); gl_Position = projectionMatrix * p;
}`;
const HIT_F = /* glsl */`
varying vec2 st, vAge; varying vec3 vTone; varying float vA; uniform float uPower;
void main(){ float a = 0., k = vAge.x;
  for (int q = 0; q < 5; q++) { float f = float(q), h = fract(sin(f * 12.9 + vAge.y * 78.2) * 4375.5); vec2 at = vec2((f - 2.) * .4 * (.35 + .65 * k) + (h - .5) * .2, (.45 + .5 * h) * 4. * k * (1. - k) * (1. - .12 * abs(f - 2.))); a += step(.3, fract(h * 7.13)) * smoothstep(.16, .02, length((st - at) * vec2(1., .5))); }
  a += .7 * smoothstep(.26, .06, abs(length(st * vec2(1., 5.)) - .25 - .7 * k)) * (1. - k); a = min(1., a) * uPower * vA * (1. - k); if (a < .01) discard; gl_FragColor = vec4(vTone, a);${OUT}}`;

// Drops on the glass of the camera: each lands, sits, some run down. A drop shows the world upside down, the middle of the frame stays clear.
const LENS_V = /* glsl */`
attribute vec4 seed; uniform float uTime, uLens; varying vec2 st; varying float vA;
void main(){ float life = 2.6 + 3.4 * seed.w, t = uTime / life + seed.z * 7., n = floor(t), k = fract(t); vec3 r = fract(sin(vec3(1.7, 2.9, 4.1) * (mod(n, 997.) + seed.x * 91.) + seed.y * 17.) * 4375.5);
  vA = step(r.z, uLens) * smoothstep(0., .03, k) * smoothstep(1., .75, k); if (vA < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 at = r.xy * 2. - 1.; at += normalize(at + .001) * .38 * smoothstep(.75, 0., length(at)); float runs = step(.62, seed.y); at.y -= runs * k * k * (.5 + .5 * seed.w);
  float s = (.016 + .03 * seed.w * seed.w) * (1. + .25 * runs); st = position.xy * 2.; gl_Position = vec4(at + position.xy * s * 2. * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1. + runs * .7), 0., 1.); }`;
const LENS_F = /* glsl */`
varying vec2 st; varying float vA; uniform vec3 uAbove, uBelow;
void main(){ float r = length(st * vec2(1. + .16 * st.y, 1.)), a = smoothstep(1., .82, r); vec3 c = mix(uAbove, uBelow, smoothstep(-.55, .45, st.y + .25 * st.x)) * (.72 + .42 * smoothstep(.2, .95, r)) + uAbove * 1.6 * smoothstep(.2, .05, length(st - vec2(-.32, .42)));
  a *= vA * mix(.3, .78, smoothstep(.15, 1., r)); if (a < .01) discard; gl_FragColor = vec4(c, a);${OUT}}`;

// The same seeds on every computer.
function dice(seed) { return () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; }; }
let sheet = null; // soft noise that repeats, four different ones in the four channels
function clouds() {
  if (sheet) return sheet; const N = 128, data = new Uint8Array(N * N * 4), roll = dice(20261), ease = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let c = 0; c < 4; c++) { const sum = new Float32Array(N * N); let all = 0;
    for (let cells = 5 + c, gain = 1; cells <= 64; cells *= 2, gain *= 0.52) { const grid = Float32Array.from({ length: cells * cells }, roll), g = (a, b) => grid[(b % cells) * cells + (a % cells)]; all += gain;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x * cells) / N, v = (y * cells) / N, i = Math.floor(u), j = Math.floor(v), s = ease(u - i), t = ease(v - j), low = g(i, j) + (g(i + 1, j) - g(i, j)) * s, high = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * s; sum[y * N + x] += gain * (low + (high - low) * t); } }
    for (let k = 0; k < N * N; k++) data[k * 4 + c] = 255 * Math.max(0, Math.min(1, (sum[k] / all - 0.5) * 1.9 + 0.5)); }
  sheet = new THREE.DataTexture(data, N, N); sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.generateMipmaps = true; sheet.needsUpdate = true; return sheet;
}

// kind rain | snow | sand; amount 0..1; density multiplies the number of pieces; wind [x, z] m/s; gust 0..1: how much of it comes and goes;
// ground: height where pieces end and splash; tone: colour of an unlit piece; lamps: PointLight or SpotLight objects that light the pieces;
// roofs: [{ min: [x, z], max: [x, z], top, open, splash }]: dry below, wet on top; mist, splash, lens 0..1;
// reach: metres ahead of the camera filled with single pieces; further away, up to three times as far, one quad holds many.
export function weather(scene, { kind = 'rain', amount = 1, density = 1, wind = [1, 0], gust = 0.25, ground = 0, tone, lamps = [], shine = 0.3, roofs = [], mist, splash = 1, lens = 0, reach = 13, above = '#8FA3BA', below = '#20242B' } = {}) {
  const K = KINDS[kind]; if (!K) throw new Error(`weather: kind is one of ${Object.keys(KINDS).join(', ')}, not "${kind}"`);
  const roll = dice(4919), root = new THREE.Group(), num = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), many = Math.max(0.05, density); root.name = 'weather'; scene.add(root);
  const all = { ...num({ uTime: 0, uAmount: amount, uGround: ground, uLines: 1080, uSpeed: new V3(), uWay: new V3(), uRide: new V3(), uTone: linear(tone ?? K.tone) }),
    uRoof: { value: roofs.map(r => new V4(Math.min(r.min[0], r.max[0]), Math.min(r.min[1], r.max[1]), Math.max(r.min[0], r.max[0]), Math.max(r.min[1], r.max[1]))) }, uTop: { value: roofs.map(r => new V2(r.top, r.open ? 1 : 0)) },
    uLampAt: { value: lamps.map(() => new V4()) }, uLampTo: { value: lamps.map(() => new V4(0, -1, 0, -3)) }, uLamp: { value: lamps.map(() => new V3()) } };
  // one quad drawn many times in one call, four seeds each
  function swarm(count, vertexShader, fragmentShader, u, order, more = {}) {
    const g = new THREE.InstancedBufferGeometry(), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...all, uCount: { value: count }, ...num(u) }, defines: { LAMPS: lamps.length, ROOFS: roofs.length }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count; g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
    for (const [name, [size, fill]] of Object.entries({ seed: [4, () => [roll(), roll(), roll(), roll()]], ...more })) g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(Array.from({ length: count }, (_, i) => fill(i)).flat()), size));
    m.frustumCulled = false; m.renderOrder = order; m.raycast = () => {}; m.onBeforeRender = r => { all.uLines.value = (r.getRenderTarget() || r.domElement).height; m.material.uniformsNeedUpdate = true; }; root.add(m); return m;
  }
  const n = K.count.map(c => Math.round(c * many)), wide = reach * 1.15, high = reach * 0.75;
  const near = swarm(n[0], FALL_V, FALL_F, { uKind: K.id, uVeil: 0, uPower: K.power, uBox: new V3(wide, high, wide), uForm: new V4(K.wide, K.long, K.open, 0), uHaze: new V4(0.3, 1.2, reach * 0.78, reach) }, 7);
  const far = swarm(n[1], FALL_V, FALL_F, { uKind: K.id, uVeil: 1, uPower: K.sheet[2], uBox: new V3(wide * 3, high * 2, wide * 3), uForm: new V4(K.sheet[0], K.sheet[1], 1, 0), uHaze: new V4(reach * 0.5, reach * 0.9, reach * 2.2, reach * 3) }, 6);
  const fog = mist ?? K.mist, puffs = fog > 0 ? swarm(Math.round(44 * many), PUFF_V, PUFF_F, { uBox: new V3(30, 1, 30), uSize: kind === 'sand' ? 2.5 : 1.6, uPower: 0, tCloud: clouds() }, 6) : null;
  // splashes: up to 60 % of them on the roofs, by their size
  let hits = null; if (kind === 'rain' && splash > 0) { const wet = roofs.filter(r => r.splash !== false), size = r => Math.abs((r.max[0] - r.min[0]) * (r.max[1] - r.min[1])), sum = wet.reduce((s, r) => s + size(r), 0), N = Math.round(2200 * many * splash), top = sum ? Math.round(N * Math.min(0.6, (3 * sum) / (sum + reach * reach))) : 0;
    const roofOf = i => { if (i % N >= top) return null; let x = ((i + 0.5) / top) * sum; for (const r of wet) { x -= size(r); if (x <= 0) return r; } return wet.at(-1); };
    hits = swarm(N, HIT_V, HIT_F, { uArea: reach, uPower: 0.75 }, 5, { spot: [4, i => { const r = roofOf(i); return r ? [Math.min(r.min[0], r.max[0]), Math.min(r.min[1], r.max[1]), Math.abs(r.max[0] - r.min[0]), Math.abs(r.max[1] - r.min[1])] : [0, 0, 0, 0]; }], level: [1, i => [roofOf(i)?.top ?? 0]] }); }
  const glass = lens > 0 ? swarm(24, LENS_V, LENS_F, { uLens: lens, uAbove: linear(above), uBelow: linear(below) }, 60) : null; if (glass) glass.material.depthTest = false;
  const at = new V3(), to = new V3();
  return { root,
    // t: seconds of the scene. ride: speed of the camera [x, y, z] in m/s, only for a fast flight; see speedOf().
    set(t, { amount: a = amount, mist: f = fog, lens: glassy = lens, ride } = {}) {
      const w = 0.9, swell = 1 - gust + gust * (1 + Math.sin(w * t)), path = t + (gust * (1 - Math.cos(w * t))) / w, [x, z] = wind.map(v => v * K.drift); // the way is the exact integral of the speed, so gusts can be sought too
      all.uTime.value = t; all.uAmount.value = a; all.uSpeed.value.set(x * swell, -K.fall, z * swell); all.uWay.value.set(x * path, -K.fall * t, z * path); all.uRide.value.set(...(ride || [0, 0, 0]));
      near.visible = far.visible = a > 0.001; if (hits) hits.visible = a > 0.001; if (puffs) { puffs.visible = f * a > 0.001; puffs.material.uniforms.uPower.value = Math.min(0.42, f * a * 0.4); } if (glass) { glass.visible = glassy > 0.001; glass.material.uniforms.uLens.value = glassy; }
      lamps.forEach((l, i) => { l.updateWorldMatrix(true, false); at.setFromMatrixPosition(l.matrixWorld); let inner = -2; if (l.isSpotLight) { l.target.updateWorldMatrix(true, false); to.setFromMatrixPosition(l.target.matrixWorld).sub(at).normalize(); inner = Math.cos(l.angle * (1 - l.penumbra)); all.uLampTo.value[i].set(to.x, to.y, to.z, Math.cos(l.angle) - 1e-3); }
        all.uLampAt.value[i].set(at.x, at.y, at.z, inner); const k = l.visible ? l.intensity * shine : 0; all.uLamp.value[i].set(l.color.r * k, l.color.g * k, l.color.b * k); });
    },
    dispose() { root.removeFromParent(); for (const m of root.children) { m.geometry.dispose(); m.material.dispose(); } } };
}
// The speed of a camera path, for set(t, { ride }): speedOf(t => way.at(glide(t / 5)).pos, s.t)
export const speedOf = (path, t, h = 1 / 120) => { const a = new V3(...path(t - h)), b = new V3(...path(t + h)); return b.sub(a).divideScalar(2 * h).toArray(); };

// The wall of a storm that has not arrived yet. from [x, z]: the side it comes from; high, reach: metres; camera.far: more than away + reach.
//   const front = stormFront(scene, { kind: 'sand', from: [0, -1] });   front.set(s.t, { away: mix(220, 30, glide(s.p(1))), power: 1 });
const WALL_V = 'varying vec2 at; varying float vAway; void main(){ at = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vAway = -p.z; gl_Position = projectionMatrix * p; }';
const WALL_F = /* glsl */`
varying vec2 at; varying float vAway; uniform sampler2D tCloud; uniform vec3 uTone, uDeep; uniform float uPower, uTime, uCurtain, uLong;
void main(){ vec2 p = vec2(at.x * uLong, at.y); float a, b;
  if (uCurtain > .5) { a = texture2D(tCloud, p * vec2(.9, .05) + vec2(0., uTime * .012)).g * .6 + texture2D(tCloud, p * vec2(3.1, .11) + vec2(.3, uTime * .03)).r * .4; b = smoothstep(.22, .75, a) * smoothstep(1., .62, at.y) * .8; } // hangs from the clouds
  else { float roll = texture2D(tCloud, p * vec2(.24, .3) + vec2(uTime * .004, -uTime * .011)).r; a = texture2D(tCloud, p * vec2(.62, .66) + vec2(roll * .18, -uTime * .026)).g * .58 + roll * .42; // boils up and rolls over its own top
    float top = .5 + .42 * texture2D(tCloud, vec2(p.x * .21 + uTime * .002, .3)).g + .14 * (a - .5); b = smoothstep(top, top - .16 - .1 * a, at.y); }
  float k = b * smoothstep(0., .16, at.x) * smoothstep(1., .84, at.x) * uPower * smoothstep(2., 26., vAway); if (k < .004) discard;
  gl_FragColor = vec4(mix(uDeep, uTone, clamp(a * 1.5 - .35 + .35 * at.y, 0., 1.)), k);${OUT}}`;
export function stormFront(scene, { kind = 'sand', from = [0, -1], high = 34, reach = 220, ground = 0, tone = KINDS[kind].tone, deep = kind === 'sand' ? 0.52 : 0.72 } = {}) {
  const at = [], uv = [], index = [], N = 40, g = new THREE.BufferGeometry(); for (let k = 0; k <= N; k++) { const a = (k / N - 0.5) * 2.1; for (const y of [0, 1]) { at.push(Math.sin(a) * reach, y * high * 1.1 - high * 0.1, Math.cos(a) * reach - reach); uv.push(k / N, y); } if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2 - 1, k * 2 + 1, k * 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); const c = linear(tone), len = Math.hypot(...from) || 1, [x, z] = from.map(v => v / len);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: WALL_V, fragmentShader: WALL_F, uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uLong: { value: (1.31 * reach) / high }, uCurtain: { value: kind === 'sand' ? 0 : 1 }, tCloud: { value: clouds() }, uTone: { value: c }, uDeep: { value: c.clone().multiplyScalar(deep) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.renderOrder = 3; m.rotation.y = Math.atan2(x, z); scene.add(m);
  return { mesh: m, set(t, { away = 100, power = 1 } = {}) { m.position.set(x * away, ground, z * away); m.visible = power > 0.01; m.material.uniforms.uTime.value = t; m.material.uniforms.uPower.value = power; }, dispose() { m.removeFromParent(); g.dispose(); m.material.dispose(); } };
}
