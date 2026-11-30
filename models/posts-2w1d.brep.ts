/** Two intermediate posts per width edge and one per depth edge: ten posts. */
import { frameScene } from './scene.js';

const scene = frameScene({ postsAlongWidth: 2, postsAlongDepth: 1 });
export const { expected, parts } = scene;
export default scene.model;
