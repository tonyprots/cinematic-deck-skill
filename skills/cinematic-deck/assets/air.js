// Light beams in dusty air and the halo film leaves around a lamp. A part of show-look.js: a scene asks for it with
//   look: { air: 1, halo: .5 }   and returns `light` (directional or spot, castShadow) from build(). WebGL2, three r180+.
// Own code; the ideas (order of passes, per-pixel fixed jitter, "sky and lamps only" halation) come from
// michaelheina/threejs-cinematic-skill-for-agents (MIT), references/post-chain.md.
// No history between frames: the same t gives the same picture, in any order.
export function createAir(look, THREE) {
  const num = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), V3 = THREE.Vector3, V2 = THREE.Vector2, M4 = THREE.Matrix4;
  const Z = 'uniform float uNear, uFar; float vz(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }';
  const march = look.pass(Z + /* glsl */`uniform sampler2D tDepth, tShadow; uniform mat4 uInv, uLight; uniform vec3 uCam, uDir, uCol; uniform float uDen, uFall, uG, uMax, uBias; uniform vec2 uGrid;
    float n3(vec3 p){ float z = floor(p.z), f = p.z - z; f *= f * (3. - 2. * f); return mix(vn(p.xy + z * 37.), vn(p.xy + (z + 1.) * 37.), f); }
    void main(){
      float d = texture(tDepth, vUv).x; vec4 q = uInv * vec4(vec3(vUv, d) * 2. - 1., 1.); vec3 e = q.xyz / q.w - uCam; float L = min(length(e), uMax); vec3 v = normalize(e);
      vec2 c = mod(gl_FragCoord.xy, 4.); float j = (mod(c.x * 5. + c.y * 11. + floor(c.y * .5) * 3., 16.) + .5) / 16.; // a 4x4 pattern: the blur below averages it out exactly
      float mu = dot(v, uDir), ph = (1. - uG * uG) / pow(1. + uG * uG - 2. * uG * mu, 1.5), s = 0., T = 1., ds = L / 24.;
      for (int i = 0; i < 24; i++) { vec3 p = uCam + v * (float(i) + j) * ds; vec4 h = uLight * vec4(p, 1.); h.xyz /= h.w; float lit = 0.;
        if (h.x > 0. && h.x < 1. && h.y > 0. && h.y < 1. && h.z < 1.) lit = step(h.z - uBias, texture(tShadow, h.xy).x);
        float den = uDen * exp(-max(p.y, 0.) * uFall) * (.55 + .9 * n3(p * 2.3 + vec3(uTime * .05, -uTime * .02, uTime * .03))); T *= exp(-den * ds * .35); s += lit * den * ds * T; }
      gl_FragColor = vec4(uCol * s * ph, vz(d)); }`, { tDepth: { value: null }, tShadow: { value: null }, ...num({ uNear: .1, uFar: 100, uInv: new M4(), uLight: new M4(), uCam: new V3(), uDir: new V3(), uCol: new V3(), uDen: .5, uFall: .3, uG: .5, uMax: 12, uBias: .002, uGrid: new V2() }) });
  // 4x4 box over the jitter pattern, neighbours at another depth are left out
  const calm = look.pass(/* glsl */`uniform sampler2D tSrc; void main(){ vec2 px = 1. / vec2(textureSize(tSrc, 0)); float z = texture(tSrc, vUv).a; vec4 a = vec4(0.);
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec4 s = texture(tSrc, vUv + (vec2(x, y) - 1.5) * px); a += vec4(s.rgb, 1.) * (exp(-abs(s.a - z) / (z * .03 + .01)) + 1e-3); } gl_FragColor = vec4(a.rgb / a.w, z); }`, { tSrc: { value: null } });
  const add = look.pass(Z + /* glsl */`uniform sampler2D tAir, tDepth; uniform float uK; void main(){ float z = vz(texture(tDepth, vUv).x); vec2 px = 1. / vec2(textureSize(tAir, 0)); vec4 a = vec4(0.);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 s = texture(tAir, vUv + vec2(x, y) * px); a += vec4(s.rgb, 1.) * (exp(-abs(s.a - z) / (z * .03 + .01)) + 1e-4); }
      gl_FragColor = vec4(a.rgb / a.w * uK, 1.); }`, { tAir: { value: null }, tDepth: { value: null }, ...num({ uNear: .1, uFar: 100, uK: 1 }) }, { blending: THREE.AdditiveBlending, transparent: true });
  const copy = look.pass('uniform sampler2D tSrc; void main(){ gl_FragColor = texture(tSrc, vUv); }', { tSrc: { value: null } });
  const cut = look.pass(/* glsl */`uniform sampler2D tSrc; uniform float uFrom; void main(){ vec3 c = vec3(0.); vec2 px = 1. / vec2(textureSize(tSrc, 0)); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) c += min(texture(tSrc, vUv + (vec2(x, y) - 1.5) * px).rgb, vec3(4.)); c /= 16.; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uFrom, uFrom + .5, l), 1.); }`, { tSrc: { value: null }, uFrom: { value: 1 } });
  const line = look.pass(/* glsl */`uniform sampler2D tSrc; uniform vec2 uStep; void main(){ vec3 c = vec3(0.); float w = 0.; for (int i = -12; i <= 12; i++) { float g = exp(-float(i * i) / 60.); c += texture(tSrc, vUv + uStep * float(i)).rgb * g; w += g; } gl_FragColor = vec4(c / w, 1.); }`, { tSrc: { value: null }, uStep: { value: new V2() } });
  const lensP = look.pass(/* glsl */`uniform sampler2D tSrc, tHal; uniform float uHal, uFringe;
    void main(){ vec2 d = vUv - .5; float r = dot(d, d) * uFringe; vec3 c = vec3(texture(tSrc, vUv - d * r).r, texture(tSrc, vUv).g, texture(tSrc, vUv + d * r).b);
      vec3 h = texture(tHal, vUv).rgb; float own = max(c.r, max(c.g, c.b)); c += vec3(1., .3, .1) * dot(h, vec3(.4, .4, .2)) * uHal * (1. - smoothstep(.6, 1.6, own)); gl_FragColor = vec4(c, 1.); }`, { tSrc: { value: null }, tHal: { value: null }, ...num({ uHal: .5, uFringe: 0 }) });
  const flat = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }), dir = new V3(), to = new V3(), bias = new M4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  return {
    make(w, h) { const q = [w >> 2, h >> 2]; return { half: flat(w >> 1, h >> 1), soft: flat(w >> 1, h >> 1), mid: flat(w, h), c: flat(...q), h1: flat(...q), h2: flat(...q) }; },
    drop(a) { for (const t of Object.values(a)) t.dispose(); },
    // adds the beams to target. depth: the depth texture of the same frame; t: seconds, the dust drifts with it
    beams(a, target, depth, camera, light, { k = 1, density = .25, falloff = .25, g = .35, far = 8, bias: b = .002 } = {}, t = 0) {
      const u = march.u, sh = light.shadow, map = sh.map; u.tDepth.value = depth; u.tShadow.value = sh.mapPass || !map.depthTexture ? map.texture : map.depthTexture; /* VSM clears its depth after blurring and keeps the mean in the colour */ u.uNear.value = camera.near; u.uFar.value = camera.far;
      u.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.uLight.value.copy(bias).multiply(sh.camera.projectionMatrix).multiply(sh.camera.matrixWorldInverse); camera.getWorldPosition(u.uCam.value);
      light.getWorldPosition(dir).sub(light.target.getWorldPosition(to)).normalize(); u.uDir.value.copy(dir); const c = light.color; u.uCol.value.set(c.r, c.g, c.b).multiplyScalar(Math.min(light.intensity, 6) * .12);
      Object.entries({ uDen: density, uFall: falloff, uG: g, uMax: far, uBias: b, uTime: t }).forEach(([n, v]) => { u[n].value = v; }); march.render(a.half); calm.u.tSrc.value = a.half.texture; calm.render(a.soft);
      add.u.tAir.value = a.soft.texture; add.u.tDepth.value = depth; add.u.uNear.value = camera.near; add.u.uFar.value = camera.far; add.u.uK.value = k; add.render(target);
    },
    // red halo around everything brighter than `from`, a colour fringe towards the edges; in place
    lens(a, target, { halo = .5, fringe = 0, from = 1 } = {}) {
      copy.u.tSrc.value = target.texture; copy.render(a.mid); cut.u.tSrc.value = target.texture; cut.u.uFrom.value = from; cut.render(a.c);
      const go = (i, o, x, y) => { line.u.tSrc.value = i.texture; line.u.uStep.value.set(x, y); line.render(o); }; go(a.c, a.h1, .55 / a.c.width, 0); go(a.h1, a.h2, 0, .55 / a.c.height);
      const u = lensP.u; u.tSrc.value = a.mid.texture; u.tHal.value = a.h2.texture; u.uHal.value = halo; u.uFringe.value = fringe; lensP.render(target);
    },
  };
}
