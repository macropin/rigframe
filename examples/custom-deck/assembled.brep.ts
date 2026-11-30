/**
 * The custom deck box, assembled: the stock bottom plates and posts, and the
 * oversized deck with its device windows and vents. See ./deck.ts.
 *
 *   npx brep verify examples/custom-deck/assembled.brep.ts --check
 */
import { compound } from 'brepjs';

import { assembly, DECK, DECK_OFFSET, frame } from './deck.js';

const [ox, oy] = DECK_OFFSET;

export const expected = {
  bounds: { xMin: -ox, xMax: DECK.width - ox, yMin: -oy, yMax: DECK.depth - oy, zMin: 0, zMax: frame.params.boxHeight },
  tolerancePct: 0.1,
};

export const parts = assembly;

export default () => compound(assembly().map((part) => part.shape));
