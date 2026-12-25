// The table of the first scene, close up: three sheets a day, and what they add up to.
import { THREE, group, add, box, slab, turned, oak, paint, paper, make, sun, around, touch } from '../kit.js';
import { mergeStatic } from '../../engine/scene-light.js';
import { rail, aim, glide, onScreen, part, smooth, mix } from '../../engine/show-camera.js';

export const desk = {
  id: 'desk', title: 'Three pages a day', enter: 'dive', look: { dof: 5, focus: 1.35, range: 1.3, aoRadius: 0.12, bloom: 0.1 },
  beats: [{ dur: 1.2 }, { dur: 2.4 }, { dur: 1.8, click: true }],
  build({ renderer, title, table, card, big, text, leader, rise, C }) {
    const scene = new THREE.Scene(), root = group(scene), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 20); scene.background = new THREE.Color('#CDBB9F'); scene.environment = around(renderer); scene.environmentIntensity = 0.55;
    for (let i = 0; i < 9; i++) add(root, box(5, 0.06, 0.262, 0.004), oak(), (i % 2) * 0.3, -0.03, 0.7 - i * 0.264);
    add(root, turned([[0.001, 0], [0.036, 0], [0.041, 0.01], [0.043, 0.1], [0.04, 0.1], [0.038, 0.012], [0.001, 0.012]]), paint('#D9573B', { roughness: 0.2, side: THREE.DoubleSide }), 0.62, 0, -0.34); add(root, new THREE.CircleGeometry(0.0385, 40), paint('#2A1710', { roughness: 0.05 }), 0.62, 0.084, -0.34, -Math.PI / 2); add(root, new THREE.TorusGeometry(0.026, 0.006, 12, 32, Math.PI), paint('#D9573B', { roughness: 0.2, side: THREE.DoubleSide }), 0.66, 0.052, -0.34, 0, 0, -Math.PI / 2); touch(root, 0.16, 0.16, 0.62, 0.001, -0.34);
    add(root, turned([[0.001, 0], [0.1, 0], [0.1, 0.012], [0.09, 0.022], [0.012, 0.03], [0.011, 0.42], [0.001, 0.42]]), make('brass'), -0.2, 0, -0.42); add(root, turned([[0.03, 0.15], [0.06, 0.14], [0.15, 0], [0.142, 0], [0.055, 0.13], [0.03, 0.14]]), paint('#2F5E57', { side: THREE.DoubleSide }), -0.2, 0.36, -0.42);
    const pen = group(root, -0.19, 0.007, 0.1, 1.1); add(pen, new THREE.CapsuleGeometry(0.0062, 0.12, 6, 20), paint('#27313C', { roughness: 0.2 }), 0, 0, 0, 0, 0, Math.PI / 2); add(pen, new THREE.CylinderGeometry(0.0064, 0.0064, 0.006, 20), make('brass'), 0.012, 0, 0, 0, 0, Math.PI / 2); mergeStatic(root);
    const ink = paint('#4A4F58', { roughness: 0.9 }), sheets = [0, 1, 2].map(i => { const g = group(scene); add(g, box(0.21, 0.0012, 0.297, 0.0005), paper('#F6F0E2')); for (let k = 0; k < 10; k++) add(g, slab(k % 4 === 3 ? 0.09 : 0.155, 0.0002, 0.0035), ink, k % 4 === 3 ? -0.0325 : 0, 0.0008, -0.11 + k * 0.024).castShadow = false; add(g, slab(0.07, 0.0002, 0.007), paint('#A8431C'), -0.0425, 0.0008, -0.128); return g; });
    sun(scene, '#FFE6C4', 3.2, [2.4, 2.6, 1.4], [0, 0, -0.1], 1.4); const way = rail([{ pos: [0.1, 0.62, 1.0], look: [-0.02, 0.02, -0.08] }, { pos: [0.0, 0.82, 1.22], look: [-0.1, 0.07, -0.13] }]);
    const head = title('Three pages a day'), sums = table({ x: 96, y: 610, cols: [{ w: 190 }, { w: 200, align: 'right' }], rows: [['A day', '3 pages'], ['A week', '15 pages'], ['A month', '66 pages']] }), sheet = card({ x: 1390, y: 610, w: 410, h: 300 }), n = big('200', { x: 1426, y: 628 }), what = text('pages in a quarter:\na book of your own', { x: 1430, y: 800, size: 30 }), line = leader();
    return { scene, camera, update(s) {
      sheets.forEach((g, i) => { const k = part(s.at(1), 0.2 + i * 0.6, 0.8); g.position.set(mix(1.6, 0.02 + i * 0.012, k), 0.002 + i * 0.0016, mix(0.35, 0.03 - i * 0.012, k)); g.rotation.y = mix(-0.8, [0.05, -0.06, 0.03][i], k); });
      aim(camera, way.at(glide(s.t / 5)), s, { sway: 0.0012, follow: 0.01 }); rise(head, s.at(0), 0.4); sums.set(i => smooth((s.at(1) - 0.5 - i * 0.6) / 0.5), part(s.at(1), 0.3, 0.5));
      sheet.set(part(s.at(2), 0, 0.4)); rise(n, s.at(2), 0.1); rise(what, s.at(2), 0.35); const [x, y] = onScreen(camera, [0.13, 0.006, 0.06]); line.set(1390, 720, x, y, smooth((s.at(2) - 0.2) / 0.3), part(s.at(2), 0.3, 0.7)); // from the number to the stack
    } };
  },
};
