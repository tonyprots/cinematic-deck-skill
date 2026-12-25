// A workday, then a week at a time. Return to the same manuscript in the wide shot.
import { THREE, group, add, box, oak, sun, around } from '../kit.js';
import { mergeStatic } from '../../engine/scene-light.js';
import { rail, aim, glide, onScreen, part, smooth } from '../../engine/show-camera.js';
import { props, manuscript, pagesPerDay, daysPerWeek, weeks, weekly, total, bindAt } from './manuscript.js';

const claim = `${pagesPerDay} pages each weekday`;
export const desk = {
  id: 'desk', title: claim, enter: 'dive', look: { dof: 3, focus: 1.35, range: 1.3, aoRadius: 0.12, bloom: 0.1 },
  beats: [{ dur: 1.2 }, { dur: 2.4 }, { dur: bindAt + 1.7, click: true }],
  build({ renderer, title, table, card, big, text, leader, rise }) {
    const scene = new THREE.Scene(), root = group(scene), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 20);
    scene.background = new THREE.Color('#CDBB9F');
    scene.environment = around(renderer);
    scene.environmentIntensity = 0.55;
    for (let i = 0; i < 9; i++) add(root, box(5, 0.06, 0.262, 0.004), oak(), (i % 2) * 0.3, -0.03, 0.7 - i * 0.264);
    const mark = props(root);
    mergeStatic(root);
    const write = manuscript(scene), light = sun(scene, '#FFE6C4', 3.2, [2.4, 2.6, 1.4], [0, 0, -0.1], 1.4);
    const way = rail([{ pos: [0.1, 0.62, 1.0], look: [0.04, 0.02, -0.08] }, { pos: [0.0, 0.82, 1.22], look: [0.02, 0.07, -0.13] }]);
    const head = title(claim, { x: 1110, ax: 0.5, size: 54 });
    const sums = table({ x: 96, y: 645, cols: [{ w: 195 }, { w: 165, align: 'right' }],
      rows: [['One day', `${pagesPerDay} pages`], [`${daysPerWeek} weekdays`, `${weekly} pages`]] });
    const sheet = card({ x: 1420, y: 660, w: 390, h: 278 }), n = big(String(total), { x: 1456, y: 672 }),
      what = text(`pages in ${weeks} weeks`, { x: 1460, y: 850, size: 30 }), line = leader();
    return { scene, camera, update(s) {
      const day = s.at(1), time = s.at(2), done = part(time, bindAt, 0.68, smooth);
      mark(write(day, time));
      light.position.x = 2.4 - 4.1 * part(time, 0, bindAt, smooth);
      aim(camera, way.at(glide(s.t / 5)), s, { sway: 0, follow: 0 });
      head.set();
      sums.set(i => i ? part(time, 1, 0.4) : part(day, 0.6, 0.5), part(day, 0.5, 0.45));
      sheet.set(done);
      rise(n, time, bindAt + 0.3);
      rise(what, time, bindAt + 0.5);
      const [x, y] = onScreen(camera, [0.17, 0.125, 0.07]);
      line.set(1420, 760, x, y, done, part(time, bindAt + 0.4, 0.6));
    } };
  },
};
