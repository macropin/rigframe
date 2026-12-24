/**
 * The deck's second sub-plate, as it is built: print it face down, as the first. Its
 * dovetails are the first's turned round but its cutouts the first's mirrored, so it
 * is a part of its own. See ./deck.ts.
 *
 *   npx brep export examples/custom-deck/deck-1.brep.ts --stl --step
 */
import { DECK, DECK_OFFSET, deckPlate, frame } from './deck.js';

const [ox, oy] = DECK_OFFSET;
const seam = frame.regions[0]![2];
// Its dovetail tabs reach across the seam line by half their depth, less the clearance, and their snap ridges.
const tabs = frame.params.dovetailDepth / 2 - frame.params.dovetailClearance + frame.dims.snapHeight;

export const expected = {
  bounds: { xMin: seam - tabs, xMax: DECK.width - ox, yMin: -oy, yMax: DECK.depth - oy, zMin: 0, zMax: frame.params.plateThickness },
  tolerancePct: 0.1,
};

export const parts = () => [{ name: 'deck-1', kind: 'plate' as const, shape: deckPlate(1) }];

export default () => deckPlate(1);
