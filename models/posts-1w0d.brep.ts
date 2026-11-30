/** One intermediate post on each width edge: six posts. */
import { frameScene } from './scene.js';

const scene = frameScene({ postsAlongWidth: 1 });
export const { expected, parts } = scene;
export default scene.model;
