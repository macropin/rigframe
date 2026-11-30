/**
 * The RT95's retainer ring, as it prints: its opening the head's traced outline, two lugs on
 * the -y long inner face and two recessed M3 bores through the other, the trap the head's own
 * front cradle uses. Its ear screws pull it up into its pocket in the deck's underside. See
 * ./go-box.ts and ./mounts.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { params: g, radios: r } = goBox;
const [wx, wy] = [r.rt95Win[0] / 2 + g.retainerWidth, r.rt95Win[1] / 2 + g.retainerWidth];

export const expected = {
  bounds: { xMin: -wx, xMax: wx, yMin: -wy, yMax: wy, zMin: 0, zMax: g.rt95RetainerThickness },
  volume: volumes(goBox).rt95Retainer,
  tolerancePct: 0.01,
};

/** From behind, to show the lugs on the -y inner face; the bores facing them are then out of shot. */
export const view = [-0.78, 1.3, 0.95];

export const parts = () => [{ name: 'rt95-retainer', kind: 'mount' as const, shape: goBox.rt95Retainer() }];

export default () => goBox.rt95Retainer();
