// Machines that look built, not modelled: painted hulls with panel joints, screws, chips and dust; foil, quilted blankets,
// solar cells, bare alloy; and the small parts that give scale: cables, joints, wheels, plates, labels.
//   const M = hull({ color: '#E8E6E0', dust: '#B8764C' }, { panel: [0.42, 0.24], dusty: 0.6 });
// Everything is GLSL or geometry, no image files. Read references/hardware.md first.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { surface } from './surfaces.js';

const n = (x, k = 4) => Number(x).toFixed(k), V = (x, y, z) => new THREE.Vector3(x, y, z);
const FACE = round => (round ? `vec2 face(vec3 q, vec3 n){ return abs(n.y) > .75 ? q.xz : vec2(atan(q.x, q.z) * ${n(round)}, q.y); }` : 'vec2 face(vec3 q, vec3 n){ vec3 a = abs(n); return a.y > max(a.x, a.z) ? q.xz : a.x > a.z ? q.zy : q.xy; }');
// dust lies on what looks up, and climbs from below: LOW is where the part is dirtiest, HIGH where it is clean (metres, own axes)
const DUST = (k, [low, high]) => `float dustOf(vec3 q, vec3 n){ float up = smoothstep(.15, .95, n.y), low = smoothstep(${n(high)}, ${n(low)}, q.y), c = fbr(q * 5., 4), f = fine(q * 60., 2, 120.); return ${n(k)} * clamp(up * (.55 + .7 * c) + low * (.25 + 1.1 * smoothstep(.35, .7, c)) + .35 * smoothstep(.5, .72, c) + (f - .5) * .35, 0., 1.); }\n`;

// Painted sheet metal. panel - sheet size in metres (null: one piece, no joints), gap - joint, bolt - pitch of the screws (0 none), round - radius of a cylinder
// standing along y, dusty 0..1, wear 0..1, low - [dirtiest, clean] height in the part's own axes.
export function hull({ color = '#E8E6E0', metal = '#8C8F92', dust = '#A8937A' } = {}, { panel = [0.42, 0.24], gap = 0.004, bolt = 0.07, screw = 0.0055, round = 0, dusty = 0.25, wear = 0.5, low = [-0.3, 0.2], roughness = 0.5 } = {}) {
  return surface({ space: 'object', colors: [color, metal, dust], base: { roughness }, extra: FACE(round) + DUST(dusty, low) + /* glsl */`
    const vec2 PS = vec2(${n(panel?.[0] ?? 1)}, ${n(panel?.[1] ?? 1)}); const float GAP = ${n(gap, 5)}, SC = ${n(screw, 5)};
    // sheets in rows, every third one cut in two; e - metres to the nearest joint, s - to the nearest screw
    vec4 sheet(vec2 p, out float e, out float s){ ${panel ? '' : 'e = 9.; s = 9.; return vec4(.5, .5, .5, .5);'} float y = p.y / PS.y + 40., row = floor(y); vec4 o = rnd(vec3(row, 3., 5.)); float x = p.x / PS.x + 40. + o.x; vec2 id = vec2(floor(x), row), f = vec2(fract(x), fract(y)), z = PS; vec4 r = rnd(vec3(id, 9.));
      if (r.x > .62) { f.x *= 2.; z.x *= .5; id.x += 50. * (1. + floor(f.x)); f.x = fract(f.x); r = rnd(vec3(id, 9.)); }
      vec2 l = f * z, d = min(l, z - l); e = min(d.x, d.y); s = 1.;
      ${bolt ? `float B = ${n(bolt)}; vec2 i = z * .5 - abs(l - z * .5) - .018, k = (fract((l - z * .5) / B + .5) - .5) * B; if (r.z > .25) s = min(length(vec2(i.x, k.y)), length(vec2(k.x, i.y)));` : ''} return r; }
    float joint(float e){ return (1. - smoothstep(GAP * .4, GAP + gPx * .8, e)) * (1. - smoothstep(GAP * 2., GAP * 7., gPx)); }`,
    height: 'float e, s; vec4 r = sheet(face(q, n), e, s); return -joint(e) * GAP * .7 + (1. - smoothstep(SC * .75, SC, s)) * SC * .35 * show(.25 / SC) + (vp(q * 5. + r.x * 9.) - .5) * .0035 * (1. - joint(e)) + (r.y - .5) * .0008 + (fine(q * 190., 2, 380.) - .5) * .00012;',
    paint: /* glsl */`float e, s; vec2 p = face(q, n); vec4 r = sheet(p, e, s); float j = joint(e), a = fbr(q * 26., 4), big = fbm(q * 2.3, 3), hd = (1. - smoothstep(SC * .8, SC * 1.05, s)) * show(.25 / SC), ring = smoothstep(SC * 2.6, SC, s) * show(.12 / SC);
      col = cA * (1. + (r.y - .5) * .13) * (.92 + .16 * big); if (r.w > .93) col *= .72;                                                      // sheets of different age, a few replaced
      float chip = smoothstep(.60, .64, a) * smoothstep(.03, .0, e - .004) + .8 * smoothstep(.70, .73, fbr(q * 11., 4)); chip = clamp(chip * ${n(wear * 1.3)}, 0., 1.);
      float drip = smoothstep(.50, .78, fine(vec3(p.x * 34., p.y * 2.2, 4.), 3, 60.)) * (1. - abs(n.y)) * smoothstep(PS.y, 0., mod(p.y, PS.y));  // grime runs down from the joints
      col *= 1. - .3 * drip * ${n(0.4 + dusty)}; rgh = .85 + .3 * a + .2 * drip; met = 0.;
      col = mix(col, cB * (.75 + .5 * a), max(chip, hd * .8)); met = max(chip, hd * .8); rgh = mix(rgh, .75, met); col *= 1. - .45 * ring * (1. - hd); col *= 1. - .82 * j;
      float d = dustOf(q, n) + j * ${n(dusty * 0.5)}; d = clamp(d * (1. - .5 * hd), 0., .96); col = mix(col, cC * (.82 + .3 * a), d); met *= 1. - d; rgh = mix(rgh, 1.9, d);` });
}

// Bare metal of machine parts: turned or milled, a little oxidised. turned: rings around y; otherwise lines along the longest side.
export function alloy({ color = '#B4B8BC', dark = '#5E6266', dust = '#A8937A' } = {}, { turned = false, dusty = 0.15, low = [-0.3, 0.2], roughness = 0.36 } = {}) {
  return surface({ space: 'object', colors: [color, dark, dust], base: { roughness, metalness: 1 }, extra: DUST(dusty, low) + `float mill(vec3 q){ return ${turned ? 'fine(vec3(length(q.xz) * 700., q.y * 700., 1.), 2, 900.)' : 'fine(q * vec3(60., 600., 600.), 2, 800.)'}; }`,
    height: 'return (mill(q) - .5) * .00012 + (fine(q * 38., 3, 80.) - .5) * .0006;',
    paint: 'float m = mill(q), a = fbr(q * 9., 4), s = smoothstep(.6, .78, fbr(q * 31., 3)); col = mix(cA, cB, clamp(.75 * smoothstep(.45, .8, a) + .25 * s, 0., 1.)) * (.9 + .2 * m); rgh = .75 + .6 * a + .4 * s; float d = clamp(dustOf(q, n), 0., .95); col = mix(col, cC * (.8 + .3 * a), d); met = 1. - d; rgh = mix(rgh, 2.6, d);' });
}

// Crumpled foil: flat facets between sharp folds, two sizes. size - metres of a facet.
export function foil({ color = '#D9A441', deep = '#A5661F' } = {}, { size = 0.09, crease = 0.007, roughness = 0.2 } = {}) {
  const k = n(1 / size, 2);
  return surface({ space: 'object', colors: [color, deep], base: { roughness, metalness: 1 },
    // a facet is a tilted plane: the height inside a cell is linear, so light jumps from facet to facet
    extra: 'float facet(vec3 p, out float e){ p = TURN * p; vec3 b = floor(p - .5), c1 = b, k1 = vec3(0.); float d1 = 9., d2 = 9.; for (int i = 0; i < 8; i++){ vec3 c = b + vec3(i & 1, (i >> 1) & 1, i >> 2), k = p - c - .5 - (rnd(c).xyz - .5) * .9; float d = dot(k, k); if (d < d1) { d2 = d1; d1 = d; c1 = c; k1 = k; } else d2 = min(d2, d); } e = sqrt(d2) - sqrt(d1); return dot(k1, rnd(c1 + 7.).xyz - .5); }',
    height: `float e, g; vec3 w = q + .03 * (vr(q * 9.) - .5); float a = facet(w * ${k}, e), b = facet(w * ${k} * 2.7 + 5., g); return ${n(crease * 2.4, 5)} * a * (.4 + .6 * smoothstep(0., .25, e)) + ${n(crease * 0.7, 5)} * b * show(${n(2.7 / size, 2)}) + ${n(crease * 0.5, 5)} * smoothstep(.12, 0., e);`,
    paint: `float e, g; float a = facet(q * ${k}, e); col = mix(cA, cB, clamp(.25 + a * 1.1 + .15 * smoothstep(.1, 0., e), 0., 1.)); rgh = .75 + 1. * vr(q * 23.);` });
}

// A quilted thermal blanket: cloth puffed between stitched lines. cell - metres.
export function quilt({ color = '#E9EAEA', shade = '#B9BEC4', dust = '#A8937A' } = {}, { cell = [0.3, 0.3], puff = 0.022, round = 0, dusty = 0.12, low = [-0.6, 0.2] } = {}) {
  return surface({ space: 'object', colors: [color, shade, dust], base: { roughness: 0.75 }, extra: FACE(round) + DUST(dusty, low) + /* glsl */`const vec2 QC = vec2(${n(cell[0])}, ${n(cell[1])});
    float puffs(vec2 p, out float e, out vec2 l){ vec2 f = fract(p / QC), d = min(f, 1. - f); l = f; e = min(d.x * QC.x, d.y * QC.y); vec2 b = sqrt(clamp(d * 2., 0., 1.)); return b.x * b.y; }`,
    height: `vec2 l; float e, b = puffs(face(q, n), e, l); float fold = fbr(q * vec3(9., 7., 9.), 3) * smoothstep(0., .08, e); return ${n(puff)} * b + ${n(puff * 0.55)} * fold + (vr(q * 38.) - .5) * .003 * show(60.) + (fine(q * 300., 1, 500.) - .5) * .0004;`,
    paint: `vec2 l, p = face(q, n); float e, b = puffs(p, e, l), a = fbr(q * 6., 3); vec4 r = rnd(vec3(floor(p / QC), 4.)); col = mix(cB, cA, .35 + .65 * smoothstep(0., .5, b)) * (.93 + .1 * r.x) * (.9 + .2 * a);
      vec2 s = p / .02; float st = step(e, .004) * step(.45, fract(abs(e - min(l.x, 1. - l.x) * QC.x) < .001 ? s.y : s.x)) * show(60.); col *= 1. - .5 * st - .35 * smoothstep(.012, 0., e); float d = clamp(dustOf(q, n), 0., .9); col = mix(col, cC, d); rgh = 1. + .3 * d;` });
}

// Solar cells under glass: cut corners, fingers, two busbars. cell - side in metres. Stays sharp from any distance.
export function solarCells({ color = '#1B3F9A', dark = '#0C1F55', bar = '#C9CED6' } = {}, { cell = 0.12, dust = 0, dustColor = '#B8764C' } = {}) {
  return surface({ space: 'object', physical: true, colors: [color, dark, bar], base: { roughness: 0.34, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 }, extra: FACE(0),
    paint: /* glsl */`vec2 g = face(q, n) / ${n(cell)}, id = floor(g), f = fract(g) - .5, a = abs(f); vec4 r = rnd(vec3(id, 2.)); float px = gPx / ${n(cell)}, seen = 1. - smoothstep(.12, .5, px);
      float in_ = 1. - smoothstep(.478 - px * .6, .478 + px * .6, max(max(a.x, a.y), (a.x + a.y) * .56)), bus = 1. - smoothstep(.011, .011 + px, abs(a.x - .2)), fg = (1. - smoothstep(.06, .2, abs(fract(f.y * 26.) - .5))) * (1. - smoothstep(.008, .025, px)), gl = fbr(vec3(g * 1.5, r.x * 9.), 2);
      vec3 c = mix(cB, cA, .25 + .6 * r.y + .35 * (gl - .5)); c = mix(c, cC * .6, fg * .28); c = mix(c, cC, bus * in_); c = mix(vec3(.03, .035, .05), c, in_); col = mix(mix(cB, cA, .55), c, seen); rgh = mix(1., .8 + .5 * gl, seen); met = .1 + .6 * bus * in_ * seen;
      ${dust ? `float d = clamp(${n(dust)} * (.35 + 1.1 * smoothstep(.35, .7, fbr(q * 14., 4))), 0., .9); col = mix(col, vec3(${new THREE.Color(dustColor).toArray().map(x => n(x)).join(',')}), d); rgh = mix(rgh, 2.5, d);` : ''}` });
}

// ---------- parts ----------
const mesh = (parent, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const cyl = (r, h, k = 40, r2 = r) => new THREE.CylinderGeometry(r2, r, h, k), box = (w, h, d, r = 0.008) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
// lathe with softened corners: [[radius, height], ...]
export const lathe = (profile, k = 64) => new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), k);
// A hanging or clamped cable through points; sag pulls the middles down
export function cable(parent, points, r, mat, { sag = 0, seg = 14 } = {}) { const P = []; points.forEach((p, i) => { P.push(V(...p)); if (sag && points[i + 1]) { const q = V(...p).lerp(V(...points[i + 1]), 0.5); q.y -= sag; P.push(q); } }); return mesh(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length * seg, r, 10), mat); }
// Several cables side by side with ties: one rope of the same thickness reads as a toy
export function loom(parent, points, { r = 0.008, count = 4, mats, tie, every = 0.16 }) {
  const g = grp(parent), c = new THREE.CatmullRomCurve3(points.map(p => V(...p))), L = c.getLength(), m = Math.max(8, Math.round(L / 0.03)), F = c.computeFrenetFrames(m, false), R = r * (count > 1 ? 1.15 / Math.sin(Math.PI / Math.max(2, count)) : 0);
  for (let i = 0; i < count; i++) { const P = []; for (let k = 0; k <= m; k++) { const a = i / count * 6.283 + k * 0.05, p = c.getPoint(k / m); P.push(p.addScaledVector(F.normals[k], Math.cos(a) * R).addScaledVector(F.binormals[k], Math.sin(a) * R)); } mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), m * 2, r, 8), mats[i % mats.length]); }
  for (let d = every / 2; d < L; d += every) { const k = d / L, o = mesh(g, cyl(R + r * 1.35, r * 1.6, 16), tie || mats[0]); o.position.copy(c.getPointAt(k)); o.quaternion.setFromUnitVectors(V(0, 1, 0), c.getTangentAt(k)); } return g;
}
// A motor joint: housing with ribs, a flange with a ring of bolts on both ends. Axis along y.
export function joint(parent, r, h, { body, metal, bolts = 8, ribs = 4 }) {
  const g = grp(parent); mesh(g, lathe([[0.001, -h / 2], [r * 0.82, -h / 2], [r * 0.9, -h / 2 + h * 0.04], [r * 0.9, h / 2 - h * 0.04], [r * 0.82, h / 2], [0.001, h / 2]], 48), body); for (const s of [-1, 1]) { mesh(g, lathe([[r * 0.5, -h * 0.06], [r * 0.98, -h * 0.06], [r, -h * 0.04], [r, h * 0.04], [r * 0.98, h * 0.06], [r * 0.5, h * 0.06]], 48), metal, 0, s * h * 0.42, 0); mesh(g, cyl(r * 0.42, h * 0.08, 32), metal, 0, s * h * 0.52, 0); }
  for (let i = 0; i < ribs; i++) mesh(g, new THREE.TorusGeometry(r * 0.9, r * 0.035, 8, 48), body, 0, (i / Math.max(1, ribs - 1) - 0.5) * h * 0.5, 0, Math.PI / 2);
  const q = new THREE.InstancedMesh(cyl(r * 0.07, h * 0.05, 6), metal, bolts * 2), o = new THREE.Object3D(); for (let i = 0; i < bolts * 2; i++) { const a = i / bolts * 6.283; o.position.set(Math.cos(a) * r * 0.84, (i < bolts ? 1 : -1) * h * 0.5, Math.sin(a) * r * 0.84); o.updateMatrix(); q.setMatrixAt(i, o.matrix); } q.castShadow = q.receiveShadow = true; g.add(q); return g;
}
// A wheel of a planetary rover: thin barrel with a rolled edge, bent cleats, springs for spokes, a motor in the hub. Axis along x, out: +1 or -1.
export function roverWheel(parent, { r = 0.265, w = 0.36, cleats = 24, spokes = 8, out = 1, metal, dark, bright }) {
  const g = grp(parent), k = 72, H = w / 2, crown = x => r * (1 - 0.055 * (x / H) ** 2), P = []; for (let i = 0; i <= 10; i++) { const x = (i / 10 - 0.5) * w; P.push([crown(x), x]); } P.push([crown(H) - 0.012, H + 0.006], [crown(H) - 0.022, H - 0.004]); for (let i = 10; i >= 0; i--) { const x = (i / 10 - 0.5) * (w - 0.012); P.push([crown(x) - 0.007, x]); } P.push([crown(H) - 0.022, -H + 0.004], [crown(H) - 0.012, -H - 0.006], [crown(H), -H]);
  const barrel = mesh(g, lathe(P, k), metal); barrel.rotation.z = -Math.PI / 2;
  // cleats bend in the middle, as the real ones do, so the wheel does not slide sideways
  const s = []; for (let i = 0; i <= 12; i++) { const x = (i / 12 - 0.5) * w * 0.985, b = 0.028 * Math.sin((i / 12 - 0.5) * 6.283); s.push(V(x, 0, b)); } const strip = new THREE.BufferGeometry(), pos = [], idx = []; s.forEach((p, i) => { const R = crown(p.x); for (const [dy, dz] of [[-0.002, -0.006], [0.013, -0.003], [0.013, 0.003], [-0.002, 0.006]]) pos.push(p.x, R + dy, p.z + dz); if (i) for (let a = 0; a < 3; a++) { const q = (i - 1) * 4 + a, t = i * 4 + a; idx.push(q, t, q + 1, q + 1, t, t + 1); } }); strip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); strip.setIndex(idx); const flat = strip.toNonIndexed(); flat.computeVertexNormals();
  const m = new THREE.InstancedMesh(flat, bright || metal, cleats), o = new THREE.Object3D(); for (let i = 0; i < cleats; i++) { o.rotation.x = i / cleats * 6.283; o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.castShadow = m.receiveShadow = true; g.add(m);
  // springs: a curved flat band from the hub to the rim
  const c = new THREE.CatmullRomCurve3([V(0, 0.07, 0), V(0, 0.12, 0.034), V(0, 0.185, 0.03), V(0, r - 0.012, -0.022)].map(p => p.multiply(V(1, r / 0.265, r / 0.265)))), band = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.003, -0.026], [0.003, -0.026], [0.003, 0.026], [-0.003, 0.026]].map(p => new THREE.Vector2(...p))), { steps: 20, extrudePath: c, bevelEnabled: false });
  const q = new THREE.InstancedMesh(band, bright || metal, spokes); for (let i = 0; i < spokes; i++) { o.rotation.x = (i + 0.5) / spokes * 6.283; o.position.x = out * w * 0.12; o.updateMatrix(); q.setMatrixAt(i, o.matrix); } q.castShadow = q.receiveShadow = true; g.add(q);
  const hub = joint(g, r * 0.3, w * 0.62, { body: dark, metal: bright || metal, bolts: 8, ribs: 3 }); hub.rotation.z = Math.PI / 2; hub.position.x = -out * w * 0.05; return g;
}
// A printed plate: a decal of text and rules. Goes 1 mm above the surface it lies on.
export function label(parent, w, h, draw, x = 0, y = 0, z = 0, ry = 0, { px = 700, rx = 0 } = {}) { const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const o = mesh(parent, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }), x, y, z, rx, ry); o.castShadow = false; return o; }
