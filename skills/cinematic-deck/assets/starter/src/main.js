import { createShow } from '../engine/show-engine.js';
import { createDesk } from '../engine/show-desk.js';
import about from './about.mjs';
import { NOTES } from '#notes'; // an empty object in the public copy
import { SCENES, SHOW } from './show.js';

(async () => {
  await Promise.all([...document.fonts].map(f => f.load())); // text is drawn on canvases: the fonts must be there first
  const show = window.__deck = createShow({ canvas: document.getElementById('stage'), scenes: SCENES, notes: NOTES, ...SHOW });
  const desk = createDesk(show, { lang: about.lang });
  await show.start({ progress: desk.progress }); desk.ready(); window.ready = true;
})().catch(e => { console.error(e); window.bootError = String(e.stack || e); const l = document.querySelector('#loader p'); if (l) l.textContent = window.bootError.split('\n')[0]; });
