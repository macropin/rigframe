/**
 * A plate: the chamfered, rounded-corner slab with a fastener pocket at each
 * column, panel grooves, and post rebates: pockets, or ridges standing on it.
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
import { chamfer, edgeFinder, getBounds, rotate, translate, unwrap, type Shape3D, type ValidSolid } from 'brepjs';

import { snapHalfThickness, type PinChannel, type SnapRun } from './dovetail.js';
import { platePocket, teardropHole, type Recess } from './fasteners.js';
import type { Rect, Vec2 } from './layout.js';
import { Outline, type Point } from './outline.js';
import type { Ridge } from './ridges.js';
import { chamferedSlab, type SlabSpec } from './slab.js';
import { boxBetween, common, cutTools, fuseSolids, prism, single } from './solid.js';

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

/** The ridges that stand beside the posts (see `ridges.ts`). */
export interface PlateRidges {
  /** Each ridge in plan, in plate coordinates. */
  readonly ridges: readonly Ridge[];
  readonly height: number;
  /** Thickness at the top; the foot is wider by the 45° slope. */
  readonly crest: number;
  /** Stand them on the z = thickness face. */
  readonly top: boolean;
  /** Hang them from the z = 0 face. */
  readonly bottom: boolean;
}

/** A sub-plate cut to a jointed seam (see `dovetail.ts`). */
export interface PlateJoint {
  /** The sub-plate in plan: its seams, its other sides carried past the plate edge. */
  readonly outline: Outline;
  /** 45° chamfer on the seams' edges on both faces; 0 for none. */
  readonly chamfer: number;
  /** Pin channels along the seams, teardrops point up at mid-thickness. */
  readonly pins: readonly PinChannel[];
  readonly pinHoleD: number;
  /** The snap ridges on the sub-plate's tabs and the grooves in its sockets, at mid-thickness. */
  readonly snaps: readonly SnapRun[];
  /** How far a snap ridge stands off its tab, and its groove goes in. */
  readonly snapHeight: number;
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
  /** In place of `clip`: the sub-plate cut to its jointed seams. */
  readonly joint?: PlateJoint | undefined;
  readonly rebates?: PlateRebates | undefined;
  readonly ridges?: PlateRidges | undefined;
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

  const j = spec.joint;
  for (const pin of j?.pins ?? []) {
    tools.push(teardropHole(j!.pinHoleD, pin.axis === 'x' ? 'y' : 'x', pin.at, t / 2, pin.from, pin.to));
  }
  if (j) tools.push(...snapBars(j, 'groove', t));
  return tools;
}

export function plate(spec: PlateSpec): ValidSolid {
  let blank = chamferedSlab(spec);
  const c = spec.clip;
  if (spec.joint) {
    blank = fuseSolids([common(blank, jointBlank(spec, spec.joint)), ...snapBars(spec.joint, 'ridge', spec.thickness)]);
  } else if (c) {
    const region = boxBetween(c[0], c[1], -EPS, c[2], c[3], spec.thickness + EPS);
    blank = single(common(blank, region));
  }
  const ridges = ridgeSolids(spec);
  if (ridges.length > 0) blank = fuseSolids([blank, ...ridges]);
  return cutTools(blank, plateTools(spec));
}

/** The ridges, each rooted in the plate as deep as it is high, or to mid-thickness. */
function ridgeSolids(spec: PlateSpec): ValidSolid[] {
  const r = spec.ridges;
  if (!r) return [];
  const t = spec.thickness;
  const root = Math.min(r.height, t / 2);
  return r.ridges.flatMap((ridge) => [
    ...(r.top ? [wedge(ridge, r.crest, t - root, t, t + r.height)] : []),
    ...(r.bottom ? [wedge(ridge, r.crest, root, 0, -r.height)] : []),
  ]);
}

/** A ridge from its root to the plate's face at full width, then upright on its post's side and sloped on the other to its crest. */
function wedge({ rect: [x0, y0, x1, y1], falls: [fx, fy] }: Ridge, crest: number, root: number, face: number, top: number): ValidSolid {
  // The section, across the ridge and up.
  const [dir, lo, hi, from, to] = fx !== 0 ? [fx, x0, x1, y0, y1] : [fy, y0, y1, x0, x1];
  const [near, far] = dir > 0 ? [lo, hi] : [hi, lo];
  const section: Point[] = [
    [near, root],
    [far, root],
    [far, face],
    [near + dir * crest, top],
    [near, top],
  ];
  return bar(section, fx !== 0 ? 'y' : 'x', from, to);
}

/** The joint's snap ridges, or the cuts for its grooves: a wedge pointing out of the wall, rooted behind it. */
function snapBars(j: PlateJoint, kind: SnapRun['kind'], t: number): ValidSolid[] {
  const half = snapHalfThickness(j.snapHeight);
  return j.snaps
    .filter((run) => run.kind === kind)
    .map(({ axis, at, toward, from, to }) => {
      const behind = at - toward * j.snapHeight;
      const section: Point[] = [
        [behind, t / 2 - half],
        [at, t / 2 - half],
        [at + toward * j.snapHeight, t / 2],
        [at, t / 2 + half],
        [behind, t / 2 + half],
      ];
      return bar(section, axis === 'x' ? 'y' : 'x', from, to);
    });
}

/** A bar of one section, given across it and up, running along X or Y from `from` to `to`. */
function bar(section: readonly Point[], run: 'x' | 'y', from: number, to: number): ValidSolid {
  // Drawn across XY and extruded down -Z, then turned as `teardropHole` turns its own.
  const drawn = Outline.polygon(section.map(([across, up]) => [run === 'y' ? across : -across, up]));
  const alongY = rotate(prism(drawn.drawing(), -to, to - from), 90, { axis: [1, 0, 0] });
  return run === 'y' ? alongY : rotate(alongY, -90, { axis: [0, 0, 1] });
}

/**
 * The prism a jointed sub-plate is cut to: its outline through the slab, the edges of
 * both its faces chamfered where they lie over the plate — its seams. Its other sides
 * lie past the plate edge. Both faces, so the bed face has its chamfer whichever way
 * up the plate prints, and a joined pair serves either way up.
 */
function jointBlank(spec: PlateSpec, j: PlateJoint): ValidSolid {
  const t = spec.thickness;
  const blank = prism(j.outline.drawing(), -EPS, t + 2 * EPS);
  if (!(j.chamfer > 0)) return blank;
  const at = (z: number, b: ReturnType<typeof getBounds>) => Math.abs(b.zMin - z) < 1e-6 && Math.abs(b.zMax - z) < 1e-6;
  const seamEdge = (e: Parameters<typeof getBounds>[0]) => {
    const b = getBounds(e);
    const onFace = at(-EPS, b) || at(t + EPS, b);
    return onFace && b.xMax > 0 && b.xMin < spec.width && b.yMax > 0 && b.yMin < spec.depth;
  };
  const edges = edgeFinder().when(seamEdge).findAll(blank);
  // The prism overshoots each face by EPS, so the chamfer is that much larger to meet it at size.
  return single(unwrap(chamfer(blank, edges, j.chamfer + EPS)));
}

function translateXY<T extends Shape3D>(shape: T, x: number, y: number): T {
  return x === 0 && y === 0 ? shape : translate(shape, [x, y, 0]);
}
