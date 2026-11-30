/** Two bays: a middle shelf plate, with wall panels on the left and back of each bay. */
import { frameScene } from './scene.js';

const scene = frameScene({
  levels: 2,
  postFastening: 'through',
  boxHeight: 240,
  showPanels: true,
  panelSeatsInPosts: true,
  panelGrooveDepth: 3,
  grooveLeft: true,
  grooveBack: true,
});
export const { expected, parts } = scene;
export default scene.model;
