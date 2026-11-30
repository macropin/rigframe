/** Thin blade intermediates with flared feet, and the matching thin L corners. */
import { frameScene } from './scene.js';

const scene = frameScene({ postsAlongWidth: 2, postsAlongDepth: 1, intermediatePostStyle: 'thin' });
export const { expected, parts } = scene;
export default scene.model;
