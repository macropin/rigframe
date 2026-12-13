/** Thin intermediates on every edge, flush with the plate edge, their columns moved out to match. */
import { frameScene } from './scene.js';

const scene = frameScene({ postsAlongWidth: 2, postsAlongDepth: 1, intermediatePostStyle: 'thin' });
export const { expected, parts } = scene;
export default scene.model;
