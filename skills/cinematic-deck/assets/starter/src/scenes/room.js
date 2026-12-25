// One room, two scenes: the first morning and the last evening of a writing project.
import { THREE, group, add, box, slab, turned, wall, oak, paint, cloth, paper, make, sun, around, touch, lamp } from '../kit.js';
import { mergeStatic } from '../../engine/scene-light.js';
import { figure } from '../../engine/figure.js';
import { LOOKS } from '../../engine/wardrobe.js';
import { rail, aim, glide, inOut, smooth, part, mix, clamp, walked } from '../../engine/show-camera.js';
import { props, manuscript, weeks, total } from './manuscript.js';

const Z = -2.5; // the back wall
function furnish(scene, finished = false) {
  const root = group(scene), w = wall(), wood = oak();
  add(root, slab(13, 0.1, 9), make('wood', ['#7C5334', '#A9784C'], { roughness: 0.4 }), 0, -0.05, -1); for (let i = 0; i < 27; i++) add(root, slab(13, 0.0015, 0.006), make('wood', ['#3A2618', '#4A3120']), 0, 0.0006, -2.4 + i * 0.24);
  add(root, slab(4.1, 3.6, 0.16), w, -4.45, 1.8, Z); add(root, slab(7.6, 3.6, 0.16), w, 2.4, 1.8, Z); add(root, slab(1, 1.45, 0.16), w, -1.9, 2.875, Z); for (const [x, l] of [[-4.45, 4.1], [2.4, 7.6]]) add(root, box(l, 0.12, 0.03, 0.008), wood, x, 0.06, Z + 0.09);
  for (const s of [-1, 1]) add(root, box(0.09, 2.19, 0.22, 0.01), wood, -1.9 + s * 0.5, 1.095, Z); add(root, box(1.09, 0.09, 0.22, 0.01), wood, -1.9, 2.18, Z);
  // table, shelf with books, chair
  const top = 0.735; for (const z of [-2.19, -1.95, -1.71]) add(root, box(1.7, 0.05, 0.235, 0.01), wood, 1.55, top, z); for (const x of [0.8, 2.3]) for (const z of [-2.2, -1.7]) add(root, box(0.06, 0.71, 0.06), wood, x, 0.355, z); for (const z of [-2.2, -1.7]) add(root, box(1.44, 0.09, 0.03), wood, 1.55, 0.66, z); touch(root, 2.2, 1.1, 1.55, 0.003, -1.95);
  add(root, box(1.5, 0.04, 0.26, 0.01), wood, 1.5, 1.53, -2.28); for (const x of [0.95, 2.05]) add(root, box(0.03, 0.16, 0.2), paint('#33383D'), x, 1.43, -2.3); const tones = ['#B4552F', '#3F7D74', '#E0A93F', '#46505F', '#8C3F35', '#D9CDB8']; for (let i = 0; i < 13; i++) { const h = 0.2 + (i * 5 % 4) * 0.02, lean = i === 12 ? -0.16 : 0; add(root, box(0.036 + (i * 7 % 3) * 0.011, h, 0.17, 0.006), cloth(tones[(i * 5) % 6]), 1.42 + i * 0.052 + (lean ? 0.03 : 0), 1.552 + h / 2, -2.28, 0, 0, lean); }
  const chair = group(root, 0.35, 0, -1.5, 0.9); add(chair, box(0.4, 0.035, 0.4, 0.012), wood, 0, 0.45, 0); for (const x of [-0.17, 0.17]) { for (const z of [-0.17, 0.17]) add(chair, box(0.035, 0.44, 0.035), wood, x, 0.22, z); add(chair, box(0.035, 0.44, 0.03), wood, x, 0.68, -0.18, -0.08); } for (const y of [0.62, 0.74, 0.86]) add(chair, box(0.36, 0.07, 0.018, 0.006), wood, 0, y, -0.18 - (y - 0.62) * 0.08); touch(root, 0.75, 0.75, 0.35, 0.003, -1.5);
  const desktop = group(scene, 1.55, top + 0.025, -1.95);
  const mark = props(desktop);
  mark(finished ? weeks : 0);
  mergeStatic(desktop);
  if (finished) {
    manuscript(desktop)(30, 30);
    const glow = new THREE.PointLight('#FFD594', 0.6, 1.05, 2);
    glow.position.set(-0.33, 0.32, -0.16);
    desktop.add(glow);
  }
  // a vase with dry branches, a framed print, a rug, a switch
  add(root, turned([[0.001, 0], [0.13, 0], [0.19, 0.12], [0.2, 0.26], [0.1, 0.42], [0.09, 0.47], [0.1, 0.49], [0.085, 0.49], [0.08, 0.44], [0.001, 0.4]]), paint('#C4663F', { roughness: 0.6 }), 3.0, 0, -2.0); touch(root, 0.7, 0.7, 3.0, 0.003, -2.0); for (let i = 0; i < 9; i++) { const a = i * 2.4, c = new THREE.CatmullRomCurve3([[0, 0, 0], [Math.cos(a) * 0.06, 0.4, Math.sin(a) * 0.05], [Math.cos(a) * 0.24, 0.72 + (i % 3) * 0.1, Math.sin(a) * 0.15], [Math.cos(a + 0.3) * 0.42, 0.9 + (i % 4) * 0.13, Math.sin(a) * 0.2]].map(p => new THREE.Vector3(...p))); add(root, new THREE.TubeGeometry(c, 20, 0.004, 5), oak(), 3.0, 0.35, -2.0); for (let k = 5; k < 13; k++) { const p = c.getPoint(k / 12); add(root, new THREE.SphereGeometry(0.019, 10, 8), cloth(['#E7D3AE', '#D9A86A', '#C98452'][(i + k) % 3]), 3.0 + p.x, 0.35 + p.y, -2.0 + p.z).scale.set(1, 1.5, 1); } }
  add(root, box(0.52, 0.68, 0.03, 0.006), wood, -0.05, 1.75, Z + 0.095); add(root, slab(0.46, 0.62, 0.004), paper('#F1E9DA'), -0.05, 1.75, Z + 0.112); add(root, new THREE.CircleGeometry(0.12, 48), paper('#C4663F'), -0.05, 1.83, Z + 0.1155); add(root, slab(0.34, 0.09, 0.002), paper('#3F6F68'), -0.05, 1.6, Z + 0.1155); add(root, slab(0.34, 0.05, 0.002), paper('#E0A93F'), -0.05, 1.52, Z + 0.1155);
  add(root, turned([[1.05, 0], [1.05, 0.004], [1.02, 0.008], [0.001, 0.008]], 96), cloth('#3F6F68'), 0.1, 0, -0.55).scale.z = 0.72; add(root, new THREE.RingGeometry(0.78, 0.86, 96), cloth('#E4D6BC'), 0.1, 0.0092, -0.55, -Math.PI / 2).scale.y = 0.72;
  add(root, box(0.11, 0.17, 0.03, 0.01), paint('#F3EFE6'), -0.9, 1.3, Z + 0.09); mergeStatic(root);
  const hinge = group(scene, -2.35, 0, Z + 0.05), green = paint('#3F7D74', { chips: 0.4 }); add(hinge, box(0.9, 2.12, 0.05, 0.008), green, 0.45, 1.07, 0); for (const y of [0.55, 1.5]) for (const z of [0.026, -0.026]) add(hinge, box(0.62, y > 1 ? 0.8 : 0.68, 0.02, 0.01), green, 0.45, y, z); const knob = add(hinge, box(0.13, 0.022, 0.022, 0.01), make('brass'), 0.8, 1.03, 0.07);
  const lever = add(scene, box(0.035, 0.065, 0.035, 0.008), paint('#C2432A'), -0.9, 1.3, Z + 0.115);
  return { hinge, knob, lever, lamps: [0.55, 1.6, 2.65].map(x => lamp(scene, x, 2.32, -1.2)) };
}
// The shadow of a window that is not in the picture: a frame between the sun and the wall. The camera does not see it, the shadow map does.
function blind(scene, sunLight) { const g = group(scene), m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); g.position.copy(sunLight.position).lerp(sunLight.target.position, 0.45); g.lookAt(sunLight.position); for (const [w, h, x, y] of [[8, 6, -4.8, 0], [8, 6, 4.8, 0], [1.7, 3, 0, 2.3], [1.7, 3, 0, -2.3], [0.06, 1.7, 0, 0], [1.7, 0.05, 0, 0.22]]) add(g, slab(w, h, 0.04), m, x, y, 0).receiveShadow = false; return g; }

const LENGTH = 2.9, WALK = 3.2;
const wide = { pos: [0.55, 1.5, 4.9], look: [0.4, 1.24, -2], fov: 32 }, near = { pos: [0.3, 1.46, 3.9], look: [0.36, 1.22, -2], fov: 32 };

export const morning = {
  id: 'morning', title: 'A day starts with a switch', night: true, look: { refl: 0.35, dof: 1.6, focus: 6.6, range: 7 },
  beats: [{ dur: 1.4 }, { dur: 1.8, click: true }, { dur: WALK, gap: -0.3 }, { dur: 2.2, full: true }],
  build({ renderer, title, lead, rise, veil }) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 40); scene.background = new THREE.Color('#F0DDB9'); scene.environment = around(renderer);
    const set = furnish(scene), day = sun(scene, '#FFE0AE', 4.2, [-3.6, 3.4, -7.5], [-1, 0, -1], 4.2), front = sun(scene, '#FFE9CC', 2.6, [-4.2, 3.6, 5.2], [0.9, 1.15, -2.4], 3.2); blind(scene, front);
    const who = figure({ ...LOOKS[4] }), feet = touch(scene, 0.78, 0.8); scene.add(who.root); const path = new THREE.CatmullRomCurve3([[-1.9, -4], [-1.9, -2.4], [-1.7, -1.7], [-1.25, -1.93]].map(([x, z]) => new THREE.Vector3(x, 0, z))), way = rail([wide, near]);
    const shade = veil({ side: 'top', size: 0.44, a: 0.86 }), head = title('A day starts with _a switch_'), sub = lead('One small move, and the rest of the room follows', { color: '#FFFFFF' });
    return { scene, camera, dive: [1330, 620], update(s) {
      const open = s.at(1) - 0.3; set.knob.rotation.z = -0.6 * smooth(open / 0.15) * (1 - smooth((open - 0.5) / 0.2)); set.hinge.rotation.y = -1.75 * smooth((open - 0.12) / 1.1);
      const go = walked(s.at(2), LENGTH, WALK), k = go / LENGTH, p = path.getPointAt(k), d = path.getTangentAt(Math.min(0.999, k)), t = s.at(3), turn = smooth((s.at(2) - WALK + 0.75) / 0.75), press = smooth((t - 0.15) / 0.42) * (1 - smooth((t - 1.05) / 0.5));
      who.root.visible = feet.visible = s.at(1) > 0.4; who.root.position.copy(p); feet.position.set(p.x, 0.004, p.z); who.root.rotation.y = mix(Math.atan2(d.x, d.z), Math.PI - 0.35, turn) - smooth((t - 1.3) / 0.6) * 2.5; who.pose({ t: s.t, walk: go / 0.6 * Math.PI, swing: clamp(s.at(2) / 0.3) * smooth((WALK - s.at(2)) / 0.45) * 0.75, reach: { r: [-0.9, 1.3, Z + 0.2, press] }, hands: { r: press > 0.3 ? 'point' : 'rest' } }); // the palm stops a finger's length before the switch
      set.lever.rotation.x = t > 0.6 ? 0.5 : -0.5; let on = 0; set.lamps.forEach((l, i) => { const a = smooth((t - 0.7 - i * 0.28) / 0.27); l.set(a); on += a / 3; }); scene.environmentIntensity = 0.4 + 0.12 * on;
      // Start the push with the door, even if the speaker waits on the opening title.
      aim(camera, way.at(glide(s.at(1) / 6.2)), s); shade.set(1); rise(head, s.at(0), 0.3); rise(sub, t, 0.9);
    } };
  },
};

export const evening = {
  id: 'evening', title: `After ${weeks} weeks`, enter: 'back', night: true, look: { refl: 0.55, dof: 1.6, focus: 6.6, range: 7, bloom: 0.22, shadows: [0.004, 0.006, 0.016] },
  beats: [{ dur: 2.4 }, { dur: 1.6, click: true }], still: true,
  build({ renderer, title, take, rise, veil }) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 40); scene.background = new THREE.Color('#10192B'); scene.environment = around(renderer, 0.8);
    const set = furnish(scene, true); sun(scene, '#8FB0E8', 0.8, [-3.6, 3.4, -7.5], [-1, 0, -1], 4.2); set.hinge.rotation.y = -1.1; set.lever.rotation.x = 0.5; const way = rail([near, wide]), dark = veil({ side: 'top', size: 0.34, a: 0.6 }), head = title(`After ${weeks} weeks`), end = take(`The first draft is ready. *${total} pages.*`, { y: 900 });
    return { scene, camera, update(s) { set.lamps.forEach((l, i) => l.set(1 - (i === 1 ? 0 : 0.86 * smooth((s.at(0) - 1.1 - i * 0.2) / 0.38)))); scene.environmentIntensity = 0.17; aim(camera, way.at(inOut(s.at(0) / 2.4)), s, { sway: 0 }); dark.set(1); rise(head, s.at(0), 0.25); end.set(part(s.at(1), 0.1, 0.6)); } };
  },
};
