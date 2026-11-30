/**
 * The posts: the vertical members that hold the plates apart.
 *
 * Each is a prism with its bolt column bored as `BoreSpec` says: a pilot hole
 * into each end (blind), a through hole end to end (through), or a hex cut end to
 * end (joiner). Every post is built in its footprint frame — the square [0, s]² of
 * side `postSize`, standing on z = 0 — with its column at the footprint centre
 * [s/2, s/2] plus any `bores` offsets, so it lands on its plate holes wherever the
 * frame puts it.
 */
import { extrude, polygon, translate, unwrap, type Shape3D, type ValidSolid } from 'brepjs';

import { postPocket, type BoreSpec } from './fasteners.js';
import type { Vec2 } from './layout.js';
import { cornerPostProfile, thinCornerProfile } from './profiles.js';
import { boxBetween, cutTools, prism, single } from './solid.js';

/** The negatives for every column a post carries, at its footprint centre plus each offset. */
function boreTools(h: number, s: number, bore: BoreSpec, bores: readonly Vec2[]): Shape3D[] {
  const pocket = postPocket(h, bore);
  return bores.flatMap(([bx, by]) => pocket.map((tool) => translate(tool, [s / 2 + bx, s / 2 + by, 0])));
}

export interface BlockPostSpec {
  /** Height. */
  readonly h: number;
  /** Footprint side, which centres it. */
  readonly s: number;
  /** Cross-section, default s x s: a joined split post spans two footprints. */
  readonly sx?: number;
  readonly sy?: number;
  readonly bore: BoreSpec;
  /** Column offsets from the footprint centre, one bore each. Default one, centred. */
  readonly bores?: readonly Vec2[];
}

/** A square block post: flat side faces, so a wall groove lands cleanly in them. */
export function blockPost(spec: BlockPostSpec): ValidSolid {
  const { h, s } = spec;
  const sx = spec.sx ?? s;
  const sy = spec.sy ?? s;
  const body = boxBetween(s / 2 - sx / 2, s / 2 - sy / 2, 0, s / 2 + sx / 2, s / 2 + sy / 2, h);
  return cutTools(body, boreTools(h, s, spec.bore, spec.bores ?? [[0, 0]]));
}

export interface CornerPostSpec {
  readonly h: number;
  readonly s: number;
  /** Inner corner chamfer. */
  readonly c: number;
  /** Outer corner round: the plate corner radius. */
  readonly r: number;
  readonly bore: BoreSpec;
  /** The column's diagonal shift toward the rounded corner. */
  readonly outset?: number;
}

/**
 * A rounded corner post, built with its rounded corner at the local origin — the
 * box's outer corner; the frame turns each one to its own corner. The column sits
 * `outset` diagonally toward the round, the same shift `postCenters` gives the
 * plate hole, and turning about the footprint centre carries it to the right
 * diagonal at every corner.
 */
export function cornerPost(spec: CornerPostSpec): ValidSolid {
  const { h, s } = spec;
  const outset = spec.outset ?? 0;
  const body = prism(cornerPostProfile(s, spec.c, spec.r).drawing(), 0, h);
  return cutTools(body, boreTools(h, s, spec.bore, [[-outset, -outset]]));
}

export interface ThinCornerPostSpec {
  readonly h: number;
  readonly s: number;
  /** Leg thickness: the blade's. */
  readonly t: number;
  /** Chamfer on every corner of the L. */
  readonly ch: number;
  readonly bore: BoreSpec;
}

/**
 * A thin corner post: two legs butted into an L, in the plane of the thin
 * blades. The legs are centred on the footprint, so the column is the ordinary
 * centred corner column.
 */
export function thinCornerPost(spec: ThinCornerPostSpec): ValidSolid {
  const { h, s } = spec;
  const body = prism(thinCornerProfile(s, spec.t, spec.ch).drawing(), 0, h);
  return cutTools(body, boreTools(h, s, spec.bore, [[0, 0]]));
}

export interface ThinPostSpec {
  readonly h: number;
  /** Footprint side, which centres it. */
  readonly s: number;
  /** Cross-section: narrowed on the axis that faces out. */
  readonly sx: number;
  readonly sy: number;
  /** Height of the flared foot at each end; 0 for none. */
  readonly footHeight: number;
  /** How far the foot flares each side. */
  readonly footFlare: number;
  /** It faces out in X (narrowed in X), so its feet flare in Y. */
  readonly thinX: boolean;
  /** It faces out in Y (narrowed in Y), so its feet flare in X. */
  readonly thinY: boolean;
  readonly bore: BoreSpec;
  readonly bores?: readonly Vec2[];
}

/**
 * A thin blade post, narrowed on the axis that faces the outside of the box,
 * flaring into a chamfered foot at both ends for stability. The foot flares on
 * the axis across the thin one, so the chamfer lands on the blade's narrow faces:
 * in side view the blade is one polygon, extruded through its thickness.
 */
export function thinPost(spec: ThinPostSpec): ValidSolid {
  const { h, s, sx, sy, footHeight: fh, footFlare: ff } = spec;
  const cx = s / 2;
  const cy = s / 2;
  let body: ValidSolid;
  if (fh > 0 && ff > 0 && (spec.thinX || spec.thinY)) {
    // The side profile: across the flaring axis `a`, up z; extruded through the thin axis.
    const half = (spec.thinY ? sx : sy) / 2;
    const foot = half + ff;
    const side: [number, number][] = [
      [-foot, 0],
      [foot, 0],
      [half, fh],
      [half, h - fh],
      [foot, h],
      [-foot, h],
      [-half, h - fh],
      [-half, fh],
    ];
    if (spec.thinY) {
      // Flares in X; extruded through Y.
      const face = unwrap(polygon(side.map(([a, z]) => [cx + a, cy - sy / 2, z])));
      body = single(unwrap(extrude(face, [0, sy, 0])));
    } else {
      // Flares in Y; extruded through X.
      const face = unwrap(polygon(side.map(([a, z]) => [cx - sx / 2, cy + a, z])));
      body = single(unwrap(extrude(face, [sx, 0, 0])));
    }
  } else {
    body = boxBetween(cx - sx / 2, cy - sy / 2, 0, cx + sx / 2, cy + sy / 2, h);
  }
  return cutTools(body, boreTools(h, s, spec.bore, spec.bores ?? [[0, 0]]));
}
