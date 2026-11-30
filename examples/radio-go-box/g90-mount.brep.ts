/**
 * The G90's mount, as it prints: the adapter plate the set bolts straight down to — a slab over
 * both rails of its cradle, bolted to every row, a standoff at each of the set's own holes, and
 * hollowed between them. Print it standoffs up. Shown on the left cradle. See ./go-box.ts and
 * ./mounts.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { params: g } = goBox;
const bounds = {
  xMin: -goBox.g90MountBase / 2,
  xMax: goBox.g90MountBase / 2,
  yMin: -goBox.g90MountLen / 2,
  yMax: goBox.g90MountLen / 2,
  zMin: 0,
  zMax: g.adapterT + g.adapterBossH,
};

export const expected = {
  bounds,
  volume: volumes(goBox).g90Mount,
  tolerancePct: 0.01,
};

/** Shown in place: the floor, the mount on the G90's cradle. */
export const parts = () => [
  ...goBox.floorPlates(),
  { name: 'g90-mount', kind: 'mount' as const, shape: goBox.placeG90Mount() },
];

export default () => goBox.g90Mount();
