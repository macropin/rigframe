/** Three levels, exploded: four plates and three tiers of posts on one rod per column. */
import { frameScene } from './scene.js';

const scene = frameScene({ levels: 3, postFastening: 'through', boxHeight: 300 }, 45);
export const { expected, parts } = scene;
export default scene.model;
