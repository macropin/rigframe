/**
 * The stock corner post, as it prints, standing on an end: the outer corner
 * rounded to follow the plate, the inner corner chamfered, and an M5 pilot hole
 * bored into each end. Each end includes the spigot that seats in its plate's rebate.
 */
import { cornerPostProfile, rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe();
const p = frame.params;
const h = frame.postPartHeight(true);

const section = cornerPostProfile(p.postSize, p.cornerInnerChamfer, frame.dims.cornerRound).area();
const bores = 2 * ((Math.PI * p.postHoleDiameter ** 2) / 4) * p.boltEngagement;

export const expected = {
  bounds: { xMin: 0, xMax: p.postSize, yMin: 0, yMax: p.postSize, zMin: 0, zMax: h },
  volume: section * h - bores,
  tolerancePct: 0.01,
};

export const parts = single('post', 'post', () => frame.post());
export default () => frame.post();
