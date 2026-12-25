// The set of this show: light, materials, small parts. Every scene starts from here, so all of them look like one place.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { envFrom } from '../engine/scene-light.js';
import { make } from '../engine/surfaces.js';

export { THREE, make };
export const group = (parent, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
export const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
export const box = (w, h, d, r = 0.006) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));  // nothing real has a perfectly sharp edge
export const slab = (w, h, d) => new THREE.BoxGeometry(w, h, d);                                                      // walls and floors
export const turned = (profile, n = 48) => new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), n);      // lamps, cups, vases: [[radius, height], ...]

export const wall = () => make('plaster', ['#D9CBB4']), oak = () => make('wood', ['#9A6B42', '#CFA271'], { roughness: 0.45 }), paint = (c, o) => make('enamel', [c, '#8C7A66'], { roughness: 0.35, ...o }), cloth = c => make('cloth', [c]), paper = c => make('paper', [c]);

// A wall w x h standing on y = 0, centred on x = 0, with openings [x, y, w, h] (x of the centre, y of the lower edge). A shade or a view goes behind it.
export function pierced(w, h, d, holes) { const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(p => new THREE.Vector2(...p))); for (const [x, y, a, b] of holes) s.holes.push(new THREE.Path([[x - a / 2, y], [x - a / 2, y + b], [x + a / 2, y + b], [x + a / 2, y]].map(p => new THREE.Vector2(...p)))); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); }
// A frame with bars for such an opening, lower edge at y = 0.
export function windowFrame(parent, w, h, mat, { cols = 2, rows = 2, t = 0.06, d = 0.1 } = {}) { for (const s of [-1, 1]) add(parent, box(t, h, d), mat, s * (w - t) / 2, h / 2, 0); for (const y of [t / 2, h - t / 2]) add(parent, box(w, t, d), mat, 0, y, 0); for (let i = 1; i < cols; i++) add(parent, box(t * 0.6, h, d * 0.6), mat, -w / 2 + w * i / cols, h / 2, 0); for (let i = 1; i < rows; i++) add(parent, box(w, t * 0.6, d * 0.6), mat, 0, h * i / rows, 0); }

// A sun with a soft shadow. s: half the size of the lit area, metres; keep it tight, the shadow map is shared by all of it.
export function sun(scene, color, power, from, to, s) {
  const l = new THREE.DirectionalLight(color, power); l.position.set(...from); l.target.position.set(...to); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 24 }); Object.assign(l.shadow, { bias: -0.0004, normalBias: 0.012, radius: 4, blurSamples: 12 }); scene.add(l, l.target); return l;
}
// What metal and varnish see around them: the light cards of this place, not a stock studio.
const card = (w, h, p, c) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); o.position.set(...p); o.lookAt(0, 1, 0); return o; };
export const around = (renderer, warm = 1) => envFrom(renderer, [card(5, 4, [-4, 4, 5], [2.4, 2.3 * warm, 2.2 * warm]), card(3, 5, [6, 2, 3], [1, 1.1, 1.25]), card(7, 2, [0, 7, 0], [1.4, 1.4, 1.4])], { bg: '#75695c' });
// A soft dark spot where a small thing stands: contact with the floor without another lamp.
let spot; export function touch(parent, w, d, x = 0, y = 0.003, z = 0) {
  if (!spot) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; const q = g.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, 'rgba(30,16,8,.8)'); q.addColorStop(0.5, 'rgba(30,16,8,.42)'); q.addColorStop(1, 'rgba(30,16,8,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); spot = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), spot); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); parent.add(o); return o;
}
// A lamp that can be switched: set(0..1). The light itself stays visible, so switching builds no shader.
export function lamp(scene, x, y, z, { shade = '#2F5E57', color = '#FFD9A0', power = 4.2, cord = 1.4, reach = 7 } = {}) {
  const bulb = new THREE.MeshBasicMaterial(), l = new THREE.PointLight(color, 0, reach, 1.6); add(scene, turned([[0.02, 0.17], [0.05, 0.16], [0.2, 0], [0.19, 0], [0.045, 0.15], [0.02, 0.155]]), paint(shade, { side: THREE.DoubleSide }), x, y, z); add(scene, slab(0.012, cord, 0.012), paint('#33383D'), x, y + 0.16 + cord / 2, z); add(scene, new THREE.SphereGeometry(0.055, 24, 16), bulb, x, y + 0.01, z).castShadow = false; l.position.set(x, y - 0.12, z); scene.add(l);
  return { set(k) { bulb.color.setRGB(0.045 + 5 * k, 0.043 + 3.8 * k, 0.04 + 2.2 * k); l.intensity = power * k; } };
}
