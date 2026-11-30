/**
 * The lid frame as modelled: the brim plate, the six shorter posts, and the ducted lid plate
 * over them. It goes into the lid turned over. Not a printed part. See ./go-box.ts.
 */
import { compound } from 'brepjs';

import { goBox } from './go-box.js';

const [ox, oy] = goBox.deckOffset;
const { boxWidth, boxDepth, boxHeight } = goBox.frame.params;

export const expected = {
  bounds: { xMin: -ox, xMax: boxWidth + ox, yMin: -oy, yMax: boxDepth + oy, zMin: 0, zMax: goBox.params.lidHeight },
  tolerancePct: 0.01,
};

export const parts = () => goBox.lidAssembly();

export default () => compound(goBox.lidAssembly().map((part) => part.shape));
