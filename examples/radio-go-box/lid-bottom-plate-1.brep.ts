/**
 * The lid's brim plate, its right sub-plate, as it prints: the floor plate's own hollowing and
 * nothing in its window, its column nuts captive. Print it as modelled. See ./go-box.ts.
 */
import { goBox } from './go-box.js';

const { seamX, frame } = goBox;
const { boxWidth, boxDepth, plateThickness } = frame.params;

export const expected = {
  bounds: { xMin: seamX, xMax: boxWidth, yMin: 0, yMax: boxDepth, zMin: 0, zMax: plateThickness },
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'lid-bottom-plate-1', kind: 'plate' as const, shape: goBox.lidBottomPlate(1) }];

export default () => goBox.lidBottomPlate(1);
