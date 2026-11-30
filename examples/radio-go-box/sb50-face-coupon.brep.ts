/**
 * The SB50's face coupon: the deck's SB50 cuts alone, in a slab of the deck's thickness — its
 * window, its four counterbored bolts, and its ring's pocket in the underside. Print it face
 * down, as the deck prints, and fit the connector and its ring before printing a whole deck.
 * See ./go-box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const [x, y] = goBox.sb50FaceCouponSize;

export const expected = {
  bounds: { xMin: -x / 2, xMax: x / 2, yMin: -y / 2, yMax: y / 2, zMin: 0, zMax: goBox.frame.params.plateThickness },
  volume: volumes(goBox).sb50FaceCoupon,
  tolerancePct: 0.01,
};

/** Seen from beneath, where the ring's pocket is. */
export const view = [0.2, -0.45, -1];

export const parts = () => [{ name: 'sb50-face-coupon', kind: 'plate' as const, shape: goBox.sb50FaceCoupon() }];

export default () => goBox.sb50FaceCoupon();
