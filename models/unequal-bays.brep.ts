/** Unequal bays: a tall main bay under a short shelf, panelled on the left and back of each. */
import { frameScene } from './scene.js';

const scene = frameScene({
  bayHeights: [130, 50],
  postFastening: 'through',
  showPanels: true,
  panelSeatsInPosts: true,
  panelGrooveDepth: 3,
  grooveLeft: true,
  grooveBack: true,
});
export const { expected, parts } = scene;
export default scene.model;
