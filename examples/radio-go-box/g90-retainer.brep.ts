/**
 * The G90's retainer ring, as it prints: four recessed M2 bores through its short sides, and a
 * block standing off each short inner face, hanging past the ring's free end. Its ear screws
 * pull it up into its pocket in the deck's underside. See ./go-box.ts and ./mounts.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { params: g, radios: r } = goBox;
const [wx, wy] = [r.g90Win[0] / 2 + g.retainerWidth, r.g90Win[1] / 2 + g.retainerWidth];

export const expected = {
  bounds: { xMin: -wx, xMax: wx, yMin: -wy, yMax: wy, zMin: g.g90RetainerThickness - g.g90SideBlockThickness, zMax: g.g90RetainerThickness },
  volume: volumes(goBox).g90Retainer,
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'g90-retainer', kind: 'mount' as const, shape: goBox.g90Retainer() }];

export default () => goBox.g90Retainer();
