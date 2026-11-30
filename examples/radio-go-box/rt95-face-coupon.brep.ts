/**
 * The RT95's face coupon: the deck's RT95 cuts alone, in a slab of the deck's thickness — its
 * window on the head's traced outline, its counterbored ears, and its ring's pocket in the
 * underside. Print it face down, as the deck prints, and fit the head and its ring before
 * printing a whole deck. See ./go-box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const [x, y] = goBox.rt95FaceCouponSize;

export const expected = {
  bounds: { xMin: -x / 2, xMax: x / 2, yMin: -y / 2, yMax: y / 2, zMin: 0, zMax: goBox.frame.params.plateThickness },
  volume: volumes(goBox).rt95FaceCoupon,
  tolerancePct: 0.01,
};

/** Seen from nearly straight above: the window's outline is the feature. */
export const view = [0.12, -0.45, 1];

export const parts = () => [{ name: 'rt95-face-coupon', kind: 'plate' as const, shape: goBox.rt95FaceCoupon() }];

export default () => goBox.rt95FaceCoupon();
