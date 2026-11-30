/** A thin blade post, as on a front or back edge: a flared foot at each end. */
import { rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe({ postsAlongWidth: 1, intermediatePostStyle: 'thin' });
const p = frame.params;
const s = p.postSize;
const h = frame.dims.postHeight;

export const expected = {
  bounds: {
    xMin: -p.footFlare,
    xMax: s + p.footFlare,
    yMin: (s - p.postThin) / 2,
    yMax: (s + p.postThin) / 2,
    zMin: 0,
    zMax: h,
  },
  tolerancePct: 0.01,
};

export const parts = single('blade-post', 'post', () => frame.thinPost());
export default () => frame.thinPost();
