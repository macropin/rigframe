/**
 * The corner post (the lid takes four), at the lid's bay height: rounded outside, its inner
 * corner chamfered away, bored end to end for the column bolt, a spigot at each end. See ./go-
 * box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { frame } = goBox;
const s = frame.params.postSize;

export const expected = {
  bounds: { xMin: 0, xMax: s, yMin: 0, yMax: s, zMin: 0, zMax: frame.postPartHeight(true, goBox.lidPostHeight) },
  volume: volumes(goBox).lidPost,
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'lid-post', kind: 'post' as const, shape: goBox.lidPost() }];

export default () => goBox.lidPost();
