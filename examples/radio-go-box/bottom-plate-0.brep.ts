/**
 * The floor's left sub-plate (the bottom plate), as it prints: the stock plate hollowed to its
 * brim, half the battery tray and the G90's cradle, every tie-down's nut captive in the
 * underside. Print it as modelled. See ./go-box.ts.
 */
import { goBox } from './go-box.js';

const { seamX, frame } = goBox;
const { boxWidth, boxDepth, plateThickness } = frame.params;

export const expected = {
  bounds: { xMin: 0, xMax: seamX, yMin: 0, yMax: boxDepth, zMin: 0, zMax: plateThickness },
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'bottom-plate-0', kind: 'plate' as const, shape: goBox.bottomPlate(0) }];

export default () => goBox.bottomPlate(0);
