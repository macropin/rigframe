/** The stock frame, assembled: two rounded-corner plates on four bolted corner posts. */
import { frameScene } from './scene.js';

const scene = frameScene({});
export const { expected, parts } = scene;
export default scene.model;
