/**
 * The deck's first sub-plate, as it is built: print it face down, so the bed
 * finishes the operating surface (its bridged recesses then face down). The second,
 * ./deck-1.brep.ts, is a part of its own. See ./deck.ts.
 *
 *   npx brep export examples/custom-deck/deck-0.brep.ts --stl --step
 */
import { DECK, DECK_OFFSET, deckPlate, frame } from './deck.js';

const [ox, oy] = DECK_OFFSET;
const seam = frame.regions[0]![2];
// Its dovetail tabs reach across the seam line by half their depth, less the clearance, and their snap ridges.
const tabs = frame.params.dovetailDepth / 2 - frame.params.dovetailClearance + frame.dims.snapHeight;

export const expected = {
  bounds: { xMin: -ox, xMax: seam + tabs, yMin: -oy, yMax: DECK.depth - oy, zMin: 0, zMax: frame.params.plateThickness },
  tolerancePct: 0.1,
};

export const parts = () => [{ name: 'deck-0', kind: 'plate' as const, shape: deckPlate(0) }];

export default () => deckPlate(0);
