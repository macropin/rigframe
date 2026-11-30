/**
 * The plate blank: a slab with rounded corners and a small chamfer on its outer
 * top and bottom edges.
 *
 * Positioned with its minimum corner at the origin: x in [0, width],
 * y in [0, depth], z in [0, thickness].
 */
import { chamfer, drawRectangle, edgeFinder, getBounds, unwrap, type ValidSolid } from 'brepjs';

import { prism, single } from './solid.js';

export interface SlabSpec {
  readonly width: number;
  readonly depth: number;
  readonly thickness: number;
  /** Corner radius in plan; 0 for square corners. */
  readonly cornerRadius: number;
  /** 45° chamfer on the outer perimeter; 0 for none. */
  readonly edgeChamfer: number;
  /** Chamfer the perimeter of the z = thickness face. Default true. */
  readonly chamferTop?: boolean;
  /** Chamfer the perimeter of the z = 0 face. Default true. */
  readonly chamferBottom?: boolean;
}

export function chamferedSlab(spec: SlabSpec): ValidSolid {
  const { width: w, depth: d, thickness: t, cornerRadius: r, edgeChamfer: ch } = spec;
  const top = spec.chamferTop ?? true;
  const bottom = spec.chamferBottom ?? true;
  const outline = (r > 0 ? drawRectangle(w, d, r) : drawRectangle(w, d)).translate(w / 2, d / 2);
  const slab = prism(outline, 0, t);
  if (!(ch > 0) || !(top || bottom)) return slab;
  // The perimeter edges of the chosen faces: everything that lies in z = 0 or z = t.
  const at = (z: number, e: Parameters<typeof getBounds>[0]) => {
    const b = getBounds(e);
    return Math.abs(b.zMin - z) < 1e-6 && Math.abs(b.zMax - z) < 1e-6;
  };
  const edges = edgeFinder()
    .when((e) => (top && at(t, e)) || (bottom && at(0, e)))
    .findAll(slab);
  return single(unwrap(chamfer(slab, edges, ch)));
}

/**
 * Volume of the slab, exactly: the rounded rectangle, less the chamfer on each
 * chamfered face — its c²/2 triangle swept round the perimeter, its centroid c/3
 * inside the edge, so round a corner it sweeps radius r - c/3 (Pappus). Holds for
 * a corner radius of at least the chamfer.
 */
export function chamferedSlabVolume(spec: SlabSpec): number {
  const { width: w, depth: d, thickness: t, cornerRadius: r, edgeChamfer: ch } = spec;
  const chamfered = Number(spec.chamferTop ?? true) + Number(spec.chamferBottom ?? true);
  const faces = ch > 0 ? chamfered : 0;
  const area = w * d - (4 - Math.PI) * r * r;
  const sweep = 2 * (w - 2 * r) + 2 * (d - 2 * r) + 2 * Math.PI * (r - ch / 3);
  return area * t - faces * ((ch * ch) / 2) * sweep;
}
