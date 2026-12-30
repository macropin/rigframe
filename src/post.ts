/**
 * The posts: the vertical members that hold the plates apart.
 *
 * Each is a prism with its bolt column bored as `BoreSpec` says: a pilot or insert
 * hole into each end (blind, insert), a through hole end to end (through, Chicago), or
 * a hex cut end to end (joiner). Every post is built in its footprint frame — the square [0, s]² of
 * side `postSize`, standing on z = 0 — with its column at the footprint centre
 * [s/2, s/2] plus any `bores` offsets, so it lands on its plate holes wherever the
 * frame puts it.
 */
import { translate, type Shape3D, type ValidSolid } from 'brepjs';

import { postPocket, type BoreSpec } from './fasteners.js';
import type { Vec2 } from './layout.js';
import { cornerPostProfile } from './profiles.js';
import { boxBetween, cutTools, prism } from './solid.js';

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
  /** Cross-section, default s x s: a thin post is narrowed on the axis facing out, a joined split post spans two footprints. */
  readonly sx?: number;
  readonly sy?: number;
  readonly bore: BoreSpec;
  /** Column offsets from the footprint centre, one bore each. Default one, centred. */
  readonly bores?: readonly Vec2[];
}

/** A block post, square or narrowed: flat side faces, so a wall groove lands cleanly in them. */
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
