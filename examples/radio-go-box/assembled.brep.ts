/**
 * The go box, assembled: the hollowed floor in its two sub-plates, the six posts, and the deck
 * over them carrying both radio heads. Not a printed part. See ./go-box.ts.
 */
import { compound } from 'brepjs';

import { goBox } from './go-box.js';

const [ox, oy] = goBox.deckOffset;
const { boxWidth, boxDepth, boxHeight } = goBox.frame.params;

export const expected = {
  bounds: { xMin: -ox, xMax: boxWidth + ox, yMin: -oy, yMax: boxDepth + oy, zMin: 0, zMax: boxHeight },
  tolerancePct: 0.01,
};

export const parts = () => goBox.assembly();

export default () => compound(goBox.assembly().map((part) => part.shape));
