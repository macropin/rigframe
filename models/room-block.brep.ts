/** The room inside a box of block intermediates, panelled, its lid off: the largest payload that clears the posts. */
import { intoTheBox, roomScene } from './scene.js';

const scene = roomScene({ intermediatePostStyle: 'block' });
export const { expected, parts } = scene;
export const view = intoTheBox;
export default scene.model;
