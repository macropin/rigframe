/**
 * What the README's pictures show (drawn by ./hero.ts): the frames of ./frames.ts and the
 * custom deck example, the hardware that fastens them, and how they stand on the bench.
 *
 * The example imports the built package, as a consumer does, so build it first (`make hero`
 * does).
 */
import { rotate, translate, type Shape3D, type ValidSolid } from 'brepjs';

import { assembly as deckBox, frame as deckFrame } from '../examples/custom-deck/deck.js';
import {
  cutTools,
  fuseSolids,
  hexagonOutline,
  isoNut,
  isoScrew,
  prism,
  rigframe,
  roundHole,
  type PartKind,
  type Rigframe,
  type RigframeParams,
} from '../src/index.js';
import { frames } from './frames.js';

/** A part as the pictures draw it: a frame's own, or the steel that fastens it. */
export interface Drawn {
  readonly kind: PartKind | 'steel';
  readonly shape: Shape3D;
}

type Move = readonly [number, number, number];
const moved = (parts: readonly Drawn[], by: Move): Drawn[] => parts.map((p) => ({ ...p, shape: translate(p.shape, [...by]) }));

/** An ISO 4762 screw standing on its tip, the underside of its head at z = 0; its socket is the ISO key's, near enough. */
function screw(d: number, length: number): ValidSolid {
  const { headDiameter, headHeight } = isoScrew(d);
  const socket = prism(hexagonOutline(0.8 * d).drawing(), headHeight / 2, headHeight);
  const head = cutTools(roundHole(headDiameter, 0, headHeight) as ValidSolid, [socket]);
  return fuseSolids([head, roundHole(d, -length, length + 0.1) as ValidSolid]);
}

/**
 * The steel in a frame's columns: a screw through each outer plate, or one long bolt and its
 * nut, at the seats the plates are cut with. `gap` is the assembly's; `out` draws the screws
 * that far out of the plates.
 */
export function hardware(frame: Rigframe, gap = 0, out = 0): Drawn[] {
  const { params: p, dims: d, flags: f } = frame;
  const top = frame.plateZ(p.levels) + p.plateThickness + 2 * p.levels * gap;
  const upturned = (shape: ValidSolid) => rotate(shape, 180, { axis: [1, 0, 0] });
  // Drawn for a column whose head is on top; one with its head below is the same turned over.
  const turned = f.throughMode && !p.throughBoltInverted;
  const steel: [ValidSolid, number][] = [];
  if (f.throughMode) {
    const { acrossFlats, thickness } = isoNut(p.boltDiameter);
    const nut = cutTools(prism(hexagonOutline(acrossFlats).drawing(), 0, thickness), [roundHole(p.boltDiameter, -1, thickness + 2)]);
    steel.push([screw(p.boltDiameter, top - d.headSeatDepth), top - d.headSeatDepth], [nut, d.nutSeatDepth - thickness]);
  } else {
    // As long as its bore takes.
    const bolt = screw(p.boltDiameter, p.plateThickness - d.headSeatDepth - frame.postBaseExtension(true) + p.boltEngagement);
    steel.push([bolt, top - d.headSeatDepth + out], [upturned(bolt), d.headSeatDepth - out]);
  }
  return frame.fastenerCenters.flatMap(([x, y]) =>
    steel.map(([shape, z]): Drawn => ({
      kind: 'steel',
      shape: turned ? translate(upturned(shape), [x, y, top - z]) : translate(shape, [x, y, z]),
    })),
  );
}

/** A frame as built, its hardware in. */
export function built(params: Partial<RigframeParams>): Drawn[] {
  const frame = rigframe(params);
  return [...frame.assembly(), ...hardware(frame)];
}

/** The custom deck example's box, its hardware in. */
const deckBuilt = (): Drawn[] => [...deckBox(), ...hardware(deckFrame)];

/** A frame coming apart: its plates lifted off its posts, its panels slid out of their grooves, its screws out of the plates. */
export function exploded(params: Partial<RigframeParams>, { gap, slide, out }: { gap: number; slide: number; out: number }): Drawn[] {
  const frame = rigframe(params);
  const { boxWidth: w, boxDepth: d } = frame.params;
  const parts = frame.assembly(gap).map((part): Drawn => {
    if (part.kind !== 'panel') return part;
    const [x0, y0, x1, y1] = frame.wallRects[Number(part.name.split('-')[2])]!;
    const by: Move = x1 - x0 < y1 - y0 ? [x0 < w / 2 ? -slide : slide, 0, 0] : [0, y0 < d / 2 ? -slide : slide, 0];
    return moved([part], by)[0]!;
  });
  return [...parts, ...hardware(frame, gap, out)];
}

/** A picture: its parts, and how it is seen. */
export interface Picture {
  readonly parts: () => Drawn[];
  /** In pixels. */
  readonly size: { readonly width: number; readonly height: number };
  /** The direction it is seen from. */
  readonly view: readonly [number, number, number];
  /** How much of the picture their bounds fill, across the larger side; their corners are rarely filled, so it may pass 1. */
  readonly fill: number;
}

const CARD = { size: { width: 1000, height: 800 }, view: [0.82, -1.3, 0.72], fill: 0.8 } as const;

/** Each picture, by the name of its file in media/. */
export const pictures: Readonly<Record<string, Picture>> = {
  hero: {
    parts: () => [
      ...moved(built(frames.enclosed), [-310, -95, 0]),
      ...moved(built(frames.shelves), [-35, 185, 0]),
      ...moved(deckBuilt(), [95, -205, 0]),
    ],
    size: { width: 1800, height: 900 },
    view: [0.45, -1.3, 0.62],
    fill: 0.95,
  },
  'hero-exploded': {
    parts: () => exploded(frames.enclosed, { gap: 45, slide: 70, out: 45 }),
    size: { width: 1600, height: 1040 },
    view: [0.82, -1.3, 0.8],
    fill: 1.04,
  },
  'hero-open': { ...CARD, parts: () => built(frames.open) },
  'hero-shelves': { ...CARD, parts: () => built(frames.shelves) },
  'hero-enclosed': { ...CARD, parts: () => built(frames.enclosed) },
  'hero-deck': { ...CARD, parts: deckBuilt },
};
