/**
 * The deck's first sub-plate, as it is built: print it face down, so the bed
 * finishes the operating surface (its bridged recesses then face down). The second
 * is the same part turned round. See ./deck.ts.
 *
 *   npx brep export examples/custom-deck/deck-0.brep.ts --stl --step
 */
import { DECK, DECK_OFFSET, deckPlate, frame } from './deck.js';

const [ox, oy] = DECK_OFFSET;
const seam = frame.regions[0]![2];

export const expected = {
  bounds: { xMin: -ox, xMax: seam, yMin: -oy, yMax: DECK.depth - oy, zMin: 0, zMax: frame.params.plateThickness },
  tolerancePct: 0.1,
};

export const parts = () => [{ name: 'deck-0', kind: 'plate' as const, shape: deckPlate(0) }];

export default () => deckPlate(0);
