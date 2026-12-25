// The finish of the picture: everything between a drawn three.js scene and the screen (WebGL2, three r180 or newer).
//   world (multisampled, linear) -> floor reflection -> corner shading + soft highlights -> depth of field -> glow -> grade -> screen
// Shading, blur and reflections are computed at half size and joined along the depth map: a quarter of the price, no visible loss.
// A scene switches parts with its look; a part with strength 0 costs nothing. Used by show-engine.js.
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createFloorReflection } from './floor-reflection.js';
import { createAir } from './air.js';

export const LOOK = {
  ao: 0.85, aoRadius: 0.5, aoFade: [30, 55],      // shading in corners and under objects; fades out with distance, metres
  refl: 0, floorY: 0,                             // reflection in the floor at this height; 0 outdoors
  dof: 0, focus: 6, range: 6,                     // blur radius at 1080 lines, px; sharp up to focus, full blur at focus + range, metres
  air: 0, airDensity: 0.25, airFall: 0.25, airFar: 8, airScatter: 0.35, // beams of the scene's `light` in dusty air: strength, dust, how fast it thins with height, metres, forward scatter
  halo: 0, fringe: 0,                             // red halo of film around lamps (0.5), colour fringe at the edges (0.006)
  bloom: 0.14, bloomFrom: 0.95,                   // glow of everything brighter than bloomFrom
  exposure: 1, contrast: 1.05, saturation: 1.04, shadows: [0, 0, 0], lights: [1, 1, 1], vignette: 0.2, grain: 0.02,
};
export const mixLook = (a, b, p) => Object.fromEntries(Object.keys(LOOK).map(k => [k, Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * p) : a[k] + (b[k] - a[k]) * p]));

// Shared by every full-screen shader of the show. rnd hashes whole numbers: the same on every video card.
export const GLSL = /* glsl */`in vec2 vUv; uniform vec2 uRes; uniform float uTime;
  float rnd(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)) + 65536); uint n = q.x * 2654435769u + q.y * 3266489917u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.; }
  float vn(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.07 + 13.7; a *= .5; } return s; }
`;

// A lamp at brightness 20 next to a dark wall leaves a stepped edge even with multisampling, and blur turns it into beads.
// Peaks are compressed in the material itself: up to 1 nothing changes, the ceiling is about 3.2.
function softPeaks() {
  const c = THREE.ShaderChunk; if (c.opaque_fragment.includes('showPeak')) return;
  c.opaque_fragment = `{ float showPeak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (!(showPeak < 1e5)) outgoingLight = vec3(0.); else if (showPeak > 1.) outgoingLight *= (1. + 2.2 * (1. - exp((1. - showPeak) / 2.2))) / showPeak; }\n` + c.opaque_fragment;
}

export function createLook(renderer) {
  softPeaks();
  const gl = renderer.getContext(), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new THREE.PlaneGeometry(2, 2), floor = createFloorReflection(renderer);

  // A full-screen pass. render(target) or render(null, {x, y, w, h}) - a part of the screen.
  function pass(frag, u = {}, o = {}) {
    const m = new THREE.ShaderMaterial({ uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, ...u }, vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: GLSL + frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...o });
    const mesh = new THREE.Mesh(geo, m), sc = new THREE.Scene(); mesh.frustumCulled = false; sc.add(mesh);
    return { u: m.uniforms, render(t, v) {
      renderer.setRenderTarget(t || null);
      if (t) m.uniforms.uRes.value.set(t.width, t.height); else { m.uniforms.uRes.value.set(v.w, v.h); renderer.setViewport(v.x, v.y, v.w, v.h); }
      const clear = renderer.autoClear; renderer.autoClear = false; renderer.render(sc, cam); renderer.autoClear = clear; // the glow is added to the picture, not drawn instead of it
    } };
  }
  const tex = (...names) => Object.fromEntries(names.map(n => [n, { value: null }])), num = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
  const DEPTH = 'uniform float uNear, uFar; float vz(sampler2D t, vec2 p){ return uNear * uFar / (uFar - texture(t, p).x * (uFar - uNear)); }';

  // Corner shading is joined here and not by the pass itself: it fades with distance (far away it is only noise), a light or
  // coloured surface is shaded with its own colour instead of grey, and it is smoothed along the depth map, so no halo.
  const join = pass(DEPTH + /* glsl */`uniform sampler2D tSrc, tAO, tDepth; uniform float uK; uniform vec2 uFade;
    vec3 soft(vec3 c){ float p = max(c.r, max(c.g, c.b)); if (p <= .7) return c; float f = .7 + .46 * (1. - exp((.7 - p) / .6)); return c * mix(f, p, smoothstep(1.9, 3., p)) / p; } // a sunlit wall keeps its texture; lamps stay bright
    void main(){
      vec3 c = texture(tSrc, vUv).rgb; if (!(dot(c, vec3(1.)) < 1e5 && dot(c, vec3(1.)) > -1e5)) c = vec3(0.); // one broken pixel of a scene's own shader (pow of a negative number) would grow into black blocks in the glow
      float z = vz(tDepth, vUv), k = uK * (1. - smoothstep(uFade.x, uFade.y, z));
      if (k > .002) {
        float a = 0., w = 0.; vec2 o = 2.4 / uRes;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = vUv + vec2(x, y) * o; float g = exp(-abs(vz(tDepth, q) - z) / (z * .006 + .01)) + 1e-4; a += texture(tAO, q).r * g; w += g; }
        a = mix(1., a / w, k); vec3 own = clamp(c, 0., 1.) * .62; c *= a / (1. - own * (1. - a)); // light goes on bouncing between the walls of a corner: a / (1 - albedo * (1 - a))
      }
      gl_FragColor = vec4(soft(c), 1.); }`, { ...tex('tSrc', 'tAO', 'tDepth'), ...num({ uNear: 0.1, uFar: 100, uK: 0, uFade: new THREE.Vector2() }) });

  const COC = DEPTH + 'uniform float uFocus, uRange, uMax; float coc(sampler2D t, vec2 p, float lines){ return clamp((vz(t, p) - uFocus) / uRange, 0., 1.) * uMax * lines / 1080.; }';
  const lensU = () => num({ uNear: 0.1, uFar: 100, uFocus: 6, uRange: 6, uMax: 0 });
  const blur = pass(COC + /* glsl */`uniform sampler2D tSrc, tDepth; uniform vec2 uFull;
    void main(){ float c = coc(tDepth, vUv, uFull.y); vec3 a = texture(tSrc, vUv).rgb; float w = 1. / (1. + max(a.r, max(a.g, a.b))); a *= w;
      if (c > .6) for (int i = 0; i < 32; i++) { float r = sqrt((float(i) + .5) / 32.), t = float(i) * 2.39996; vec2 q = vUv + vec2(cos(t), sin(t)) * r * c / uFull;
        float k = clamp(coc(tDepth, q, uFull.y) - r * c + 1., 0., 1.); vec3 s = texture(tSrc, q).rgb; k /= 1. + max(s.r, max(s.g, s.b)); a += s * k; w += k; } // a bright spot does not drown its neighbours
      gl_FragColor = vec4(a / w, 1.); }`, { ...tex('tSrc', 'tDepth'), ...lensU(), uFull: { value: new THREE.Vector2() } });
  const focus = pass(COC + 'uniform sampler2D tSrc, tBlur, tDepth; void main(){ gl_FragColor = vec4(mix(texture(tSrc, vUv).rgb, texture(tBlur, vUv).rgb, smoothstep(.6, 2.2, coc(tDepth, vUv, uRes.y))), 1.); }', { ...tex('tSrc', 'tBlur', 'tDepth'), ...lensU() });

  const down = pass(/* glsl */`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFrom;
    vec3 s(float x, float y){ return texture(tSrc, vUv + vec2(x, y) * uPx).rgb; }
    void main(){ vec3 c = s(0., 0.) * .5 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125; if (uFrom > 0.) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uFrom, 0.) / max(l, 1e-4); } gl_FragColor = vec4(c, 1.); }`, { ...tex('tSrc'), ...num({ uPx: new THREE.Vector2(), uFrom: 0 }) });
  const up = pass(/* glsl */`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
    void main(){ vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(tSrc, vUv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y))); gl_FragColor = vec4(c / 16. * uK, 1.); }`, { ...tex('tSrc'), ...num({ uPx: new THREE.Vector2(), uK: 1 }) }, { blending: THREE.AdditiveBlending, transparent: true });
  function glow(s, target, L) {
    const step = (p, from, to) => { p.u.tSrc.value = from.texture; p.u.uPx.value.set(1 / from.width, 1 / from.height); p.render(to); };
    s.glow.forEach((t, i) => { down.u.uFrom.value = i ? 0 : L.bloomFrom; step(down, i ? s.glow[i - 1] : target, t); });
    up.u.uK.value = 1; for (let i = s.glow.length - 1; i > 0; i--) step(up, s.glow[i], s.glow[i - 1]);
    up.u.uK.value = L.bloom; step(up, s.glow[0], target);
  }

  // To the screen. A smaller picture is enlarged with a four-point curve instead of a straight line: edges stay crisp; at equal
  // size a light sharpening. Both are clamped by the neighbours, so no halos. Colours below .9 are shown exactly as authored.
  const grade = pass(/* glsl */`uniform sampler2D tSrc; uniform vec2 uSrc; uniform float uBlack, uExp, uCon, uSat, uVig, uGrain; uniform vec3 uLift, uGain;
    vec4 curve(float t){ float a = t * t, b = a * t; return vec4(-.5 * t + a - .5 * b, 1. - 2.5 * a + 1.5 * b, .5 * t + 2. * a - 1.5 * b, .5 * b - .5 * a); }
    vec3 at(vec2 uv){ return texture(tSrc, uv).rgb; }
    vec3 picture(vec2 uv){ vec2 px = 1. / uSrc; vec3 e = at(uv), n = at(uv + vec2(0., px.y)), s = at(uv - vec2(0., px.y)), w = at(uv - vec2(px.x, 0.)), o = at(uv + vec2(px.x, 0.)), lo = min(e, min(min(n, s), min(w, o))), hi = max(e, max(max(n, s), max(w, o)));
      if (uRes.x > uSrc.x * 1.02) { vec2 p = uv * uSrc - .5, i = floor(p); vec4 X = curve(p.x - i.x), Y = curve(p.y - i.y); vec2 m = vec2(X.y + X.z, Y.y + Y.z);
        vec3 gx = (i.x + vec3(-.5, .5 + X.z / m.x, 2.5)) * px.x, gy = (i.y + vec3(-.5, .5 + Y.z / m.y, 2.5)) * px.y; // the two middle points come from one filtered read
        vec3 c = (at(vec2(gx.y, gy.y)) * m.x * m.y + at(vec2(gx.x, gy.y)) * X.x * m.y + at(vec2(gx.z, gy.y)) * X.w * m.y + at(vec2(gx.y, gy.x)) * m.x * Y.x + at(vec2(gx.y, gy.z)) * m.x * Y.w) / (m.x * m.y + (X.x + X.w) * m.y + (Y.x + Y.w) * m.x);
        return clamp(c + (c - (n + s + w + o) * .25) * .2, lo, hi); }
      return clamp(e + (e - (n + s + w + o) * .25) * .22, lo * .92, hi * 1.06); }
    void main(){
      vec3 c = picture(vUv) * uExp; float p = max(c.r, max(c.g, c.b)); if (p > .9) { float q = 1. - .1 * exp((.9 - p) / .1); c = mix(c * q / p, vec3(q), clamp((p - 1.2) * .25, 0., .35)); }
      c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      float l = dot(c, vec3(.2126, .7152, .0722)); c = clamp((mix(vec3(l), c, uSat) - .5) * uCon + .5, 0., 1.);
      c = c * mix(vec3(1.), uGain, smoothstep(.35, 1., l)) + uLift * (1. - smoothstep(0., .55, l)); vec2 v = (vUv - .5) * vec2(1.15, 1.); c *= 1. - uVig * smoothstep(.25, .85, dot(v, v) * 2.2);
      vec2 g = gl_FragCoord.xy + floor(fract(uTime * 7.13) * 431.); c += (rnd(g) + rnd(g + 71.) - 1.) * (uGrain * .75 * (1. - smoothstep(.45, .85, l)) + 1. / 255.); // grain only in the darker half; the rest hides banding
      gl_FragColor = vec4(c * (1. - uBlack), 1.); }`, { ...tex('tSrc'), ...num({ uSrc: new THREE.Vector2(), uBlack: 0, uExp: 1, uCon: 1, uSat: 1, uVig: 0, uGrain: 0, uLift: new THREE.Vector3(), uGain: new THREE.Vector3(1, 1, 1) }) });

  const half = { type: THREE.HalfFloatType }; let air = null; // built on first use: a show without beams compiles nothing for them
  return {
    pass, tex, samples,
    // one set of buffers for createQuality() in smooth-show.js
    make(w, h) {
      const flat = (a = w, b = h) => new THREE.WebGLRenderTarget(a, b, { ...half, depthBuffer: false }), hw = Math.max(32, w >> 1), hh = Math.max(18, h >> 1);
      const s = { w, h, world: new THREE.WebGLRenderTarget(w, h, { ...half, samples, depthTexture: new THREE.DepthTexture(w, h) }), a: flat(), b: flat(), out: flat(), mid: flat(), post: flat(), half: flat(hw, hh), glow: [] };
      for (let i = 1; i < 7; i++) s.glow.push(flat(Math.max(8, w >> i), Math.max(8, h >> i)));
      const g = s.ao = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), hw, hh); g.output = GTAOPass.OUTPUT.Off; // it only computes; join() applies
      g.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 }); g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 }); g.setGBuffer(s.world.depthTexture);
      s.a.home = s.b.home = s; return s;
    },
    drop(s) { for (const t of [s.world, s.a, s.b, s.out, s.mid, s.post, s.half, ...s.glow]) t.dispose(); s.world.depthTexture.dispose(); s.ao.dispose(); if (s.air) air.drop(s.air); },
    // scene + camera with its look -> target, which is set.a or set.b. light: the one whose beams are seen, t: seconds in the scene
    draw(scene, camera, L, target, { light = null, t = 0 } = {}) {
      const s = target.home, d = s.world.depthTexture; renderer.setRenderTarget(s.world); renderer.render(scene, camera); let src = s.world;
      if (L.refl > 0) { floor.render({ color: src.texture, depth: d, camera, target: s.mid, strength: L.refl, floorY: L.floorY }); src = s.mid; }
      if (L.ao > 0) { s.ao.camera = camera; s.ao.gtaoMaterial.uniforms.radius.value = L.aoRadius; const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; s.ao.render(renderer, null, s.world); renderer.shadowMap.autoUpdate = au; }
      const J = join.u, lens = L.dof > 0; J.tSrc.value = src.texture; J.tAO.value = s.ao.pdRenderTarget.texture; J.tDepth.value = d; J.uNear.value = camera.near; J.uFar.value = camera.far; J.uK.value = L.ao; J.uFade.value.set(...L.aoFade); join.render(lens ? s.post : target);
      if (lens) {
        for (const { u } of [blur, focus]) { u.tSrc.value = s.post.texture; u.tDepth.value = d; u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocus.value = L.focus; u.uRange.value = L.range; u.uMax.value = L.dof; }
        blur.u.uFull.value.set(s.w, s.h); blur.render(s.half); focus.u.tBlur.value = s.half.texture; focus.render(target);
      }
      if (L.bloom > 0) glow(s, target, L);
      const lit = L.air > 0, film = L.halo > 0 || L.fringe > 0; if (lit || film) { air ||= createAir({ pass }, THREE); s.air ||= air.make(s.w, s.h); }
      if (lit) { if (!light?.castShadow) throw new Error('look.air: return `light`, a directional or spot light with castShadow, from build()'); if (light.shadow.map) air.beams(s.air, target, d, camera, light, { k: L.air, density: L.airDensity, falloff: L.airFall, far: L.airFar, g: L.airScatter }, t); }
      if (film) air.lens(s.air, target, L);
    },
    // part: {x, y, w, h} of the canvas, pixels from the lower left corner
    show(from, L, part, { black = 0, time = 0 } = {}) {
      const u = grade.u; u.tSrc.value = from.texture; u.uSrc.value.set(from.width, from.height); u.uTime.value = time; u.uBlack.value = black; u.uExp.value = L.exposure; u.uCon.value = L.contrast; u.uSat.value = L.saturation; u.uVig.value = L.vignette; u.uGrain.value = L.grain; u.uLift.value.set(...L.shadows); u.uGain.value.set(...L.lights); grade.render(null, part);
    },
    // which passes a look uses: the warm-up draws one full frame per distinct answer
    key: L => [L.refl > 0, L.ao > 0, L.dof > 0, L.bloom > 0, L.air > 0, L.halo > 0 || L.fringe > 0].map(Number).join(''),
  };
}
