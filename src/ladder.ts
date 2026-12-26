/**
 * Calibration ladders: short lengths of a frame's own dovetail seam, to print before its
 * plates. Each ladder is a run of pairs, its rungs, alike but for one parameter, from the
 * loosest fit to the tightest, each marked with its place in the run. The rung that fits
 * best on the printer gives the parameter's value; see docs/calibration.md.
 */
import { cylinder, getBounds, translate, type Shape3D, type ValidSolid } from 'brepjs';

import { defaults, dimsOf, dovetailSpecOf, flagsOf, givenParams, settle, type RigframeParams } from './config.js';
import { dovetailFlare, dovetailJoint } from './dovetail.js';
import { rigframe, type PlacedPart } from './frame.js';
import type { Rect, Seam } from './layout.js';
import { DesignError } from './params.js';
import { plate } from './plate.js';
import { boxBetween, cutTools } from './solid.js';
import { checkDovetail } from './validate.js';

export type LadderParameter = 'dovetailClearance' | 'dovetailSnap' | 'dovetailPinClearance';

/** What a rung is marked with, one for its place in the run: a different mark on each ladder. */
export type LadderMark = 'dot' | 'square' | 'bar';

interface LadderSpec {
  readonly name: string;
  readonly parameter: LadderParameter;
  readonly mark: LadderMark;
  /** The parameter's value on each rung, loosest first. */
  readonly values: readonly number[];
  /** Tabs along each rung: more for the pins, to push them through a few. */
  readonly tabs: number;
  /** What the ladder leaves out, so its own parameter is all that is felt. */
  readonly without: Partial<RigframeParams>;
}

/** In the order they are printed: each is cut at what the ones before it settled. */
const LADDERS: readonly LadderSpec[] = [
  {
    name: 'clearance',
    parameter: 'dovetailClearance',
    mark: 'dot',
    values: [0.2, 0.1, 0.05, 0.025, 0.0125, 0],
    tabs: 2,
    without: { dovetailSnap: 0, dovetailPinD: 0 },
  },
  {
    name: 'snap',
    parameter: 'dovetailSnap',
    mark: 'square',
    values: [0.1, 0.2, 0.3, 0.4, 0.5],
    tabs: 2,
    without: { dovetailPinD: 0 },
  },
  {
    name: 'pin',
    parameter: 'dovetailPinClearance',
    mark: 'bar',
    values: [0.2, 0.15, 0.1, 0.05],
    tabs: 4,
    without: {},
  },
];

/** One pair of a ladder. */
export interface LadderRung {
  /** The ladder's parameter on this rung. */
  readonly value: number;
  /** How many marks each half carries: 1 on the loosest rung. */
  readonly marks: number;
  /** The seam's line, x = `seam`: it runs along Y. */
  readonly seam: number;
  /** The low and high halves, together as drawn, each in its print orientation. */
  readonly halves: readonly [ValidSolid, ValidSolid];
}

export interface Ladder {
  readonly name: string;
  readonly parameter: LadderParameter;
  readonly mark: LadderMark;
  /** Loosest first. */
  readonly rungs: readonly LadderRung[];
  /** The rungs the frame has no room for, and why: a snap too tall for its plate, say. */
  readonly omitted: readonly { readonly value: number; readonly marks: number; readonly reason: string }[];
}

/** Plate either side of the seam, past the tabs' reach. */
const BODY = 8;
/** The straight seam past the tabs at each end, at least. */
const END = 5;
/** Marks: their size, spacing and depth, and how far they stand in from the piece's edges. */
const MARK = { size: 2.5, bar: 1.2, pitch: 4.5, depth: 0.8, inset: 4 };
/** Between pieces on the bed. */
const BED_GAP = 5;

/**
 * The ladders for a frame: its plate thickness, tab shape and pins, whether or not it has a
 * seam itself. A frame without pins has no pin ladder. A rung the frame has no room for is left
 * off, the rest keeping their marks; a ladder with none left throws the first one's `DesignError`.
 */
export function ladders(params: Partial<RigframeParams> = {}): Ladder[] {
  // The frame has to pass its own checks first.
  const given = givenParams(params);
  const frame = rigframe(given);
  return LADDERS.filter((l) => l.parameter !== 'dovetailPinClearance' || frame.params.dovetailPinD > 0).map((l) => {
    const rungs: LadderRung[] = [];
    const omitted: { value: number; marks: number; reason: string }[] = [];
    let first: DesignError | undefined;
    l.values.forEach((value, i) => {
      try {
        rungs.push(rung(given, l, value, i + 1));
      } catch (error) {
        if (!(error instanceof DesignError)) throw error;
        first ??= error;
        omitted.push({ value, marks: i + 1, reason: error.message });
      }
    });
    if (rungs.length === 0 && first) throw first;
    return { name: l.name, parameter: l.parameter, mark: l.mark, rungs, omitted };
  });
}

function rung(params: Partial<RigframeParams>, ladder: LadderSpec, value: number, marks: number): LadderRung {
  // Settled afresh, as what is left unset may follow the rung's value.
  const p = settle({
    ...defaults,
    ...params,
    ...ladder.without,
    [ladder.parameter]: value,
    postsAlongWidth: 1,
    splitWidths: [1],
    splitJoint: 'dovetail',
  });
  const f = flagsOf(p);
  const d = dimsOf(p, f);
  const spec = dovetailSpecOf(p);
  const t = p.plateThickness;

  // A seam from edge to edge whose clear run is the tabs' own, at their narrowest, with
  // straight ends long enough for the marks.
  const flare = dovetailFlare(spec);
  const clear = ladder.tabs * (spec.neckWidth + 2 * flare) + 2 * (flare + spec.clearance);
  const marked = 2 * MARK.inset + MARK.size + (ladder.values.length - 1) * MARK.pitch;
  const end = Math.max(END, (marked - clear) / 2);
  const length = clear + 2 * end;
  const at = spec.depth / 2 + BODY;
  const segment = { from: 0, to: length, clear: [end, end + clear] as const, fromEdge: true, toEdge: true };
  const seam: Seam = { axis: 'x', at, segments: [segment] };
  checkDovetail(p, f, d, [segment]);

  const half = (region: Rect, x: number): ValidSolid => {
    const blank = plate({
      width: 2 * at,
      depth: length,
      thickness: t,
      cornerRadius: 0,
      edgeChamfer: 0,
      holeD: d.boltHoleD,
      joint: dovetailJoint(region, [seam], spec, p.dovetailChamfer),
    });
    return cutTools(blank, Array.from({ length: marks }, (_, i) => markCut(ladder.mark, x, MARK.inset + i * MARK.pitch, t)));
  };
  return {
    value,
    marks,
    seam: at,
    halves: [half([0, 0, at, length], MARK.inset), half([at, 0, 2 * at, length], 2 * at - MARK.inset)],
  };
}

/** One mark, cut into the top face at [x, y]. */
function markCut(mark: LadderMark, x: number, y: number, t: number): Shape3D {
  const r = MARK.size / 2;
  const z = t - MARK.depth;
  if (mark === 'dot') return cylinder(r, MARK.depth + 1, { at: [x, y, z] });
  const ry = mark === 'bar' ? MARK.bar / 2 : r;
  return boxBetween(x - r, y - ry, z, x + r, y + ry, t + 1);
}

/** A ladder laid out to print on one bed: its rungs in two rows, the halves of each side by side. */
export function ladderParts(ladder: Ladder): PlacedPart[] {
  const columns = Math.ceil(ladder.rungs.length / 2);
  const bounds = ladder.rungs.map((r) => r.halves.map((half) => getBounds(half)));
  const row = Math.max(...bounds.flat().map((b) => b.yMax - b.yMin)) + BED_GAP;
  let x = 0;
  return ladder.rungs.flatMap(({ marks, halves }, i) => {
    if (i % columns === 0) x = 0;
    return halves.map((shape, k): PlacedPart => {
      const b = bounds[i]![k]!;
      const placed = translate(shape, [x - b.xMin, Math.floor(i / columns) * row - b.yMin, 0]);
      x += b.xMax - b.xMin + BED_GAP;
      return { name: `${ladder.name}-${marks}-${k === 0 ? 'low' : 'high'}`, kind: 'plate', shape: placed };
    });
  });
}
