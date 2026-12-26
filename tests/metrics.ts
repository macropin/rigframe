/**
 * What the suite measures of a shape, and the comparisons it makes.
 */
import assert from 'node:assert/strict';

import {
  cut,
  cylinder,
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

/** A volume under this is none, mm³. */
export const EMPTY = 1e-6;

/** Asserts that a is b, to a relative tolerance. */
export const near = (a: number, b: number, tol = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

/** `near`, item by item. */
export const nearAll = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.forEach((v, i) => near(v, b[i]!, tol));

/** Asserts that a volume is none. */
export const empty = (v: number, what: string) => assert.ok(v < EMPTY, `${what}: ${v} mm³, expected none`);

/** Area of a circle by its diameter. */
export const circle = (d: number) => (Math.PI * d * d) / 4;

/** An upright rod at [x, y], from z0. */
export const rod = (x: number, y: number, d: number, z0: number, h: number): Shape3D => cylinder(d / 2, h, { at: [x, y, z0] });
