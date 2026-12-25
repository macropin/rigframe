/**
 * The dovetail's calibration ladders, each as it lies on the bed: from the left, the
 * clearance (dots), the snap (squares) and the pins (bars). `make calibrate` writes each
 * to its own file, as they are printed one after another.
 */
import { compound, getBounds, translate } from 'brepjs';

import { ladderParts, ladders, rigframe, type PlacedPart } from '../src/index.js';

/** Between one ladder and the next. */
const GAP = 20;

export const expected = {
  bounds: { xMin: 0, yMin: 0, zMin: 0, zMax: rigframe().params.plateThickness },
  tolerancePct: 0.1,
};

export const parts = (): PlacedPart[] => {
  let x = 0;
  return ladders().flatMap((ladder) => {
    const laid = ladderParts(ladder);
    const at = x;
    x += Math.max(...laid.map((part) => getBounds(part.shape).xMax)) + GAP;
    return laid.map((part) => ({ ...part, shape: translate(part.shape, [at, 0, 0]) }));
  });
};

/** From in front and well above, to read the marks. */
export const view = [0, -0.7, 1.5];

export default () => compound(parts().map((part) => part.shape));
