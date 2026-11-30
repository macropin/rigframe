/**
 * The floor's right sub-plate (the bottom plate), as it prints: the stock plate hollowed to its
 * brim, half the battery tray and the RT95's cradle, every tie-down's nut captive in the
 * underside. Print it as modelled. See ./go-box.ts.
 */
import { goBox } from './go-box.js';

const { seamX, frame } = goBox;
const { boxWidth, boxDepth, plateThickness } = frame.params;

export const expected = {
  bounds: { xMin: seamX, xMax: boxWidth, yMin: 0, yMax: boxDepth, zMin: 0, zMax: plateThickness },
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'bottom-plate-1', kind: 'plate' as const, shape: goBox.bottomPlate(1) }];

export default () => goBox.bottomPlate(1);
