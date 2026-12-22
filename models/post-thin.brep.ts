/** A thin post, as on a front or back edge: `postThin` deep, its column in its middle. */
import { rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe({ postsAlongWidth: 1, intermediatePostStyle: 'thin' });
const p = frame.params;
const s = p.postSize;

export const expected = {
  bounds: { xMin: 0, xMax: s, yMin: (s - p.postThin) / 2, yMax: (s + p.postThin) / 2, zMin: 0, zMax: frame.postPartHeight(false) },
  tolerancePct: 0.01,
};

export const parts = single('thin-post', 'post', () => frame.thinPost());
export default () => frame.thinPost();
