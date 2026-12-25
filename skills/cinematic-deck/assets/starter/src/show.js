// The list of scenes in order, and what they share.
import { morning, evening } from './scenes/room.js';
import { desk } from './scenes/desk.js';

export const SHOW = {
  colors: { plaster: '#DDD0BA', brick: '#8E4B36', wood: '#8A6038' }, // of the walls and floors that pass between scenes: take them from the set
  // fonts: { text: '"Name", sans-serif', display: '"Name", serif', weight: 500, bold: 700, titleWeight: 700 },
  look: { vignette: 0.18 },                                           // over LOOK in engine/show-look.js, for every scene
};
export const SCENES = [morning, desk, evening];
