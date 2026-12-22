/** The captured-nut top plate of a pass-through frame: a hex nut pocket at each column, its roof bridged as it prints turned over. */
import { rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe({ postFastening: 'through' });
const p = frame.params;

export const expected = {
  bounds: { xMin: 0, xMax: p.boxWidth, yMin: 0, yMax: p.boxDepth, zMin: 0, zMax: p.plateThickness },
  tolerancePct: 0.01,
};

export const parts = single('top-plate', 'plate', () => frame.plate('top'));
export default () => frame.plate('top');
