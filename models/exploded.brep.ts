/** The stock frame, exploded: the plates lift off the four corner posts. */
import { frameScene } from './scene.js';

const scene = frameScene({}, 45);
export const { expected, parts } = scene;
export default scene.model;
