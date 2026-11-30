/**
 * The corner post (the box takes four), as the library builds it: rounded outside, its inner
 * corner chamfered away, bored end to end for the column bolt, a spigot at each end. See ./go-
 * box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { frame } = goBox;
const s = frame.params.postSize;

export const expected = {
  bounds: { xMin: 0, xMax: s, yMin: 0, yMax: s, zMin: 0, zMax: frame.postPartHeight(true, frame.dims.postHeight) },
  volume: volumes(goBox).post,
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'post', kind: 'post' as const, shape: goBox.post() }];

export default () => goBox.post();
