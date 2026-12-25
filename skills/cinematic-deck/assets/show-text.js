// Everything the audience reads. Text is drawn on a canvas at the exact density of the screen and laid over the finished picture,
// pixel to pixel: never graded, grained or enlarged. Coordinates are the frame, 1920 x 1080, from the upper left corner.
// Sizes that work in a hall: title 60, lead 34, body 28, nothing under 22, a key figure 120-220. Margin 96.
//   createText(ctx) -> { text, counter, title, lead, big, card, veil, rule, table, take, leader, rise }
// In a string *stars* make bold, _underscores_ take the accent colour, \n breaks the line.
import * as THREE from 'three';

export const DAY = { ink: '#1B1815', soft: '#4B453E', accent: '#A8431C', paper: '#FBF8F1', line: '#D8CFC0' }, NIGHT = { ink: '#F7F1E5', soft: '#D9D1C3', accent: '#F2B983', paper: '#141A26', line: '#3A455C' };
export const FONTS = { text: 'system-ui, sans-serif', display: 'Georgia, serif', weight: 500, bold: 700, titleWeight: 700 };
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), pen = document.createElement('canvas').getContext('2d');
const VS = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', flat = { transparent: true, depthTest: false, depthWrite: false };
const screen = c => new THREE.Color(c).convertLinearToSRGB(); // these colours go to the screen as they are

// A short word does not end a line, a figure keeps its word: Russian and English.
export const typo = s => { const short = /(^|[\s(«"])(\p{L}{1,2}|для|без|при|про|над|под|что|как|это|или|the|and|for)[^\S\n](?=\S)/giu; let was; do { was = s; s = s.replace(short, '$1$2\u00A0'); } while (s !== was); return s.replace(/[^\S\n]([—–])/g, '\u00A0$1').replace(/(\d)[^\S\n](?=[\p{L}%₽$€])/gu, '$1\u00A0'); };

function split(text) { // words with their marks; an underscore inside a word is a letter
  const out = []; let bold = false, hot = false, buf = ''; const push = () => { if (buf) out.push({ s: buf, bold, hot }); buf = ''; }, letter = c => c && /[\p{L}\p{N}]/u.test(c), a = Array.from(text);
  a.forEach((c, i) => { if (c === '*') { push(); bold = !bold; } else if (c === '_' && !(letter(a[i - 1]) && letter(a[i + 1]))) { push(); hot = !hot; } else if (c === ' ' || c === '\n') { push(); out.push({ s: c, bold, hot, gap: true }); } else buf += c; });
  push(); return out;
}
function layout({ text, size = 40, weight, bold, font, lh = 1.2, ls = size >= 60 ? -0.012 : 0, width = Infinity, raw }) {
  const face = b => `${b ? bold : weight} ${size}px ${font}`, wide = (s, b) => { pen.font = face(b); pen.letterSpacing = `${ls * size}px`; return pen.measureText(s).width; }, lines = [[]]; let x = 0, glued = false;
  for (const t of split(raw ? text : typo(text))) {
    if (t.s === '\n') { lines.push([]); x = 0; glued = false; continue; }
    const w = wide(t.s, t.bold), L = lines.at(-1);
    if (t.gap) { if (L.length) { L.push({ ...t, w }); x += w; } glued = false; continue; }
    if (x + w > width && !glued && L.some(q => !q.gap)) { while (L.at(-1)?.gap) L.pop(); lines.push([{ ...t, w }]); x = w; } else { L.push({ ...t, w }); x += w; }
    glued = true; // "*word*." stays together
  }
  for (const L of lines) while (L.at(-1)?.gap) L.pop();
  const widths = lines.map(L => L.reduce((s, t) => s + t.w, 0)); pen.font = face(false); const m = pen.measureText('НЙgy');
  return { lines, widths, face, ls: ls * size, step: size * lh, rise: m.fontBoundingBoxAscent, fall: m.fontBoundingBoxDescent, w: Math.ceil(Math.max(1, ...widths)), h: Math.ceil(lines.length * size * lh) };
}

export function createText({ overlay, fade, density, tones = { day: DAY, night: NIGHT }, fonts = FONTS, night = false }) {
  const C = night ? tones.night : tones.day, F = { ...FONTS, ...fonts }, items = [];
  const add = (geo, m, order) => { const o = new THREE.Mesh(geo, m); o.renderOrder = order; o.frustumCulled = false; overlay.add(o); return o; };
  const shade = (frag, u) => new THREE.ShaderMaterial({ ...flat, vertexShader: VS, uniforms: { uA: { value: 0 }, uFade: fade, ...u }, fragmentShader: 'in vec2 vUv; uniform float uA, uFade;' + frag });

  // item.set({ a: opacity, r: wipe from the top, dx, dy, s: scale })
  function text(str, { x = 0, y = 0, ax = 0, align = 'left', color = C.ink, accent = C.accent, display = false, order = 12, ...o } = {}) {
    const L = layout({ text: String(str), weight: display ? F.titleWeight : F.weight, bold: F.bold, font: display ? F.display : F.text, ...o }), pad = Math.ceil((o.size ?? 40) * 0.14), W = L.w + 2 * pad, H = L.h + 2 * pad;
    const c = document.createElement('canvas'), g = c.getContext('2d'), map = new THREE.CanvasTexture(c); Object.assign(map, { generateMipmaps: false, minFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace, premultiplyAlpha: true });
    const m = shade('uniform sampler2D map; uniform float uR; void main(){ vec4 c = texture(map, vUv); gl_FragColor = c * uA * uFade * clamp((uR * 1.18 - 1. + vUv.y) / .18, 0., 1.); }', { map: { value: map }, uR: { value: 1 } }); m.premultipliedAlpha = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    const mesh = add(new THREE.PlaneGeometry(1, 1), m, order), x0 = x - pad - ax * L.w, y0 = y - pad; let k = 0, gw = W, gh = H;
    const it = { mesh, glyphs: [mesh], size: o.size ?? 40, x: x - ax * L.w, y, w: L.w, h: L.h, bottom: y + L.h, words: String(str).replace(/[*_]/g, ''), a: 0,
      raster() { const d = density(); if (d === k) return; k = d; c.width = Math.ceil(W * k); c.height = Math.ceil(H * k); gw = c.width / k; gh = c.height / k; g.scale(k, k); g.textBaseline = 'alphabetic'; g.letterSpacing = `${L.ls}px`;
        L.lines.forEach((l, i) => { let q = pad + (align === 'center' ? (L.w - L.widths[i]) / 2 : align === 'right' ? L.w - L.widths[i] : 0); const base = pad + i * L.step + (L.step - L.rise - L.fall) / 2 + L.rise; for (const t of l) { if (!t.gap) { g.font = L.face(t.bold); g.fillStyle = t.hot ? accent : color; g.fillText(t.s, q, base); } q += t.w; } }); map.dispose(); map.needsUpdate = true; },
      set({ a = 1, r = 1, dx = 0, dy = 0, s = 1 } = {}) { it.a = a * r; it.dx = dx; it.dy = dy; m.uniforms.uA.value = a; m.uniforms.uR.value = r; let l = x0 + dx, t = y0 + dy; if (s === 1) { l = Math.round(l * k) / k; t = Math.round(t * k) / k; } mesh.position.set(l + gw / 2, -t - gh / 2, 0); mesh.scale.set(gw * s, gh * s, 1); mesh.visible = a > 0.001 && r > 0.001; return it; } };
    it.raster(); it.set(); items.push(it); return it;
  }
  // a figure that changes while it is watched: a clock, a sum. set('0:08:19', { a }): any string of `chars`; digits keep equal widths, nothing jumps
  function counter({ x = 0, y = 0, size = 72, chars = '0123456789: ', max = 8, color = C.ink, display = true, ls = -0.01, order = 12 } = {}) {
    const face = `${display ? F.titleWeight : F.weight} ${size}px ${display ? F.display : F.text}`, cs = Array.from(chars); pen.font = face; pen.letterSpacing = '0px';
    const m0 = pen.measureText('0'), ink = cs.map(c => pen.measureText(c).width), ten = Math.max(...ink.filter((_, i) => /\d/.test(cs[i]))), wide = cs.map((c, i) => (/\d/.test(c) ? ten : ink[i]) + ls * size), pad = Math.ceil(size * 0.14), cell = Math.ceil(Math.max(...ink, ten)) + 2 * pad, H = Math.ceil(size * 1.2) + 2 * pad;
    const c = document.createElement('canvas'), g = c.getContext('2d'), map = new THREE.CanvasTexture(c); Object.assign(map, { generateMipmaps: false, minFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace, premultiplyAlpha: true });
    const slots = Array.from({ length: max }, () => { const m = shade('uniform sampler2D map; uniform vec2 uG; void main(){ gl_FragColor = texture(map, vec2(uG.x + vUv.x * uG.y, vUv.y)) * uA * uFade; }', { map: { value: map }, uG: { value: new THREE.Vector2() } }); m.premultipliedAlpha = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; return add(new THREE.PlaneGeometry(1, 1), m, order); }); let k = 0;
    const it = { mesh: slots[0], glyphs: slots, size, x, y, w: 0, h: Math.ceil(size * 1.2), words: '', a: 0,
      raster() { const d = density(); if (d === k) return; k = d; c.width = Math.ceil(cell * k) * cs.length; c.height = Math.ceil(H * k); g.setTransform(k, 0, 0, k, 0, 0); g.font = face; g.fillStyle = color; g.textBaseline = 'alphabetic'; const q = c.width / k / cs.length, base = pad + (size * 1.2 - m0.fontBoundingBoxAscent - m0.fontBoundingBoxDescent) / 2 + m0.fontBoundingBoxAscent; cs.forEach((s, i) => g.fillText(s, i * q + (q - ink[i]) / 2, base)); map.dispose(); map.needsUpdate = true; },
      set(str, { a = 1, dx = 0, dy = 0 } = {}) { let q = x + dx; const S = Array.from(str), w = c.width / k / cs.length, h = c.height / k; it.words = str; it.a = a; it.dx = dx; it.dy = dy;
        slots.forEach((o, i) => { const n = cs.indexOf(S[i]); o.visible = a > 0.001 && n >= 0; if (n < 0) return; const l = Math.round((q + (wide[n] - ls * size - w) / 2) * k) / k, t = Math.round((y - pad + dy) * k) / k; o.position.set(l + w / 2, -t - h / 2, 0); o.scale.set(w, h, 1); o.material.uniforms.uG.value.set(n / cs.length, 1 / cs.length); o.material.uniforms.uA.value = a; q += wide[n]; }); it.w = q - x - dx; return it; } };
    it.raster(); it.set('', { a: 0 }); items.push(it); return it;
  }
  const P = 60, rr = 'float sd(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }';
  // a sheet under text with a soft shadow; set(a, k): opacity, unfolding from the top
  function card({ x, y, w, h, r = 22, color = C.paper, edge = null, a: A = 0.94, shadow = 0.28, order = 5 }) {
    const m = shade(rr + `uniform float uK, uM, uSh, uE; uniform vec3 uC, uEc; uniform vec4 uS; void main(){ vec2 p = vec2(vUv.x, 1. - vUv.y) * (uS.xy + 2. * uS.w) - uS.w, b = vec2(uS.x, uS.y * uK) * .5; float q = min(uS.z, b.y), d = sd(p - b, b, q), f = 1. - smoothstep(-.75, .75, d), g = max(sd(p - b - vec2(0., 12.), b, q + 8.), 0.), s = uSh * exp(-g * g / 700.) * (1. - f) * smoothstep(uS.w, uS.w - 20., g);
      float a = f * uM + s; gl_FragColor = vec4(mix(vec3(.05, .04, .04), mix(uC, uEc, uE * smoothstep(-3.2, -2.2, d)), f * uM / max(a, 1e-4)), a * uA * uFade); }`, { uK: { value: 1 }, uM: { value: A }, uSh: { value: shadow }, uE: { value: edge ? 1 : 0 }, uC: { value: screen(color) }, uEc: { value: screen(edge || color) }, uS: { value: new THREE.Vector4(w, h, r, P) } });
    const o = add(new THREE.PlaneGeometry(w + 2 * P, h + 2 * P), m, order); o.visible = false; return { x, y, w, h, bottom: y + h, set(a = 1, k = 1, dy = 0) { m.uniforms.uA.value = a; m.uniforms.uK.value = Math.max(k, 0.001); o.position.set(x + w / 2, -(y + h / 2 + dy), 0); o.visible = a > 0.002 && k > 0.002; } };
  }
  // a soft shade from one side of the frame, under text on a busy picture. It reaches past the frame on wider and taller screens.
  function veil({ side = 'left', size = 0.55, color = C.paper, a: A = 0.86, order = 1 } = {}) {
    const m = shade(`uniform vec3 uC; void main(){ vec2 p = (vUv - .5) * vec2(3840., 2160.) / vec2(1920., 1080.) + .5; float k = ${{ left: '1. - p.x', right: 'p.x', top: 'p.y', bottom: '1. - p.y' }[side]}; k = clamp((k - 1. + ${size.toFixed(3)}) / ${size.toFixed(3)}, 0., 1.); gl_FragColor = vec4(uC + (fract(dot(gl_FragCoord.xy, vec2(.7548, .5698))) - .5) / 255., uA * uFade * smoothstep(0., .72, k)); }`, { uC: { value: screen(color) } });
    const o = add(new THREE.PlaneGeometry(3840, 2160), m, order); o.position.set(960, -540, 0); o.visible = false; return { set(k = 1) { m.uniforms.uA.value = k * A; o.visible = k > 0.002; } };
  }
  function rule({ x, y, w, h = 2, color = C.line, order = 9 }) { const m = shade('uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, uA * uFade); }', { uC: { value: screen(color) } }), o = add(new THREE.PlaneGeometry(1, 1), m, order); o.visible = false; return { set(a = 1, k = 1) { m.uniforms.uA.value = a; o.scale.set(Math.max(w * k, 0.01), h, 1); o.position.set(x + w * k / 2, -y - h / 2, 0); o.visible = a > 0.002 && k > 0.002; } }; }
  const title = (s, o) => text(s, { x: 96, y: 78, width: 1500, size: 60, display: true, lh: 1.08, ...o }), lead = (s, o) => text(s, { x: 96, y: 160, width: 1100, size: 34, color: C.soft, lh: 1.24, ...o }), big = (s, o) => text(s, { size: 160, display: true, raw: true, lh: 1, color: C.accent, ...o });
  // appears: floats up 16 px. t - seconds since the beat, at - delay
  const rise = (it, t, at = 0, dur = 0.55, a = 1) => { const k = 1 - (1 - clamp((t - at) / dur)) ** 3; it.set({ a: k * a, dy: 16 * (1 - k) }); return k; };
  // cols: [{ w, head, align }], rows: [[...]]. set(i => 0..1): visibility of every row
  function table({ x = 96, y = 230, cols, rows, size = 28, pad = 28, gap = 34, paper = true, a = 0.95 }) {
    const W = cols.reduce((s, c) => s + c.w, 0) + gap * (cols.length - 1) + 2 * pad; let q = y + pad; const heads = [], body = [], ends = [], place = c => { let l = x + pad; for (let i = 0; i < c; i++) l += cols[i].w + gap; return { x: l + (cols[c].align === 'right' ? cols[c].w : 0), ax: cols[c].align === 'right' ? 1 : 0, width: cols[c].w, align: cols[c].align }; };
    if (cols.some(c => c.head)) { cols.forEach((c, i) => c.head && heads.push(text(c.head, { ...place(i), y: q, size: 24, color: C.soft }))); q += Math.max(...heads.map(h => h.h)) + 16; }
    for (const r of rows) { const line = rule({ x: x + pad, y: q, w: W - 2 * pad }), cells = r.map((s, i) => text(s, { ...place(i), y: q + 16, size, weight: i ? F.weight : F.bold })); q += 32 + Math.max(...cells.map(c => c.h)); body.push({ line, cells }); ends.push(q); }
    const H = q - y + pad - 14, bg = paper ? card({ x, y, w: W, h: H, a }) : null;
    const T = { x, y, w: W, h: H, bottom: y + H, set(vis = () => 1, head = 1) { if (bg) { let e = ends[0]; for (let i = 1; i < ends.length; i++) e += (ends[i] - ends[i - 1]) * clamp(vis(i) * 1.6); bg.set(head, (e - y + pad - 14) / H); } heads.forEach(h => h.set({ a: head })); body.forEach(({ line, cells }, i) => { const k = clamp(vis(i)); line.set(head * k); cells.forEach(c => c.set({ a: head * k, dy: 10 * (1 - k) })); }); } }; T.set(() => 0, 0); return T;
  }
  // the conclusion of a scene: a sheet with an accent edge
  function take(s, { x = 96, y = 900, width = 1200, size = 34 } = {}) { const t = text(s, { x: x + 34, y: y + 24, width, size, lh: 1.25 }), bg = card({ x, y, w: t.w + 68, h: t.h + 48, r: 18, edge: C.accent, order: 6 }); const it = { x, y, w: t.w + 68, h: t.h + 48, set(a = 1, k = 1) { bg.set(a * k, 1, 14 * (1 - k)); t.set({ a: a * k, dy: 14 * (1 - k) }); } }; it.set(0); return it; }
  // a line from a caption to the thing it names; k - how much of it is drawn. Compute the end once the camera stands still.
  function leader({ color = C.accent, width = 2.5, dot = 7 } = {}) {
    const m = shade('uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, uA * uFade); }', { uC: { value: screen(color) } }), line = add(new THREE.PlaneGeometry(1, 1), m, 9), d = add(new THREE.CircleGeometry(dot, 24), m, 9), ring = add(new THREE.RingGeometry(dot + 3, dot + 5.5, 32), m, 9), all = [line, d, ring]; all.forEach(o => { o.visible = false; });
    return { set(x1, y1, x2, y2, a = 1, k = 1) { const ex = x1 + (x2 - x1) * k, ey = y1 + (y2 - y1) * k; line.position.set((x1 + ex) / 2, -(y1 + ey) / 2, 0); line.scale.set(Math.max(Math.hypot(ex - x1, ey - y1), 0.001), width, 1); line.rotation.z = -Math.atan2(ey - y1, ex - x1); for (const o of [d, ring]) { o.position.set(x2, -y2, 0); o.scale.setScalar(Math.max(clamp((k - 0.85) / 0.15), 0.001)); } m.uniforms.uA.value = a; all.forEach(o => { o.visible = a > 0.001; }); } };
  }
  return { C, items, text, counter, title, lead, big, card, veil, rule, table, take, leader, rise };
}
