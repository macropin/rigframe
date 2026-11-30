/** A thin corner post: two blade-thick legs butted into an L, inset into the blades' plane. */
import { rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe({ cornerPostStyle: 'thin' });
const p = frame.params;
const off = (p.postSize - p.postThin) / 2;

export const expected = {
  bounds: { xMin: off, xMax: p.postSize, yMin: off, yMax: p.postSize, zMin: 0, zMax: frame.dims.postHeight },
  tolerancePct: 0.01,
};

export const parts = single('corner-post', 'post', () => frame.post());
export default () => frame.post();
