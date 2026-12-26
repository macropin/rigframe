/**
 * The plate blank: a slab with rounded corners and a small chamfer on its outer
 * top and bottom edges, left off under any outline given, such as a post's foot.
 *
 * Positioned with its minimum corner at the origin: x in [0, width],
 * y in [0, depth], z in [0, thickness].
 */
import { chamfer, cut, drawRectangle, edgeFinder, getBounds, isEmpty, simplify, unwrap, type ValidSolid } from 'brepjs';

import type { Outline } from './outline.js';
import { check } from './params.js';
import { common, fuseSolids, prism, single } from './solid.js';

/** Where the chamfer is left off: the edge stays square under each outline, on the faces chosen. */
export interface SquareUnder {
  /** Each outline, in slab coordinates: a post's foot where it meets the slab. */
  readonly outlines: readonly Outline[];
  /** Leave the edge square under them on the z = thickness face. */
  readonly top: boolean;
  /** Leave the edge square under them on the z = 0 face. */
  readonly bottom: boolean;
}

export interface SlabSpec {
  readonly width: number;
  readonly depth: number;
  readonly thickness: number;
  /** Corner radius in plan; 0 for square corners, else more than a chamfer round them. */
  readonly cornerRadius: number;
  /** 45° chamfer on the outer perimeter; 0 for none. */
  readonly edgeChamfer: number;
  /** Chamfer the perimeter of the z = thickness face. Default true. */
  readonly chamferTop?: boolean;
  /** Chamfer the perimeter of the z = 0 face. Default true. */
  readonly chamferBottom?: boolean;
  /** Outlines the chamfer is left off under. Default none. */
  readonly squareUnder?: SquareUnder | undefined;
}

export function chamferedSlab(spec: SlabSpec): ValidSolid {
  const { width: w, depth: d, thickness: t, cornerRadius: r, edgeChamfer: ch } = spec;
  const top = spec.chamferTop ?? true;
  const bottom = spec.chamferBottom ?? true;
  const unchamfered = !(ch > 0) || !(top || bottom);
  check(unchamfered || !(r > 0) || r > ch, 'cornerRadius must exceed edgeChamfer, or be 0 for square corners');
  const outline = (r > 0 ? drawRectangle(w, d, r) : drawRectangle(w, d)).translate(w / 2, d / 2);
  const slab = prism(outline, 0, t);
  if (unchamfered) return slab;
  // The perimeter edges of the chosen faces: everything that lies in z = 0 or z = t.
  const at = (z: number, e: Parameters<typeof getBounds>[0]) => {
    const b = getBounds(e);
    return Math.abs(b.zMin - z) < 1e-6 && Math.abs(b.zMax - z) < 1e-6;
  };
  const edges = edgeFinder()
    .when((e) => (top && at(t, e)) || (bottom && at(0, e)))
    .findAll(slab);
  const chamfered = single(unwrap(chamfer(slab, edges, ch)));
  const sq = spec.squareUnder;
  const squareTop = top && (sq?.top ?? false);
  const squareBottom = bottom && (sq?.bottom ?? false);
  if (!sq || sq.outlines.length === 0 || !(squareTop || squareBottom)) return chamfered;
  // What the chamfer took off the faces chosen — under half the thickness each, as the
  // chamfer is — put back under each outline.
  const z0 = squareBottom ? -1 : t / 2;
  const z1 = squareTop ? t + 1 : t / 2;
  const taken = unwrap(cut(slab, chamfered, { unsafe: true }));
  const fills = sq.outlines.map((o) => common(taken, prism(o.drawing(), z0, z1 - z0))).filter((f) => !isEmpty(f));
  if (fills.length === 0) return chamfered;
  // The faces the fills split merged again.
  return single(unwrap(simplify(fuseSolids([chamfered, ...fills]))));
}

/**
 * Volume of the slab, exactly: the rounded rectangle, less the chamfer on each
 * chamfered face — its c²/2 triangle swept round the perimeter, its centroid c/3
 * inside the edge, so round a corner it sweeps radius r - c/3 (Pappus). Holds for
 * a corner radius of at least the chamfer. Takes no account of `squareUnder`: what an
 * outline puts back is the same triangle swept along the edge it covers.
 */
export function chamferedSlabVolume(spec: SlabSpec): number {
  const { width: w, depth: d, thickness: t, cornerRadius: r, edgeChamfer: ch } = spec;
  const chamfered = Number(spec.chamferTop ?? true) + Number(spec.chamferBottom ?? true);
  const faces = ch > 0 ? chamfered : 0;
  const area = w * d - (4 - Math.PI) * r * r;
  const sweep = 2 * (w - 2 * r) + 2 * (d - 2 * r) + 2 * Math.PI * (r - ch / 3);
  return area * t - faces * ((ch * ch) / 2) * sweep;
}
