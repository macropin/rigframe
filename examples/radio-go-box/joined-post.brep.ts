/**
 * The joined mid-span blade (the box takes two, front and back), as the library builds it: the
 * pair the split doubles, joined back into one part spanning the seam and bored on both
 * columns. See ./go-box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { frame } = goBox;
const { postSize: s, postThin } = frame.params;

export const expected = {
  bounds: { xMin: -s / 2, xMax: (3 * s) / 2, yMin: (s - postThin) / 2, yMax: (s + postThin) / 2, zMin: 0, zMax: frame.postPartHeight(false, frame.dims.postHeight) },
  volume: volumes(goBox).joinedPost,
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'joined-post', kind: 'post' as const, shape: goBox.joinedPost() }];

export default () => goBox.joinedPost();
