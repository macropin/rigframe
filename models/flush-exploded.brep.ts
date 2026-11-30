/** The enclosed frame exploded without its panels, showing the grooves cut in the posts. */
import { frameScene } from './scene.js';

const scene = frameScene(
  { panelSeatsInPosts: true, grooveFront: true, grooveBack: true, grooveLeft: true, grooveRight: true },
  55,
);
export const { expected, parts } = scene;
export default scene.model;
