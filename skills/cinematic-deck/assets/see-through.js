// Things that get out of the way: a wall that melts to show the rooms behind it, a window that follows somebody through columns,
// a shelf that does not hit the lens. They dissolve in a fine grain instead of turning into glass: nothing has to be sorted,
// the depth stays true, so corner shading, blur and floor reflections go on working, and the back of the thing never shows through.
//   const wall = seeThrough(facade, { sweep: [1, 0, 0] });              wall.set({ keep: 1 - smooth(s.at(1) / 1.6), t: s.t });
//   const row = seeThrough(columns, { window: [0.7, 1.15] });           row.set({ camera, at: [x, 1, z], open: smooth(s.at(1)), t: s.t });
//   const near = seeThrough([plant, shelf], { near: [0.35, 1.1] });     near.set({ camera, t: s.t });
// The picture depends only on the clock, the camera and the subject, never on the frame before.
/*! see-through.js: the grain before the light is adapted from veyra-lang/labs, web/rover-pack/veil.mjs, MIT, Copyright (c) 2026 Alexander Belov; the noise of its shadows is "Hash without Sine", MIT, Copyright (c) 2014 David Hoskins */
import * as THREE from 'three';

// uCut: what is left 0..1, step of the grain, samples in a pixel. uWin: half width and half height of the window at the subject, metres kept in front of it, how far it is open
const HEAD = /* glsl */`
varying vec3 vCut; uniform vec3 uCut, uEye, uAt; uniform vec4 uWin, uSweep; uniform vec2 uNear, uSpan; float cutA = 1.;
float whole(){ float k = uCut.x;
#ifdef CUT_SWEEP
  k = clamp(((dot(vCut, uSweep.xyz) - uSpan.x) / uSpan.y - (1. - k) * (1. + uSweep.w)) / uSweep.w + 1., 0., 1.);
#endif
#ifdef CUT_NEAR
  k *= smoothstep(uNear.x, uNear.y, distance(vCut, uEye));
#endif
#ifdef CUT_WINDOW
  vec3 way = uAt - uEye; float len = length(way), d = dot(vCut - uEye, way) / (len * len); vec3 off = (vCut - uEye) / max(d, .02) - way; // where the line of sight meets the plane of the subject
  float r = length(vec2(length(off.xz) / uWin.x, off.y / uWin.y)) / max(uWin.w, .001);
  k *= 1. - step(.002, uWin.w) * step(0., d) * smoothstep(1.3, .95, r) * smoothstep(1. - uWin.z / len, 1. - (uWin.z + .4) / len, d);
#endif
  return k; }
void leave(float k, float n){ // n samples of a pixel are covered one by one, the rest is decided by the grain; the last few per cent go at once, or single dots stay behind
  if (k > .999) return;
#ifdef CUT_LIGHT
  vec3 c = fract(vec3(floor(gl_FragCoord.xyx)) * .1031); c += dot(c, c.yzx + 33.33); float g = fract((c.x + c.y) * c.z); // plain noise: soft shadows read every second or fourth texel, any regular pattern falls into step with them
#else
  float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uCut.y);
#endif
  k = floor((k - .06) / .94 * n + g); if (k < .5) discard; cutA = k / n; }
`;
const MAIN = /void\s+main\s*\(\s*\)\s*\{/;
const PLACE = /* glsl */`
{ mat4 cutM = modelMatrix;
#ifdef USE_INSTANCING
  cutM = modelMatrix * instanceMatrix;
#endif
  vCut = (cutM * vec4(transformed, 1.)).xyz; }`;

// things: objects, or one object with everything inside it. Each gets its own copy of its materials, others who share them stay whole.
// sweep: direction in which it goes, the near side first; for things that stand still. soft: width of that edge, a share of the whole.
// window: [half width, half height] in metres around the subject; clear: metres in front of the subject that are never cut.
// near: [gone, whole] metres from the camera. shadow: 'stays' - the light of the scene does not change, 'goes' - the shadow leaves with `keep`.
export function seeThrough(things, { sweep = null, soft = 0.22, window: win = null, clear = 0.45, near = null, shadow = 'stays' } = {}) {
  const list = [].concat(things), own = new Map(), V3 = THREE.Vector3, v = new V3();
  const u = { uCut: { value: new V3(1, 0, 1) }, uEye: { value: new V3() }, uAt: { value: new V3() }, uWin: { value: new THREE.Vector4(...(win || [1, 1]), clear, 0) }, uNear: { value: new THREE.Vector2(...(near || [0, 0])) }, uSweep: { value: new THREE.Vector4(1, 0, 0, soft) }, uSpan: { value: new THREE.Vector2(0, 1) } };
  const defs = [sweep && 'CUT_SWEEP', near && 'CUT_NEAR', win && 'CUT_WINDOW'].filter(Boolean), lead = d => d.map(n => `#define ${n}\n`).join('') + HEAD;
  if (sweep) { // the span of the things along the direction, in the world
    const box = new THREE.Box3(), dir = v.set(...sweep).normalize().clone(); for (const o of list) { o.updateWorldMatrix(true, true); box.expandByObject(o); }
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < 8; i++) { const p = dir.x * (i & 1 ? box.max.x : box.min.x) + dir.y * (i & 2 ? box.max.y : box.min.y) + dir.z * (i & 4 ? box.max.z : box.min.z); lo = Math.min(lo, p); hi = Math.max(hi, p); }
    u.uSweep.value.set(dir.x, dir.y, dir.z, soft); u.uSpan.value.set(lo, Math.max(1e-4, hi - lo)); }
  // the shader of `from` with the grain in it
  function pierce(m, from, tail) {
    const key = from.customProgramCacheKey?.call(from) ?? ''; m.customProgramCacheKey = () => key + '|cut' + tail + defs.join();
    m.onBeforeCompile = (sh, r) => { from.onBeforeCompile?.call(from, sh, r); Object.assign(sh.uniforms, u);
      const at = sh.vertexShader.includes('#include <project_vertex>') ? '#include <project_vertex>' : null; if (!at) throw new Error(`seeThrough: ${from.type} "${from.name}" has its own vertex shader without <project_vertex>`);
      sh.vertexShader = 'varying vec3 vCut;\n' + sh.vertexShader.replace(at, at + PLACE); let f = sh.fragmentShader;
      if (tail === 'light') f = f.replace(MAIN, '$&\n leave(whole(), 1.);'); // a shadow knows nothing of the camera
      else if (from.transparent) f = f.replace(MAIN, '$&\n float cutK = whole(); if (cutK < .004) discard;').replace(/\}\s*$/, ' gl_FragColor.a *= cutK; }');
      else f = f.replace(MAIN, '$&\n leave(whole(), uCut.z);').replace(/\}\s*$/, ' gl_FragColor.a = cutA; }');
      sh.fragmentShader = f.replace(MAIN, lead(tail === 'light' ? ['CUT_LIGHT', ...defs.filter(d => d === 'CUT_SWEEP')] : defs) + '$&'); };
    return m; }
  function copy(from) {
    if (own.has(from)) return own.get(from); const kept = from.userData; from.userData = {}; const m = from.clone(); from.userData = kept; m.userData = kept; if (from.uniforms) m.uniforms = from.uniforms;
    pierce(m, from, ''); if (!from.transparent) m.alphaToCoverage = true; own.set(from, m); return m; }
  const all = []; for (const o of list) o.traverse(x => { if ((x.isMesh || x.isPoints || x.isLine) && x.material) all.push(x); });
  for (const x of all) { x.material = Array.isArray(x.material) ? x.material.map(copy) : copy(x.material); const before = x.onBeforeRender;
    x.onBeforeRender = function (r, ...a) { u.uCut.value.z = Math.max(1, r.getRenderTarget()?.samples || 0); x.material.uniformsNeedUpdate = true; before.call(this, r, ...a); };
    if (shadow === 'goes' && x.castShadow) { x.customDepthMaterial = pierce(new THREE.MeshDepthMaterial(), x.customDepthMaterial || {}, 'light'); x.customDistanceMaterial = pierce(new THREE.MeshDistanceMaterial(), x.customDistanceMaterial || {}, 'light'); } }
  const shown = all.map(x => x.visible);
  return { materials: own, // Map: the material you gave -> the copy that is drawn; animate the copy
    // call it after the camera is placed. keep 1..0 of the whole thing; open 0..1 of the window; at: the middle of the subject [x, y, z] or a Vector3; t: the clock, moves the grain
    set({ keep = 1, camera = null, at = null, open = 1, t = 0 } = {}) {
      if ((near || win) && !camera) throw new Error('seeThrough: a window or `near` needs set({ camera })');
      u.uCut.value.set(keep, (Math.floor(t * 60 + 1e-3) * 0.61803) % 1, u.uCut.value.z); if (camera) { camera.updateWorldMatrix(true, false); u.uEye.value.setFromMatrixPosition(camera.matrixWorld); }
      if (at) Array.isArray(at) ? u.uAt.value.set(...at) : u.uAt.value.copy(at); u.uWin.value.w = win && at ? open : 0;
      if (shadow === 'goes' || !all.some(x => x.castShadow)) all.forEach((x, i) => { x.visible = shown[i] && keep > 0.002; }); } }; // fully gone costs nothing, unless its shadow has to stay
}
