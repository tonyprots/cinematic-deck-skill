// The same desk in the room and in close-up. Positions are metres from the centre of its top.
import { THREE, group, add, box, slab, turned, make, paint, paper, cloth, touch } from '../kit.js';
import { mergeStatic } from '../../engine/scene-light.js';
import { part, mix, smooth } from '../../engine/show-camera.js';

export const pagesPerDay = 3, daysPerWeek = 5, weeks = 13;
export const weekly = pagesPerDay * daysPerWeek, total = weekly * weeks;
const layer = 0.009, firstDrop = 0.6, weekStep = 0.23, dropTime = 0.48;
export const bindAt = firstDrop + (weeks - 1) * weekStep + dropTime + 0.07;

// April through June 2024 span exactly thirteen Monday-to-Sunday weeks.
function calendar(parent) {
  const stand = group(parent, -0.065, 0, -0.23, 0.06);
  const board = group(stand, 0, 0.09, 0);
  board.rotation.x = -0.42;
  add(board, box(0.235, 0.18, 0.01, 0.004), paint('#213B35'));
  add(stand, slab(0.22, 0.006, 0.085), paint('#213B35'), 0, 0.003, 0);
  for (const x of [-0.08, -0.04, 0, 0.04, 0.08])
    add(board, new THREE.TorusGeometry(0.011, 0.002, 8, 24), make('brass'), x, 0.086, 0, 0, Math.PI / 2);
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = 448;
  canvas.height = 336;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const leaf = add(board, new THREE.PlaneGeometry(0.224, 0.168), new THREE.MeshStandardMaterial({ map }), 0, 0, 0.006);
  leaf.castShadow = false;
  let painted;
  return completed => {
    if (completed === painted) return;
    painted = completed;
    const elapsed = completed * 7, index = elapsed > 61 ? 2 : elapsed > 30 ? 1 : 0,
      first = [0, 30, 61][index], count = [30, 31, 30][index];
    ctx.fillStyle = '#FFF9E5';
    ctx.fillRect(0, 0, 448, 336);
    ctx.fillStyle = ['#AD3920', '#26625B', '#903222'][index];
    ctx.fillRect(0, 0, 448, 76);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    ctx.font = 'bold 50px system-ui';
    ctx.fillText('0' + (index + 4), 224, 60);
    ctx.font = 'bold 30px system-ui';
    for (let d = 0; d < count; d++) {
      const cell = first % 7 + d, col = cell % 7, x = 38 + 62 * col, y = 110 + 48 * Math.floor(cell / 7);
      ctx.fillStyle = col < daysPerWeek ? '#28282A' : '#A7A093';
      ctx.fillText(d + 1, x, y + 10);
      if (first + d < elapsed && col < daysPerWeek) {
        ctx.strokeStyle = '#AB341A';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x - 19, y + 14);
        ctx.lineTo(x + 19, y - 14);
        ctx.stroke();
      }
    }
    map.needsUpdate = true;
  };
}

export function props(parent) {
  const mug = group(parent, 0.41, 0, -0.15), red = paint('#C74B32', { roughness: 0.2, side: THREE.DoubleSide });
  add(mug, turned([[0.001, 0], [0.045, 0], [0.05, 0.012], [0.052, 0.117], [0.048, 0.117], [0.045, 0.012], [0.001, 0.012]]), red);
  add(mug, new THREE.CircleGeometry(0.047, 40), paint('#2A1710', { roughness: 0.05 }), 0, 0.098, 0, -Math.PI / 2);
  add(mug, new THREE.TorusGeometry(0.033, 0.007, 12, 32, Math.PI), red, 0.048, 0.062, 0, 0, 0, -Math.PI / 2);
  touch(parent, 0.18, 0.18, 0.41, 0.001, -0.15);

  const lamp = group(parent, -0.33, 0, -0.16);
  add(lamp, turned([[0.001, 0], [0.1, 0], [0.1, 0.012], [0.09, 0.022], [0.012, 0.03], [0.011, 0.42], [0.001, 0.42]]), make('brass'));
  add(lamp, turned([[0.03, 0.15], [0.06, 0.14], [0.15, 0], [0.142, 0], [0.055, 0.13], [0.03, 0.14]]), paint('#2F5E57', { side: THREE.DoubleSide }), 0, 0.36, 0);
  const pen = group(parent, -0.17, 0.007, 0.10, 1.1);
  add(pen, new THREE.CapsuleGeometry(0.0062, 0.12, 6, 20), paint('#27313C', { roughness: 0.2 }), 0, 0, 0, 0, 0, Math.PI / 2);
  add(pen, new THREE.CylinderGeometry(0.0064, 0.0064, 0.006, 20), make('brass'), 0.012, 0, 0, 0, 0, Math.PI / 2);
  return calendar(parent);
}

export function manuscript(parent) {
  const root = group(parent, 0.08, 0, 0.04, -0.09), ink = paint('#4A4F58'), red = paint('#AF4521'),
    stock = paper('#FFF3D9'), green = cloth('#175449'), gold = make('brass');
  const pages = Array.from({ length: pagesPerDay }, (_, i) => {
    const page = group(root);
    page.name = 'page-' + i;
    add(page, slab(0.21, 0.0008, 0.297), stock);
    for (let k = 0; k < 10; k++) {
      const short = k % 4 === 3;
      add(page, slab(short ? 0.09 : 0.155, 0.0001, 0.0035), ink, short ? -0.0325 : 0, 0.0005, -0.11 + k * 0.024).castShadow = false;
    }
    add(page, slab(0.07, 0.0001, 0.007), red, -0.0425, 0.0005, -0.128);
    mergeStatic(page);
    return page;
  });
  // Each divider closes one writing week. The first includes the three loose pages.
  const packets = Array.from({ length: weeks }, (_, i) => {
    const stack = group(root), h = layer - (i ? 0 : pagesPerDay * 0.001);
    add(stack, slab(0.21, h - 0.001, 0.297), stock, 0, -h / 2 - 0.0005, 0);
    add(stack, slab(0.214, 0.001, 0.30), paper('#D7AF77'), 0, -0.0005, 0);
    add(stack, slab(0.034, 0.001, 0.016), i % 2 ? green : red, 0.069 - i % 5 * 0.035, -0.0005, 0.157);
    return stack;
  });
  const cover = group(root), height = weeks * layer;
  add(cover, box(0.225, 0.006, 0.315, 0.002), green, 0, 0.003, 0);
  add(cover, box(0.009, height, 0.315, 0.003), green, -0.109, -height / 2, 0);
  for (const z of [-0.07, -0.059, 0.109]) add(cover, slab(0.154, 0.0004, 0.003), gold, 0, 0.0062, z);
  add(cover, slab(0.04, 0.0004, 0.04), gold, 0, 0.0062, 0.015, 0, Math.PI / 4);
  mergeStatic(cover);
  return (day, time) => {
    pages.forEach((page, i) => {
      const k = part(day, 0.2 + i * 0.6, 0.8), loose = 1 - part(time, 0, 0.4);
      page.position.set(mix(1.6, 0.009 * i * loose, k), 0.0005 + i * 0.001, mix(0.35, -0.012 * i * loose, k));
      page.rotation.y = mix(-0.8, 0.05 * Math.cos(i * 3) * loose, k);
      page.visible = k > 0;
    });
    let completed = 0;
    packets.forEach((stack, i) => {
      const k = part(time, firstDrop + i * weekStep, dropTime, smooth);
      if (k === 1) completed++;
      stack.visible = k > 0;
      stack.position.set((1 - k) * 1.15, (i + 1) * layer + (1 - k) * 0.21, 0);
      stack.rotation.y = (1 - k) * 0.26;
    });
    const close = part(time, bindAt, 0.68, smooth);
    cover.visible = close > 0;
    cover.position.y = height + (1 - close) * 0.48;
    return completed;
  };
}
