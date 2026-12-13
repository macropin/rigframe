/** The room inside a box of thin intermediates, panelled, its lid off: the largest payload that clears the posts. */
import { intoTheBox, roomScene } from './scene.js';

const scene = roomScene({ intermediatePostStyle: 'thin' });
export const { expected, parts } = scene;
export const view = intoTheBox;
export default scene.model;
