/**
 * A cord bar (the lid takes two), as it prints: lying on the face that goes against the plate,
 * two M3 bores with their nuts pocketed in the far face, and the cord holes across it. Shown in
 * its pocket under the lid plate, one at each end of the storage opening. See ./go-box.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { lidStorageBarLen: len, params } = goBox;
const bar = params.lidStorageBarSize;

export const expected = {
  bounds: { xMin: -bar / 2, xMax: bar / 2, yMin: -len / 2, yMax: len / 2, zMin: 0, zMax: bar },
  volume: volumes(goBox).lidStorageBar,
  tolerancePct: 0.01,
};

/** Seen from beneath, where the bars are. */
export const view = [0.78, -1.3, -0.95];

/** Both bars in their pockets under the lid plate. */
export const parts = () => [
  ...goBox.frame.regions.map((_, i) => ({ name: `lid-top-plate-${i}`, kind: 'plate' as const, shape: goBox.lidTopPlate(i) })),
  ...goBox.placeLidStorageBars().map((shape, i) => ({ name: `lid-storage-bar-${i}`, kind: 'mount' as const, shape })),
];

export default () => goBox.lidStorageBar();
