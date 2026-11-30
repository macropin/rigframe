/**
 * A plate: the chamfered, rounded-corner slab with a fastener pocket at each
 * column, panel grooves, and post rebates.
 *
 * The columns, grooves and rebate outlines are passed in rather than computed
 * here, so the plate stays decoupled from the post layout: the frame passes its
 * own, and a custom plate — another footprint, cutouts of its own — passes the
 * frame's columns moved to wherever the posts land on it.
 *
 * Every plate is built upright, z in [0, thickness]: the outer face is z = 0 for a
 * bottom plate and z = thickness for a top one, and its grooves go in the other
 * face, so the per-edge grooves line up whatever the plate's role.
 */
import { translate, type Shape3D, type ValidSolid } from 'brepjs';

import { platePocket, type Recess } from './fasteners.js';
import type { Rect, Vec2 } from './layout.js';
import type { Outline } from './outline.js';
import { chamferedSlab, type SlabSpec } from './slab.js';
import { boxBetween, common, cutTools, prism, single } from './solid.js';

const EPS = 0.01;

export interface PlateRebates {
  /** Each rebated post's outline where it meets the plate, in plate coordinates. */
  readonly outlines: readonly Outline[];
  readonly depth: number;
  /** Fit clearance round each outline, per side. */
  readonly clearance: number;
  /** Cut them in the z = thickness face (the bases of the posts standing on it). */
  readonly top: boolean;
  /** Cut them in the z = 0 face (the tops of the posts below it). */
  readonly bottom: boolean;
}

export interface PlateSpec extends SlabSpec {
  /** Fastening columns, [x, y]. */
  readonly centers?: readonly Vec2[];
  /** Through hole diameter at each column. */
  readonly holeD: number;
  /** Which face is outer: the recesses open on it, the grooves are cut in the other. Default `bottom`. */
  readonly outerFace?: 'bottom' | 'top';
  /** The recess at each column, on the outer face. */
  readonly recess?: Recess | undefined;
  /** Bridging steps in each recess roof (see `platePocket`). */
  readonly bridgeLayers?: number;
  readonly bridgeLayerHeight?: number;
  /** Panel grooves, [x0, y0, x1, y1], in the inner face. */
  readonly grooves?: readonly Rect[];
  readonly grooveDepth?: number;
  /** A middle plate has posts on both faces, so its grooves are cut in both. */
  readonly groovesBothFaces?: boolean;
  /**
   * A sub-plate region, [x0, y0, x1, y1]: the slab is cut to it, so a split plate
   * builds as one of its grid cells, square on the seams and rounded only at the
   * footprint corners.
   */
  readonly clip?: Rect | undefined;
  readonly rebates?: PlateRebates | undefined;
}

/** The negatives a plate is cut with, in plate coordinates. */
export function plateTools(spec: PlateSpec): Shape3D[] {
  const t = spec.thickness;
  const outer = spec.outerFace ?? 'bottom';
  const tools: Shape3D[] = [];

  const pocket = platePocket({
    thickness: t,
    holeD: spec.holeD,
    recess: spec.recess,
    face: outer,
    bridgeLayers: spec.bridgeLayers ?? 0,
    bridgeLayerHeight: spec.bridgeLayerHeight ?? 0,
  });
  for (const [x, y] of spec.centers ?? []) {
    for (const tool of pocket) tools.push(translateXY(tool, x, y));
  }

  const gd = spec.grooveDepth ?? 0;
  const both = spec.groovesBothFaces ?? false;
  const topFace = both || outer === 'bottom';
  const bottomFace = both || outer === 'top';
  if (gd > 0) {
    for (const g of spec.grooves ?? []) {
      if (topFace) tools.push(boxBetween(g[0], g[1], t - gd, g[2], g[3], t + EPS));
      if (bottomFace) tools.push(boxBetween(g[0], g[1], -EPS, g[2], g[3], gd));
    }
  }

  const rb = spec.rebates;
  if (rb && rb.depth > 0) {
    for (const outline of rb.outlines) {
      const pocket = outline.offset(rb.clearance).drawing();
      if (rb.top) tools.push(prism(pocket, t - rb.depth, rb.depth + EPS));
      if (rb.bottom) tools.push(prism(pocket, -EPS, rb.depth + EPS));
    }
  }
  return tools;
}

export function plate(spec: PlateSpec): ValidSolid {
  let blank = chamferedSlab(spec);
  const c = spec.clip;
  if (c) {
    const region = boxBetween(c[0], c[1], -EPS, c[2], c[3], spec.thickness + EPS);
    blank = single(common(blank, region));
  }
  return cutTools(blank, plateTools(spec));
}

function translateXY<T extends Shape3D>(shape: T, x: number, y: number): T {
  return x === 0 && y === 0 ? shape : translate(shape, [x, y, 0]);
}
