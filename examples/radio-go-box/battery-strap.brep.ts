/**
 * The battery strap, as it prints: a foot on each rib, a leg up each end of the cell and a
 * spine across its top, one hat section. Print it on its side. Shown bolted over the cell to
 * the four rib tie-downs, its legs through the breaks in the tray wall. See ./go-box.ts and
 * ./mounts.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { params: g } = goBox;
const end = goBox.batteryStrapRowOffset + g.radioBoltD / 2 + g.strapEnd;
const bounds = { xMin: -goBox.batteryStrapW / 2, xMax: goBox.batteryStrapW / 2, yMin: -end, yMax: end, zMin: 0, zMax: goBox.batteryStrapH + g.strapT };

export const expected = {
  bounds,
  volume: volumes(goBox).batteryStrap,
  tolerancePct: 0.01,
};

/** Shown in place: the floor, the cell in its tray, the strap over it. */
export const parts = () => [
  ...goBox.floorPlates(),
  { name: 'cell', kind: 'cell' as const, shape: goBox.theCell() },
  { name: 'battery-strap', kind: 'mount' as const, shape: goBox.placeStrap() },
];

export default () => goBox.batteryStrap();
