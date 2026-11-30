/**
 * What the suite measures of a shape, and the comparisons it makes.
 */
import {
  cut,
  getBounds,
  getSolids,
  intersect,
  isEmpty,
  isValid,
  measureArea,
  measureVolume,
  unwrap,
  type Shape3D,
} from 'brepjs';

export interface Metrics {
  readonly volume: number;
  readonly area: number;
  readonly solids: number;
  readonly bounds: { readonly min: readonly number[]; readonly max: readonly number[] };
}

/** Rounds away floating-point dust so a baseline is stable to read and diff. */
const tidy = (v: number, places = 6) => {
  const r = Number(v.toFixed(places));
  return Object.is(r, -0) ? 0 : r;
};

export function metrics(shape: Shape3D): Metrics {
  const b = getBounds(shape);
  return {
    volume: tidy(unwrap(measureVolume(shape))),
    area: tidy(unwrap(measureArea(shape))),
    solids: getSolids(shape).length,
    bounds: {
      min: [tidy(b.xMin, 4), tidy(b.yMin, 4), tidy(b.zMin, 4)],
      max: [tidy(b.xMax, 4), tidy(b.yMax, 4), tidy(b.zMax, 4)],
    },
  };
}

/** Every body in the shape passes the kernel's validity check. */
export function allValid(shape: Shape3D): boolean {
  return getSolids(shape).every((s) => isValid(s));
}

/** Relative difference of a from b. */
export const relative = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);

/** The largest coordinate difference between two bounds. */
export function boundsDelta(a: Metrics['bounds'], b: Metrics['bounds']): number {
  return Math.max(...a.min.map((v, i) => Math.abs(v - b.min[i]!)), ...a.max.map((v, i) => Math.abs(v - b.max[i]!)));
}

/** Volume of a shape; 0 for an empty one. */
export function vol(shape: Shape3D): number {
  return isEmpty(shape) ? 0 : unwrap(measureVolume(shape));
}

/** Volume of a ∩ b. */
export function shared(a: Shape3D, b: Shape3D): number {
  return vol(unwrap(intersect(a, b, { unsafe: true })));
}

/** Volume of a outside b. */
export function outside(a: Shape3D, b: Shape3D): number {
  return vol(unwrap(cut(a, b, { unsafe: true })));
}

/** Size of a shape's bounds, [x, y, z]. */
export function size(shape: Shape3D): [number, number, number] {
  const b = getBounds(shape);
  return [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin];
}
