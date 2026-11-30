/**
 * The SB50's retainer ring, as it prints: deep enough to wrap the connector's housing, two M4
 * through holes across it (the head's recess bored right through the inboard band, the nut
 * pocketed in the outboard one), and each ear relieved from the free end so its screw is short.
 * See ./go-box.ts and ./mounts.ts.
 */
import { goBox } from './go-box.js';
import { volumes } from './volumes.js';

const { params: g, sb50Win } = goBox;
const [wx, wy] = [sb50Win[0] / 2 + g.sb50RetainerWidth, sb50Win[1] / 2 + g.sb50RetainerWidth];

export const expected = {
  bounds: { xMin: -wx, xMax: wx, yMin: -wy, yMax: wy, zMin: 0, zMax: g.sb50RetainerThickness },
  volume: volumes(goBox).sb50Retainer,
  tolerancePct: 0.01,
};

export const parts = () => [{ name: 'sb50-retainer', kind: 'mount' as const, shape: goBox.sb50Retainer() }];

export default () => goBox.sb50Retainer();
