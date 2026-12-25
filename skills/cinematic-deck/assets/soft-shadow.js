// Shadows that are sharp at the foot and soften with distance (PCSS) for one directional light. three.js r186, WebGL2.
//   renderer.shadowMap.type = THREE.BasicShadowMap;  installSoftShadow(THREE);      both before the first render
//   softSun(light, 0.12);                            size of the source as an angle, radians: sun 0.0093, window about 0.1
//   { search: 12, samples: 20 } smooths thin twigs far from the table and costs 4 ms more (M1, 1920 x 1080)
//   castFront(scene);                                after the scene is built, and again for meshes added later
// Adapted from scenewright (Hieu Nguyen, MIT), lighting-rig.js installPCSS written for r170: r186 keeps real depth in the map,
// so unpacking is gone. Two ideas do the work: samples are tents as wide as the gap between them (no rings and no grain, so
// nothing crawls when the camera moves), and the receiver's own slope is subtracted (no acne, no bright ring at the contact).
// PCSS is for directional lights. Lights of other kinds keep the hard BasicShadowMap edge: give them castShadow = false.
const GLSL = (B, F, MAX) => /* glsl */`
vec2 ssBlock1(sampler2D sm, vec2 uv, float z, vec2 size, float st){
  vec2 t = uv * size / st - .5, f = fract(t), b = (floor(t) + .5) * st / size, d = vec2(st) / size;
  vec4 q = vec4(textureLod(sm, b, 0.).r, textureLod(sm, b + vec2(d.x, 0.), 0.).r, textureLod(sm, b + vec2(0., d.y), 0.).r, textureLod(sm, b + d, 0.).r);
  vec4 w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y) * step(q, vec4(z)); return vec2(dot(w, q), dot(w, vec4(1.))); }
float ssLit1(sampler2D sm, vec2 uv, float z, vec2 size, float st){
  vec2 t = uv * size / st - .5, f = fract(t), b = (floor(t) + .5) * st / size, d = vec2(st) / size;
  vec4 q = step(vec4(z), vec4(textureLod(sm, b, 0.).r, textureLod(sm, b + vec2(d.x, 0.), 0.).r, textureLod(sm, b + vec2(0., d.y), 0.).r, textureLod(sm, b + d, 0.).r));
  return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y); }
vec2 ssBlock(sampler2D sm, vec2 uv, float z, vec2 size, float st){ float L = log2(max(st, 1.)), l = floor(L), s = exp2(l); return mix(ssBlock1(sm, uv, z, size, s), ssBlock1(sm, uv, z, size, 2. * s), L - l); }
float ssLit(sampler2D sm, vec2 uv, float z, vec2 size, float st){ float L = log2(max(st, 1.)), l = floor(L), s = exp2(l); return mix(ssLit1(sm, uv, z, size, s), ssLit1(sm, uv, z, size, 2. * s), L - l); }
vec2 ssSlope(vec4 sc){ vec3 p = sc.xyz / sc.w, dx = dFdx(p), dy = dFdy(p); float det = dx.x * dy.y - dx.y * dy.x; if (abs(det) < 1e-14) return vec2(0.);
  vec2 g = vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det; float l = length(g); return l > 50. ? g * (50. / l) : g; }
float softShadow(sampler2D sm, vec2 size, float strength, float bias, float k, vec4 sc, vec2 g){
  sc.xyz /= sc.w; sc.z += bias; if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1. || sc.z > 1.) return 1.;
  float eps = (.5 * length(g) + .25) / size.x, find = clamp(sc.z * k, 2. / size.x, ${MAX}), st = max(1., find * size.x * 1.6 / sqrt(${B}.)); vec2 sum = vec2(0.);
  for (int i = 0; i < ${B}; i++){ float n = float(i) + .5, a = n * 2.39996323; vec2 o = sqrt(n / ${B}.) * find * vec2(cos(a), sin(a)); sum += ssBlock(sm, sc.xy + o, sc.z + dot(g, o) - eps, size, st); }
  if (sum.y < .01) return 1.;
  float pen = clamp((sc.z - sum.x / sum.y) * k, 1. / size.x, ${MAX}), lit = 0.; st = max(1., pen * size.x * 1.6 / sqrt(${F}.));
  for (int i = 0; i < ${F}; i++){ float n = float(i) + .5, a = n * 2.39996323; vec2 o = sqrt(n / ${F}.) * pen * vec2(cos(a), sin(a)); lit += ssLit(sm, sc.xy + o, sc.z + dot(g, o) - eps, size, st); }
  return mix(1., lit / ${F}., strength); }
`;
export function installSoftShadow(THREE, { search = 6, samples = 8, max = 0.12 } = {}) {
  const C = THREE.ShaderChunk, P = 'shadowmap_pars_fragment', L = 'lights_fragment_begin'; if (C[P].includes('softShadow(')) return;
  const call = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
  const start = 'vec3 geometryNormal = normal;', head = '#ifdef USE_SHADOWMAP';
  if (!C[L].includes(call) || !C[L].includes(start) || !C[P].includes(head)) throw new Error('soft-shadow.js: the shadow shader of this three.js release differs from r186');
  C[P] = C[P].replace(head, head + '\n' + GLSL(search, samples, max.toFixed(4)));
  C[L] = C[L].replace(call, call.replace('getShadow(', 'softShadow(').replace(/ \)$/, ', ssG[ i ] )')).replace(start, start + `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
vec2 ssG[ NUM_DIR_LIGHT_SHADOWS ];
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) { ssG[ i ] = ssSlope( vDirectionalShadowCoord[ i ] ); }
#pragma unroll_loop_end
#endif`);
}
// Call again after changing the bounds of the shadow camera.
export function softSun(light, angle) { const c = light.shadow.camera; light.shadow.radius = angle / 2 * (c.far - c.near) / Math.max(c.right - c.left, c.top - c.bottom); light.shadow.bias = 0; light.shadow.normalBias = 6 * (c.right - c.left) / light.shadow.mapSize.x; return light; }
// This shadow type draws back faces into the map by default: a bright crescent appears where a ball or a cup meets the table.
export function castFront(root) { root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) m.shadowSide = m.side; }); }
