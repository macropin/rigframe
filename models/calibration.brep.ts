/**
 * The calibration frame, exploded: a whole frame in miniature, to print and bolt together
 * before a full-size one. Its config sets a size and turns on a dovetailed split and a
 * panel; every other dimension and every fit is the default, so what is felt on it is what
 * the stock frame has.
 *
 *   make export CONFIG=models/calibration.json
 */
import type { RigframeParams } from '../src/index.js';
import config from './calibration.json' with { type: 'json' };
import { frameScene } from './scene.js';

export const calibration = config as Partial<RigframeParams>;

const scene = frameScene(calibration, 20);
export const { expected, parts } = scene;
export default scene.model;
