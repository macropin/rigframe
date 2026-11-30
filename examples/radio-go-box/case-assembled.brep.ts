/**
 * The box closed: the lid frame turned over onto the deck, its openings over the radio heads,
 * the switch and both bulkheads. Not a printed part. See ./go-box.ts.
 */
import { compound } from 'brepjs';

import { goBox } from './go-box.js';

const [ox, oy] = goBox.deckOffset;
const { boxWidth, boxDepth, boxHeight } = goBox.frame.params;

export const expected = {
  bounds: { xMin: -ox, xMax: boxWidth + ox, yMin: -oy, yMax: boxDepth + oy, zMin: 0, zMax: boxHeight + goBox.params.lidHeight },
  tolerancePct: 0.01,
};

export const parts = () => goBox.caseAssembly();

export default () => compound(goBox.caseAssembly().map((part) => part.shape));
