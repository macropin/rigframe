/** Three intermediate posts per width edge and two per depth edge: fourteen posts. */
import { frameScene } from './scene.js';

const scene = frameScene({ postsAlongWidth: 3, postsAlongDepth: 2 });
export const { expected, parts } = scene;
export default scene.model;
