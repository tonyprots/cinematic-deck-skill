// One picture out of many passes, for covers and posters. still.py puts this into the page of a finished show; the show itself is not changed.
// In every pass: one lamp stands for one direction of the scene's own environment and casts a shadow, the sun and the lamps
// move within their real size, the lens and the pixel grid shift a little. The average is light from the whole sky with soft shadows.
// No imports: the classes of three.js are taken from the objects of the show. Works with show-engine.js, three r180 or newer.
window.stillGather = function (o) {
  const T = __deck.test, { renderer, look } = T, gl = renderer.getContext(), GOLD = [0.7548776662, 0.569840291, 0.6180339887], frac = x => x - Math.floor(x), PI2 = Math.PI * 2;
  const entry = __deck.S.find(e => e.d.id === o.id), scene = T.scene(o.id), real = renderer.render, own = look.draw, note = { passes: o.passes };
  if (!gl.getExtension('EXT_float_blend') || !gl.getExtension('EXT_color_buffer_float')) throw new Error('this computer cannot add up float pictures (EXT_float_blend)');
  const lights = []; scene.traverse(l => { if (l.isLight && l.visible) lights.push(l); });
  const suns = lights.filter(l => l.isDirectionalLight), casts = suns.filter(l => l.castShadow), key = casts.sort((a, b) => b.intensity - a.intensity)[0], bulbs = lights.filter(l => l.isSpotLight || l.isPointLight);
  const env = scene.environment, ours = env && env.mapping === 306, base = suns[0]; // 306: the prefiltered map that envFrom() returns
  const Vec = scene.position.constructor;

  // ---------- light of the surroundings: its colour in a given direction, taken from the same map that lights the live show ----------
  let ambient = null; const undo = [], uDir = { value: new Vec(9, 9, 9) };
  if (ours && base) {
    const h = env.image.height, mip = Math.log2(h) - 2, n = o.passes;
    const probe = look.pass(`uniform sampler2D envMap;
      #define ENVMAP_TYPE_CUBE_UV
      #define CUBEUV_TEXEL_WIDTH ${1 / (3 * Math.max(2 ** mip, 112))}
      #define CUBEUV_TEXEL_HEIGHT ${1 / h}
      #define CUBEUV_MAX_MIP ${mip.toFixed(1)}
      #include <common>
      #include <cube_uv_reflection_fragment>
      void main(){ float i = floor(gl_FragCoord.x), y = 1. - 2. * (i + .5) / ${n}., r = sqrt(1. - y * y), a = 6.2831853 * fract(i * ${GOLD[2]}); gl_FragColor = vec4(textureCubeUV(envMap, vec3(r * cos(a), y, r * sin(a)), .5).rgb, 1.); }`, { envMap: { value: env } });
    const dirs = Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = PI2 * frac(i * GOLD[2]); return new Vec(r * Math.cos(a), y, r * Math.sin(a)); });
    ambient = { dirs, probe };
  }

  // ---------- every lit material: the surroundings no longer light it without shadows ----------
  const patch = m => {
    if (!m || m.userData.still || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return; const key0 = m.customProgramCacheKey(), was = m.onBeforeCompile, k0 = m.customProgramCacheKey; m.userData.still = true;
    m.onBeforeCompile = function (s, r) {
      was.call(this, s, r); s.uniforms.uStill = uDir;
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n iblIrradiance = vec3( 0. );\n#endif')
        // the mirror image of the surroundings stays on the map; the lamp that stands for them must not add a second one
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
          uniform vec3 uStill;
          void RE_Direct_Still( const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial m, inout ReflectedLight r ) { vec3 was = r.directSpecular; RE_Direct_Physical( l, p, n, v, c, m, r ); if ( dot( l.direction, uStill ) > .999999 ) r.directSpecular = was; }
          #undef RE_Direct
          #define RE_Direct RE_Direct_Still`);
    };
    m.customProgramCacheKey = () => key0 + '|still'; m.needsUpdate = true; undo.push(() => { m.onBeforeCompile = was; m.customProgramCacheKey = k0; delete m.userData.still; m.needsUpdate = true; });
  };

  const add = look.pass('uniform sampler2D tSrc; uniform float uK; void main(){ vec3 c = texture(tSrc, vUv).rgb; if (!(dot(c, vec3(1.)) < 1e5 && dot(c, vec3(1.)) > -1e5)) c = vec3(0.); gl_FragColor = vec4(min(c, vec3(12.)) * uK, 1.); }', { tSrc: { value: null }, uK: { value: 1 } }, { blending: 5, blendSrc: 201, blendDst: 201, blendEquation: 100, transparent: true }); // One + One
  const put = look.pass('uniform sampler2D tSrc; void main(){ gl_FragColor = vec4(texture(tSrc, vUv).rgb, 1.); }', { tSrc: { value: null } });

  function gather(camera, world) {
    const n = o.passes, Target = world.constructor, acc = new Target(world.width, world.height, { type: 1015, depthBuffer: false, generateMipmaps: false }), seen = new Set(), shells = [], stage = [];
    const middle = o.center ? new Vec(...o.center) : key ? key.target.getWorldPosition(new Vec()) : camera.getWorldDirection(new Vec()).multiplyScalar(o.focus || 4).add(camera.position), area = o.area || (key ? key.shadow.camera.right : camera.position.distanceTo(middle) * 0.8);
    scene.traverse(q => { if (!q.isMesh) return; [].concat(q.material).forEach(m => seen.add(m)); if (!q.castShadow) return;
      // walls, floors and hills would shut the light of the surroundings out: they receive its shadows and cast none
      if (!q.isInstancedMesh && !q.isSkinnedMesh) { if (!q.geometry.boundingSphere) q.geometry.computeBoundingSphere(); const s = q.getWorldScale(new Vec()); if (q.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z) > (o.shell || area * 0.6)) shells.push(q); } });
    let lamp = null, L = null;
    if (ambient) {
      const line = new Target(n, 1, { type: 1015, depthBuffer: false, minFilter: 1003, magFilter: 1003 });
      ambient.probe.render(line); L = new Float32Array(n * 4); renderer.readRenderTargetPixels(line, 0, 0, n, 1, L); line.dispose();
      // lamps without a direction become a part of the surroundings
      const soft = lights.filter(l => l.isHemisphereLight || (l.isAmbientLight && !l.isHemisphereLight)), k = scene.environmentIntensity ?? 1;
      ambient.dirs.forEach((d, i) => { for (let c = 0; c < 3; c++) { let v = L[i * 4 + c] * k; for (const l of soft) { const f = 'rgb'[c], a = l.color[f], b = l.isHemisphereLight ? l.groundColor[f] : a; v += (b + (a - b) * (d.y * 0.5 + 0.5)) * l.intensity / Math.PI; } L[i * 4 + c] = v * 4 * Math.PI * o.sky; } });
      note.surroundings = [0, 1, 2].map(c => +(L.reduce((s, v, i) => s + (i % 4 === c ? v : 0), 0) / n / 4 / Math.PI).toFixed(3));
      for (const l of soft) { const was = l.intensity; l.intensity = 0; stage.push(() => { l.intensity = was; }); }
      lamp = new base.constructor(0xffffff, 1); lamp.castShadow = true; lamp.shadow.mapSize.set(o.map, o.map); Object.assign(lamp.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 0.01, far: o.reach + area * 3 }); lamp.shadow.camera.updateProjectionMatrix(); Object.assign(lamp.shadow, { bias: -0.0004, normalBias: area / o.map * 6 }); lamp.target.position.copy(middle); scene.add(lamp, lamp.target); stage.push(() => { scene.remove(lamp, lamp.target); lamp.dispose(); });
      // three.js asks every lamp for its getFrameExtents() just before it draws the shadow of that lamp
      const before = (l, cast) => { const f = l.shadow.getFrameExtents; l.shadow.getFrameExtents = function () { for (const q of shells) q.castShadow = cast; return f.call(this); }; stage.push(() => { delete l.shadow.getFrameExtents; }); };
      before(lamp, false); for (const l of lights) if (l.castShadow && l.shadow) before(l, true);
      seen.forEach(patch);
    }
    Object.assign(note, { area: +area.toFixed(2), center: middle.toArray().map(v => +v.toFixed(2)), shells: shells.length, size: [world.width, world.height] });
    const sm = renderer.shadowMap, type = sm.type, auto = sm.autoUpdate, basic = type === 0; sm.autoUpdate = true; if (!basic) sm.type = 1; // plain edges: the softness comes from the number of passes; a show with soft-shadow.js keeps its own
    const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), view = camera.view ? { ...camera.view } : null, right = new Vec().setFromMatrixColumn(camera.matrixWorld, 0), up = new Vec().setFromMatrixColumn(camera.matrixWorld, 1), focus = o.focus || camera.position.distanceTo(middle), sharp = camera.getWorldDirection(new Vec()).multiplyScalar(focus).add(p0), homes = [...suns, ...bulbs].map(l => [l, l.position.clone()]); note.focus = +focus.toFixed(2);
    // the grid of a shadow map also moves within one of its own points, otherwise every pass repeats the same steps along the edge of a shadow
    const grids = [...(basic ? [] : lights.filter(l => l.castShadow && !l.isPointLight)), ...(lamp ? [lamp] : [])].map(l => [l.shadow.camera, l.shadow.mapSize]);
    for (const [g] of grids) { const was = g.view && { ...g.view }; stage.push(() => { g.view = was; g.updateProjectionMatrix(); }); }
    // three.js blurs a shadow with a pattern tied to the pixels of the screen; it is the same in every pass and leaves teeth, so it is off here
    if (!basic) for (const l of [...lights, lamp]) if (l?.castShadow && l.shadow) { const was = l.shadow.radius; l.shadow.radius = 0; stage.push(() => { l.shadow.radius = was; }); }
    renderer.setRenderTarget(acc); renderer.setClearColor(0, 0); renderer.clear();
    const px = new Float32Array(4), fw = view?.enabled ? view.fullWidth : world.width, fh = view?.enabled ? view.fullHeight : world.height, vw = view?.enabled ? view.width : world.width, vh = view?.enabled ? view.height : world.height, vx = view?.enabled ? view.offsetX : 0, vy = view?.enabled ? view.offsetY : 0;
    for (let i = 0; i < n; i++) {
      const [a, b, c] = GOLD.map(g => frac((i + 0.5) * g)), r = Math.sqrt(a), t = PI2 * b;
      if (lamp) { const d = ambient.dirs[i]; lamp.color.setRGB(L[i * 4], L[i * 4 + 1], L[i * 4 + 2]); lamp.position.copy(middle).addScaledVector(d, o.reach); }
      if (!basic) for (const [l, home] of homes) { const s = l.isDirectionalLight ? home.distanceTo(l.target.position) * o.sun : o.lamp; l.position.set(home.x + s * r * Math.cos(t), home.y + s * r * Math.sin(t), home.z + s * r * Math.sin(t + 2)); }
      for (const [g, m] of grids) g.setViewOffset(m.x, m.y, frac(i * Math.SQRT2) - 0.5, frac(i * Math.sqrt(3)) - 0.5, m.x, m.y);
      const lr = o.lens * Math.sqrt(c), lt = PI2 * frac(i * 0.3819660113); camera.setViewOffset(fw, fh, vx + (a - 0.5) * vw / world.width, vy + (b - 0.5) * vh / world.height, vw, vh);
      if (o.lens) { camera.position.copy(p0).addScaledVector(right, lr * Math.cos(lt)).addScaledVector(up, lr * Math.sin(lt)); camera.lookAt(sharp); }
      camera.updateMatrixWorld(); if (lamp) uDir.value.copy(ambient.dirs[i]).transformDirection(camera.matrixWorldInverse);
      renderer.setRenderTarget(world); real.call(renderer, scene, camera); add.u.tSrc.value = world.texture; add.u.uK.value = 1 / n; add.render(acc); if (i % 4 === 3) renderer.readRenderTargetPixels(acc, 0, 0, 1, 1, px); // the video card must not collect minutes of work in one go
    }
    camera.position.copy(p0); camera.quaternion.copy(q0); if (view?.enabled) camera.setViewOffset(fw, fh, vx, vy, vw, vh); else camera.clearViewOffset(); camera.updateMatrixWorld(); homes.forEach(([l, p]) => l.position.copy(p)); for (const q of shells) q.castShadow = true;
    stage.forEach(f => f()); sm.type = type; sm.autoUpdate = auto; put.u.tSrc.value = acc.texture; put.render(world); acc.dispose(); // the depth of the last pass stays for the finish of the picture
  }

  look.draw = (sc, camera, Lk, target, extra) => {
    if (sc !== scene) return own.call(look, sc, camera, Lk, target, extra); let first = true;
    renderer.render = (a, b) => { if (first && a === scene) { first = false; gather(b, renderer.getRenderTarget()); } else real.call(renderer, a, b); };
    try { own.call(look, sc, camera, { ...Lk, ao: ambient ? Lk.ao * o.ao : Lk.ao, dof: o.lens ? 0 : Lk.dof, grain: 0 }, target, extra); } finally { renderer.render = real; }
  };
  if (!ambient) note.surroundings = 'not taken: the scene has no environment from envFrom(), or no directional light';
  if (o.captions === false) entry.overlay.visible = false;
  try { T.seek(o.id, o.beat, o.at); } finally { look.draw = own; undo.forEach(f => f()); }
  return note;
};
