/** Intermediate posts on every edge, panels seated left, right and back, the front left open. */
import { frameScene } from './scene.js';

const scene = frameScene({
  postsAlongWidth: 2,
  postsAlongDepth: 1,
  panelSeatsInPosts: true,
  showPanels: true,
  grooveLeft: true,
  grooveRight: true,
  grooveBack: true,
});
export const { expected, parts } = scene;
export default scene.model;
