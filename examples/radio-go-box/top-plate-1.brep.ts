/**
 * The deck's right sub-plate (the top plate), as it prints: the RT95's face, its vent block,
 * the SB50 and the RT95's coax bulkhead, and half the battery lip on its underside. Print it
 * face down, so the bed finishes the operating surface; its counterbores' bridging steps then
 * face down. See ./go-box.ts.
 *
 *   npx brep export examples/radio-go-box/top-plate-1.brep.ts --stl --step
 */
import { goBox } from './go-box.js';

const { deckOffset, seamX, frame, batteryTopLipH } = goBox;
const [ox, oy] = deckOffset;
const { boxWidth, boxDepth, plateThickness } = frame.params;

export const expected = {
  bounds: { xMin: seamX, xMax: boxWidth + ox, yMin: -oy, yMax: boxDepth + oy, zMin: -batteryTopLipH, zMax: plateThickness },
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'top-plate-1', kind: 'plate' as const, shape: goBox.deck(1) }];

export default () => goBox.deck(1);
