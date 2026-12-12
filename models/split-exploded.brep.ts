/** A split frame, exploded: every plate in two sub-plates, the mid-span post joined across the seam. */
import { frameScene } from './scene.js';

const scene = frameScene({ postsAlongWidth: 1, splitWidths: [1] }, 45);
export const { expected, parts } = scene;
export default scene.model;
