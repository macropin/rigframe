/**
 * Fastener negatives, cut from the plates and posts: the plate through hole and
 * its recess (a counterbore for a head or a hex nut pocket), the gradual bridging of a
 * recess roof, and the bore in each post.
 *
 * Each builder returns its tools positioned at the origin, for the caller to move
 * to the fastener and cut from its part in one boolean. Keeping the fastener
 * geometry here defines each hole in one place.
 */
import { cylinder, drawCircle, drawRectangle, mirror, rotate, translate, type Drawing, type Shape3D } from 'brepjs';

import { Outline, type Point } from './outline.js';
import { prism } from './solid.js';

/** Overshoot, so a cut breaks cleanly out of the face it is made in. */
const EPS = 0.01;

/** A regular hexagon `acrossFlats` across the flats, centred, with a corner on +X: flats top and bottom. */
export function hexagonOutline(acrossFlats: number): Outline {
  const r = acrossFlats / Math.sqrt(3);
  const corners: Point[] = Array.from({ length: 6 }, (_, k) => [
    r * Math.cos((k * Math.PI) / 3),
    r * Math.sin((k * Math.PI) / 3),
  ]);
  return Outline.polygon(corners);
}

/** A regular n-gon whose inscribed circle has radius `ir`, centred, with a flat facing +X. */
export function ngonOutline(n: number, ir: number): Outline {
  const r = ir / Math.cos(Math.PI / n);
  const corners: Point[] = Array.from({ length: n }, (_, k) => [
    r * Math.cos(((2 * k + 1) * Math.PI) / n),
    r * Math.sin(((2 * k + 1) * Math.PI) / n),
  ]);
  return Outline.polygon(corners);
}

/**
 * A teardrop of diameter `d` round the origin, its point up +y: a round hole with a
 * 45° roof, for a hole that runs along the bed.
 */
export function teardropOutline(d: number): Outline {
  const r = d / 2;
  const k = r / Math.SQRT2;
  return new Outline([k, k])
    .lineTo([0, r * Math.SQRT2])
    .lineTo([-k, k])
    .arcTo([0, 0], [k, k], 'ccw')
    .close();
}

/**
 * A teardrop hole of diameter `d` running along X or Y from `from` to `to`, its axis
 * at `at` across and `z` up, its point up +Z.
 */
export function teardropHole(d: number, run: 'x' | 'y', at: number, z: number, from: number, to: number): Shape3D {
  // Drawn across XY and extruded down -Z, then turned so the drawing's +y is +Z and
  // the extrusion runs along +Y over [from, to]; turned on to +X for a run along X.
  const bar = prism(teardropOutline(d).translate(run === 'y' ? at : -at, z).drawing(), -to, to - from);
  const alongY = rotate(bar, 90, { axis: [1, 0, 0] });
  return run === 'y' ? alongY : rotate(alongY, -90, { axis: [0, 0, 1] });
}

/** A round hole of diameter `d` through z = `z0` .. `z0 + h`. */
export function roundHole(d: number, z0: number, h: number): Shape3D {
  return cylinder(d / 2, h, { at: [0, 0, z0] });
}

// ---------------------------------------------------------------------------
// Gradual bridging of unsupported holes
// ---------------------------------------------------------------------------
// A recess on a part's down-facing side — a head counterbore or a nut pocket in a
// plate's underside — has a roof pierced only by the narrower bolt hole. Printed
// as modelled, that roof spans open air: the slicer either drops support into the
// pocket or prints its first ring over nothing.
//
// The fix is to reach the roof in steps a slicer can bridge. The last `layers`
// print layers of the recess are cut back to a shrinking silhouette — a slot the
// width of the hole (two straight bridges across the pocket), then a square, then
// a doubling n-gon — each circumscribing the hole, so every step lands on the ring
// below it and none intrudes on the hole. Two layers cover the usual counterbore.
// See BOSL2 issue #1467.

/**
 * The silhouette of support step `i`, counting up from the first, widest step of
 * `layers`. `span` is the recess's overall width across: the slot is clipped to
 * the recess, so it only has to cut clean through it, and is over-length by the
 * hole so its ends never land tangent to the recess wall. Each step is a hair
 * wider than the one above it, so no two share a face.
 */
export function supportStep(i: number, layers: number, span: number, holeD: number): Drawing {
  const w = holeD + 2 * (layers - i) * EPS;
  if (i === 0) return drawRectangle(span + holeD, w);
  return ngonOutline(2 ** (i + 1), w / 2).drawing();
}

export interface RecessSpec {
  /** Depth from the mouth (z = 0) to the roof. */
  readonly depth: number;
  /** The recess's plan profile, centred on the hole. */
  readonly profile: Drawing;
  /** Its overall width across (see `supportStep`). */
  readonly span: number;
  /** The hole carrying on past the roof. */
  readonly holeD: number;
  /** Bridging steps below the roof, and the print layer height each is built to. */
  readonly layers?: number;
  readonly layerHeight?: number;
}

/**
 * A recess void, mouth at z = 0 and roof at z = `depth`, its last `layers` print
 * layers stepped back for bridging; with none, a plain prism. The mouth overshoots
 * so the void breaks out of the face it is cut into, and each step reaches a hair
 * down into the void below it.
 */
export function bridgedRecess(spec: RecessSpec): Shape3D[] {
  const layers = spec.layers ?? 0;
  const layerH = spec.layerHeight ?? 0;
  const base = spec.depth - layers * layerH;
  const tools: Shape3D[] = [prism(spec.profile, -EPS, base + EPS)];
  for (let i = 0; i < layers; i++) {
    const step = supportStep(i, layers, spec.span, spec.holeD).intersect(spec.profile);
    tools.push(prism(step, base + i * layerH - EPS, layerH + EPS));
  }
  return tools;
}

/** Seats tools built mouth-down at z = 0 on the z = `t` face instead, turned over. */
function onTopFace(tools: readonly Shape3D[], t: number): Shape3D[] {
  return tools.map((tool) => translate(mirror(tool, { normal: [0, 0, 1], at: [0, 0, 0] }), [0, 0, t]));
}

/** A plate's recess at a fastener: a head counterbore, or a hex nut pocket. */
export type Recess =
  | { readonly kind: 'counterbore'; readonly diameter: number; readonly depth: number }
  | { readonly kind: 'nut'; readonly acrossFlats: number; readonly depth: number };

export interface PlatePocketSpec {
  /** Plate thickness. */
  readonly thickness: number;
  /** Through hole diameter. */
  readonly holeD: number;
  readonly recess?: Recess | undefined;
  /** The face the recess opens on: the plate's outer face. Default `bottom` (z = 0). */
  readonly face?: 'bottom' | 'top';
  /**
   * Bridging steps for the recess roof. Whether a recess needs them depends on how
   * the part is printed, not on which face it is cut into, so this bridges whatever
   * it is given and leaves that judgement to the caller.
   */
  readonly bridgeLayers?: number;
  readonly bridgeLayerHeight?: number;
}

/** The negatives for one plate fastener: the through hole and its recess, at the origin. */
export function platePocket(spec: PlatePocketSpec): Shape3D[] {
  const t = spec.thickness;
  const tools: Shape3D[] = [roundHole(spec.holeD, -EPS, t + 2 * EPS)];
  const r = spec.recess;
  if (!r) return tools;
  const recess = bridgedRecess({
    depth: r.depth,
    profile: r.kind === 'counterbore' ? drawCircle(r.diameter / 2) : hexagonOutline(r.acrossFlats).drawing(),
    span: r.kind === 'counterbore' ? r.diameter : (2 * r.acrossFlats) / Math.sqrt(3),
    holeD: spec.holeD,
    layers: spec.bridgeLayers ?? 0,
    layerHeight: spec.bridgeLayerHeight ?? 0,
  });
  return [...tools, ...((spec.face ?? 'bottom') === 'bottom' ? recess : onTopFace(recess, t))];
}

/** How a post is bored at each of its columns. */
export interface BoreSpec {
  /** Bore diameter; across the flats for a hex cut. */
  readonly diameter: number;
  /** Blind and insert modes: how deep each end is bored. */
  readonly depth: number;
  /** Bored end to end (the through, Chicago and joiner modes). */
  readonly through: boolean;
  /** The end-to-end cut is hexagonal: the joiner mode. */
  readonly hex: boolean;
}

/**
 * The negatives for one post column of height `h`, at the origin: a pilot or insert
 * hole `depth` into each end (blind, insert), one continuous through hole (through,
 * Chicago), or a hex cut end to end (joiner), which admits the joiner and stops it turning.
 */
export function postPocket(h: number, bore: BoreSpec): Shape3D[] {
  if (bore.through) {
    return bore.hex
      ? [prism(hexagonOutline(bore.diameter).drawing(), -EPS, h + 2 * EPS)]
      : [roundHole(bore.diameter, -EPS, h + 2 * EPS)];
  }
  return [roundHole(bore.diameter, -EPS, bore.depth + EPS), roundHole(bore.diameter, h - bore.depth, bore.depth + EPS)];
}
