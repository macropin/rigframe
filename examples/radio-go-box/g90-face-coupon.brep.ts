/**
 * The G90's face coupon: the deck's G90 cuts alone, in a slab of the deck's thickness — its
 * window and counterbored ears, the mic wedge, the seven notches, and its ring's pocket in the
 * underside. Print it face down, as the deck prints, and fit the head and its ring before
 * printing a whole deck. See ./go-box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const [x, y] = goBox.g90FaceCouponSize;

export const expected = {
  bounds: { xMin: -x / 2, xMax: x / 2, yMin: -y / 2, yMax: y / 2, zMin: 0, zMax: goBox.frame.params.plateThickness },
  volume: volumes(goBox).g90FaceCoupon,
  tolerancePct: 0.01,
};

/** Turned to bring the window's inner short side, where the mic wedge is, towards the camera. */
export const view = [-1.2, -0.9, 1];

export const parts = () => [{ name: 'g90-face-coupon', kind: 'plate' as const, shape: goBox.g90FaceCoupon() }];

export default () => goBox.g90FaceCoupon();
