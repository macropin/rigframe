/**
 * The lid plate's right sub-plate, as it prints: the deck's own slab, cut clear over the RT95
 * and the RT95's bulkhead, each opening ducted the depth of the lid, and its half of the
 * storage opening. It goes into the lid turned over, so its cuts are the deck's mirrored. Print
 * it duct up. See ./go-box.ts.
 */
import { goBox } from './go-box.js';

const { deckOffset, seamX, frame, lidDuctH } = goBox;
const [ox, oy] = deckOffset;
const { boxWidth, boxDepth, plateThickness } = frame.params;

export const expected = {
  bounds: { xMin: seamX, xMax: boxWidth + ox, yMin: -oy, yMax: boxDepth + oy, zMin: -lidDuctH, zMax: plateThickness },
  tolerancePct: 0.01,
};

/** Seen from beneath, where the ducts are. */
export const view = [0.78, -1.3, -0.95];

export const parts = () => [{ name: 'lid-top-plate-1', kind: 'plate' as const, shape: goBox.lidTopPlate(1) }];

export default () => goBox.lidTopPlate(1);
