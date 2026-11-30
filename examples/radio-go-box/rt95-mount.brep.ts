/**
 * The RT95's mount, as it prints: the U-bracket that holds the body by its own side screws — a
 * slab with an upstand at each end, its crown rolled round the pivot and the screw's head
 * recessed, and a foot fore and aft on the cradle's middle rows. Print it flat. Shown on the
 * right cradle. See ./go-box.ts and ./mounts.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { params: g } = goBox;
const end = goBox.rt95MountRowOffset + g.radioBoltD / 2 + g.strapEnd;
const bounds = { xMin: -goBox.rt95MountBase / 2, xMax: goBox.rt95MountBase / 2, yMin: -end, yMax: end, zMin: 0, zMax: goBox.rt95MountPivotZ + g.rt95MountCrown };

export const expected = {
  bounds,
  volume: volumes(goBox).rt95Mount,
  tolerancePct: 0.01,
};

/** Shown in place: the floor, the mount on the RT95's cradle. */
export const parts = () => [
  ...goBox.floorPlates(),
  { name: 'rt95-mount', kind: 'mount' as const, shape: goBox.placeRt95Mount() },
];

export default () => goBox.rt95Mount();
