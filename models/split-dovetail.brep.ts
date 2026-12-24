/**
 * A dovetailed split plate going together: the high sub-plate held above the low one,
 * its tabs over their sockets, to press straight in until the ridges on their ends snap
 * home. A pair of pins pushed in along the seam from the plate edge then locks them.
 */
import { compound, translate } from 'brepjs';

import { rigframe, type PlacedPart } from '../src/index.js';

const frame = rigframe({ postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail' });
const p = frame.params;
/** How far the high sub-plate is held above its place. */
const LIFT = 40;

export const expected = {
  bounds: { xMin: 0, xMax: p.boxWidth, yMin: 0, yMax: p.boxDepth, zMin: 0, zMax: p.plateThickness + LIFT },
  tolerancePct: 0.1,
};

export const parts = (): PlacedPart[] => [
  { name: 'plate-bottom-0', kind: 'plate', shape: frame.plate('bottom', 0) },
  { name: 'plate-bottom-1', kind: 'plate', shape: translate(frame.plate('bottom', 1), [0, 0, LIFT]) },
];

/** From the front right, low enough to see under the lifted half. */
export const view = [0.45, -1.3, 0.75];

export default () => compound(parts().map((part) => part.shape));
