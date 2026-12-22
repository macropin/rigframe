/**
 * The washer seat, in section: an M5 column through a top plate into its post, the bolt
 * head straight on the plate (left) and on a washer (`boltWasher`, right), each cut in
 * half through the column. The washer's counterbore is wider and deeper, so both heads
 * seat flush.
 *
 * Each recess and bore is the library's own, at the dimensions of a frame that has it.
 */
import { compound, translate, type ValidSolid } from 'brepjs';

import { boxBetween, common, cutTools, isoScrew, platePocket, postPocket, rigframe, roundHole, single as solid } from '../src/index.js';
import type { PlacedPart, Rigframe } from '../src/index.js';

// Flat-ended posts: a rebate and a washer's counterbore would meet through the stock plate.
const plain = rigframe({ postRebate: 'none' });
const washered = rigframe({ postRebate: 'none', boltWasher: true });
const SIZE = 24;
const GAP = 8;
const POST = 20;
const t = plain.params.plateThickness;

type Drawn = Omit<PlacedPart, 'kind'> & { readonly kind: PlacedPart['kind'] | 'mount' | 'cell' };

/** One column of `frame`, z = 0 the plate's inner face, cut in half through its axis. */
function column(frame: Rigframe, x: number, name: string): Drawn[] {
  const { params: p, dims: d, bore } = frame;
  const { headDiameter, headHeight } = isoScrew(p.boltDiameter);
  const washer = p.boltWasher ? p.washerThickness : 0;
  const half = boxBetween(-SIZE, 0, -POST - 1, SIZE, SIZE, t + 1);
  const inHalf = (shape: ValidSolid) => translate(solid(common(shape, half)), [x, 0, 0]);
  const plate = cutTools(
    boxBetween(-SIZE / 2, -SIZE / 2, 0, SIZE / 2, SIZE / 2, t),
    platePocket({
      thickness: t,
      holeD: d.boltHoleD,
      recess: { kind: 'counterbore', diameter: p.counterboreDiameter, depth: p.counterboreDepth },
      face: 'top',
      bridgeLayers: p.bridgeLayers,
      bridgeLayerHeight: p.bridgeLayerHeight,
    }),
  );
  const s = p.postSize / 2;
  const post = cutTools(boxBetween(-s, -s, -2 * POST, s, s, 0), postPocket(2 * POST, bore).map((tool) => translate(tool, [0, 0, -2 * POST])));
  // The bolt, its shank stopping short of the bore's floor; and the washer its head bears on.
  const seat = t - d.headSeatDepth;
  const tip = -(p.boltEngagement - 2);
  const parts: Drawn[] = [
    { name: `plate-${name}`, kind: 'plate', shape: inHalf(plate) },
    { name: `post-${name}`, kind: 'post', shape: inHalf(post) },
    { name: `shank-${name}`, kind: 'cell', shape: inHalf(roundHole(p.postHoleDiameter, tip, seat + washer - tip) as ValidSolid) },
    { name: `head-${name}`, kind: 'cell', shape: inHalf(roundHole(headDiameter, seat + washer, headHeight) as ValidSolid) },
  ];
  if (!p.boltWasher) return parts;
  const ring = cutTools(roundHole(p.washerDiameter, seat, washer) as ValidSolid, [roundHole(d.boltHoleD, seat - 1, washer + 2)]);
  return [...parts, { name: `washer-${name}`, kind: 'mount', shape: inHalf(ring) }];
}

export const parts = () => [...column(plain, -(SIZE + GAP) / 2, 'plain'), ...column(washered, (SIZE + GAP) / 2, 'washer')];

export const expected = {
  bounds: { xMin: -SIZE - GAP / 2, xMax: SIZE + GAP / 2, yMin: 0, yMax: SIZE / 2, zMin: -POST - 1, zMax: t },
  tolerancePct: 0.1,
};

/** Seen from in front and a little above, on to the cut faces. */
export const view = [0.2, -1.2, 0.35];

export default () => compound(parts().map((part) => part.shape));
