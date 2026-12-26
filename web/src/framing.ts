// When the preview's camera moves to suit the frame it shows. It stays where the user
// left it unless the frame outgrows the view, or changes size by a lot. Arithmetic
// only, so the tests run it without a browser.

/** A ball: round every part shown, or all that fits in the view. three.js's Sphere is one. */
export interface Ball {
  readonly center: { readonly x: number; readonly y: number; readonly z: number };
  readonly radius: number;
}

/** How much room a fitted view leaves round the parts, as a multiple of their radius. */
export const MARGIN = 1.04;

/** A change of size, or of place, by this much of the radius is fitted again whatever the view. */
const CHANGE = 0.25;

const apart = ({ center: a }: Ball, { center: b }: Ball) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const holds = (outer: Ball, inner: Ball) => apart(outer, inner) + inner.radius <= outer.radius;

/**
 * Whether to fit the camera again: to parts now round `next`, when it was last fitted to
 * `fitted` and all of `view` is in sight. A user who has zoomed in to a detail, so the
 * parts weren't all in view, keeps it through a small change.
 */
export function refits(view: Ball, fitted: Ball, next: Ball): boolean {
  const changed = Math.max(Math.abs(next.radius - fitted.radius), apart(fitted, next)) > CHANGE * fitted.radius;
  return changed || (holds(view, fitted) && !holds(view, next));
}
