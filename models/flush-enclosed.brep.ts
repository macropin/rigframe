/** Fully enclosed: a wall panel on every edge, seated in full grooves in the posts and plates. */
import { frameScene } from './scene.js';

const scene = frameScene({
  showPanels: true,
  panelSeatsInPosts: true,
  grooveFront: true,
  grooveBack: true,
  grooveLeft: true,
  grooveRight: true,
});
export const { expected, parts } = scene;
export default scene.model;
