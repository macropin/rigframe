/** Pass-through fastening, exploded: each post bored end to end for one tie-rod per column. */
import { frameScene } from './scene.js';

const scene = frameScene({ postFastening: 'through' }, 60);
export const { expected, parts } = scene;
export default scene.model;
