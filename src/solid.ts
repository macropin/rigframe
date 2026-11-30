/**
 * Boolean result handling, as in gorillacart's solid.ts: every part is one
 * valid solid, and a boolean that fragments it fails loudly.
 */
import {
  box,
  cutAll,
  fuseAll,
  getSolids,
  intersect,
  translate,
  unwrap,
  validSolid,
  type AnyShape,
  type Drawing,
  type Shape3D,
  type ValidSolid,
} from 'brepjs';

/**
 * OCCT hands back a Compound from a boolean even when the result is one body.
 * Collapse it to a single solid — and fail loudly if a boolean ever fragments the
 * part into several.
 */
export function single(shape: AnyShape): ValidSolid {
  const solids = getSolids(shape);
  const [solid] = solids;
  if (solids.length !== 1 || !solid) {
    throw new Error(`expected exactly 1 solid, got ${solids.length} — a boolean fragmented the part`);
  }
  return unwrap(validSolid(solid));
}

/** `base` with every tool cut from it, in one boolean. */
export function cutTools(base: ValidSolid, tools: readonly Shape3D[]): ValidSolid {
  if (tools.length === 0) return base;
  return single(unwrap(cutAll(base, [...tools], { unsafe: true })));
}

/** One solid from parts that overlap or touch. */
export function fuseSolids(parts: readonly Shape3D[]): ValidSolid {
  const [first, ...rest] = parts;
  if (!first) throw new Error('nothing to fuse');
  if (rest.length === 0) return single(first);
  return single(unwrap(fuseAll([...parts], { unsafe: true })));
}

/** What `a` and `b` share, as a shape that may be empty. */
export function common(a: Shape3D, b: Shape3D): Shape3D {
  return unwrap(intersect(a, b, { unsafe: true }));
}

/** A drawing on the XY plane, extruded from z = `z0` up by `h`. */
export function prism(drawing: Drawing, z0: number, h: number): ValidSolid {
  const solid = single(drawing.sketchOnPlane('XY').extrude(h));
  return z0 === 0 ? solid : translate(solid, [0, 0, z0]);
}

/** A box from [x0, y0, z0] to [x1, y1, z1]. */
export function boxBetween(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): ValidSolid {
  return box(x1 - x0, y1 - y0, z1 - z0, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
}
