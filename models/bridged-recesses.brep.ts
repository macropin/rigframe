/**
 * The bridging steps, in section and seen from below: an M5 head counterbore (left)
 * and an inverted pass-through column's M5 nut pocket (right), each on a plate's
 * underside and cut in half through the column, so the slot bridging the recess and
 * the square closing onto the hole show as two fine ledges in its roof.
 *
 * Each recess is the library's own `platePocket`, at the bridging layers and dimensions of
 * a frame that has it on the underside.
 */
import { compound, translate } from 'brepjs';

import { boxBetween, cutTools, platePocket, rigframe } from '../src/index.js';
import { single } from './scene.js';

const headBelow = rigframe({ postFastening: 'through' });
const nutBelow = rigframe({ postFastening: 'through', throughBoltInverted: true });
const p = headBelow.params;
const t = p.plateThickness;
const SIZE = 30;
const GAP = 12;

/** A coupon of plate around one column, its recess on the underside, cut in half through the column. */
function coupon(recess: Parameters<typeof platePocket>[0]['recess'], x: number) {
  const slab = boxBetween(-SIZE / 2, 0, 0, SIZE / 2, SIZE / 2, t);
  const tools = platePocket({
    thickness: t,
    holeD: headBelow.dims.boltHoleD,
    recess,
    bridgeLayers: p.bridgeLayers,
    bridgeLayerHeight: p.bridgeLayerHeight,
  });
  return translate(cutTools(slab, tools), [x, 0, 0]);
}

const counterbore = () =>
  coupon({ kind: 'counterbore', diameter: p.counterboreDiameter, depth: p.counterboreDepth }, -(SIZE + GAP) / 2);
const nutPocket = () =>
  coupon({ kind: 'nut', acrossFlats: nutBelow.dims.nutPocketAf, depth: nutBelow.params.nutPocketDepth }, (SIZE + GAP) / 2);

export const expected = {
  bounds: { xMin: -SIZE - GAP / 2, xMax: SIZE + GAP / 2, yMin: 0, yMax: SIZE / 2, zMin: 0, zMax: t },
  tolerancePct: 0.1,
};

/** Seen from in front and below, looking up into the cut recesses. */
export const view = [0.25, -1.2, -0.75];

export const parts = () => [
  ...single('counterbore', 'plate', counterbore)(),
  ...single('nut-pocket', 'plate', nutPocket)(),
];

export default () => compound([counterbore(), nutPocket()]);
